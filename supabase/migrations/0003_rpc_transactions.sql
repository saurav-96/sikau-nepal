-- ============================================================================
-- Sikau Nepal (सिकाऔँ नेपाल) — 0003 Transactional RPC Functions
-- SECURITY DEFINER functions with explicit auth.uid() checks & search_path lock
-- ============================================================================

-- 1. Submit School Claim (never activates school directly; waits for operator approval)
CREATE OR REPLACE FUNCTION public.rpc_submit_school_claim(
  p_directory_id uuid,
  p_submitted_code text,
  p_representative_name text,
  p_representative_role text,
  p_verified_contact text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dir public.school_directory%ROWTYPE;
  v_claim_id uuid;
BEGIN
  SELECT * INTO v_dir
  FROM public.school_directory
  WHERE id = p_directory_id AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SCHOOL_DIRECTORY_NOT_FOUND';
  END IF;

  INSERT INTO public.school_claims (
    directory_id, submitted_code, representative_name, representative_role,
    verified_contact, status
  )
  VALUES (
    v_dir.id, trim(p_submitted_code), trim(p_representative_name),
    trim(p_representative_role), trim(p_verified_contact), 'pending'
  )
  RETURNING id INTO v_claim_id;

  INSERT INTO public.audit_events (
    school_id, actor_user_id, actor_role, action, resource_type, resource_id, metadata_json
  )
  VALUES (
    NULL, auth.uid(), 'public', 'school_claim.submitted', 'school_claim', v_claim_id::text,
    jsonb_build_object('directory_id', v_dir.id, 'iemis_code', v_dir.iemis_code)
  );

  RETURN jsonb_build_object(
    'claimId', v_claim_id,
    'status', 'pending',
    'schoolName', v_dir.name,
    'campusName', v_dir.campus_name
  );
END;
$$;

-- 2. Approve / Reject / Revoke Teacher & Replace Class/Subject Assignments
CREATE OR REPLACE FUNCTION public.rpc_approve_teacher(
  p_membership_id uuid,
  p_action text,
  p_class_ids uuid[] DEFAULT ARRAY[]::uuid[],
  p_subject_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_membership public.memberships%ROWTYPE;
  v_new_status text;
  v_class_id uuid;
  v_subject_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT * INTO v_membership
  FROM public.memberships
  WHERE id = p_membership_id AND role = 'teacher'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MEMBERSHIP_NOT_FOUND';
  END IF;

  IF NOT public.is_school_admin(v_membership.school_id) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF p_action NOT IN ('approve', 'reject', 'revoke', 'update_assignments') THEN
    RAISE EXCEPTION 'INVALID_ACTION';
  END IF;

  v_new_status := CASE p_action
    WHEN 'approve' THEN 'approved'
    WHEN 'reject' THEN 'rejected'
    WHEN 'revoke' THEN 'revoked'
    ELSE v_membership.status
  END;

  UPDATE public.memberships
  SET status = v_new_status,
      approved_by = auth.uid(),
      updated_at = now()
  WHERE id = v_membership.id;

  IF p_action IN ('reject', 'revoke') THEN
    UPDATE public.teacher_assignments
    SET active = false
    WHERE membership_id = v_membership.id AND school_id = v_membership.school_id;
  ELSIF p_action IN ('approve', 'update_assignments') THEN
    UPDATE public.teacher_assignments
    SET active = false
    WHERE membership_id = v_membership.id AND school_id = v_membership.school_id;

    IF array_length(p_class_ids, 1) IS NOT NULL THEN
      FOREACH v_class_id IN ARRAY p_class_ids LOOP
        IF NOT EXISTS (SELECT 1 FROM public.classes WHERE id = v_class_id AND school_id = v_membership.school_id) THEN
          RAISE EXCEPTION 'CROSS_SCHOOL_CLASS_FORBIDDEN';
        END IF;
        IF array_length(p_subject_ids, 1) IS NULL THEN
          SELECT id INTO v_subject_id FROM public.subjects WHERE school_id = v_membership.school_id LIMIT 1;
          IF v_subject_id IS NOT NULL THEN
            INSERT INTO public.teacher_assignments (school_id, membership_id, class_id, subject_id, active, assigned_by)
            VALUES (v_membership.school_id, v_membership.id, v_class_id, v_subject_id, true, auth.uid())
            ON CONFLICT (school_id, membership_id, class_id, subject_id)
            DO UPDATE SET active = true, assigned_by = auth.uid();
          END IF;
        ELSE
          FOREACH v_subject_id IN ARRAY p_subject_ids LOOP
            IF NOT EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND school_id = v_membership.school_id) THEN
              RAISE EXCEPTION 'CROSS_SCHOOL_SUBJECT_FORBIDDEN';
            END IF;
            INSERT INTO public.teacher_assignments (school_id, membership_id, class_id, subject_id, active, assigned_by)
            VALUES (v_membership.school_id, v_membership.id, v_class_id, v_subject_id, true, auth.uid())
            ON CONFLICT (school_id, membership_id, class_id, subject_id)
            DO UPDATE SET active = true, assigned_by = auth.uid();
          END LOOP;
        END IF;
      END LOOP;
    END IF;
  END IF;

  INSERT INTO public.audit_events (
    school_id, actor_user_id, actor_role, action, resource_type, resource_id, metadata_json
  )
  VALUES (
    v_membership.school_id, auth.uid(), 'school', 'teacher.' || p_action, 'membership', v_membership.id::text,
    jsonb_build_object('status', v_new_status, 'classIds', to_jsonb(p_class_ids))
  );

  RETURN jsonb_build_object('membershipId', v_membership.id, 'status', v_new_status);
END;
$$;

-- 3. Resolve Passport QR Token (ZERO child PII for public/unknown/revoked/other-school scans!)
CREATE OR REPLACE FUNCTION public.rpc_resolve_passport_qr(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cred public.id_credentials%ROWTYPE;
  v_learner public.learners%ROWTYPE;
  v_school public.schools%ROWTYPE;
  v_actor_school_id uuid;
  v_reviews jsonb;
  v_results jsonb;
BEGIN
  SELECT * INTO v_cred
  FROM public.id_credentials
  WHERE token_hash = p_token_hash;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'resolution', 'public_lost_card',
      'valid', false,
      'revoked', false,
      'message', 'If you found this learning card, please return it to the school office. Sign in if you are an authorized school representative.'
    );
  END IF;

  IF v_cred.status <> 'active' THEN
    RETURN jsonb_build_object(
      'resolution', 'revoked',
      'valid', false,
      'revoked', true,
      'message', 'This QR card has been revoked and cannot be used. Please return the card to the school office.'
    );
  END IF;

  -- Unauthenticated / public scan => ZERO child PII
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object(
      'resolution', 'public_lost_card',
      'valid', true,
      'revoked', false,
      'message', 'Protected Sikau Nepal Student Learning Card. No personal information is displayed publicly. Please return to the school office or sign in.'
    );
  END IF;

  SELECT * INTO v_learner FROM public.learners WHERE id = v_cred.learner_id;
  SELECT * INTO v_school FROM public.schools WHERE id = v_cred.school_id;

  -- Case A: Authenticated student scanning own card
  IF v_learner.student_user_id = auth.uid() THEN
    SELECT coalesce(jsonb_agg(to_jsonb(sr) ORDER BY sr.updated_at DESC), '[]'::jsonb)
      INTO v_reviews
      FROM public.skill_reviews sr WHERE sr.learner_id = v_learner.id;
    SELECT coalesce(jsonb_agg(to_jsonb(tr) ORDER BY tr.academic_year DESC), '[]'::jsonb)
      INTO v_results
      FROM public.term_results tr WHERE tr.learner_id = v_learner.id AND tr.verification_status = 'verified';

    RETURN jsonb_build_object(
      'resolution', 'student_self',
      'learner', jsonb_build_object('id', v_learner.id, 'learnerRef', v_learner.learner_ref, 'fullName', v_learner.full_name),
      'schoolName', v_school.name,
      'skillReviews', v_reviews,
      'termResults', v_results
    );
  END IF;

  -- Case B: Own school admin or assigned teacher
  IF public.is_school_admin(v_cred.school_id) OR public.is_assigned_teacher_learner(v_learner.id) THEN
    SELECT coalesce(jsonb_agg(to_jsonb(sr) ORDER BY sr.updated_at DESC), '[]'::jsonb)
      INTO v_reviews
      FROM public.skill_reviews sr WHERE sr.learner_id = v_learner.id AND sr.school_id = v_cred.school_id;
    SELECT coalesce(jsonb_agg(to_jsonb(tr) ORDER BY tr.academic_year DESC), '[]'::jsonb)
      INTO v_results
      FROM public.term_results tr WHERE tr.learner_id = v_learner.id AND tr.school_id = v_cred.school_id;

    RETURN jsonb_build_object(
      'resolution', 'authorized_staff',
      'learner', jsonb_build_object('id', v_learner.id, 'learnerRef', v_learner.learner_ref, 'fullName', v_learner.full_name, 'birthYear', v_learner.birth_year),
      'schoolId', v_school.id,
      'schoolName', v_school.name,
      'skillReviews', v_reviews,
      'termResults', v_results
    );
  END IF;

  -- Case C: Verified admin of ANOTHER school => opaque transfer-requestable reference ONLY (ZERO private student details!)
  SELECT m.school_id INTO v_actor_school_id
  FROM public.memberships m
  JOIN public.schools s ON s.id = m.school_id
  WHERE m.user_id = auth.uid()
    AND m.role = 'school'
    AND m.status = 'approved'
    AND s.verified_status = 'verified'
  LIMIT 1;

  IF v_actor_school_id IS NOT NULL AND v_actor_school_id <> v_cred.school_id THEN
    RETURN jsonb_build_object(
      'resolution', 'transfer_requestable',
      'valid', true,
      'credentialId', v_cred.id,
      'sourceSchoolName', v_school.name,
      'opaqueReference', v_cred.token_preview,
      'message', 'Learner record belongs to another school. Submit a scoped transfer request; no private details are shown prior to source school approval.'
    );
  END IF;

  -- Default fail-closed: ZERO child PII
  RETURN jsonb_build_object(
    'resolution', 'public_lost_card',
    'valid', true,
    'revoked', false,
    'message', 'You do not have permission to view this learner card.'
  );
END;
$$;

-- 4. Create Transfer Request (receiving verified school requests without seeing private details)
CREATE OR REPLACE FUNCTION public.rpc_create_transfer_request(
  p_token_hash text,
  p_purpose text,
  p_authority_note text,
  p_selected_fields jsonb DEFAULT '["learner_ref","full_name","skill_reviews","term_results"]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dest_school_id uuid;
  v_cred public.id_credentials%ROWTYPE;
  v_transfer_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT m.school_id INTO v_dest_school_id
  FROM public.memberships m
  JOIN public.schools s ON s.id = m.school_id
  WHERE m.user_id = auth.uid()
    AND m.role = 'school'
    AND m.status = 'approved'
    AND s.verified_status = 'verified'
  LIMIT 1;

  IF v_dest_school_id IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT * INTO v_cred
  FROM public.id_credentials
  WHERE token_hash = p_token_hash AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CREDENTIAL_INVALID_OR_REVOKED';
  END IF;

  IF v_cred.school_id = v_dest_school_id THEN
    RAISE EXCEPTION 'SAME_SCHOOL_TRANSFER_FORBIDDEN';
  END IF;

  INSERT INTO public.transfer_requests (
    source_school_id, destination_school_id, learner_id, credential_id,
    requested_by, purpose, authority_note, selected_fields, status
  )
  VALUES (
    v_cred.school_id, v_dest_school_id, v_cred.learner_id, v_cred.id,
    auth.uid(), trim(p_purpose), trim(p_authority_note), p_selected_fields, 'pending'
  )
  RETURNING id INTO v_transfer_id;

  INSERT INTO public.audit_events (
    school_id, actor_user_id, actor_role, action, resource_type, resource_id, metadata_json
  )
  VALUES (
    v_dest_school_id, auth.uid(), 'school', 'transfer.requested', 'transfer_request', v_transfer_id::text,
    jsonb_build_object('sourceSchoolId', v_cred.school_id, 'purpose', p_purpose)
  );

  RETURN jsonb_build_object(
    'transferId', v_transfer_id,
    'status', 'pending',
    'sourceSchoolId', v_cred.school_id,
    'destinationSchoolId', v_dest_school_id
  );
END;
$$;

-- 5. Approve / Deny / Revoke Transfer Request (builds scoped snapshot excluding peer histories)
CREATE OR REPLACE FUNCTION public.rpc_approve_transfer(
  p_transfer_id uuid,
  p_action text,
  p_selected_fields jsonb DEFAULT NULL,
  p_expiry_hours integer DEFAULT 72,
  p_grant_token_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tr public.transfer_requests%ROWTYPE;
  v_fields jsonb;
  v_learner public.learners%ROWTYPE;
  v_source_school public.schools%ROWTYPE;
  v_snapshot jsonb;
  v_expires_at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT * INTO v_tr
  FROM public.transfer_requests
  WHERE id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TRANSFER_NOT_FOUND';
  END IF;

  IF NOT public.is_school_admin(v_tr.source_school_id) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF p_action = 'deny' THEN
    UPDATE public.transfer_requests
    SET status = 'denied', approved_by = auth.uid(), approved_at = now(), grant_token_hash = NULL
    WHERE id = v_tr.id;
    RETURN jsonb_build_object('transferId', v_tr.id, 'status', 'denied');
  ELSIF p_action = 'revoke' THEN
    UPDATE public.transfer_requests
    SET status = 'revoked', grant_token_hash = NULL
    WHERE id = v_tr.id;
    RETURN jsonb_build_object('transferId', v_tr.id, 'status', 'revoked');
  ELSIF p_action <> 'approve' THEN
    RAISE EXCEPTION 'INVALID_ACTION';
  END IF;

  IF v_tr.status <> 'pending' THEN
    RAISE EXCEPTION 'TRANSFER_NOT_PENDING';
  END IF;

  IF p_grant_token_hash IS NULL OR length(p_grant_token_hash) < 32 THEN
    RAISE EXCEPTION 'GRANT_TOKEN_HASH_REQUIRED';
  END IF;

  v_fields := COALESCE(p_selected_fields, v_tr.selected_fields);
  v_expires_at := now() + make_interval(hours => GREATEST(1, LEAST(COALESCE(p_expiry_hours, 72), 336)));

  SELECT * INTO v_learner FROM public.learners WHERE id = v_tr.learner_id;
  SELECT * INTO v_source_school FROM public.schools WHERE id = v_tr.source_school_id;

  -- Strictly scoped snapshot: NEVER includes peer_activities or raw confidence polls
  v_snapshot := jsonb_build_object(
    'learnerId', v_learner.id,
    'learnerRef', v_learner.learner_ref,
    'fullName', v_learner.full_name,
    'sourceSchoolId', v_source_school.id,
    'sourceSchoolName', v_source_school.name,
    'selectedFields', v_fields,
    'skillReviews', CASE WHEN v_fields ? 'skill_reviews' THEN (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'skillId', sr.skill_id,
        'status', sr.status,
        'strengthEn', sr.strength_en,
        'strengthNe', sr.strength_ne,
        'evidenceEn', sr.evidence_en,
        'evidenceNe', sr.evidence_ne,
        'nextStepEn', sr.next_step_en,
        'nextStepNe', sr.next_step_ne,
        'nextCheckDate', sr.next_check_date,
        'updatedAt', sr.updated_at,
        'provenanceSchoolName', v_source_school.name
      ) ORDER BY sr.updated_at DESC), '[]'::jsonb)
      FROM public.skill_reviews sr
      WHERE sr.learner_id = v_learner.id AND sr.school_id = v_tr.source_school_id
    ) ELSE '[]'::jsonb END,
    'termResults', CASE WHEN v_fields ? 'term_results' THEN (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'academicYear', tr.academic_year,
        'termName', tr.term_name,
        'subjectName', tr.subject_name,
        'marksObtained', tr.marks_obtained,
        'maxMarks', tr.max_marks,
        'sourceType', tr.source_type,
        'verificationStatus', tr.verification_status
      ) ORDER BY tr.academic_year DESC), '[]'::jsonb)
      FROM public.term_results tr
      WHERE tr.learner_id = v_learner.id
        AND tr.school_id = v_tr.source_school_id
        AND tr.verification_status = 'verified'
    ) ELSE '[]'::jsonb END
  );

  UPDATE public.transfer_requests
  SET status = 'approved',
      selected_fields = v_fields,
      grant_token_hash = p_grant_token_hash,
      grant_expires_at = v_expires_at,
      snapshot_json = v_snapshot,
      approved_by = auth.uid(),
      approved_at = now()
  WHERE id = v_tr.id;

  INSERT INTO public.audit_events (
    school_id, actor_user_id, actor_role, action, resource_type, resource_id, metadata_json
  )
  VALUES (
    v_tr.source_school_id, auth.uid(), 'school', 'transfer.approved', 'transfer_request', v_tr.id::text,
    jsonb_build_object('destinationSchoolId', v_tr.destination_school_id, 'expiresAt', v_expires_at)
  );

  RETURN jsonb_build_object(
    'transferId', v_tr.id,
    'status', 'approved',
    'grantExpiresAt', v_expires_at
  );
END;
$$;

-- 6. Redeem Transfer Grant (recipient-bound, non-expired, non-revoked, one-time)
CREATE OR REPLACE FUNCTION public.rpc_redeem_transfer(
  p_transfer_id uuid,
  p_grant_token_hash text,
  p_target_class_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tr public.transfer_requests%ROWTYPE;
  v_enrolment_id uuid;
  v_review jsonb;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT * INTO v_tr
  FROM public.transfer_requests
  WHERE id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TRANSFER_NOT_FOUND';
  END IF;

  IF NOT public.is_school_admin(v_tr.destination_school_id) THEN
    RAISE EXCEPTION 'TRANSFER_RECIPIENT_MISMATCH';
  END IF;

  IF v_tr.status = 'redeemed' THEN
    RAISE EXCEPTION 'TRANSFER_ALREADY_REDEEMED';
  ELSIF v_tr.status = 'revoked' THEN
    RAISE EXCEPTION 'TRANSFER_REVOKED';
  ELSIF v_tr.status <> 'approved' THEN
    RAISE EXCEPTION 'TRANSFER_NOT_APPROVED';
  END IF;

  IF v_tr.grant_expires_at IS NULL OR v_tr.grant_expires_at < now() THEN
    UPDATE public.transfer_requests SET status = 'expired' WHERE id = v_tr.id;
    RAISE EXCEPTION 'TRANSFER_EXPIRED';
  END IF;

  IF v_tr.grant_token_hash IS DISTINCT FROM p_grant_token_hash THEN
    RAISE EXCEPTION 'INVALID_GRANT_TOKEN';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.classes
    WHERE id = p_target_class_id AND school_id = v_tr.destination_school_id AND archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'TARGET_CLASS_NOT_IN_DESTINATION_SCHOOL';
  END IF;

  INSERT INTO public.enrolments (school_id, class_id, learner_id, academic_year, local_alias, status)
  VALUES (
    v_tr.destination_school_id,
    p_target_class_id,
    v_tr.learner_id,
    '2082',
    'TR-' || right(v_tr.learner_id::text, 4),
    'active'
  )
  RETURNING id INTO v_enrolment_id;

  -- Copy scoped reviewed next steps with source provenance
  IF v_tr.snapshot_json ? 'skillReviews' THEN
    FOR v_review IN SELECT * FROM jsonb_array_elements(v_tr.snapshot_json -> 'skillReviews') LOOP
      INSERT INTO public.skill_reviews (
        school_id, learner_id, enrolment_id, skill_id, status,
        strength_en, strength_ne, evidence_en, evidence_ne,
        next_step_en, next_step_ne, next_check_date, verified_by, revision, revisions_json
      )
      VALUES (
        v_tr.destination_school_id,
        v_tr.learner_id,
        v_enrolment_id,
        (v_review ->> 'skillId')::uuid,
        COALESCE(v_review ->> 'status', 'practising'),
        COALESCE(v_review ->> 'strengthEn', ''),
        COALESCE(v_review ->> 'strengthNe', ''),
        '[Transferred from ' || COALESCE(v_review ->> 'provenanceSchoolName', 'prior school') || '] ' || COALESCE(v_review ->> 'evidenceEn', ''),
        COALESCE(v_review ->> 'evidenceNe', ''),
        COALESCE(v_review ->> 'nextStepEn', ''),
        COALESCE(v_review ->> 'nextStepNe', ''),
        NULLIF(v_review ->> 'nextCheckDate', '')::date,
        auth.uid(),
        1,
        jsonb_build_array(jsonb_build_object(
          'revision', 1,
          'source', 'transfer_redemption',
          'transferId', v_tr.id,
          'provenanceSchool', v_tr.snapshot_json ->> 'sourceSchoolName',
          'at', now()
        ))
      );
    END LOOP;
  END IF;

  -- Copy verified term results if included in approved scope
  IF v_tr.snapshot_json ? 'termResults' THEN
    FOR v_result IN SELECT * FROM jsonb_array_elements(v_tr.snapshot_json -> 'termResults') LOOP
      INSERT INTO public.term_results (
        school_id, learner_id, enrolment_id, academic_year, term_name, subject_name,
        marks_obtained, max_marks, source_type, verification_status, verified_by
      )
      VALUES (
        v_tr.destination_school_id,
        v_tr.learner_id,
        v_enrolment_id,
        v_result ->> 'academicYear',
        v_result ->> 'termName',
        v_result ->> 'subjectName',
        (v_result ->> 'marksObtained')::numeric,
        (v_result ->> 'maxMarks')::numeric,
        COALESCE(v_result ->> 'sourceType', 'school_term'),
        'verified',
        auth.uid()
      );
    END LOOP;
  END IF;

  UPDATE public.transfer_requests
  SET status = 'redeemed',
      redeemed_by = auth.uid(),
      redeemed_at = now(),
      grant_token_hash = NULL
  WHERE id = v_tr.id;

  INSERT INTO public.audit_events (
    school_id, actor_user_id, actor_role, action, resource_type, resource_id, metadata_json
  )
  VALUES (
    v_tr.destination_school_id, auth.uid(), 'school', 'transfer.redeemed', 'transfer_request', v_tr.id::text,
    jsonb_build_object('enrolmentId', v_enrolment_id, 'learnerId', v_tr.learner_id)
  );

  RETURN jsonb_build_object(
    'transferId', v_tr.id,
    'status', 'redeemed',
    'enrolmentId', v_enrolment_id,
    'learnerId', v_tr.learner_id
  );
END;
$$;

-- 7. Reissue QR Credential (revokes old QR immediately without changing persistent learner_ref)
CREATE OR REPLACE FUNCTION public.rpc_reissue_credential(
  p_learner_id uuid,
  p_new_token_hash text,
  p_token_preview text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id uuid;
  v_prev_id uuid;
  v_new_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT e.school_id INTO v_school_id
  FROM public.enrolments e
  WHERE e.learner_id = p_learner_id
    AND e.status = 'active'
    AND public.is_school_admin(e.school_id)
  LIMIT 1;

  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT id INTO v_prev_id
  FROM public.id_credentials
  WHERE learner_id = p_learner_id AND school_id = v_school_id AND status = 'active'
  ORDER BY issued_at DESC
  LIMIT 1;

  UPDATE public.id_credentials
  SET status = 'revoked', revoked_at = now()
  WHERE learner_id = p_learner_id AND school_id = v_school_id AND status = 'active';

  INSERT INTO public.id_credentials (
    school_id, learner_id, token_hash, token_preview, status, reissued_from_id
  )
  VALUES (
    v_school_id, p_learner_id, p_new_token_hash, p_token_preview, 'active', v_prev_id
  )
  RETURNING id INTO v_new_id;

  INSERT INTO public.audit_events (
    school_id, actor_user_id, actor_role, action, resource_type, resource_id, metadata_json
  )
  VALUES (
    v_school_id, auth.uid(), 'school', 'credential.reissued', 'id_credential', v_new_id::text,
    jsonb_build_object('learnerId', p_learner_id, 'revokedId', v_prev_id)
  );

  RETURN jsonb_build_object(
    'credentialId', v_new_id,
    'revokedCredentialId', v_prev_id,
    'status', 'active'
  );
END;
$$;

-- 8. Process Offline Sync Batch (idempotent by event_id, revision conflict checks, live revocation enforcement)
CREATE OR REPLACE FUNCTION public.rpc_process_sync_batch(
  p_device_id text,
  p_events jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id uuid;
  v_ev jsonb;
  v_event_id text;
  v_entity_type text;
  v_payload jsonb;
  v_base_rev integer;
  v_existing_rev integer;
  v_acks jsonb := '[]'::jsonb;
  v_session_id uuid;
  v_question_id uuid;
  v_enrolment_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT m.school_id INTO v_school_id
  FROM public.memberships m
  JOIN public.schools s ON s.id = m.school_id
  WHERE m.user_id = auth.uid()
    AND m.role = 'teacher'
    AND m.status = 'approved'
    AND s.verified_status = 'verified'
  LIMIT 1;

  IF v_school_id IS NULL THEN
    RAISE EXCEPTION 'TEACHER_NOT_APPROVED';
  END IF;

  FOR v_ev IN SELECT * FROM jsonb_array_elements(COALESCE(p_events, '[]'::jsonb)) LOOP
    v_event_id := v_ev ->> 'eventId';
    v_entity_type := v_ev ->> 'entityType';
    v_payload := COALESCE(v_ev -> 'payload', '{}'::jsonb);
    v_base_rev := NULLIF(v_ev ->> 'baseRevision', '')::integer;

    IF EXISTS (SELECT 1 FROM public.sync_events WHERE event_id = v_event_id) THEN
      v_acks := v_acks || jsonb_build_array(jsonb_build_object('eventId', v_event_id, 'status', 'duplicate'));
      CONTINUE;
    END IF;

    IF v_entity_type = 'response' THEN
      v_session_id := (v_payload ->> 'sessionId')::uuid;
      v_question_id := (v_payload ->> 'questionId')::uuid;
      v_enrolment_id := (v_payload ->> 'enrolmentId')::uuid;

      IF NOT public.is_assigned_teacher_session(v_school_id, v_session_id)
         OR NOT public.is_assigned_teacher_enrolment(v_school_id, v_enrolment_id) THEN
        INSERT INTO public.sync_events (event_id, school_id, actor_user_id, device_id, entity_type, entity_id, base_revision, payload_json, status)
        VALUES (v_event_id, v_school_id, auth.uid(), p_device_id, v_entity_type, v_question_id::text, v_base_rev, v_payload, 'rejected');
        v_acks := v_acks || jsonb_build_array(jsonb_build_object('eventId', v_event_id, 'status', 'rejected', 'reason', 'CLASS_NOT_ASSIGNED'));
        CONTINUE;
      END IF;

      SELECT revision INTO v_existing_rev
      FROM public.responses
      WHERE question_id = v_question_id AND enrolment_id = v_enrolment_id;

      IF v_existing_rev IS NOT NULL AND v_base_rev IS NOT NULL AND v_base_rev < v_existing_rev THEN
        INSERT INTO public.sync_events (event_id, school_id, actor_user_id, device_id, entity_type, entity_id, base_revision, payload_json, status, conflict_json)
        VALUES (
          v_event_id, v_school_id, auth.uid(), p_device_id, v_entity_type, v_question_id::text,
          v_base_rev, v_payload, 'conflict',
          jsonb_build_object('serverRevision', v_existing_rev, 'clientBaseRevision', v_base_rev)
        );
        v_acks := v_acks || jsonb_build_array(jsonb_build_object(
          'eventId', v_event_id, 'status', 'conflict', 'serverRevision', v_existing_rev
        ));
        CONTINUE;
      END IF;

      INSERT INTO public.responses (
        event_id, school_id, session_id, question_id, enrolment_id, choice,
        evidence_type, is_missing, revision, revisions_json, recorded_by
      )
      VALUES (
        v_event_id, v_school_id, v_session_id, v_question_id, v_enrolment_id,
        NULLIF(v_payload ->> 'choice', ''),
        COALESCE(v_payload ->> 'evidenceType', 'manual'),
        COALESCE((v_payload ->> 'isMissing')::boolean, false),
        1,
        jsonb_build_array(jsonb_build_object('revision', 1, 'choice', v_payload ->> 'choice', 'at', now())),
        auth.uid()
      )
      ON CONFLICT (question_id, enrolment_id) DO UPDATE
      SET choice = EXCLUDED.choice,
          evidence_type = EXCLUDED.evidence_type,
          is_missing = EXCLUDED.is_missing,
          revision = public.responses.revision + 1,
          revisions_json = public.responses.revisions_json || jsonb_build_array(jsonb_build_object(
            'revision', public.responses.revision + 1,
            'choice', EXCLUDED.choice,
            'at', now()
          )),
          recorded_by = auth.uid(),
          updated_at = now();

      INSERT INTO public.sync_events (event_id, school_id, actor_user_id, device_id, entity_type, entity_id, base_revision, payload_json, status)
      VALUES (v_event_id, v_school_id, auth.uid(), p_device_id, v_entity_type, v_question_id::text, v_base_rev, v_payload, 'applied');

      v_acks := v_acks || jsonb_build_array(jsonb_build_object('eventId', v_event_id, 'status', 'applied'));
    ELSE
      INSERT INTO public.sync_events (event_id, school_id, actor_user_id, device_id, entity_type, base_revision, payload_json, status)
      VALUES (v_event_id, v_school_id, auth.uid(), p_device_id, COALESCE(v_entity_type, 'unknown'), v_base_rev, v_payload, 'rejected');
      v_acks := v_acks || jsonb_build_array(jsonb_build_object('eventId', v_event_id, 'status', 'rejected', 'reason', 'UNSUPPORTED_ENTITY'));
    END IF;
  END LOOP;

  RETURN jsonb_build_object('acks', v_acks, 'syncedAt', now());
END;
$$;

-- 9. Redeem Student Invitation (links authenticated student account to existing learner)
CREATE OR REPLACE FUNCTION public.rpc_redeem_student_invitation(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.student_invitations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED';
  END IF;

  SELECT * INTO v_inv
  FROM public.student_invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITATION_NOT_FOUND';
  END IF;

  IF v_inv.redeemed_at IS NOT NULL THEN
    RAISE EXCEPTION 'INVITATION_ALREADY_REDEEMED';
  END IF;

  IF v_inv.expires_at < now() THEN
    RAISE EXCEPTION 'INVITATION_EXPIRED';
  END IF;

  UPDATE public.learners
  SET student_user_id = auth.uid()
  WHERE id = v_inv.learner_id AND (student_user_id IS NULL OR student_user_id = auth.uid());

  INSERT INTO public.memberships (user_id, school_id, role, status, approved_by)
  VALUES (auth.uid(), v_inv.school_id, 'student', 'approved', v_inv.created_by)
  ON CONFLICT (user_id, school_id, role) DO UPDATE SET status = 'approved';

  UPDATE public.student_invitations
  SET redeemed_at = now(), redeemed_by = auth.uid()
  WHERE id = v_inv.id;

  INSERT INTO public.audit_events (
    school_id, actor_user_id, actor_role, action, resource_type, resource_id, metadata_json
  )
  VALUES (
    v_inv.school_id, auth.uid(), 'student', 'student_invitation.redeemed', 'learner', v_inv.learner_id::text,
    jsonb_build_object('invitationId', v_inv.id)
  );

  RETURN jsonb_build_object('learnerId', v_inv.learner_id, 'schoolId', v_inv.school_id, 'status', 'approved');
END;
$$;

-- Explicit RPC execute grants
REVOKE ALL ON FUNCTION public.rpc_submit_school_claim(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_submit_school_claim(uuid, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_resolve_passport_qr(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_resolve_passport_qr(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.rpc_approve_teacher(uuid, text, uuid[], uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_approve_teacher(uuid, text, uuid[], uuid[]) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_create_transfer_request(text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_create_transfer_request(text, text, text, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_approve_transfer(uuid, text, jsonb, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_approve_transfer(uuid, text, jsonb, integer, text) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_redeem_transfer(uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_redeem_transfer(uuid, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_reissue_credential(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_reissue_credential(uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_process_sync_batch(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_process_sync_batch(text, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.rpc_redeem_student_invitation(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_redeem_student_invitation(text) TO authenticated;

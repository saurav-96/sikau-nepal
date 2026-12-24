-- ============================================================================
-- Sikau Nepal (सिकाऔँ नेपाल) — 0002 Row Level Security (Deny-by-Default)
-- Every table enables RLS with explicit SELECT/INSERT/UPDATE/DELETE policies.
-- ============================================================================

-- Enable RLS on ALL 25 tables
ALTER TABLE public.school_directory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.confirmed_causes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.peer_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.correction_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_events ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Authorization Helper Functions (SECURITY DEFINER to avoid RLS recursion)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_school_admin(p_school_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.schools s ON s.id = m.school_id
    WHERE m.user_id = auth.uid()
      AND m.school_id = p_school_id
      AND m.role = 'school'
      AND m.status = 'approved'
      AND s.verified_status = 'verified'
      AND (m.expires_at IS NULL OR m.expires_at > now())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_teacher(p_school_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.schools s ON s.id = m.school_id
    WHERE m.user_id = auth.uid()
      AND m.school_id = p_school_id
      AND m.role = 'teacher'
      AND m.status = 'approved'
      AND s.verified_status = 'verified'
      AND (m.expires_at IS NULL OR m.expires_at > now())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_teacher_class(p_school_id uuid, p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teacher_assignments ta
    JOIN public.memberships m ON m.id = ta.membership_id AND m.school_id = ta.school_id
    JOIN public.schools s ON s.id = m.school_id
    WHERE m.user_id = auth.uid()
      AND ta.school_id = p_school_id
      AND ta.class_id = p_class_id
      AND ta.active = true
      AND m.role = 'teacher'
      AND m.status = 'approved'
      AND s.verified_status = 'verified'
      AND (m.expires_at IS NULL OR m.expires_at > now())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_teacher_session(p_school_id uuid, p_session_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.sessions ses
    WHERE ses.id = p_session_id
      AND ses.school_id = p_school_id
      AND public.is_assigned_teacher_class(ses.school_id, ses.class_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_teacher_enrolment(p_school_id uuid, p_enrolment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrolments e
    WHERE e.id = p_enrolment_id
      AND e.school_id = p_school_id
      AND e.status = 'active'
      AND public.is_assigned_teacher_class(e.school_id, e.class_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_teacher_learner(p_learner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrolments e
    WHERE e.learner_id = p_learner_id
      AND e.status = 'active'
      AND public.is_assigned_teacher_class(e.school_id, e.class_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_school_admin_for_learner(p_learner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrolments e
    WHERE e.learner_id = p_learner_id
      AND public.is_school_admin(e.school_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_student_self(p_learner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.learners l
    WHERE l.id = p_learner_id
      AND l.student_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_member_of_school(p_school_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.user_id = auth.uid()
      AND m.school_id = p_school_id
      AND m.status = 'approved'
      AND (m.expires_at IS NULL OR m.expires_at > now())
  );
$$;

-- ============================================================================
-- Policies per Table
-- ============================================================================

-- 1. school_directory: public non-PII school directory lookup (read-only)
DROP POLICY IF EXISTS school_directory_select_active ON public.school_directory;
CREATE POLICY school_directory_select_active
  ON public.school_directory FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

-- 2. schools: members read own school; verified school admin updates allowed_embed_origins only
DROP POLICY IF EXISTS schools_select_member ON public.schools;
CREATE POLICY schools_select_member
  ON public.schools FOR SELECT
  TO authenticated
  USING (public.is_member_of_school(id));

DROP POLICY IF EXISTS schools_update_admin ON public.schools;
CREATE POLICY schools_update_admin
  ON public.schools FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(id))
  WITH CHECK (public.is_school_admin(id));

-- 3. school_claims: deny all direct table reads/writes (handled via rpc_submit_school_claim & service_role)
-- (No permissive policy => deny-by-default for anon & authenticated)

-- 4. profiles: users read/update own profile; school admins read profiles of users in their school
DROP POLICY IF EXISTS profiles_select_self_or_school_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_school_admin
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.user_id = profiles.user_id
        AND public.is_school_admin(m.school_id)
    )
  );

DROP POLICY IF EXISTS profiles_insert_self ON public.profiles;
CREATE POLICY profiles_insert_self
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 5. memberships: users read own memberships; school admin reads/manages teacher & student memberships in own school ONLY
-- Users CANNOT self-insert or self-approve memberships!
DROP POLICY IF EXISTS memberships_select_self_or_admin ON public.memberships;
CREATE POLICY memberships_select_self_or_admin
  ON public.memberships FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_school_admin(school_id));

DROP POLICY IF EXISTS memberships_update_school_admin ON public.memberships;
CREATE POLICY memberships_update_school_admin
  ON public.memberships FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(school_id) AND role IN ('teacher', 'student'))
  WITH CHECK (public.is_school_admin(school_id) AND role IN ('teacher', 'student'));

-- 6. classes
DROP POLICY IF EXISTS classes_select_scoped ON public.classes;
CREATE POLICY classes_select_scoped
  ON public.classes FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_class(school_id, id)
    OR EXISTS (
      SELECT 1 FROM public.enrolments e
      WHERE e.class_id = classes.id
        AND e.school_id = classes.school_id
        AND public.is_student_self(e.learner_id)
    )
  );

DROP POLICY IF EXISTS classes_insert_admin ON public.classes;
CREATE POLICY classes_insert_admin
  ON public.classes FOR INSERT
  TO authenticated
  WITH CHECK (public.is_school_admin(school_id));

DROP POLICY IF EXISTS classes_update_admin ON public.classes;
CREATE POLICY classes_update_admin
  ON public.classes FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(school_id))
  WITH CHECK (public.is_school_admin(school_id));

-- 7. subjects
DROP POLICY IF EXISTS subjects_select_member ON public.subjects;
CREATE POLICY subjects_select_member
  ON public.subjects FOR SELECT
  TO authenticated
  USING (public.is_member_of_school(school_id));

DROP POLICY IF EXISTS subjects_insert_admin ON public.subjects;
CREATE POLICY subjects_insert_admin
  ON public.subjects FOR INSERT
  TO authenticated
  WITH CHECK (public.is_school_admin(school_id));

DROP POLICY IF EXISTS subjects_update_admin ON public.subjects;
CREATE POLICY subjects_update_admin
  ON public.subjects FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(school_id))
  WITH CHECK (public.is_school_admin(school_id));

-- 8. teacher_assignments
DROP POLICY IF EXISTS teacher_assignments_select_scoped ON public.teacher_assignments;
CREATE POLICY teacher_assignments_select_scoped
  ON public.teacher_assignments FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.id = teacher_assignments.membership_id
        AND m.user_id = auth.uid()
        AND m.status = 'approved'
    )
  );

DROP POLICY IF EXISTS teacher_assignments_insert_admin ON public.teacher_assignments;
CREATE POLICY teacher_assignments_insert_admin
  ON public.teacher_assignments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_school_admin(school_id));

DROP POLICY IF EXISTS teacher_assignments_update_admin ON public.teacher_assignments;
CREATE POLICY teacher_assignments_update_admin
  ON public.teacher_assignments FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(school_id))
  WITH CHECK (public.is_school_admin(school_id));

DROP POLICY IF EXISTS teacher_assignments_delete_admin ON public.teacher_assignments;
CREATE POLICY teacher_assignments_delete_admin
  ON public.teacher_assignments FOR DELETE
  TO authenticated
  USING (public.is_school_admin(school_id));

-- 9. learners (strictly scoped: NEVER directly browsable across schools)
DROP POLICY IF EXISTS learners_select_scoped ON public.learners;
CREATE POLICY learners_select_scoped
  ON public.learners FOR SELECT
  TO authenticated
  USING (
    public.is_student_self(id)
    OR public.is_assigned_teacher_learner(id)
    OR public.is_school_admin_for_learner(id)
  );

DROP POLICY IF EXISTS learners_insert_school_admin ON public.learners;
CREATE POLICY learners_insert_school_admin
  ON public.learners FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.memberships m
      JOIN public.schools s ON s.id = m.school_id
      WHERE m.user_id = auth.uid()
        AND m.role = 'school'
        AND m.status = 'approved'
        AND s.verified_status = 'verified'
    )
  );

DROP POLICY IF EXISTS learners_update_school_admin ON public.learners;
CREATE POLICY learners_update_school_admin
  ON public.learners FOR UPDATE
  TO authenticated
  USING (public.is_school_admin_for_learner(id))
  WITH CHECK (public.is_school_admin_for_learner(id));

-- 10. enrolments
DROP POLICY IF EXISTS enrolments_select_scoped ON public.enrolments;
CREATE POLICY enrolments_select_scoped
  ON public.enrolments FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_class(school_id, class_id)
    OR public.is_student_self(learner_id)
  );

DROP POLICY IF EXISTS enrolments_insert_admin ON public.enrolments;
CREATE POLICY enrolments_insert_admin
  ON public.enrolments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_school_admin(school_id));

DROP POLICY IF EXISTS enrolments_update_admin ON public.enrolments;
CREATE POLICY enrolments_update_admin
  ON public.enrolments FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(school_id))
  WITH CHECK (public.is_school_admin(school_id));

-- 11. student_invitations
DROP POLICY IF EXISTS student_invitations_select_admin ON public.student_invitations;
CREATE POLICY student_invitations_select_admin
  ON public.student_invitations FOR SELECT
  TO authenticated
  USING (public.is_school_admin(school_id));

DROP POLICY IF EXISTS student_invitations_insert_admin ON public.student_invitations;
CREATE POLICY student_invitations_insert_admin
  ON public.student_invitations FOR INSERT
  TO authenticated
  WITH CHECK (public.is_school_admin(school_id));

-- 12. id_credentials
DROP POLICY IF EXISTS id_credentials_select_scoped ON public.id_credentials;
CREATE POLICY id_credentials_select_scoped
  ON public.id_credentials FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_student_self(learner_id)
  );

DROP POLICY IF EXISTS id_credentials_insert_admin ON public.id_credentials;
CREATE POLICY id_credentials_insert_admin
  ON public.id_credentials FOR INSERT
  TO authenticated
  WITH CHECK (public.is_school_admin(school_id));

DROP POLICY IF EXISTS id_credentials_update_admin ON public.id_credentials;
CREATE POLICY id_credentials_update_admin
  ON public.id_credentials FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(school_id))
  WITH CHECK (public.is_school_admin(school_id));

-- 13. skills (read-only curriculum definitions for authenticated users)
DROP POLICY IF EXISTS skills_select_authenticated ON public.skills;
CREATE POLICY skills_select_authenticated
  ON public.skills FOR SELECT
  TO authenticated
  USING (true);

-- 14. sessions
DROP POLICY IF EXISTS sessions_select_scoped ON public.sessions;
CREATE POLICY sessions_select_scoped
  ON public.sessions FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_class(school_id, class_id)
  );

DROP POLICY IF EXISTS sessions_insert_assigned_teacher ON public.sessions;
CREATE POLICY sessions_insert_assigned_teacher
  ON public.sessions FOR INSERT
  TO authenticated
  WITH CHECK (
    teacher_user_id = auth.uid()
    AND public.is_assigned_teacher_class(school_id, class_id)
  );

DROP POLICY IF EXISTS sessions_update_assigned_teacher ON public.sessions;
CREATE POLICY sessions_update_assigned_teacher
  ON public.sessions FOR UPDATE
  TO authenticated
  USING (public.is_assigned_teacher_class(school_id, class_id))
  WITH CHECK (public.is_assigned_teacher_class(school_id, class_id));

-- 15. questions
DROP POLICY IF EXISTS questions_select_scoped ON public.questions;
CREATE POLICY questions_select_scoped
  ON public.questions FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_session(school_id, session_id)
  );

DROP POLICY IF EXISTS questions_insert_assigned_teacher ON public.questions;
CREATE POLICY questions_insert_assigned_teacher
  ON public.questions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_assigned_teacher_session(school_id, session_id));

DROP POLICY IF EXISTS questions_update_assigned_teacher ON public.questions;
CREATE POLICY questions_update_assigned_teacher
  ON public.questions FOR UPDATE
  TO authenticated
  USING (public.is_assigned_teacher_session(school_id, session_id))
  WITH CHECK (public.is_assigned_teacher_session(school_id, session_id));

-- 16. card_mappings
DROP POLICY IF EXISTS card_mappings_select_scoped ON public.card_mappings;
CREATE POLICY card_mappings_select_scoped
  ON public.card_mappings FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_session(school_id, session_id)
  );

DROP POLICY IF EXISTS card_mappings_insert_assigned_teacher ON public.card_mappings;
CREATE POLICY card_mappings_insert_assigned_teacher
  ON public.card_mappings FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, enrolment_id)
  );

DROP POLICY IF EXISTS card_mappings_update_assigned_teacher ON public.card_mappings;
CREATE POLICY card_mappings_update_assigned_teacher
  ON public.card_mappings FOR UPDATE
  TO authenticated
  USING (public.is_assigned_teacher_session(school_id, session_id))
  WITH CHECK (
    public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, enrolment_id)
  );

-- 17. responses (NEVER readable by students/peers!)
DROP POLICY IF EXISTS responses_select_scoped ON public.responses;
CREATE POLICY responses_select_scoped
  ON public.responses FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_session(school_id, session_id)
  );

DROP POLICY IF EXISTS responses_insert_assigned_teacher ON public.responses;
CREATE POLICY responses_insert_assigned_teacher
  ON public.responses FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, enrolment_id)
  );

DROP POLICY IF EXISTS responses_update_assigned_teacher ON public.responses;
CREATE POLICY responses_update_assigned_teacher
  ON public.responses FOR UPDATE
  TO authenticated
  USING (public.is_assigned_teacher_session(school_id, session_id))
  WITH CHECK (
    public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, enrolment_id)
  );

-- 18. confirmed_causes
DROP POLICY IF EXISTS confirmed_causes_select_scoped ON public.confirmed_causes;
CREATE POLICY confirmed_causes_select_scoped
  ON public.confirmed_causes FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_session(school_id, session_id)
  );

DROP POLICY IF EXISTS confirmed_causes_insert_assigned_teacher ON public.confirmed_causes;
CREATE POLICY confirmed_causes_insert_assigned_teacher
  ON public.confirmed_causes FOR INSERT
  TO authenticated
  WITH CHECK (
    confirmed_by = auth.uid()
    AND public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, enrolment_id)
  );

DROP POLICY IF EXISTS confirmed_causes_update_assigned_teacher ON public.confirmed_causes;
CREATE POLICY confirmed_causes_update_assigned_teacher
  ON public.confirmed_causes FOR UPDATE
  TO authenticated
  USING (public.is_assigned_teacher_session(school_id, session_id))
  WITH CHECK (
    confirmed_by = auth.uid()
    AND public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, enrolment_id)
  );

-- 19. peer_activities (NEVER readable by students/peers!)
DROP POLICY IF EXISTS peer_activities_select_scoped ON public.peer_activities;
CREATE POLICY peer_activities_select_scoped
  ON public.peer_activities FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_session(school_id, session_id)
  );

DROP POLICY IF EXISTS peer_activities_insert_assigned_teacher ON public.peer_activities;
CREATE POLICY peer_activities_insert_assigned_teacher
  ON public.peer_activities FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, learner_enrolment_id)
    AND (tutor_enrolment_id IS NULL OR public.is_assigned_teacher_enrolment(school_id, tutor_enrolment_id))
  );

DROP POLICY IF EXISTS peer_activities_update_assigned_teacher ON public.peer_activities;
CREATE POLICY peer_activities_update_assigned_teacher
  ON public.peer_activities FOR UPDATE
  TO authenticated
  USING (public.is_assigned_teacher_session(school_id, session_id))
  WITH CHECK (
    public.is_assigned_teacher_session(school_id, session_id)
    AND public.is_assigned_teacher_enrolment(school_id, learner_enrolment_id)
    AND (tutor_enrolment_id IS NULL OR public.is_assigned_teacher_enrolment(school_id, tutor_enrolment_id))
  );

-- 20. skill_reviews
DROP POLICY IF EXISTS skill_reviews_select_scoped ON public.skill_reviews;
CREATE POLICY skill_reviews_select_scoped
  ON public.skill_reviews FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_enrolment(school_id, enrolment_id)
    OR public.is_student_self(learner_id)
  );

DROP POLICY IF EXISTS skill_reviews_insert_assigned_teacher ON public.skill_reviews;
CREATE POLICY skill_reviews_insert_assigned_teacher
  ON public.skill_reviews FOR INSERT
  TO authenticated
  WITH CHECK (
    verified_by = auth.uid()
    AND (
      public.is_assigned_teacher_enrolment(school_id, enrolment_id)
      OR public.is_school_admin(school_id)
    )
  );

DROP POLICY IF EXISTS skill_reviews_update_assigned_teacher ON public.skill_reviews;
CREATE POLICY skill_reviews_update_assigned_teacher
  ON public.skill_reviews FOR UPDATE
  TO authenticated
  USING (
    public.is_assigned_teacher_enrolment(school_id, enrolment_id)
    OR public.is_school_admin(school_id)
  )
  WITH CHECK (
    verified_by = auth.uid()
    AND (
      public.is_assigned_teacher_enrolment(school_id, enrolment_id)
      OR public.is_school_admin(school_id)
    )
  );

-- 21. term_results (teachers CANNOT insert/update/delete official term marks!)
DROP POLICY IF EXISTS term_results_select_scoped ON public.term_results;
CREATE POLICY term_results_select_scoped
  ON public.term_results FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_enrolment(school_id, enrolment_id)
    OR (public.is_student_self(learner_id) AND verification_status = 'verified')
  );

DROP POLICY IF EXISTS term_results_insert_admin ON public.term_results;
CREATE POLICY term_results_insert_admin
  ON public.term_results FOR INSERT
  TO authenticated
  WITH CHECK (public.is_school_admin(school_id));

DROP POLICY IF EXISTS term_results_update_admin ON public.term_results;
CREATE POLICY term_results_update_admin
  ON public.term_results FOR UPDATE
  TO authenticated
  USING (public.is_school_admin(school_id))
  WITH CHECK (public.is_school_admin(school_id));

-- 22. correction_requests
DROP POLICY IF EXISTS correction_requests_select_scoped ON public.correction_requests;
CREATE POLICY correction_requests_select_scoped
  ON public.correction_requests FOR SELECT
  TO authenticated
  USING (
    public.is_student_self(learner_id)
    OR public.is_school_admin(school_id)
    OR public.is_assigned_teacher_learner(learner_id)
  );

DROP POLICY IF EXISTS correction_requests_insert_student ON public.correction_requests;
CREATE POLICY correction_requests_insert_student
  ON public.correction_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    requested_by = auth.uid()
    AND public.is_student_self(learner_id)
    AND status = 'open'
    AND EXISTS (
      SELECT 1 FROM public.enrolments e
      WHERE e.learner_id = correction_requests.learner_id
        AND e.school_id = correction_requests.school_id
    )
  );

DROP POLICY IF EXISTS correction_requests_update_staff ON public.correction_requests;
CREATE POLICY correction_requests_update_staff
  ON public.correction_requests FOR UPDATE
  TO authenticated
  USING (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_learner(learner_id)
  )
  WITH CHECK (
    public.is_school_admin(school_id)
    OR public.is_assigned_teacher_learner(learner_id)
  );

-- 23. transfer_requests (destination can only read own requests; creation/approval/redemption via RPCs)
DROP POLICY IF EXISTS transfer_requests_select_schools ON public.transfer_requests;
CREATE POLICY transfer_requests_select_schools
  ON public.transfer_requests FOR SELECT
  TO authenticated
  USING (
    public.is_school_admin(source_school_id)
    OR public.is_school_admin(destination_school_id)
  );

-- 24. audit_events (append-only; school admin reads own school audit trail)
DROP POLICY IF EXISTS audit_events_select_admin ON public.audit_events;
CREATE POLICY audit_events_select_admin
  ON public.audit_events FOR SELECT
  TO authenticated
  USING (school_id IS NOT NULL AND public.is_school_admin(school_id));

DROP POLICY IF EXISTS audit_events_insert_member ON public.audit_events;
CREATE POLICY audit_events_insert_member
  ON public.audit_events FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_user_id = auth.uid()
    AND (school_id IS NULL OR public.is_member_of_school(school_id))
  );

-- 25. sync_events
DROP POLICY IF EXISTS sync_events_select_scoped ON public.sync_events;
CREATE POLICY sync_events_select_scoped
  ON public.sync_events FOR SELECT
  TO authenticated
  USING (
    actor_user_id = auth.uid()
    OR public.is_school_admin(school_id)
  );

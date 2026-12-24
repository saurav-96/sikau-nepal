-- ============================================================================
-- Sikau Nepal (सिकाऔँ नेपाल) — 0001 Initial Database Schema
-- Strict multi-tenant schema with composite tenant foreign keys & triggers
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. School Directory (supports campus disambiguation when multiple campuses share one PAN)
CREATE TABLE IF NOT EXISTS public.school_directory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iemis_code text NOT NULL UNIQUE,
  pan text NOT NULL,
  name text NOT NULL,
  campus_name text NOT NULL DEFAULT 'Main Campus',
  ward text NOT NULL,
  municipality text NOT NULL,
  district text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'merged')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_directory_pan ON public.school_directory (pan);
CREATE INDEX IF NOT EXISTS idx_school_directory_name ON public.school_directory (lower(name));

-- 2. Verified Schools (tenant root)
CREATE TABLE IF NOT EXISTS public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  directory_id uuid REFERENCES public.school_directory(id),
  iemis_code text NOT NULL UNIQUE,
  pan text NOT NULL,
  name text NOT NULL,
  campus_name text NOT NULL DEFAULT 'Main Campus',
  ward text NOT NULL,
  municipality text NOT NULL,
  verified_status text NOT NULL DEFAULT 'pending' CHECK (verified_status IN ('pending', 'verified', 'suspended')),
  allowed_embed_origins text[] NOT NULL DEFAULT ARRAY[]::text[],
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. School Claims (operator-approved onboarding; never self-activates)
CREATE TABLE IF NOT EXISTS public.school_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  directory_id uuid NOT NULL REFERENCES public.school_directory(id),
  school_id uuid REFERENCES public.schools(id),
  submitted_code text NOT NULL,
  representative_name text NOT NULL,
  representative_role text NOT NULL,
  verified_contact text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  invitation_token_hash text UNIQUE,
  invitation_expires_at timestamptz,
  approved_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_claims_status ON public.school_claims (status, created_at DESC);

-- 4. Profiles (NO self-editable role column!)
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  preferred_lang text NOT NULL DEFAULT 'en' CHECK (preferred_lang IN ('en', 'ne')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Memberships (school-scoped roles and approval lifecycle)
CREATE TABLE IF NOT EXISTS public.memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('school', 'teacher', 'student')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  requested_subjects text[] NOT NULL DEFAULT ARRAY[]::text[],
  requested_classes text[] NOT NULL DEFAULT ARRAY[]::text[],
  approved_by uuid REFERENCES auth.users(id),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id),
  UNIQUE (user_id, school_id, role)
);

CREATE INDEX IF NOT EXISTS idx_memberships_user ON public.memberships (user_id, status);
CREATE INDEX IF NOT EXISTS idx_memberships_school_role ON public.memberships (school_id, role, status);

-- 6. Classes
CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  grade text NOT NULL,
  section text NOT NULL DEFAULT 'A',
  academic_year text NOT NULL DEFAULT '2082',
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id)
);

CREATE INDEX IF NOT EXISTS idx_classes_school ON public.classes (school_id) WHERE archived_at IS NULL;

-- 7. Subjects
CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  code text NOT NULL,
  name_en text NOT NULL,
  name_ne text NOT NULL,
  UNIQUE (school_id, code),
  UNIQUE (id, school_id)
);

-- 8. Teacher Assignments (composite FKs mathematically prevent cross-school joins!)
CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL,
  class_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (membership_id, school_id) REFERENCES public.memberships(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (class_id, school_id) REFERENCES public.classes(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (subject_id, school_id) REFERENCES public.subjects(id, school_id) ON DELETE CASCADE,
  UNIQUE (school_id, membership_id, class_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_teacher_assignments_active
  ON public.teacher_assignments (school_id, membership_id, class_id)
  WHERE active = true;

-- 9. Learners (private persistent learner identity; never directly browsable across schools)
CREATE TABLE IF NOT EXISTS public.learners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_ref text NOT NULL UNIQUE,
  full_name text NOT NULL,
  birth_year integer CHECK (birth_year IS NULL OR (birth_year BETWEEN 1990 AND 2035)),
  iemis_student_id text,
  student_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learners_student_user ON public.learners (student_user_id) WHERE student_user_id IS NOT NULL;

-- 10. Enrolments (links persistent learner to a school and class)
CREATE TABLE IF NOT EXISTS public.enrolments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE RESTRICT,
  academic_year text NOT NULL DEFAULT '2082',
  local_alias text NOT NULL,
  roll_number text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'transferred', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (class_id, school_id) REFERENCES public.classes(id, school_id) ON DELETE RESTRICT,
  UNIQUE (id, school_id),
  UNIQUE (id, school_id, learner_id)
);

CREATE INDEX IF NOT EXISTS idx_enrolments_school_class ON public.enrolments (school_id, class_id, status);
CREATE INDEX IF NOT EXISTS idx_enrolments_learner ON public.enrolments (learner_id, status);

-- 11. Student Invitations (single-use expiring activation codes)
CREATE TABLE IF NOT EXISTS public.student_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  enrolment_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  redeemed_at timestamptz,
  redeemed_by uuid REFERENCES auth.users(id),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (enrolment_id, school_id, learner_id) REFERENCES public.enrolments(id, school_id, learner_id) ON DELETE CASCADE
);

-- 12. ID Credentials (opaque QR tokens hashed with SHA-256; revocable & reissuable without changing learner_ref)
CREATE TABLE IF NOT EXISTS public.id_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  token_preview text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  reissued_from_id uuid REFERENCES public.id_credentials(id)
);

CREATE INDEX IF NOT EXISTS idx_id_credentials_learner ON public.id_credentials (learner_id, status);

-- 13. Skills (curriculum skill definitions with multilingual worked activities)
CREATE TABLE IF NOT EXISTS public.skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  subject_code text NOT NULL,
  grade text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  title_en text NOT NULL,
  title_ne text NOT NULL,
  prerequisite_skill_id uuid REFERENCES public.skills(id),
  worked_activity_en text NOT NULL DEFAULT '',
  worked_activity_ne text NOT NULL DEFAULT ''
);

-- 14. Sessions (live, demo fixture, or summary-only paper tally)
CREATE TABLE IF NOT EXISTS public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  teacher_user_id uuid NOT NULL REFERENCES auth.users(id),
  title text NOT NULL,
  skill_id uuid REFERENCES public.skills(id),
  mode text NOT NULL DEFAULT 'live' CHECK (mode IN ('live', 'fixture', 'paper_tally')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (class_id, school_id) REFERENCES public.classes(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (subject_id, school_id) REFERENCES public.subjects(id, school_id) ON DELETE RESTRICT,
  UNIQUE (id, school_id)
);

CREATE INDEX IF NOT EXISTS idx_sessions_school_class ON public.sessions (school_id, class_id, created_at DESC);

-- 15. Questions (knowledge checks, confidence polls kept separate, followups, retests)
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  skill_id uuid REFERENCES public.skills(id),
  question_type text NOT NULL CHECK (question_type IN ('knowledge_check', 'confidence_poll', 'followup', 'retest')),
  prompt_en text NOT NULL,
  prompt_ne text NOT NULL DEFAULT '',
  options_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  answer_key text CHECK (answer_key IS NULL OR answer_key IN ('A', 'B', 'C', 'D')),
  order_index integer NOT NULL DEFAULT 1,
  paper_tally_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (session_id, school_id) REFERENCES public.sessions(id, school_id) ON DELETE CASCADE,
  UNIQUE (id, school_id)
);

CREATE INDEX IF NOT EXISTS idx_questions_session ON public.questions (session_id, order_index);

-- 16. Card Mappings (ArUco marker IDs 0..39 mapped to enrolments per session)
CREATE TABLE IF NOT EXISTS public.card_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  marker_id integer NOT NULL CHECK (marker_id BETWEEN 0 AND 39),
  enrolment_id uuid NOT NULL,
  local_alias text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  FOREIGN KEY (session_id, school_id) REFERENCES public.sessions(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (enrolment_id, school_id) REFERENCES public.enrolments(id, school_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_card_mappings_active_marker
  ON public.card_mappings (session_id, marker_id)
  WHERE active = true;

-- 17. Responses (idempotent by event_id, deduplicated per question & enrolment, full revision history)
CREATE TABLE IF NOT EXISTS public.responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL UNIQUE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  question_id uuid NOT NULL,
  enrolment_id uuid NOT NULL,
  choice text CHECK (choice IS NULL OR choice IN ('A', 'B', 'C', 'D')),
  evidence_type text NOT NULL DEFAULT 'manual' CHECK (evidence_type IN ('scan', 'manual', 'private', 'simulation')),
  confidence_flag text NOT NULL DEFAULT 'confirmed',
  is_missing boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  revisions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  recorded_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (session_id, school_id) REFERENCES public.sessions(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (question_id, school_id) REFERENCES public.questions(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (enrolment_id, school_id) REFERENCES public.enrolments(id, school_id) ON DELETE CASCADE,
  UNIQUE (question_id, enrolment_id)
);

CREATE INDEX IF NOT EXISTS idx_responses_session_question ON public.responses (session_id, question_id);

-- 18. Confirmed Causes (teacher-confirmed primary error causes for Pareto analysis)
CREATE TABLE IF NOT EXISTS public.confirmed_causes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  question_id uuid NOT NULL,
  enrolment_id uuid NOT NULL,
  cause_code text NOT NULL,
  cause_label_en text NOT NULL,
  cause_label_ne text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  confirmed_by uuid NOT NULL REFERENCES auth.users(id),
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (session_id, school_id) REFERENCES public.sessions(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (question_id, school_id) REFERENCES public.questions(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (enrolment_id, school_id) REFERENCES public.enrolments(id, school_id) ON DELETE CASCADE,
  UNIQUE (question_id, enrolment_id)
);

-- 19. Peer Activities (Sikau Sathi — explainable, teacher-editable, non-permanent pairings & fallback groups)
CREATE TABLE IF NOT EXISTS public.peer_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  skill_id uuid NOT NULL REFERENCES public.skills(id),
  activity_type text NOT NULL DEFAULT 'pair' CHECK (activity_type IN ('pair', 'trio', 'teacher_group')),
  tutor_enrolment_id uuid,
  learner_enrolment_id uuid NOT NULL,
  explanation_reason text NOT NULL,
  status text NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested', 'started', 'completed', 'opted_out')),
  teacher_edited boolean NOT NULL DEFAULT false,
  retest_before_choice text CHECK (retest_before_choice IS NULL OR retest_before_choice IN ('A', 'B', 'C', 'D')),
  retest_after_choice text CHECK (retest_after_choice IS NULL OR retest_after_choice IN ('A', 'B', 'C', 'D')),
  retest_passed boolean,
  next_review_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  FOREIGN KEY (session_id, school_id) REFERENCES public.sessions(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (learner_enrolment_id, school_id) REFERENCES public.enrolments(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (tutor_enrolment_id, school_id) REFERENCES public.enrolments(id, school_id) ON DELETE SET NULL,
  CHECK (tutor_enrolment_id IS NULL OR tutor_enrolment_id <> learner_enrolment_id)
);

CREATE INDEX IF NOT EXISTS idx_peer_activities_session ON public.peer_activities (session_id, skill_id);

-- 20. Skill Reviews (teacher-approved dated passport entries with revision history; never auto-changes term marks)
CREATE TABLE IF NOT EXISTS public.skill_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  enrolment_id uuid NOT NULL,
  skill_id uuid NOT NULL REFERENCES public.skills(id),
  session_id uuid,
  status text NOT NULL DEFAULT 'not_checked' CHECK (status IN ('not_checked', 'practising', 'demonstrated')),
  strength_en text NOT NULL DEFAULT '',
  strength_ne text NOT NULL DEFAULT '',
  evidence_en text NOT NULL DEFAULT '',
  evidence_ne text NOT NULL DEFAULT '',
  next_step_en text NOT NULL DEFAULT '',
  next_step_ne text NOT NULL DEFAULT '',
  next_check_date date,
  verified_by uuid NOT NULL REFERENCES auth.users(id),
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  revisions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (enrolment_id, school_id, learner_id) REFERENCES public.enrolments(id, school_id, learner_id) ON DELETE CASCADE,
  FOREIGN KEY (session_id, school_id) REFERENCES public.sessions(id, school_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_skill_reviews_learner ON public.skill_reviews (learner_id, updated_at DESC);

-- 21. Term Results (school-managed official term marks; tagged by source_type)
CREATE TABLE IF NOT EXISTS public.term_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  enrolment_id uuid NOT NULL,
  academic_year text NOT NULL,
  term_name text NOT NULL,
  subject_name text NOT NULL,
  marks_obtained numeric(6, 2) NOT NULL CHECK (marks_obtained >= 0),
  max_marks numeric(6, 2) NOT NULL CHECK (max_marks > 0 AND marks_obtained <= max_marks),
  source_type text NOT NULL DEFAULT 'school_term' CHECK (source_type IN ('school_term', 'classroom_practice', 'neb_future')),
  exam_symbol_no text,
  verification_status text NOT NULL DEFAULT 'draft' CHECK (verification_status IN ('draft', 'verified')),
  verified_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (enrolment_id, school_id, learner_id) REFERENCES public.enrolments(id, school_id, learner_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_term_results_learner ON public.term_results (learner_id, academic_year);

-- 22. Correction Requests (student-submitted review requests; school/teacher resolved)
CREATE TABLE IF NOT EXISTS public.correction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES auth.users(id),
  target_type text NOT NULL CHECK (target_type IN ('skill_review', 'term_result', 'profile', 'enrolment', 'other')),
  target_id text,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'rejected')),
  resolution_note text,
  resolved_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_correction_requests_school ON public.correction_requests (school_id, status);

-- 23. Transfer Requests (scoped, revocable, expiring, recipient-bound, one-time redemption)
CREATE TABLE IF NOT EXISTS public.transfer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  destination_school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE RESTRICT,
  credential_id uuid NOT NULL REFERENCES public.id_credentials(id) ON DELETE RESTRICT,
  requested_by uuid NOT NULL REFERENCES auth.users(id),
  purpose text NOT NULL,
  authority_note text NOT NULL,
  selected_fields jsonb NOT NULL DEFAULT '["learner_ref","full_name","skill_reviews","term_results"]'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'revoked', 'expired', 'redeemed')),
  grant_token_hash text UNIQUE,
  grant_expires_at timestamptz,
  snapshot_json jsonb,
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  redeemed_by uuid REFERENCES auth.users(id),
  redeemed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_school_id <> destination_school_id)
);

CREATE INDEX IF NOT EXISTS idx_transfer_requests_schools
  ON public.transfer_requests (source_school_id, destination_school_id, status);

-- 24. Audit Events (append-only activity log)
CREATE TABLE IF NOT EXISTS public.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_school_time ON public.audit_events (school_id, created_at DESC);

-- 25. Sync Events (offline batch idempotency & conflict tracking)
CREATE TABLE IF NOT EXISTS public.sync_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL UNIQUE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES auth.users(id),
  device_id text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  base_revision integer,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL CHECK (status IN ('applied', 'duplicate', 'conflict', 'rejected')),
  conflict_json jsonb,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_events_school_time ON public.sync_events (school_id, processed_at DESC);

-- ============================================================================
-- Integrity & Updated-At Triggers
-- ============================================================================

CREATE OR REPLACE FUNCTION public.tg_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.tg_enforce_teacher_assignment_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role
  FROM public.memberships
  WHERE id = NEW.membership_id AND school_id = NEW.school_id;

  IF v_role IS NULL OR v_role <> 'teacher' THEN
    RAISE EXCEPTION 'teacher_assignments requires a teacher membership in the same school';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_memberships_updated_at ON public.memberships;
CREATE TRIGGER trg_memberships_updated_at
  BEFORE UPDATE ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.tg_touch_updated_at();

DROP TRIGGER IF EXISTS trg_responses_updated_at ON public.responses;
CREATE TRIGGER trg_responses_updated_at
  BEFORE UPDATE ON public.responses
  FOR EACH ROW EXECUTE FUNCTION public.tg_touch_updated_at();

DROP TRIGGER IF EXISTS trg_skill_reviews_updated_at ON public.skill_reviews;
CREATE TRIGGER trg_skill_reviews_updated_at
  BEFORE UPDATE ON public.skill_reviews
  FOR EACH ROW EXECUTE FUNCTION public.tg_touch_updated_at();

DROP TRIGGER IF EXISTS trg_correction_requests_updated_at ON public.correction_requests;
CREATE TRIGGER trg_correction_requests_updated_at
  BEFORE UPDATE ON public.correction_requests
  FOR EACH ROW EXECUTE FUNCTION public.tg_touch_updated_at();

DROP TRIGGER IF EXISTS trg_teacher_assignments_role ON public.teacher_assignments;
CREATE TRIGGER trg_teacher_assignments_role
  BEFORE INSERT OR UPDATE ON public.teacher_assignments
  FOR EACH ROW EXECUTE FUNCTION public.tg_enforce_teacher_assignment_role();

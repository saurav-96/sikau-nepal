-- 0004_understanding_check_sessions.sql
-- Additive schema support for ClassPulse Understanding Checks vs Quiz sessions,
-- versioned response legends, linked follow-up rounds, and teacher actions.

ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS session_type TEXT NOT NULL DEFAULT 'quiz'
    CHECK (session_type IN ('understanding_check', 'quiz')),
  ADD COLUMN IF NOT EXISTS response_legend_json JSONB,
  ADD COLUMN IF NOT EXISTS parent_session_id UUID REFERENCES public.sessions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS round_number INTEGER NOT NULL DEFAULT 1 CHECK (round_number >= 1),
  ADD COLUMN IF NOT EXISTS teacher_action_json JSONB,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

ALTER TABLE public.questions
  DROP CONSTRAINT IF EXISTS questions_question_type_check;

ALTER TABLE public.questions
  ADD CONSTRAINT questions_question_type_check
    CHECK (question_type IN ('understanding_check', 'knowledge_check', 'confidence_poll', 'followup', 'retest'));

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS response_legend_json JSONB;

CREATE INDEX IF NOT EXISTS idx_sessions_type_class
  ON public.sessions (class_id, session_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_parent
  ON public.sessions (parent_session_id)
  WHERE parent_session_id IS NOT NULL;

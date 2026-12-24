-- ============================================================================
-- Sikau Nepal (सिकाऔँ नेपाल) — Fictional Demo Seed SQL
-- Clearly fictional schools, classes, skills, and Asha Tamang's fractions data.
-- Idempotent (ON CONFLICT DO NOTHING). Safe to run on a fresh Supabase project.
-- ============================================================================

-- 1. Fictional School Directory (includes 2 Everest campuses sharing PAN 605551100)
INSERT INTO public.school_directory (id, iemis_code, pan, name, campus_name, ward, municipality, district, status)
VALUES
  ('10000000-0000-4000-8000-000000000001', '27010001', '601234501', 'Janata Secondary School (Demo)', 'Main Campus', '4', 'Lalitpur', 'Lalitpur', 'active'),
  ('10000000-0000-4000-8000-000000000002', '35020002', '609876502', 'Himalaya Model School (Demo)', 'Main Campus', '2', 'Pokhara', 'Kaski', 'active'),
  ('10000000-0000-4000-8000-000000000003', '14030010', '605551100', 'Everest Public School', 'Main Campus', '3', 'Kathmandu', 'Kathmandu', 'active'),
  ('10000000-0000-4000-8000-000000000004', '14030011', '605551100', 'Everest Public School', 'East Campus', '7', 'Kathmandu', 'Kathmandu', 'active')
ON CONFLICT (iemis_code) DO NOTHING;

-- 2. Verified Fictional Schools
INSERT INTO public.schools (id, directory_id, iemis_code, pan, name, campus_name, ward, municipality, verified_status, allowed_embed_origins)
VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '27010001', '601234501', 'Janata Secondary School (Demo)', 'Main Campus', '4', 'Lalitpur', 'verified', ARRAY['http://localhost:3000']),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', '35020002', '609876502', 'Himalaya Model School (Demo)', 'Main Campus', '2', 'Pokhara', 'verified', ARRAY['http://localhost:3000'])
ON CONFLICT (iemis_code) DO NOTHING;

-- 3. Curriculum Skills
INSERT INTO public.skills (id, code, subject_code, grade, version, title_en, title_ne, prerequisite_skill_id, worked_activity_en, worked_activity_ne)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    'MATH-G6-FRAC-EQUIV', 'MATH', '6', 1,
    'Equivalent fractions with visual strips',
    'चित्र र कागज पट्टीबाट समतुल्य भिन्न',
    NULL,
    'Fold two equal paper strips into halves and quarters to see why 1/2 = 2/4.',
    'दुई बराबर कागज पट्टीलाई आधा र चौथाइमा पट्याएर १/२ = २/४ कसरी हुन्छ हेर्नुहोस्।'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'MATH-G6-FRAC-UNLIKE', 'MATH', '6', 1,
    'Adding fractions with unlike denominators',
    'असमान हर भएका भिन्नहरूको जोड',
    '30000000-0000-4000-8000-000000000001',
    'Fold Strip 1 into 2 equal parts (shade 1/2). Fold Strip 2 into 4 equal parts (shade 1/4). Refold Strip 1 into 4 equal parts to see 1/2 = 2/4, then count shaded quarters: 2/4 + 1/4 = 3/4. Next try 1/2 + 1/6 by folding halves into sixths (3/6 + 1/6 = 4/6).',
    'पट्टी १ लाई २ बराबर भागमा पट्याउनुहोस् (१/२ रंगाउनुहोस्)। पट्टी २ लाई ४ बराबर भागमा पट्याउनुहोस् (१/४ रंगाउनुहोस्)। अब पट्टी १ लाई फेरि ४ बराबर भागमा पट्याउँदा १/२ = २/४ देखिन्छ। जम्मा रंगाएका चौथाइ गन्नुहोस्: २/४ + १/४ = ३/४। त्यसपछि १/२ + १/६ = ३/६ + १/६ = ४/६ अभ्यास गर्नुहोस्।'
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'SCI-G7-MATTER', 'SCI', '7', 1,
    'States of matter and phase change',
    'पदार्थका अवस्था र रूपान्तरण',
    NULL,
    'Compare solid, liquid, and gas particle spacing using water, ice, and steam.',
    'बरफ, पानी र बाफको उदाहरणबाट ठोस, तरल र ग्यासको कण दूरी तुलना गर्नुहोस्।'
  )
ON CONFLICT (code) DO NOTHING;

-- 4. Classes
INSERT INTO public.classes (id, school_id, name, grade, section, academic_year)
VALUES
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Grade 6 - Section A', '6', 'A', '2082'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Grade 7 - Section B', '7', 'B', '2082'),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'Grade 6 - Section A', '6', 'A', '2082')
ON CONFLICT (id) DO NOTHING;

-- 5. Subjects
INSERT INTO public.subjects (id, school_id, code, name_en, name_ne)
VALUES
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'MATH', 'Mathematics', 'गणित'),
  ('50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'SCI', 'Science', 'विज्ञान'),
  ('50000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'MATH', 'Mathematics', 'गणित')
ON CONFLICT (school_id, code) DO NOTHING;

-- 6. Fictional Learners (School A Grade 6-A: 24 pupils incl. Bikash S01 & Asha S07)
INSERT INTO public.learners (id, learner_ref, full_name, birth_year)
VALUES
  ('60000000-0000-4000-8000-000000000001', 'SKN-LRN-0001', 'Bikash Gurung', 2014),
  ('60000000-0000-4000-8000-000000000002', 'SKN-LRN-0002', 'Prakash Shrestha', 2014),
  ('60000000-0000-4000-8000-000000000003', 'SKN-LRN-0003', 'Sunita Maharjan', 2014),
  ('60000000-0000-4000-8000-000000000004', 'SKN-LRN-0004', 'Dipesh Thapa', 2014),
  ('60000000-0000-4000-8000-000000000005', 'SKN-LRN-0005', 'Srijana Karki', 2014),
  ('60000000-0000-4000-8000-000000000006', 'SKN-LRN-0006', 'Rohan Adhikari', 2014),
  ('60000000-0000-4000-8000-000000000007', 'SKN-LRN-0007', 'Asha Tamang', 2014),
  ('60000000-0000-4000-8000-000000000008', 'SKN-LRN-0008', 'Manish Basnet', 2014),
  ('60000000-0000-4000-8000-000000000009', 'SKN-LRN-0009', 'Kabita Poudel', 2014),
  ('60000000-0000-4000-8000-000000000010', 'SKN-LRN-0010', 'Suman Lama', 2014),
  ('60000000-0000-4000-8000-000000000011', 'SKN-LRN-0011', 'Anita Bhandari', 2014),
  ('60000000-0000-4000-8000-000000000012', 'SKN-LRN-0012', 'Ramesh Khadka', 2014),
  ('60000000-0000-4000-8000-000000000013', 'SKN-LRN-0013', 'Sabina Magar', 2014),
  ('60000000-0000-4000-8000-000000000014', 'SKN-LRN-0014', 'Kiran Limbu', 2014),
  ('60000000-0000-4000-8000-000000000015', 'SKN-LRN-0015', 'Pooja Chaudhary', 2014),
  ('60000000-0000-4000-8000-000000000016', 'SKN-LRN-0016', 'Santosh Yadav', 2014),
  ('60000000-0000-4000-8000-000000000017', 'SKN-LRN-0017', 'Mina Bista', 2014),
  ('60000000-0000-4000-8000-000000000018', 'SKN-LRN-0018', 'Bibek Dahal', 2014),
  ('60000000-0000-4000-8000-000000000019', 'SKN-LRN-0019', 'Nisha Subedi', 2014),
  ('60000000-0000-4000-8000-000000000020', 'SKN-LRN-0020', 'Arjun Rimal', 2014),
  ('60000000-0000-4000-8000-000000000021', 'SKN-LRN-0021', 'Laxmi Pariyar', 2014),
  ('60000000-0000-4000-8000-000000000022', 'SKN-LRN-0022', 'Sagar Koirala', 2014),
  ('60000000-0000-4000-8000-000000000023', 'SKN-LRN-0023', 'Kopila Magar', 2014),
  ('60000000-0000-4000-8000-000000000024', 'SKN-LRN-0024', 'Nabin Rai', 2014),
  -- School A Grade 7-B (unassigned to Sita)
  ('60000000-0000-4000-8000-000000000025', 'SKN-LRN-0025', 'Ritu Regmi', 2013),
  ('60000000-0000-4000-8000-000000000026', 'SKN-LRN-0026', 'Sujan Neupane', 2013),
  ('60000000-0000-4000-8000-000000000027', 'SKN-LRN-0027', 'Prativa Gautam', 2013),
  ('60000000-0000-4000-8000-000000000028', 'SKN-LRN-0028', 'Kamal Pokhrel', 2013),
  -- School B Grade 6-A
  ('60000000-0000-4000-8000-000000000029', 'SKN-LRN-0029', 'Aarav Pun', 2014),
  ('60000000-0000-4000-8000-000000000030', 'SKN-LRN-0030', 'Smita Sherpa', 2014),
  ('60000000-0000-4000-8000-000000000031', 'SKN-LRN-0031', 'Bishal Gharti', 2014),
  ('60000000-0000-4000-8000-000000000032', 'SKN-LRN-0032', 'Anjali Thakuri', 2014),
  ('60000000-0000-4000-8000-000000000033', 'SKN-LRN-0033', 'Niraj Chhetri', 2014),
  ('60000000-0000-4000-8000-000000000034', 'SKN-LRN-0034', 'Deepa Sunar', 2014)
ON CONFLICT (learner_ref) DO NOTHING;

-- 7. Enrolments
INSERT INTO public.enrolments (id, school_id, class_id, learner_id, academic_year, local_alias, roll_number, status)
SELECT
  ('70000000-0000-4000-8000-' || lpad(gs::text, 12, '0'))::uuid,
  '20000000-0000-4000-8000-000000000001'::uuid,
  '40000000-0000-4000-8000-000000000001'::uuid,
  ('60000000-0000-4000-8000-' || lpad(gs::text, 12, '0'))::uuid,
  '2082',
  'S' || lpad(gs::text, 2, '0'),
  lpad(gs::text, 2, '0'),
  'active'
FROM generate_series(1, 24) AS gs
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.enrolments (id, school_id, class_id, learner_id, academic_year, local_alias, roll_number, status)
SELECT
  ('70000000-0000-4000-8000-' || lpad(gs::text, 12, '0'))::uuid,
  '20000000-0000-4000-8000-000000000001'::uuid,
  '40000000-0000-4000-8000-000000000002'::uuid,
  ('60000000-0000-4000-8000-' || lpad(gs::text, 12, '0'))::uuid,
  '2082',
  '7B-' || lpad((gs - 24)::text, 2, '0'),
  lpad((gs - 24)::text, 2, '0'),
  'active'
FROM generate_series(25, 28) AS gs
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.enrolments (id, school_id, class_id, learner_id, academic_year, local_alias, roll_number, status)
SELECT
  ('70000000-0000-4000-8000-' || lpad(gs::text, 12, '0'))::uuid,
  '20000000-0000-4000-8000-000000000002'::uuid,
  '40000000-0000-4000-8000-000000000003'::uuid,
  ('60000000-0000-4000-8000-' || lpad(gs::text, 12, '0'))::uuid,
  '2082',
  'H' || lpad((gs - 28)::text, 2, '0'),
  lpad((gs - 28)::text, 2, '0'),
  'active'
FROM generate_series(29, 34) AS gs
ON CONFLICT (id) DO NOTHING;

-- 8. Opaque QR Credentials (SHA-256 of SKN-QR-DEMO-ASHA-2026A & SKN-QR-DEMO-ASHA-REVOKED)
INSERT INTO public.id_credentials (id, school_id, learner_id, token_hash, token_preview, status, issued_at, revoked_at)
VALUES
  (
    '80000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000007',
    encode(digest('SKN-QR-DEMO-ASHA-2026A', 'sha256'), 'hex'),
    'SKN-QR-...2026A',
    'active',
    now() - interval '14 days',
    NULL
  ),
  (
    '80000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000007',
    encode(digest('SKN-QR-DEMO-ASHA-REVOKED', 'sha256'), 'hex'),
    'SKN-QR-...VOKED',
    'revoked',
    now() - interval '60 days',
    now() - interval '15 days'
  ),
  (
    '80000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    '60000000-0000-4000-8000-000000000001',
    encode(digest('SKN-QR-DEMO-BIKASH-2026A', 'sha256'), 'hex'),
    'SKN-QR-...2026A',
    'active',
    now() - interval '14 days',
    NULL
  )
ON CONFLICT (token_hash) DO NOTHING;

-- 9. Asha's Verified School Term Results (source_type = 'school_term')
INSERT INTO public.term_results (id, school_id, learner_id, enrolment_id, academic_year, term_name, subject_name, marks_obtained, max_marks, source_type, verification_status)
VALUES
  ('90000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000007', '70000000-0000-4000-8000-000000000007', '2081', 'Grade 5 Annual', 'Mathematics', 76, 100, 'school_term', 'verified'),
  ('90000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000007', '70000000-0000-4000-8000-000000000007', '2081', 'Grade 5 Annual', 'Nepali', 82, 100, 'school_term', 'verified'),
  ('90000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000007', '70000000-0000-4000-8000-000000000007', '2081', 'Grade 5 Annual', 'Science', 79, 100, 'school_term', 'verified'),
  ('90000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000007', '70000000-0000-4000-8000-000000000007', '2082', 'Grade 6 Term 1', 'Mathematics', 68, 100, 'school_term', 'verified'),
  ('90000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000007', '70000000-0000-4000-8000-000000000007', '2082', 'Grade 6 Term 1', 'Nepali', 84, 100, 'school_term', 'verified'),
  ('90000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000007', '70000000-0000-4000-8000-000000000007', '2082', 'Grade 6 Term 1', 'Science', 80, 100, 'school_term', 'verified')
ON CONFLICT (id) DO NOTHING;

-- Note: User-linked records (profiles, memberships, teacher_assignments, sessions, skill_reviews)
-- depend on auth.users created via Supabase Auth Admin API or signup. Run the operator provisioning
-- script or create the demo Auth accounts, then link them to the UUIDs above.

CREATE TABLE organizations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL REFERENCES organizations, email text NOT NULL UNIQUE, name text NOT NULL,
  role text NOT NULL CHECK (role IN ('learner','instructor','author','assessor','admin')), password_hash text NOT NULL, token_version int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE refresh_tokens (token_hash text PRIMARY KEY, family uuid NOT NULL, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL, used_at timestamptz);
CREATE TABLE courses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org_id uuid NOT NULL REFERENCES organizations, owner_id uuid NOT NULL REFERENCES users, title text NOT NULL, description text NOT NULL,
  level text NOT NULL DEFAULT 'Beginner', published boolean NOT NULL DEFAULT false, version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON courses(org_id, published);
CREATE TABLE course_assessors (course_id uuid REFERENCES courses ON DELETE CASCADE, user_id uuid REFERENCES users ON DELETE CASCADE, PRIMARY KEY(course_id,user_id));
CREATE TABLE topics (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), course_id uuid NOT NULL REFERENCES courses ON DELETE CASCADE, title text NOT NULL, position int NOT NULL, UNIQUE(course_id, position));
CREATE TABLE lessons (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), topic_id uuid NOT NULL REFERENCES topics ON DELETE CASCADE, title text NOT NULL, content text NOT NULL, video_url text,
  minutes int NOT NULL DEFAULT 5, position int NOT NULL, UNIQUE(topic_id, position));
CREATE TABLE enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users, course_id uuid NOT NULL REFERENCES courses, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id, course_id));
CREATE TABLE lesson_progress (enrollment_id uuid REFERENCES enrollments ON DELETE CASCADE, lesson_id uuid REFERENCES lessons ON DELETE CASCADE, completed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(enrollment_id, lesson_id));
CREATE TABLE assessments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), course_id uuid NOT NULL UNIQUE REFERENCES courses ON DELETE CASCADE, title text NOT NULL, pass_mark int NOT NULL CHECK (pass_mark BETWEEN 1 AND 100),
  max_attempts int NOT NULL CHECK (max_attempts > 0), due_at timestamptz);
CREATE TABLE assessment_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assessment_id uuid NOT NULL REFERENCES assessments ON DELETE CASCADE, version int NOT NULL, questions jsonb NOT NULL, UNIQUE(assessment_id, version));
CREATE TABLE attempts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid NOT NULL REFERENCES enrollments ON DELETE CASCADE, version_id uuid NOT NULL REFERENCES assessment_versions, number int NOT NULL,
  answers jsonb NOT NULL, score int NOT NULL, passed boolean NOT NULL, idempotency_key text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(enrollment_id, number), UNIQUE(enrollment_id, idempotency_key));
CREATE TABLE assignments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), course_id uuid NOT NULL REFERENCES courses ON DELETE CASCADE, title text NOT NULL, instructions text NOT NULL, pass_score int NOT NULL DEFAULT 50);
CREATE TABLE submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid NOT NULL REFERENCES enrollments ON DELETE CASCADE, assignment_id uuid NOT NULL REFERENCES assignments ON DELETE CASCADE,
  content text NOT NULL, status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','graded')), score int CHECK (score BETWEEN 0 AND 100), feedback text, submitted_at timestamptz NOT NULL DEFAULT now(), UNIQUE(enrollment_id, assignment_id));
CREATE TABLE grade_history (id bigserial PRIMARY KEY, submission_id uuid NOT NULL REFERENCES submissions, grader_id uuid NOT NULL REFERENCES users, score int NOT NULL, feedback text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE certificates (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid NOT NULL UNIQUE REFERENCES enrollments, code text NOT NULL UNIQUE, issued_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE notifications (id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, message text NOT NULL, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_log (id bigserial PRIMARY KEY, actor_id uuid, action text NOT NULL, entity_id text, meta jsonb, request_id text, at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ai_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users, question text NOT NULL, answer text NOT NULL, sources jsonb NOT NULL, provider text NOT NULL, prompt_version text NOT NULL, feedback int, created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'append-only table %', TG_TABLE_NAME; END $$;
CREATE TRIGGER t1 BEFORE UPDATE OR DELETE ON grade_history FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER t2 BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION forbid_change();
CREATE TRIGGER t3 BEFORE UPDATE ON assessment_versions FOR EACH ROW EXECUTE FUNCTION forbid_change();

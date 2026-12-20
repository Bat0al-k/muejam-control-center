-- Optional SQL to enable native Hasura persistence for book submissions, review cycles, and dashboard notifications.
-- Until these tables & relationships are tracked in Hasura, the app automatically uses `.data/library-workflow-store.json`.

CREATE TABLE IF NOT EXISTS libaray.book_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES libaray."Book"(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  submitted_by_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  author_notes text NULL,
  book_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  chapters_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS libaray.book_review_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES libaray."Book"(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES libaray.book_submissions(id) ON DELETE CASCADE,
  review_number integer NOT NULL,
  version_number integer NOT NULL,
  reviewer_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  decision text NOT NULL,
  admin_notes text NOT NULL DEFAULT '',
  flagged_issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS libaray.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  link text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

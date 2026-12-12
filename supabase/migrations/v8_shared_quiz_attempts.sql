-- ============================================================================
-- NỤ TRỐI v8: ĐỒNG BỘ HIGHLIGHT & BÀI LÀM ĐỀ THI THEO TỪNG THÀNH VIÊN CÙNG KHỐI
-- Chạy file này trong Supabase SQL Editor (1 lần duy nhất).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.exam_quiz_attempts (
  exam_paper_id text NOT NULL,
  member_id text NOT NULL,
  member_name text NOT NULL,
  track text NOT NULL DEFAULT 'ngoai' CHECK (track IN ('ngoai', 'noi')),
  highlight_color text NOT NULL DEFAULT 'yellow' CHECK (highlight_color IN ('yellow', 'green', 'pink', 'blue', 'red')),
  selected_answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  text_highlights jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes jsonb NOT NULL DEFAULT '{}'::jsonb,
  flagged_question_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (exam_paper_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_quiz_attempts_paper
  ON public.exam_quiz_attempts (exam_paper_id);

CREATE INDEX IF NOT EXISTS idx_exam_quiz_attempts_track
  ON public.exam_quiz_attempts (track);

ALTER TABLE public.exam_quiz_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "exam_quiz_attempts_select_same_track" ON public.exam_quiz_attempts;
CREATE POLICY "exam_quiz_attempts_select_same_track"
  ON public.exam_quiz_attempts
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'super_admin' OR p.track = exam_quiz_attempts.track)
    )
  );

DROP POLICY IF EXISTS "exam_quiz_attempts_upsert_same_track" ON public.exam_quiz_attempts;
CREATE POLICY "exam_quiz_attempts_upsert_same_track"
  ON public.exam_quiz_attempts
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'super_admin' OR p.track = exam_quiz_attempts.track)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'super_admin' OR p.track = exam_quiz_attempts.track)
    )
  );

-- Bật Realtime để các thành viên cùng khối thấy highlight của nhau ngay lập tức
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'exam_quiz_attempts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.exam_quiz_attempts;
  END IF;
END $$;

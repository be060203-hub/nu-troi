-- Nụ Trối — Migration v10: Thêm tab Y5 (Học kỳ 2 · 9 môn lâm sàng chuyên khoa)
-- Chạy file này 1 lần trong Supabase SQL Editor để cho phép đồng bộ Cloud cho tab Y5.

do $$
declare
  tbl text;
  study_track_tables text[] := array[
    'study_phases',
    'weekly_sprints',
    'group_sessions',
    'exam_papers',
    'timeline_events',
    'study_notes',
    'exam_quizzes',
    'exam_quiz_attempts'
  ];
  resource_track_tables text[] := array[
    'sections',
    'topics',
    'resources'
  ];
  con record;
begin
  -- Mở rộng check constraint cho các bảng dùng StudyTrack ('noi', 'ngoai', 'y5')
  foreach tbl in array study_track_tables loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = tbl
          and c.contype = 'c'
          and pg_get_constraintdef(c.oid) ilike '%track%'
      loop
        execute format('alter table public.%I drop constraint if exists %I', tbl, con.conname);
      end loop;
      execute format(
        'alter table public.%I add constraint %I check (track in (''noi'', ''ngoai'', ''y5''))',
        tbl,
        tbl || '_track_check'
      );
    end if;
  end loop;

  -- Mở rộng check constraint cho các bảng dùng ResourceTrack ('noi', 'ngoai', 'y5', 'both')
  foreach tbl in array resource_track_tables loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = tbl
          and c.contype = 'c'
          and pg_get_constraintdef(c.oid) ilike '%track%'
      loop
        execute format('alter table public.%I drop constraint if exists %I', tbl, con.conname);
      end loop;
      execute format(
        'alter table public.%I add constraint %I check (track in (''noi'', ''ngoai'', ''y5'', ''both''))',
        tbl,
        tbl || '_track_check'
      );
    end if;
  end loop;
end $$;

-- Nạp sẵn 9 môn Y5 Học kỳ 2
insert into public.subjects (id, name, category, description, sort_order) values
  ('sub_y5_lao', 'Lao', 'chuyen_nganh', 'Học phần Lao (Y5 HK2 — LAO_030123 · 2 TC: 15 tiết LT, 2 tuần TH).', 101),
  ('sub_y5_tmh', 'Tai Mũi Họng', 'chuyen_nganh', 'Học phần Tai Mũi Họng (Y5 HK2 — TMH_030121 · 2 TC: 15 tiết LT, 2 tuần TH).', 102),
  ('sub_y5_lao_khoa', 'Lão khoa', 'chuyen_nganh', 'Học phần Lão khoa (Y5 HK2 — LKH_030127 · 2 TC: 15 tiết LT, 2 tuần TH). Tên bài học sẽ cập nhật sau.', 103),
  ('sub_y5_dalieu', 'Da Liễu', 'chuyen_nganh', 'Học phần Da Liễu (Y5 HK2 — DLH_030117 · 2 TC: 15 tiết LT, 2 tuần TH).', 104),
  ('sub_y5_tamthan', 'Tâm Thần', 'chuyen_nganh', 'Học phần Tâm Thần (Y5 HK2 — TTH_030118 · 2 TC: 15 tiết LT, 2 tuần TH).', 105),
  ('sub_y5_huyethoc', 'Huyết Học', 'chuyen_nganh', 'Học phần Huyết Học (Y5 HK2 — HUH_030119 · 2 TC: 15 tiết LT, 2 tuần TH).', 106),
  ('sub_y5_mat', 'Mắt', 'chuyen_nganh', 'Học phần Mắt (Y5 HK2 — MAT_030120 · 2 TC: 15 tiết LT, 2 tuần TH).', 107),
  ('sub_y5_ngoaitk', 'Ngoại Thần Kinh', 'chuyen_nganh', 'Học phần Ngoại Thần Kinh (Y5 HK2 — NGT_030128 · 2 TC: 15 tiết LT, 2 tuần TH).', 108),
  ('sub_y5_noitk', 'Nội Thần Kinh', 'chuyen_nganh', 'Học phần Nội Thần Kinh (Y5 HK2 — NTK_030124 · 2 TC: 15 tiết LT, 2 tuần TH).', 109)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order;

-- Nạp sẵn nhóm bài giảng mặc định cho 9 môn Y5
insert into public.sections (id, subject_id, name, track, sort_order) values
  ('sec_y5_lao_lt', 'sub_y5_lao', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_tmh_lt', 'sub_y5_tmh', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_laokhoa_lt', 'sub_y5_lao_khoa', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_dalieu_lt', 'sub_y5_dalieu', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_tamthan_lt', 'sub_y5_tamthan', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_huyethoc_lt', 'sub_y5_huyethoc', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_mat_lt', 'sub_y5_mat', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_ngoaitk_lt', 'sub_y5_ngoaitk', 'Bài giảng Lý thuyết', 'y5', 1),
  ('sec_y5_noitk_lt', 'sub_y5_noitk', 'Bài giảng Lý thuyết', 'y5', 1)
on conflict (id) do nothing;

-- Nụ Trối — Migration v7: Đồng bộ kho câu hỏi đề thi (exam_quizzes) dùng chung theo khối trên Supabase
-- Chạy 1 lần trong Supabase SQL Editor.

create table if not exists public.exam_quizzes (
  exam_paper_id text primary key,
  track text not null default 'ngoai' check (track in ('noi', 'ngoai')),
  title text not null,
  subject_id text,
  questions jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Gỡ khóa ngoại cũ (nếu bảng đã tạo trước đó) để tránh lỗi race condition khi vừa tạo đề vừa lưu câu hỏi
alter table public.exam_quizzes
  drop constraint if exists exam_quizzes_exam_paper_id_fkey;

alter table public.exam_quizzes enable row level security;

drop policy if exists "Members access exam_quizzes" on public.exam_quizzes;
create policy "Members access exam_quizzes" on public.exam_quizzes for all
  using (public.is_group_member())
  with check (public.is_group_member());

grant select, insert, update, delete on public.exam_quizzes to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'exam_quizzes'
  ) then
    alter publication supabase_realtime add table public.exam_quizzes;
  end if;
end $$;

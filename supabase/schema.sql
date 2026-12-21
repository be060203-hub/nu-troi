-- Nụ Trối — Schema PostgreSQL cho Supabase (BSNT ĐHYK PNT Khối Ngoại)
-- Chạy toàn bộ file này trong Supabase SQL Editor.

create extension if not exists "uuid-ossp";

-- 1. Thành viên nhóm (4 thành viên)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  short_name text not null,
  avatar_color text not null default '#0f766e',
  role text not null default 'member' check (role in ('super_admin', 'track_admin', 'member', 'admin')),
  track text not null default 'ngoai' check (track in ('noi', 'ngoai')),
  target_specialty text,
  language_cert_status text not null default 'not_taken' check (language_cert_status in ('not_taken', 'preparing', 'passed_exempt')),
  language_cert_note text,
  syllabus_prefs jsonb not null default '{"selectedSubjectIds":["sub_ngoai","sub_san","sub_toan","sub_tonghop"],"hiddenSectionIds":[],"hiddenTopicIds":[],"topicOverrides":{},"sectionOverrides":{}}'::jsonb,
  sync_prefs jsonb not null default '{"syncExams":true,"syncTimeline":true,"syncLibrary":true,"syncAllMembers":true,"syncedMemberIds":[]}'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. Môn thi & Phân môn & Bài học (3 cấp)
create table if not exists public.subjects (
  id text primary key,
  name text not null,
  category text not null check (category in ('chuyen_nganh', 'co_so', 'toan')),
  description text,
  sort_order int not null default 0
);

create table if not exists public.sections (
  id text primary key,
  subject_id text not null references public.subjects(id) on delete cascade,
  name text not null,
  track text not null default 'both' check (track in ('noi', 'ngoai', 'y5', 'both')),
  owner_id uuid references public.profiles(id) on delete cascade,
  sort_order int not null default 0
);

-- 3. Lộ trình & Kế hoạch tuần
create table if not exists public.study_phases (
  id text primary key,
  name text not null,
  start_date date not null,
  end_date date not null,
  description text,
  track text not null default 'ngoai' check (track in ('noi', 'ngoai', 'y5')),
  sort_order int not null default 0
);

create table if not exists public.weekly_sprints (
  id text primary key,
  phase_id text not null references public.study_phases(id) on delete cascade,
  week_number int not null,
  title text not null,
  start_date date not null,
  end_date date not null,
  goal text,
  track text not null default 'ngoai' check (track in ('noi', 'ngoai', 'y5'))
);

create table if not exists public.topics (
  id text primary key,
  section_id text not null references public.sections(id) on delete cascade,
  title text not null,
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  lecturer_tag text,
  sprint_id text references public.weekly_sprints(id) on delete set null,
  study_tip text,
  track text not null default 'both' check (track in ('noi', 'ngoai', 'y5', 'both')),
  owner_id uuid references public.profiles(id) on delete cascade,
  sort_order int not null default 0
);

-- 4. Tiến độ cá nhân & Spaced Repetition
create table if not exists public.user_topic_progress (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic_id text not null references public.topics(id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'round_1', 'round_2', 'mastered', 'needs_review')),
  review_count int not null default 0,
  last_reviewed_at timestamptz,
  next_review_at date,
  personal_note text,
  updated_at timestamptz not null default now(),
  unique(user_id, topic_id)
);

-- 5. Thư viện Tài liệu & Đề thi các năm
create table if not exists public.resources (
  id text primary key,
  title text not null,
  resource_type text not null check (resource_type in ('book', 'slide', 'senior_note', 'video', 'past_exam', 'guideline')),
  drive_url text not null,
  subject_id text references public.subjects(id) on delete set null,
  exam_year int,
  source_label text,
  track text not null default 'both' check (track in ('noi', 'ngoai', 'y5', 'both')),
  reference_tier text not null default 'primary' check (reference_tier in ('primary', 'secondary')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.topic_resources (
  id uuid primary key default uuid_generate_v4(),
  topic_id text not null references public.topics(id) on delete cascade,
  resource_id text not null references public.resources(id) on delete cascade,
  page_hint text,
  unique(topic_id, resource_id)
);

-- 7. Buổi họp nhóm tuần
create table if not exists public.group_sessions (
  id text primary key,
  sprint_id text not null references public.weekly_sprints(id) on delete cascade,
  title text not null,
  scheduled_at timestamptz not null,
  host_id uuid references public.profiles(id) on delete set null,
  agenda text,
  meeting_notes text,
  track text not null default 'ngoai' check (track in ('noi', 'ngoai', 'y5'))
);

-- 8. Sổ Hỏi Thầy/Cô Lâm sàng & Giảng đường
create table if not exists public.clinic_questions (
  id text primary key,
  topic_id text references public.topics(id) on delete set null,
  subject_id text references public.subjects(id) on delete set null,
  question text not null,
  target_lecturer text not null,
  status text not null default 'pending' check (status in ('pending', 'resolved')),
  answer text,
  asked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- 9. Cấu hình nhóm
create table if not exists public.workspace_settings (
  id int primary key default 1,
  group_name text not null default 'Nụ Trối',
  exam_date date not null,
  exam_date_noi date,
  sr_intervals jsonb not null default '[3, 7, 14, 30]'::jsonb
);

-- 10. Lịch giải đề & Kho đề thi
create table if not exists public.exam_papers (
  id text primary key,
  title text not null,
  subject_id text references public.subjects(id) on delete set null,
  year int,
  file_url text not null default '',
  review_date date,
  review_time text,
  status text not null default 'upcoming' check (status in ('upcoming', 'in_progress', 'reviewed')),
  exam_scope text not null default 'full' check (exam_scope in ('full', 'topic')),
  topic_id text references public.topics(id) on delete set null,
  topic_label text not null default '',
  notes text not null default '',
  track text not null default 'ngoai' check (track in ('noi', 'ngoai', 'y5')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 11. Sự kiện & Lịch trường / Ôn tập trung
create table if not exists public.timeline_events (
  id text primary key,
  title text not null,
  category text not null check (category in ('exam', 'school', 'meeting', 'study', 'milestone')),
  start_date date not null,
  end_date date not null,
  time_slot text not null default 'all_day' check (time_slot in ('all_day', 'morning', 'afternoon')),
  note text not null default '',
  subject_id text references public.subjects(id) on delete set null,
  track text not null default 'ngoai' check (track in ('noi', 'ngoai', 'y5')),
  created_by uuid references public.profiles(id) on delete set null
);

-- 12. Kho Bài Soạn Theo Khối (Notion-style sections + lịch sử sửa từng mục)
create table if not exists public.study_notes (
  id text primary key,
  topic_id text not null references public.topics(id) on delete cascade,
  track text not null check (track in ('noi', 'ngoai', 'y5')),
  assignee_id uuid references public.profiles(id) on delete set null,
  sections jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique(topic_id, track)
);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) — Chỉ 4 thành viên trong nhóm truy cập
-- ============================================================
create or replace function public.is_group_member()
returns boolean
language sql
security definer
stable
as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;

create or replace function public.is_group_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role in ('super_admin', 'track_admin', 'admin')
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'super_admin'
  );
$$;

create or replace function public.my_track()
returns text
language sql
security definer
stable
as $$
  select track from public.profiles where id = auth.uid();
$$;

alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.sections enable row level security;
alter table public.study_phases enable row level security;
alter table public.weekly_sprints enable row level security;
alter table public.topics enable row level security;
alter table public.user_topic_progress enable row level security;
alter table public.resources enable row level security;
alter table public.topic_resources enable row level security;
alter table public.group_sessions enable row level security;
alter table public.clinic_questions enable row level security;
alter table public.workspace_settings enable row level security;
alter table public.exam_papers enable row level security;
alter table public.timeline_events enable row level security;
alter table public.study_notes enable row level security;

-- Profiles: cả nhóm đọc được nhau, chính chủ sửa được thông tin cá nhân, Super Admin quản lý toàn bộ, Track Admin quản lý thành viên cùng khối
create policy "Members read profiles" on public.profiles for select using (public.is_group_member());
create policy "Owner update profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "Admin manage profiles" on public.profiles for all
  using (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  )
  with check (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  );

-- Lời mời thành viên (Admin tạo tài khoản cho thành viên mới)
create table if not exists public.member_invites (
  email text primary key,
  full_name text not null,
  short_name text not null,
  avatar_color text not null default '#0f766e',
  role text not null default 'member' check (role in ('super_admin', 'track_admin', 'member', 'admin')),
  track text not null default 'ngoai' check (track in ('noi', 'ngoai')),
  created_at timestamptz not null default now()
);

alter table public.member_invites enable row level security;
create policy "Admin manage member_invites" on public.member_invites for all
  using (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  )
  with check (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  );

create or replace function public.handle_invited_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_row public.member_invites%rowtype;
  default_subjects jsonb;
begin
  select * into invite_row
  from public.member_invites
  where lower(email) = lower(new.email);

  if found then
    if invite_row.track = 'noi' then
      default_subjects := '["sub_noi","sub_nhi","sub_toan","sub_tonghop"]'::jsonb;
    else
      default_subjects := '["sub_ngoai","sub_san","sub_toan","sub_tonghop"]'::jsonb;
    end if;

    insert into public.profiles (id, full_name, short_name, avatar_color, role, track, target_specialty, syllabus_prefs)
    values (
      new.id,
      invite_row.full_name,
      invite_row.short_name,
      invite_row.avatar_color,
      invite_row.role,
      invite_row.track,
      '',
      jsonb_build_object(
        'selectedSubjectIds', default_subjects,
        'hiddenSectionIds', '[]'::jsonb,
        'hiddenTopicIds', '[]'::jsonb,
        'topicOverrides', '{}'::jsonb,
        'sectionOverrides', '{}'::jsonb
      )
    )
    on conflict (id) do nothing;

    delete from public.member_invites where lower(email) = lower(new.email);
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_invite on auth.users;
create trigger on_auth_user_created_invite
  after insert on auth.users
  for each row execute function public.handle_invited_user();

-- Bảng dùng chung: cả nhóm đọc/ghi
create policy "Members access subjects" on public.subjects for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access sections" on public.sections for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access phases" on public.study_phases for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access sprints" on public.weekly_sprints for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access topics" on public.topics for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access resources" on public.resources for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access topic_resources" on public.topic_resources for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access group_sessions" on public.group_sessions for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access clinic_questions" on public.clinic_questions for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access settings" on public.workspace_settings for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access exam_papers" on public.exam_papers for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access timeline_events" on public.timeline_events for all using (public.is_group_member()) with check (public.is_group_member());
create policy "Members access study_notes" on public.study_notes for all using (public.is_group_member()) with check (public.is_group_member());

grant select, insert, update, delete on all tables in schema public to authenticated;

-- ============================================================
-- STORAGE BUCKET: note-images (Ảnh minh họa trong bài soạn)
-- ============================================================
insert into storage.buckets (id, name, public)
values ('note-images', 'note-images', true)
on conflict (id) do nothing;

drop policy if exists "Authenticated upload note-images" on storage.objects;
create policy "Authenticated upload note-images" on storage.objects
  for insert to authenticated with check (bucket_id = 'note-images');

drop policy if exists "Public read note-images" on storage.objects;
create policy "Public read note-images" on storage.objects
  for select using (bucket_id = 'note-images');

drop policy if exists "Authenticated update note-images" on storage.objects;
create policy "Authenticated update note-images" on storage.objects
  for update to authenticated using (bucket_id = 'note-images');

-- Tiến độ cá nhân: cả nhóm đọc được để xem Ma trận, chỉ chính chủ được sửa/thêm
create policy "Members read all progress" on public.user_topic_progress for select using (public.is_group_member());
create policy "Owner insert progress" on public.user_topic_progress for insert with check (auth.uid() = user_id and public.is_group_member());
create policy "Owner update progress" on public.user_topic_progress for update using (auth.uid() = user_id);
create policy "Owner delete progress" on public.user_topic_progress for delete using (auth.uid() = user_id);

-- ============================================================
-- REALTIME PUBLICATION — Đồng bộ tức thì giữa các thành viên
-- ============================================================
do $$
declare
  tbl text;
  tables text[] := array[
    'profiles',
    'topics',
    'user_topic_progress',
    'resources',
    'topic_resources',
    'study_phases',
    'weekly_sprints',
    'group_sessions',
    'clinic_questions',
    'workspace_settings',
    'exam_papers',
    'timeline_events',
    'study_notes'
  ];
begin
  foreach tbl in array tables loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- ============================================================
-- THÊM 3 THÀNH VIÊN BAN ĐẦU (VÀ THÀNH VIÊN THỨ 4 SAU NÀY)
-- Bước 1: Tạo tài khoản trong Supabase Dashboard -> Authentication -> Users (Add User)
-- Bước 2: Thay email thật bên dưới rồi chạy SQL để gắn vào public.profiles
-- ============================================================
/*
insert into public.profiles (id, full_name, short_name, avatar_color, role, target_specialty, language_cert_status, language_cert_note)
select id, 'Thành viên 1', 'Bạn 1', '#0f766e', 'admin', 'Ngoại Tổng Quát / Sản', 'not_taken', ''
from auth.users where email = 'thanhvien1@example.com'
on conflict (id) do nothing;

insert into public.profiles (id, full_name, short_name, avatar_color, role, target_specialty, language_cert_status, language_cert_note)
select id, 'Thành viên 2', 'Bạn 2', '#2563eb', 'member', 'Ngoại Tổng Quát', 'not_taken', ''
from auth.users where email = 'thanhvien2@example.com'
on conflict (id) do nothing;

insert into public.profiles (id, full_name, short_name, avatar_color, role, target_specialty, language_cert_status, language_cert_note)
select id, 'Thành viên 3', 'Bạn 3', '#7c3aed', 'member', 'Chấn Thương Chỉnh Hình', 'not_taken', ''
from auth.users where email = 'thanhvien3@example.com'
on conflict (id) do nothing;

-- Khi có thành viên thứ 4 gia nhập nhóm, chạy thêm khối sau:
insert into public.profiles (id, full_name, short_name, avatar_color, role, target_specialty, language_cert_status, language_cert_note)
select id, 'Thành viên 4', 'Bạn 4', '#d97706', 'member', 'Ngoại Tiết Niệu', 'not_taken', ''
from auth.users where email = 'thanhvien4@example.com'
on conflict (id) do nothing;
*/

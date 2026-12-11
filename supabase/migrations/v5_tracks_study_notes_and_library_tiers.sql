-- Migration: v5_tracks_study_notes_and_library_tiers

-- 1. profiles: track & role updates
alter table public.profiles
  add column if not exists track text not null default 'ngoai';

alter table public.profiles drop constraint if exists profiles_track_check;
alter table public.profiles add constraint profiles_track_check check (track in ('noi', 'ngoai'));

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('super_admin', 'track_admin', 'member', 'admin'));

update public.profiles
set role = 'super_admin', track = 'ngoai'
where id = 'f0677e46-ba69-40b5-a26a-1814f6fd3b9d';

update public.profiles
set role = 'track_admin',
    track = 'noi',
    syllabus_prefs = jsonb_set(
      coalesce(syllabus_prefs, '{}'::jsonb),
      '{selectedSubjectIds}',
      '["sub_noi","sub_nhi","sub_toan","sub_tonghop"]'::jsonb,
      true
    )
where id = '6ef93d5f-0c5e-4afb-927c-87c838439965';

-- 2. member_invites: track & role updates
alter table public.member_invites
  add column if not exists track text not null default 'ngoai';

alter table public.member_invites drop constraint if exists member_invites_track_check;
alter table public.member_invites add constraint member_invites_track_check check (track in ('noi', 'ngoai'));

alter table public.member_invites drop constraint if exists member_invites_role_check;
alter table public.member_invites add constraint member_invites_role_check check (role in ('super_admin', 'track_admin', 'member', 'admin'));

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

-- 3. Role & Track helper functions + RLS policies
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

drop policy if exists "Admin manage profiles" on public.profiles;
create policy "Admin manage profiles" on public.profiles for all
  using (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  )
  with check (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  );

drop policy if exists "Admin manage member_invites" on public.member_invites;
create policy "Admin manage member_invites" on public.member_invites for all
  using (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  )
  with check (
    public.is_super_admin()
    or (public.is_group_admin() and track = public.my_track() and role <> 'super_admin')
  );

-- 4. Add track & reference_tier columns to workspace tables
alter table public.sections add column if not exists track text not null default 'both';
alter table public.sections drop constraint if exists sections_track_check;
alter table public.sections add constraint sections_track_check check (track in ('noi', 'ngoai', 'both'));

alter table public.topics add column if not exists track text not null default 'both';
alter table public.topics drop constraint if exists topics_track_check;
alter table public.topics add constraint topics_track_check check (track in ('noi', 'ngoai', 'both'));

alter table public.resources add column if not exists track text not null default 'both';
alter table public.resources drop constraint if exists resources_track_check;
alter table public.resources add constraint resources_track_check check (track in ('noi', 'ngoai', 'both'));

alter table public.resources add column if not exists reference_tier text not null default 'primary';
alter table public.resources drop constraint if exists resources_reference_tier_check;
alter table public.resources add constraint resources_reference_tier_check check (reference_tier in ('primary', 'secondary'));

alter table public.exam_papers add column if not exists track text not null default 'ngoai';
alter table public.exam_papers drop constraint if exists exam_papers_track_check;
alter table public.exam_papers add constraint exam_papers_track_check check (track in ('noi', 'ngoai'));

alter table public.timeline_events add column if not exists track text not null default 'ngoai';
alter table public.timeline_events drop constraint if exists timeline_events_track_check;
alter table public.timeline_events add constraint timeline_events_track_check check (track in ('noi', 'ngoai'));

alter table public.study_phases add column if not exists track text not null default 'ngoai';
alter table public.study_phases drop constraint if exists study_phases_track_check;
alter table public.study_phases add constraint study_phases_track_check check (track in ('noi', 'ngoai'));

alter table public.weekly_sprints add column if not exists track text not null default 'ngoai';
alter table public.weekly_sprints drop constraint if exists weekly_sprints_track_check;
alter table public.weekly_sprints add constraint weekly_sprints_track_check check (track in ('noi', 'ngoai'));

alter table public.group_sessions add column if not exists track text not null default 'ngoai';
alter table public.group_sessions drop constraint if exists group_sessions_track_check;
alter table public.group_sessions add constraint group_sessions_track_check check (track in ('noi', 'ngoai'));

alter table public.workspace_settings add column if not exists exam_date_noi date;

-- 5. study_notes table
create table if not exists public.study_notes (
  id text primary key,
  topic_id text not null references public.topics(id) on delete cascade,
  track text not null check (track in ('noi', 'ngoai')),
  assignee_id uuid references public.profiles(id) on delete set null,
  sections jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique(topic_id, track)
);

alter table public.study_notes enable row level security;
drop policy if exists "Members access study_notes" on public.study_notes;
create policy "Members access study_notes" on public.study_notes for all
  using (public.is_group_member())
  with check (public.is_group_member());

grant select, insert, update, delete on all tables in schema public to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'study_notes'
  ) then
    alter publication supabase_realtime add table public.study_notes;
  end if;
end $$;

-- 6. Storage bucket note-images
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

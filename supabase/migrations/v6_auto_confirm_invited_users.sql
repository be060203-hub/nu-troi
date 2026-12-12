-- Nụ Trối — Migration v6: Tự động xác nhận email cho thành viên được Admin thêm từ web
-- Chạy 1 lần duy nhất trong Supabase SQL Editor.

-- 1. Cập nhật trigger handle_invited_user() để tự động xác nhận email ngay khi tạo tài khoản
create or replace function public.handle_invited_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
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

    -- Tự động xác nhận email ngay lập tức để tài khoản dùng được liền
    update auth.users
    set email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    where id = new.id;

    delete from public.member_invites where lower(email) = lower(new.email);
  end if;

  return new;
end;
$$;

-- 2. RPC cho Admin gọi từ web để tự động xác nhận email (kể cả tài khoản đã tạo từ trước)
create or replace function public.admin_confirm_member_email(target_email text)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid;
begin
  if not public.is_group_admin() then
    raise exception 'Permission denied: only group admins can confirm member emails';
  end if;

  select id into uid
  from auth.users
  where lower(email) = lower(trim(target_email))
  limit 1;

  if uid is null then
    return false;
  end if;

  update auth.users
  set email_confirmed_at = coalesce(email_confirmed_at, now()),
      updated_at = now()
  where id = uid;

  return true;
end;
$$;

grant execute on function public.admin_confirm_member_email(text) to authenticated;

-- 3. Xác nhận ngay cho tài khoản hongngocne30112004@gmail.com và các tài khoản đã mời chưa xác nhận
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now()),
    updated_at = now()
where email_confirmed_at is null
  and (
    lower(email) = 'hongngocne30112004@gmail.com'
    or id in (select id from public.profiles)
    or lower(email) in (select lower(email) from public.member_invites)
  );

-- ============================================================================
-- 동네 심부름 플랫폼 — 기반 스키마 (1/5)
--   확장 기능, 공통 트리거, 회원 프로필·권한, 관리자 로그, 공지사항
--
-- 기존 위드브릿지 sql/*.sql(돌봄 도메인, 약 100개)은 이어받지 않고 새로 정의합니다. 가져온 것은
-- "검증된 패턴"뿐입니다: 전화번호 정규화·중복 방지, 관리자 권한 판정(is_admin/is_super_admin),
-- 역할 변경 보호, 관리자 행동 로그, 최고관리자 권한 관리 RPC, 공지사항 테이블.
--
-- 보안 원칙(CLAUDE.md 원칙 1·4):
--   * Supabase 는 public 스키마의 새 테이블·함수에 anon/authenticated 권한을 기본으로 줍니다.
--     그래서 이 파일들은 쓰기 권한을 명시적으로 회수하고, 변경은 SECURITY DEFINER RPC 로만 허용합니다.
--   * 화면에서 숨기는 것은 보안이 아닙니다 — 행 단위 차단은 RLS 로 합니다.
-- ============================================================================

create extension if not exists postgis  with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- 공통: updated_at 자동 갱신 트리거
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.set_updated_at() from public, anon, authenticated;


-- ============================================================================
-- 1) profiles — auth.users 와 1:1
--   role: 'user'(일반 회원: 의뢰인이자 헬퍼가 될 수 있음) / 'admin' / 'super_admin'
--   헬퍼 자격·차단 상태는 단계 3 의 helper_profiles 에서 따로 관리합니다(역할을 나누지 않음).
-- ============================================================================
create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  role              text not null default 'user' check (role in ('user', 'admin', 'super_admin')),
  name              text check (name is null or char_length(name) <= 50),
  -- 동네 피드 등 다른 회원에게 보이는 이름. 실명(name)은 매칭된 상대와 관리자에게만 쓰입니다.
  nickname          text check (nickname is null or char_length(btrim(nickname)) between 2 and 20),
  phone             text,
  -- 휴대폰 본인인증 완료 시각(단계 3). null 이면 자기 입력 번호입니다.
  phone_verified_at timestamptz,
  notify_service    boolean not null default true,
  notify_marketing  boolean not null default false,
  withdrawn_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.profiles is '회원 프로필. 쓰기는 RPC(update_my_profile 등)로만 — 직접 UPDATE 권한 없음.';

create unique index profiles_phone_unique_idx on public.profiles (phone) where phone is not null;
create index profiles_role_idx on public.profiles (role) where role <> 'user';

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();


-- ----------------------------------------------------------------------------
-- 권한 판정 함수 (RLS·RPC 가 공통으로 사용)
-- ----------------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin', 'super_admin') and p.withdrawn_at is null
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'super_admin' and p.withdrawn_at is null
  );
$$;
revoke all on function public.is_super_admin() from public, anon;
grant  execute on function public.is_super_admin() to authenticated;


-- ----------------------------------------------------------------------------
-- RLS — 본인 행 + 관리자 전체 조회. 쓰기 권한은 아예 주지 않습니다.
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_select_admin on public.profiles
  for select to authenticated using (public.is_admin());

revoke all on public.profiles from anon, authenticated;
grant  select on public.profiles to authenticated;


-- ----------------------------------------------------------------------------
-- 역할 변경 보호 — 최고관리자 RPC 가 검사를 마친 뒤 같은 트랜잭션에서만
-- app.allow_role_change 를 켭니다. 서버 맥락(SQL Editor, service_role: auth.uid() 가 null)은 허용합니다.
-- 첫 최고관리자 지정 방법은 supabase/README.md 참고.
-- ----------------------------------------------------------------------------
create or replace function public.protect_profile_role() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and coalesce(current_setting('app.allow_role_change', true), '') <> 'on' then
    raise exception 'ROLE_CHANGE_NOT_ALLOWED' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.protect_profile_role() from public, anon, authenticated;

create trigger profiles_protect_role before update of role on public.profiles
  for each row execute function public.protect_profile_role();


-- ----------------------------------------------------------------------------
-- 가입 시 프로필 자동 생성 (카카오/이메일 공통, 이름은 메타데이터에서 복사)
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, name)
  values (
    new.id,
    'user',
    nullif(left(btrim(coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', '')), 50), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();


-- ============================================================================
-- 2) 전화번호 — 정규화, 중복 확인, 최초 1회 입력
--   본인인증(단계 3)이 붙으면 인증 결과가 phone/phone_verified_at 을 채웁니다.
-- ============================================================================
create or replace function public.normalize_phone(p_raw text) returns text
language plpgsql immutable set search_path = public as $$
declare
  v_digits text := regexp_replace(coalesce(p_raw, ''), '\D', '', 'g');
begin
  if length(v_digits) = 12 and left(v_digits, 2) = '82' then
    v_digits := '0' || substr(v_digits, 3);
  end if;
  if length(v_digits) < 9 or length(v_digits) > 11 then
    return null;
  end if;
  return case
    when length(v_digits) <= 10 then substr(v_digits, 1, 3) || '-' || substr(v_digits, 4, 3) || '-' || substr(v_digits, 7)
    else substr(v_digits, 1, 3) || '-' || substr(v_digits, 4, 4) || '-' || substr(v_digits, 8, 4)
  end;
end $$;
revoke all on function public.normalize_phone(text) from public;
grant  execute on function public.normalize_phone(text) to anon, authenticated;

-- 가입 폼(비로그인)에서도 부르므로 anon 허용 — 다른 정보 없이 "있다/없다"만 돌려줍니다.
create or replace function public.is_phone_registered(p_phone text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_phone text := public.normalize_phone(p_phone);
begin
  if v_phone is null then
    return false;
  end if;
  return exists (select 1 from public.profiles where phone = v_phone);
end $$;
revoke all on function public.is_phone_registered(text) from public;
grant  execute on function public.is_phone_registered(text) to anon, authenticated;

create or replace function public.set_initial_phone_if_missing(p_phone text)
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_row   public.profiles;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_row from public.profiles where id = auth.uid();
  if v_row.id is null then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_row.phone is not null then
    return v_row; -- 이미 있음: 덮어쓰지 않음
  end if;
  if v_phone is null then
    raise exception 'INVALID_PHONE' using errcode = '22023';
  end if;
  begin
    update public.profiles set phone = v_phone where id = auth.uid() returning * into v_row;
  exception when unique_violation then
    raise exception '이미 해당 휴대폰 번호로 가입된 계정이 존재합니다.' using errcode = '23505';
  end;
  return v_row;
end $$;
revoke all on function public.set_initial_phone_if_missing(text) from public, anon;
grant  execute on function public.set_initial_phone_if_missing(text) to authenticated;


-- ============================================================================
-- 3) 내 프로필 수정 / 탈퇴
--   phone 은 이 함수로 바꿀 수 없습니다(본인인증 경로 전용).
-- ============================================================================
create or replace function public.update_my_profile(
  p_name             text,
  p_nickname         text default null,
  p_notify_service   boolean default true,
  p_notify_marketing boolean default false
)
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  v_name     text := nullif(btrim(coalesce(p_name, '')), '');
  v_nickname text := nullif(btrim(coalesce(p_nickname, '')), '');
  v_row      public.profiles;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  if v_name is null then
    raise exception 'NAME_REQUIRED' using errcode = '22004';
  end if;
  if char_length(v_name) > 50 then
    raise exception 'NAME_TOO_LONG' using errcode = '22001';
  end if;
  if v_nickname is not null and char_length(v_nickname) not between 2 and 20 then
    raise exception 'NICKNAME_LENGTH' using errcode = '22023';
  end if;

  update public.profiles
     set name             = v_name,
         nickname         = v_nickname,
         notify_service   = coalesce(p_notify_service, true),
         notify_marketing = coalesce(p_notify_marketing, false)
   where id = auth.uid() and withdrawn_at is null
  returning * into v_row;

  if v_row.id is null then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
  return v_row;
end $$;
revoke all on function public.update_my_profile(text, text, boolean, boolean) from public, anon;
grant  execute on function public.update_my_profile(text, text, boolean, boolean) to authenticated;

-- 탈퇴 1단계: 개인정보를 지웁니다. 2단계(로그인 차단)는 delete-account Edge Function 이 합니다.
-- 이후 단계(심부름·헬퍼 테이블)가 생기면 그 마이그레이션이 이 함수를 확장합니다.
create or replace function public.deactivate_own_account()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  update public.profiles
     set name             = '탈퇴한 회원',
         nickname         = null,
         phone            = null,
         phone_verified_at = null,
         notify_service   = false,
         notify_marketing = false,
         withdrawn_at     = now()
   where id = auth.uid();
end $$;
revoke all on function public.deactivate_own_account() from public, anon;
grant  execute on function public.deactivate_own_account() to authenticated;


-- ============================================================================
-- 4) 관리자 행동 로그
-- ============================================================================
create table public.admin_logs (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.profiles(id),
  admin_name  text,   -- 기록 당시 이름/이메일(나중에 바뀌어도 "그때 누가 했는지" 보존)
  admin_email text,
  action_type text not null,
  target_type text,
  target_id   text,
  detail      jsonb,
  created_at  timestamptz not null default now()
);
create index admin_logs_created_at_idx  on public.admin_logs (created_at desc);
create index admin_logs_admin_id_idx    on public.admin_logs (admin_id);
create index admin_logs_action_type_idx on public.admin_logs (action_type);

alter table public.admin_logs enable row level security;
create policy admin_logs_select_admin on public.admin_logs
  for select to authenticated using (public.is_admin());
revoke all on public.admin_logs from anon, authenticated;
grant  select on public.admin_logs to authenticated;

create or replace function public.log_admin_action(
  p_action_type text,
  p_target_type text default null,
  p_target_id   text default null,
  p_detail      jsonb default null
)
returns public.admin_logs
language plpgsql security definer set search_path = public as $$
declare
  v_name  text;
  v_email text;
  v_row   public.admin_logs;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if coalesce(btrim(p_action_type), '') = '' then
    raise exception 'ACTION_TYPE_REQUIRED' using errcode = '22004';
  end if;
  select p.name, u.email into v_name, v_email
    from public.profiles p join auth.users u on u.id = p.id
   where p.id = auth.uid();
  insert into public.admin_logs (admin_id, admin_name, admin_email, action_type, target_type, target_id, detail)
  values (auth.uid(), v_name, v_email, p_action_type, p_target_type, p_target_id, p_detail)
  returning * into v_row;
  return v_row;
end $$;
revoke all on function public.log_admin_action(text, text, text, jsonb) from public, anon;
grant  execute on function public.log_admin_action(text, text, text, jsonb) to authenticated;


-- ============================================================================
-- 5) 최고관리자: 관리자 목록 / 지정 / 해제  (/super-admin 화면)
-- ============================================================================
create or replace function public.super_admin_list_admins()
returns table (id uuid, name text, email text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then
    raise exception 'NOT_SUPER_ADMIN' using errcode = '42501';
  end if;
  return query
    select p.id, p.name, u.email::text, p.role, p.created_at
      from public.profiles p join auth.users u on u.id = p.id
     where p.role in ('admin', 'super_admin')
     order by (p.role = 'super_admin') desc, p.created_at asc;
end $$;
revoke all on function public.super_admin_list_admins() from public, anon;
grant  execute on function public.super_admin_list_admins() to authenticated;

create or replace function public.super_admin_grant_admin(p_email text)
returns table (id uuid, name text, email text, role text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_target_id    uuid;
  v_target_name  text;
  v_current_role text;
begin
  if not public.is_super_admin() then
    raise exception 'NOT_SUPER_ADMIN' using errcode = '42501';
  end if;
  select u.id into v_target_id from auth.users u where lower(u.email) = lower(btrim(p_email));
  if v_target_id is null then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  select p.role, p.name into v_current_role, v_target_name from public.profiles p where p.id = v_target_id;
  if v_current_role = 'super_admin' then
    raise exception 'ALREADY_SUPER_ADMIN' using errcode = '22023';
  end if;
  if v_current_role = 'admin' then
    raise exception 'ALREADY_ADMIN' using errcode = '22023';
  end if;

  perform set_config('app.allow_role_change', 'on', true);
  update public.profiles as p set role = 'admin' where p.id = v_target_id;
  perform set_config('app.allow_role_change', 'off', true);

  perform public.log_admin_action('super_admin_grant_admin', 'profiles', v_target_id::text,
    jsonb_build_object('target_email', p_email, 'target_name', v_target_name));

  return query
    select p.id, p.name, u.email::text, p.role, p.created_at
      from public.profiles p join auth.users u on u.id = p.id
     where p.id = v_target_id;
end $$;
revoke all on function public.super_admin_grant_admin(text) from public, anon;
grant  execute on function public.super_admin_grant_admin(text) to authenticated;

create or replace function public.super_admin_revoke_admin(p_target_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_current_role text;
  v_target_name  text;
  v_target_email text;
begin
  if not public.is_super_admin() then
    raise exception 'NOT_SUPER_ADMIN' using errcode = '42501';
  end if;
  if p_target_id = auth.uid() then
    raise exception 'CANNOT_REVOKE_SELF' using errcode = '22023';
  end if;
  select p.role, p.name, u.email into v_current_role, v_target_name, v_target_email
    from public.profiles p join auth.users u on u.id = p.id
   where p.id = p_target_id;
  if v_current_role is null then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_current_role = 'super_admin' then
    raise exception 'CANNOT_REVOKE_SUPER_ADMIN' using errcode = '22023';
  end if;

  perform set_config('app.allow_role_change', 'on', true);
  update public.profiles as p set role = 'user' where p.id = p_target_id;
  perform set_config('app.allow_role_change', 'off', true);

  perform public.log_admin_action('super_admin_revoke_admin', 'profiles', p_target_id::text,
    jsonb_build_object('target_email', v_target_email, 'target_name', v_target_name));
end $$;
revoke all on function public.super_admin_revoke_admin(uuid) from public, anon;
grant  execute on function public.super_admin_revoke_admin(uuid) to authenticated;


-- ============================================================================
-- 6) 공지사항 (/notice 공개 목록, 관리자 작성)
--   메인 피드의 "자체 공지 배너"(단계 7)가 공지 글로 연결될 수 있습니다.
-- ============================================================================
create table public.notices (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 200),
  category     text not null default 'service' check (category in ('service', 'maintenance', 'event')),
  badge        text check (badge is null or badge in ('must', 'important')),
  pinned       boolean not null default false,
  body         text not null,
  is_published boolean not null default true,
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index notices_published_idx on public.notices (is_published, pinned desc, created_at desc);
create trigger notices_set_updated_at before update on public.notices
  for each row execute function public.set_updated_at();

alter table public.notices enable row level security;
create policy notices_select_published on public.notices
  for select to anon, authenticated using (is_published);
create policy notices_admin_all on public.notices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.notices from anon, authenticated;
grant  select on public.notices to anon, authenticated;
grant  insert, update, delete on public.notices to authenticated; -- RLS 가 관리자만 통과시킴

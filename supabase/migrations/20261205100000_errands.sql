-- =============================================================================
-- 단계 2: 심부름 핵심 — 종류(퀵버튼), 요청, 매칭 전 개인정보 분리, 반경 목록, 빈 동네 집계
--
-- 개인정보 원칙
--   * 공개 정보(errands)와 비공개 정보(errand_private)를 테이블째 나눕니다. RLS 는 행 단위라 한 테이블에 섞으면
--     칼럼 하나를 실수로 열 위험이 있기 때문입니다. 두 테이블 모두 화면에서 직접 읽을 수 없고 RPC 로만 접근합니다.
--   * 공개 위치는 약 300m 격자 칸의 중심(approx_location)만 저장·사용합니다. 거리도 100m 단위로 반올림하고
--     300m 미만은 '300m 이내'로만 알려 줍니다(여러 지점에서 거리를 재 집을 알아내는 삼각측량 방지).
--   * 공동현관 비밀번호는 Vault 키로 암호화해 저장하고, 거래가 끝나면 지웁니다
--     (취소·만료: 즉시 / 완료: errand_private_retention_days 일 뒤).
--   * 연락처는 따로 받지 않고 의뢰인 프로필의 휴대폰 번호를 매칭 뒤에만 보여 줍니다(단계 3).
--
-- 결제: 단계 2에서는 '만나서 직접 결제'만 받습니다. 안전결제(safe)는 단계 6에서 결제 흐름과 함께 엽니다.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 운영 설정 키 추가 (값 검증 함수에 규칙도 추가)
-- ----------------------------------------------------------------------------
create or replace function public.validate_platform_setting() returns trigger
language plpgsql set search_path = public as $$
declare
  v_num   numeric;
  v_other jsonb;
begin
  -- 1) 선언된 타입과 실제 JSON 타입 일치
  if new.value_type in ('number', 'integer') and jsonb_typeof(new.value) <> 'number' then
    raise exception 'SETTING_TYPE_MISMATCH: % 는 숫자여야 합니다', new.key using errcode = '22023';
  elsif new.value_type = 'boolean' and jsonb_typeof(new.value) <> 'boolean' then
    raise exception 'SETTING_TYPE_MISMATCH: % 는 true/false 여야 합니다', new.key using errcode = '22023';
  elsif new.value_type = 'text' and jsonb_typeof(new.value) <> 'string' then
    raise exception 'SETTING_TYPE_MISMATCH: % 는 문자열이어야 합니다', new.key using errcode = '22023';
  end if;
  if new.value_type in ('number', 'integer') then
    v_num := (new.value #>> '{}')::numeric;
    if new.value_type = 'integer' and v_num <> trunc(v_num) then
      raise exception 'SETTING_TYPE_MISMATCH: % 는 정수여야 합니다', new.key using errcode = '22023';
    end if;
  end if;

  -- 2) 키별 규칙
  case new.key
    when 'platform_fee_rate' then
      if v_num < 0 or v_num > 30 or v_num <> round(v_num, 2) then
        raise exception 'SETTING_OUT_OF_RANGE: 수수료율은 0~30%%, 소수 둘째 자리까지입니다' using errcode = '22023';
      end if;
    when 'min_fee_amount' then
      if v_num < 0 or v_num > 50000 then
        raise exception 'SETTING_OUT_OF_RANGE: 최소 수수료는 0~50,000원입니다' using errcode = '22023';
      end if;
    when 'errand_min_fee' then
      if v_num < 1000 or v_num > 100000 then
        raise exception 'SETTING_OUT_OF_RANGE: 최소 심부름비는 1,000~100,000원입니다' using errcode = '22023';
      end if;
    when 'errand_max_fee' then
      if v_num < 10000 or v_num > 1000000 then
        raise exception 'SETTING_OUT_OF_RANGE: 최대 심부름비는 10,000~1,000,000원입니다' using errcode = '22023';
      end if;
    when 'errand_fee_step' then
      if v_num not in (100, 500, 1000) then
        raise exception 'SETTING_OUT_OF_RANGE: 심부름비 단위는 100/500/1,000원 중 하나입니다' using errcode = '22023';
      end if;
    when 'errand_open_hours' then
      if v_num < 1 or v_num > 72 then
        raise exception 'SETTING_OUT_OF_RANGE: 모집 시간은 1~72시간입니다' using errcode = '22023';
      end if;
    when 'errand_max_open_per_user' then
      if v_num < 1 or v_num > 20 then
        raise exception 'SETTING_OUT_OF_RANGE: 동시에 모집할 수 있는 심부름 수는 1~20개입니다' using errcode = '22023';
      end if;
    when 'errand_max_daily_per_user' then
      if v_num < 1 or v_num > 100 then
        raise exception 'SETTING_OUT_OF_RANGE: 하루 등록 수는 1~100개입니다' using errcode = '22023';
      end if;
    when 'errand_private_retention_days' then
      if v_num < 1 or v_num > 30 then
        raise exception 'SETTING_OUT_OF_RANGE: 비공개 정보 보관 기간은 1~30일입니다' using errcode = '22023';
      end if;
    when 'auto_confirm_hours' then
      if v_num < 1 or v_num > 168 then
        raise exception 'SETTING_OUT_OF_RANGE: 자동 확정 시간은 1~168시간입니다' using errcode = '22023';
      end if;
    when 'payout_provider' then
      if (new.value #>> '{}') not in ('none', 'portone') then
        raise exception 'SETTING_OUT_OF_RANGE: payout_provider 는 none / portone 중 하나입니다' using errcode = '22023';
      end if;
    when 'safe_payment_enabled' then
      null;
    else
      raise exception 'UNKNOWN_SETTING_KEY: %', new.key using errcode = '22023';
  end case;

  -- 최소·최대 심부름비가 서로 뒤집히지 않게
  if new.key = 'errand_min_fee' then
    select value into v_other from public.platform_settings where key = 'errand_max_fee';
    if v_other is not null and v_num > (v_other #>> '{}')::numeric then
      raise exception 'SETTING_OUT_OF_RANGE: 최소 심부름비가 최대 심부름비보다 클 수 없습니다' using errcode = '22023';
    end if;
  elsif new.key = 'errand_max_fee' then
    select value into v_other from public.platform_settings where key = 'errand_min_fee';
    if v_other is not null and v_num < (v_other #>> '{}')::numeric then
      raise exception 'SETTING_OUT_OF_RANGE: 최대 심부름비가 최소 심부름비보다 작을 수 없습니다' using errcode = '22023';
    end if;
  end if;

  -- 3) 안전결제를 켜려면 정산 연동 대상이 지정돼 있어야 합니다.
  if new.key = 'safe_payment_enabled' and new.value = 'true'::jsonb then
    select value into v_other from public.platform_settings where key = 'payout_provider';
    if v_other is null or v_other = '"none"'::jsonb then
      raise exception 'SAFE_PAYMENT_REQUIRES_PROVIDER: 정산 연동(payout_provider)을 먼저 지정하세요' using errcode = '22023';
    end if;
  end if;
  if new.key = 'payout_provider' and new.value = '"none"'::jsonb then
    select value into v_other from public.platform_settings where key = 'safe_payment_enabled';
    if v_other = 'true'::jsonb then
      raise exception 'SAFE_PAYMENT_REQUIRES_PROVIDER: 안전결제를 먼저 끄세요' using errcode = '22023';
    end if;
  end if;

  new.updated_at := now();
  return new;
end $$;
revoke all on function public.validate_platform_setting() from public, anon, authenticated;

insert into public.platform_settings (key, value, value_type, is_public, label, description) values
  ('errand_max_fee',                '300000', 'integer', true,  '최대 심부름비(원)',
   '심부름 등록 시 제안할 수 있는 최고 금액. 잘못 입력한 큰 금액을 막습니다.'),
  ('errand_open_hours',             '24',     'integer', true,  '모집 시간(시간)',
   '매칭되지 않은 심부름이 자동으로 마감되기까지의 시간. 시간을 지정한 심부름은 그 시각에 마감됩니다.'),
  ('errand_max_open_per_user',      '3',      'integer', false, '동시 모집 한도(개)',
   '한 회원이 동시에 모집할 수 있는 심부름 수(도배 방지).'),
  ('errand_max_daily_per_user',     '10',     'integer', false, '하루 등록 한도(개)',
   '한 회원이 24시간 안에 등록할 수 있는 심부름 수(도배 방지).'),
  ('errand_private_retention_days', '7',      'integer', false, '비공개 정보 보관(일)',
   '거래 완료 후 동·호수·공동현관 비밀번호·메모를 지우기까지의 기간. 취소·마감된 심부름은 즉시 지웁니다.');


-- ----------------------------------------------------------------------------
-- 심부름 종류(퀵버튼) — 운영자가 이름·기본 금액·순서를 바꿀 수 있습니다.
-- ----------------------------------------------------------------------------
create table public.errand_categories (
  code         text primary key check (code ~ '^[a-z][a-z0-9_]{1,29}$'),
  label        text not null check (char_length(label) between 2 and 40),
  short_label  text not null check (char_length(short_label) between 2 and 12),
  description  text not null default '' check (char_length(description) <= 200),
  default_fee  integer not null check (default_fee > 0),
  icon         text not null default 'circle',
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  updated_at   timestamptz not null default now()
);
create trigger errand_categories_updated_at before update on public.errand_categories
  for each row execute function public.set_updated_at();

insert into public.errand_categories (code, label, short_label, description, default_fee, icon, sort_order) values
  ('trash',  '문 앞 분리수거 & 음식물 배출', '분리수거',
   '문 앞에 내놓은 재활용·음식물 쓰레기를 지정된 곳에 버려 드려요.', 5000, 'recycle', 10),
  ('pickup', '편의점·약국·동네 상가 픽업', '픽업',
   '가까운 편의점·약국·가게에서 물건을 받아 문 앞까지 전해 드려요.', 6000, 'shopping-bag', 20),
  ('heavy',  '무거운 짐 운반 & 박스 정리', '짐 운반',
   '생수·택배 상자처럼 무거운 짐을 옮기거나 빈 박스를 정리해 드려요.', 15000, 'package', 30);

alter table public.errand_categories enable row level security;
create policy errand_categories_select on public.errand_categories
  for select to anon, authenticated using (is_active or public.is_admin());
create policy errand_categories_admin_write on public.errand_categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.errand_categories from anon, authenticated;
grant select on public.errand_categories to anon, authenticated;
grant update (label, short_label, description, default_fee, icon, sort_order, is_active)
  on public.errand_categories to authenticated;   -- RLS 가 관리자만 통과시킴


-- ----------------------------------------------------------------------------
-- 심부름(공개 정보)
-- ----------------------------------------------------------------------------
create table public.errands (
  id                 uuid primary key default gen_random_uuid(),
  requester_id       uuid not null references public.profiles (id),
  category_code      text not null references public.errand_categories (code),
  description        text not null check (char_length(description) between 5 and 500),
  landmark           text check (landmark is null or char_length(landmark) between 1 and 40),
  fee                integer not null check (fee > 0),
  payment_method     text not null default 'direct' check (payment_method in ('direct', 'safe')),
  desired_time_type  text not null check (desired_time_type in ('asap', 'today', 'scheduled')),
  desired_at         timestamptz,
  region_code        text not null references public.regions (code),
  sigungu_code       text not null,
  approx_location    extensions.geography(point, 4326) not null,
  status             text not null default 'open'
                     check (status in ('open', 'matched', 'in_progress', 'completed', 'cancelled', 'expired')),
  expires_at         timestamptz not null,
  prohibited_ack_at  timestamptz not null,
  cancel_reason      text check (cancel_reason is null or char_length(cancel_reason) <= 200),
  closed_at          timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check ((desired_time_type = 'scheduled') = (desired_at is not null)),
  check ((status in ('completed', 'cancelled', 'expired')) = (closed_at is not null))
);
create index errands_open_location_idx on public.errands using gist (approx_location) where status = 'open';
create index errands_open_sigungu_idx on public.errands (sigungu_code, created_at desc) where status = 'open';
create index errands_requester_idx on public.errands (requester_id, created_at desc);
create index errands_open_expiry_idx on public.errands (expires_at) where status = 'open';
create trigger errands_updated_at before update on public.errands
  for each row execute function public.set_updated_at();

alter table public.errands enable row level security;   -- 정책 없음: RPC(SECURITY DEFINER)로만 접근
revoke all on public.errands from anon, authenticated;


-- ----------------------------------------------------------------------------
-- 심부름 비공개 정보 — 매칭 전에는 의뢰인 본인만
-- ----------------------------------------------------------------------------
create table public.errand_private (
  errand_id          uuid primary key references public.errands (id) on delete cascade,
  address_detail     text check (address_detail is null or char_length(address_detail) between 1 and 100),
  entrance_code_enc  bytea,
  private_note       text check (private_note is null or char_length(private_note) between 1 and 300),
  exact_location     extensions.geography(point, 4326),
  purged_at          timestamptz
);
alter table public.errand_private enable row level security;   -- 정책 없음
revoke all on public.errand_private from anon, authenticated;


-- ----------------------------------------------------------------------------
-- 공동현관 비밀번호 암호화 키 (Vault). 키는 DB 밖으로 나가지 않고, 아래 함수만 읽습니다.
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'errand_field_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'errand_field_key',
                                '심부름 비공개 필드(공동현관 비밀번호) 암호화 키 — 바꾸면 기존 값은 복호화할 수 없음');
  end if;
end $$;

create or replace function public.errand_field_key() returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_key text;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'errand_field_key';
  if v_key is null then
    raise exception 'ERRAND_KEY_MISSING' using errcode = 'P0001';
  end if;
  return v_key;
end $$;
revoke all on function public.errand_field_key() from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 내부 도우미
-- ----------------------------------------------------------------------------

-- 약 300m 격자 칸의 중심점 (EPSG:5179, 미터 좌표에서 계산)
create or replace function public.errand_approx_point(p extensions.geography) returns extensions.geography
language sql immutable set search_path = public, extensions as $$
  select st_transform(
           st_setsrid(st_makepoint(floor(st_x(m) / 300) * 300 + 150, floor(st_y(m) / 300) * 300 + 150), 5179),
           4326)::geography
    from (select st_transform(p::geometry, 5179) as m) t;
$$;
revoke all on function public.errand_approx_point(extensions.geography) from public, anon, authenticated;

-- 화면에 보여 줄 거리: 100m 단위 반올림, 300m 미만은 300
create or replace function public.errand_public_distance(p_m double precision) returns integer
language sql immutable as $$
  select case when p_m is null then null
              when p_m < 300 then 300
              else (round(p_m / 100) * 100)::int end;
$$;
revoke all on function public.errand_public_distance(double precision) from public, anon, authenticated;

-- 회원의 기준점: 저장한 현재 위치, 없으면 내 동네 중심
create or replace function public.errand_viewer_base(p_uid uuid)
returns table (point extensions.geography, region_code text, sigungu_code text, radius_m integer, has_exact boolean)
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(p.location, r.center), p.region_code, r.sigungu_code, p.search_radius_m, p.location is not null
    from public.profiles p
    join public.regions r on r.code = p.region_code
   where p.id = p_uid and p.withdrawn_at is null;
$$;
revoke all on function public.errand_viewer_base(uuid) from public, anon, authenticated;

-- 비공개 정보 지우기
create or replace function public.errand_purge_private(p_errand_ids uuid[]) returns void
language sql security definer set search_path = public as $$
  update public.errand_private
     set address_detail = null, entrance_code_enc = null, private_note = null, exact_location = null,
         purged_at = now()
   where errand_id = any (p_errand_ids) and purged_at is null;
$$;
revoke all on function public.errand_purge_private(uuid[]) from public, anon, authenticated;

-- 공개 정보를 jsonb 로 (목록·상세 공통 모양)
create or replace function public.errand_public_json(e public.errands, p_distance double precision, p_viewer uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id,
    'category_code', e.category_code,
    'category_label', c.label,
    'category_short_label', c.short_label,
    'category_icon', c.icon,
    'description', e.description,
    'landmark', e.landmark,
    'fee', e.fee,
    'payment_method', e.payment_method,
    'desired_time_type', e.desired_time_type,
    'desired_at', e.desired_at,
    'region_code', e.region_code,
    'region_name', r.name,
    'region_full_name', r.full_name,
    'status', e.status,
    'expires_at', e.expires_at,
    'created_at', e.created_at,
    'distance_m', public.errand_public_distance(p_distance),
    'is_mine', e.requester_id = p_viewer,
    'requester_nickname', coalesce(nullif(p.nickname, ''), '이웃')
  )
  from public.errand_categories c, public.regions r, public.profiles p
  where c.code = e.category_code and r.code = e.region_code and p.id = e.requester_id;
$$;
revoke all on function public.errand_public_json(public.errands, double precision, uuid) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 종류 목록 (누구나)
-- ----------------------------------------------------------------------------
create or replace function public.list_errand_categories()
returns table (code text, label text, short_label text, description text, default_fee integer, icon text)
language sql stable security definer set search_path = public as $$
  select code, label, short_label, description, default_fee, icon
    from public.errand_categories where is_active order by sort_order, code;
$$;
revoke all on function public.list_errand_categories() from public;
grant execute on function public.list_errand_categories() to anon, authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 심부름 등록
-- ----------------------------------------------------------------------------
create or replace function public.create_errand(
  p_category_code      text,
  p_description        text,
  p_fee                integer,
  p_desired_time_type  text,
  p_desired_at         timestamptz default null,
  p_landmark           text default null,
  p_address_detail     text default null,
  p_entrance_code      text default null,
  p_private_note       text default null,
  p_payment_method     text default 'direct',
  p_prohibited_ack     boolean default false
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid        uuid := auth.uid();
  v_profile    public.profiles;
  v_base       record;
  v_min        integer := (public.platform_setting('errand_min_fee') #>> '{}')::int;
  v_max        integer := (public.platform_setting('errand_max_fee') #>> '{}')::int;
  v_step       integer := (public.platform_setting('errand_fee_step') #>> '{}')::int;
  v_open_hours integer := (public.platform_setting('errand_open_hours') #>> '{}')::int;
  v_max_open   integer := (public.platform_setting('errand_max_open_per_user') #>> '{}')::int;
  v_max_daily  integer := (public.platform_setting('errand_max_daily_per_user') #>> '{}')::int;
  v_desc       text := nullif(btrim(p_description), '');
  v_landmark   text := nullif(btrim(p_landmark), '');
  v_address    text := nullif(btrim(p_address_detail), '');
  v_entrance   text := nullif(btrim(p_entrance_code), '');
  v_note       text := nullif(btrim(p_private_note), '');
  v_end_today  timestamptz;
  v_expires    timestamptz;
  v_id         uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null or v_profile.withdrawn_at is not null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if v_profile.phone is null then
    raise exception 'PHONE_REQUIRED: 연락받을 휴대폰 번호를 먼저 등록하세요' using errcode = 'P0001';
  end if;
  select * into v_base from public.errand_viewer_base(v_uid);
  if v_base.point is null then
    raise exception 'NO_LOCATION: 내 동네를 먼저 설정하세요' using errcode = 'P0001';
  end if;

  if not coalesce(p_prohibited_ack, false) then
    raise exception 'PROHIBITED_ACK_REQUIRED' using errcode = '22023';
  end if;
  if not exists (select 1 from public.errand_categories where code = p_category_code and is_active) then
    raise exception 'INVALID_CATEGORY' using errcode = '22023';
  end if;
  if v_desc is null or char_length(v_desc) < 5 or char_length(v_desc) > 500 then
    raise exception 'INVALID_DESCRIPTION: 할 일을 5~500자로 적어 주세요' using errcode = '22023';
  end if;
  if p_fee is null or p_fee < v_min or p_fee > v_max or p_fee % v_step <> 0 then
    raise exception 'INVALID_FEE: 심부름비는 %원~%원, %원 단위입니다', v_min, v_max, v_step using errcode = '22023';
  end if;
  if coalesce(p_payment_method, 'direct') <> 'direct' then
    -- 안전결제는 결제·정산 흐름(단계 6)과 함께 엽니다. 그 전에는 스위치와 관계없이 받지 않습니다.
    raise exception 'SAFE_PAYMENT_NOT_AVAILABLE: 지금은 만나서 직접 결제만 가능합니다' using errcode = '22023';
  end if;
  if char_length(v_landmark) > 40 then
    raise exception 'INVALID_LANDMARK: 근처 장소는 40자까지입니다' using errcode = '22023';
  end if;
  if char_length(v_address) > 100 or char_length(v_entrance) > 30 or char_length(v_note) > 300 then
    raise exception 'INVALID_PRIVATE_FIELD: 비공개 정보가 너무 깁니다' using errcode = '22023';
  end if;

  -- 희망 시간과 마감 시각
  v_end_today := (date_trunc('day', now() at time zone 'Asia/Seoul') + interval '1 day') at time zone 'Asia/Seoul';
  case p_desired_time_type
    when 'asap' then
      if p_desired_at is not null then raise exception 'INVALID_DESIRED_TIME' using errcode = '22023'; end if;
      v_expires := now() + make_interval(hours => v_open_hours);
    when 'today' then
      if p_desired_at is not null then raise exception 'INVALID_DESIRED_TIME' using errcode = '22023'; end if;
      v_expires := least(now() + make_interval(hours => v_open_hours), greatest(v_end_today, now() + interval '1 hour'));
    when 'scheduled' then
      if p_desired_at is null or p_desired_at < now() + interval '30 minutes' or p_desired_at > now() + interval '7 days' then
        raise exception 'INVALID_DESIRED_TIME: 희망 시각은 30분 뒤부터 7일 안으로 정해 주세요' using errcode = '22023';
      end if;
      v_expires := p_desired_at;
    else
      raise exception 'INVALID_DESIRED_TIME' using errcode = '22023';
  end case;

  -- 도배 방지
  perform pg_advisory_xact_lock(hashtextextended('create_errand:' || v_uid::text, 0));
  if (select count(*) from public.errands
       where requester_id = v_uid and status = 'open' and expires_at > now()) >= v_max_open then
    raise exception 'RATE_LIMITED_OPEN: 동시에 모집할 수 있는 심부름은 %개까지입니다', v_max_open using errcode = 'P0001';
  end if;
  if (select count(*) from public.errands
       where requester_id = v_uid and created_at > now() - interval '24 hours') >= v_max_daily then
    raise exception 'RATE_LIMITED_DAILY: 하루에 등록할 수 있는 심부름은 %개까지입니다', v_max_daily using errcode = 'P0001';
  end if;

  insert into public.errands (requester_id, category_code, description, landmark, fee, payment_method,
                              desired_time_type, desired_at, region_code, sigungu_code, approx_location,
                              expires_at, prohibited_ack_at)
  values (v_uid, p_category_code, v_desc, v_landmark, p_fee, 'direct',
          p_desired_time_type, p_desired_at, v_base.region_code, v_base.sigungu_code,
          public.errand_approx_point(v_base.point), v_expires, now())
  returning id into v_id;

  insert into public.errand_private (errand_id, address_detail, entrance_code_enc, private_note, exact_location)
  values (v_id, v_address,
          case when v_entrance is null then null else pgp_sym_encrypt(v_entrance, public.errand_field_key()) end,
          v_note,
          case when v_base.has_exact then v_base.point end);

  return v_id;
end $$;
revoke all on function public.create_errand(text, text, integer, text, timestamptz, text, text, text, text, text, boolean)
  from public, anon;
grant execute on function public.create_errand(text, text, integer, text, timestamptz, text, text, text, text, text, boolean)
  to authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 내 주변 심부름 — 반경 안 + (반경 안이 5개 미만이면) 같은 시/군/구의 조금 먼 심부름
-- ----------------------------------------------------------------------------
create or replace function public.errands_nearby(
  p_radius_m      integer default null,
  p_category_code text default null,
  p_limit         integer default 30
) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_uid    uuid := auth.uid();
  v_base   record;
  v_radius integer;
  v_limit  integer := least(greatest(coalesce(p_limit, 30), 1), 50);
  v_near   jsonb;
  v_extra  jsonb := '[]'::jsonb;
  v_count  integer;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  select * into v_base from public.errand_viewer_base(v_uid);
  if v_base.point is null then
    raise exception 'NO_LOCATION: 내 동네를 먼저 설정하세요' using errcode = 'P0001';
  end if;
  v_radius := least(greatest(coalesce(p_radius_m, v_base.radius_m, 3000), 1000), 5000);

  select coalesce(jsonb_agg(public.errand_public_json(e, d.dist, v_uid) || jsonb_build_object('is_nearby', true)
                            order by e.created_at desc), '[]'::jsonb),
         count(*)
    into v_near, v_count
    from (select e.*, st_distance(e.approx_location, v_base.point) as dist
            from public.errands e
            join public.profiles rq on rq.id = e.requester_id and rq.withdrawn_at is null
           where e.status = 'open' and e.expires_at > now()
             and st_dwithin(e.approx_location, v_base.point, v_radius)
             and (p_category_code is null or e.category_code = p_category_code)
           order by e.created_at desc
           limit v_limit) d
    join public.errands e on e.id = d.id;

  if v_count < 5 and v_count < v_limit then
    select coalesce(jsonb_agg(public.errand_public_json(e, d.dist, v_uid) || jsonb_build_object('is_nearby', false)
                              order by d.dist), '[]'::jsonb)
      into v_extra
      from (select e.id, st_distance(e.approx_location, v_base.point) as dist
              from public.errands e
              join public.profiles rq on rq.id = e.requester_id and rq.withdrawn_at is null
             where e.status = 'open' and e.expires_at > now()
               and e.sigungu_code = v_base.sigungu_code
               and not st_dwithin(e.approx_location, v_base.point, v_radius)
               and (p_category_code is null or e.category_code = p_category_code)
             order by st_distance(e.approx_location, v_base.point)
             limit v_limit - v_count) d
      join public.errands e on e.id = d.id;
  end if;

  return jsonb_build_object(
    'radius_m', v_radius,
    'region_code', v_base.region_code,
    'basis', case when v_base.has_exact then 'point' else 'region' end,
    'items', v_near || v_extra
  );
end $$;
revoke all on function public.errands_nearby(integer, text, integer) from public, anon;
grant execute on function public.errands_nearby(integer, text, integer) to authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 심부름 상세(공개 정보). 모집 중인 글은 로그인한 회원 누구나, 그 밖의 상태는 의뢰인만.
-- ----------------------------------------------------------------------------
create or replace function public.errand_detail(p_errand_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_uid  uuid := auth.uid();
  v_e    public.errands;
  v_base record;
  v_priv public.errand_private;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  select e.* into v_e from public.errands e
    join public.profiles rq on rq.id = e.requester_id and rq.withdrawn_at is null
   where e.id = p_errand_id;
  if v_e.id is null
     or (v_e.requester_id <> v_uid and not (v_e.status = 'open' and v_e.expires_at > now())) then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;

  select * into v_base from public.errand_viewer_base(v_uid);
  select * into v_priv from public.errand_private where errand_id = v_e.id;

  return public.errand_public_json(v_e, st_distance(v_e.approx_location, v_base.point), v_uid)
      || jsonb_build_object(
           -- 비공개 항목은 값 대신 '있는지'만 알려 줍니다(화면에 '매칭 후 공개' 줄을 그리기 위해).
           'has_address_detail', v_priv.address_detail is not null,
           'has_entrance_code',  v_priv.entrance_code_enc is not null,
           'has_private_note',   v_priv.private_note is not null,
           'closed_at', v_e.closed_at,
           'cancel_reason', case when v_e.requester_id = v_uid then v_e.cancel_reason end);
end $$;
revoke all on function public.errand_detail(uuid) from public, anon;
grant execute on function public.errand_detail(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 비공개 정보 — 지금은 의뢰인 본인만. (단계 3: 매칭된 헬퍼에게도 공개)
-- ----------------------------------------------------------------------------
create or replace function public.get_errand_private(p_errand_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_uid  uuid := auth.uid();
  v_e    public.errands;
  v_priv public.errand_private;
  v_phone text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  select * into v_e from public.errands where id = p_errand_id;
  if v_e.id is null or v_e.requester_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into v_priv from public.errand_private where errand_id = v_e.id;
  select phone into v_phone from public.profiles where id = v_e.requester_id;
  return jsonb_build_object(
    'address_detail', v_priv.address_detail,
    'entrance_code', case when v_priv.entrance_code_enc is null then null
                          else pgp_sym_decrypt(v_priv.entrance_code_enc, public.errand_field_key()) end,
    'private_note', v_priv.private_note,
    'contact_phone', v_phone,
    'purged_at', v_priv.purged_at
  );
end $$;
revoke all on function public.get_errand_private(uuid) from public, anon;
grant execute on function public.get_errand_private(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 내가 올린 심부름
-- ----------------------------------------------------------------------------
create or replace function public.my_errands(p_limit integer default 50) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(public.errand_public_json(e, null, auth.uid())
                            || jsonb_build_object('closed_at', e.closed_at)
                            order by e.created_at desc), '[]'::jsonb)
    from (select * from public.errands where requester_id = auth.uid()
           order by created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 100)) e;
$$;
revoke all on function public.my_errands(integer) from public, anon;
grant execute on function public.my_errands(integer) to authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 심부름 취소 (의뢰인, 모집 중일 때만). 비공개 정보는 바로 지웁니다.
-- ----------------------------------------------------------------------------
create or replace function public.cancel_errand(p_errand_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_e   public.errands;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  select * into v_e from public.errands where id = p_errand_id for update;
  if v_e.id is null or v_e.requester_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_e.status <> 'open' then
    raise exception 'INVALID_STATUS: 모집 중인 심부름만 취소할 수 있습니다' using errcode = 'P0001';
  end if;
  update public.errands
     set status = 'cancelled', closed_at = now(),
         cancel_reason = left(nullif(btrim(p_reason), ''), 200)
   where id = v_e.id;
  perform public.errand_purge_private(array[v_e.id]);
end $$;
revoke all on function public.cancel_errand(uuid, text) from public, anon;
grant execute on function public.cancel_errand(uuid, text) to authenticated;


-- ----------------------------------------------------------------------------
-- 동네 요약 (빈 동네 공유 화면, 비로그인도) — 이웃 수가 5명 미만이면 숫자를 숨깁니다.
-- ----------------------------------------------------------------------------
create or replace function public.region_neighbor_summary(p_region_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_r         public.regions;
  v_neighbors integer;
  v_open      integer;
begin
  select * into v_r from public.regions where code = p_region_code and level = 3 and is_active;
  if v_r.code is null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  select count(*) into v_neighbors from public.profiles where region_code = v_r.code and withdrawn_at is null;
  select count(*) into v_open from public.errands
   where region_code = v_r.code and status = 'open' and expires_at > now();
  return jsonb_build_object(
    'code', v_r.code,
    'name', v_r.name,
    'full_name', v_r.full_name,
    'neighbors', case when v_neighbors >= 5 then v_neighbors end,
    'open_errands', v_open
  );
end $$;
revoke all on function public.region_neighbor_summary(text) from public;
grant execute on function public.region_neighbor_summary(text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 정기 작업: 모집 마감, 비공개 정보 삭제
-- ----------------------------------------------------------------------------
create or replace function public.expire_open_errands() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
begin
  with x as (
    update public.errands set status = 'expired', closed_at = now()
     where status = 'open' and expires_at <= now()
    returning id
  ) select coalesce(array_agg(id), '{}') into v_ids from x;
  perform public.errand_purge_private(v_ids);
  return coalesce(array_length(v_ids, 1), 0);
end $$;
revoke all on function public.expire_open_errands() from public, anon, authenticated;

create or replace function public.purge_closed_errand_private() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_days integer := (public.platform_setting('errand_private_retention_days') #>> '{}')::int;
  v_ids  uuid[];
begin
  select coalesce(array_agg(e.id), '{}') into v_ids
    from public.errands e join public.errand_private p on p.errand_id = e.id
   where p.purged_at is null and e.closed_at is not null
     and (e.status in ('cancelled', 'expired') or e.closed_at < now() - make_interval(days => v_days));
  perform public.errand_purge_private(v_ids);
  return coalesce(array_length(v_ids, 1), 0);
end $$;
revoke all on function public.purge_closed_errand_private() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('errands-expire', '*/5 * * * *', 'select public.expire_open_errands()');
select cron.schedule('errands-purge-private', '17 * * * *', 'select public.purge_closed_errand_private()');


-- ----------------------------------------------------------------------------
-- 탈퇴: 모집 중인 심부름을 닫고 비공개 정보를 지웁니다.
-- ----------------------------------------------------------------------------
create or replace function public.close_errands_on_withdraw() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
begin
  if new.withdrawn_at is not null and old.withdrawn_at is null then
    with x as (
      update public.errands set status = 'cancelled', closed_at = now(), cancel_reason = '회원 탈퇴'
       where requester_id = new.id and status = 'open'
      returning id
    ) select coalesce(array_agg(id), '{}') into v_ids from x;
    perform public.errand_purge_private(v_ids);
  end if;
  return new;
end $$;
revoke all on function public.close_errands_on_withdraw() from public, anon, authenticated;
create trigger profiles_close_errands_on_withdraw after update of withdrawn_at on public.profiles
  for each row execute function public.close_errands_on_withdraw();

-- ============================================================================
-- 동네 심부름 플랫폼 — 운영 설정 (5/5)
--
--   수수료율·최소 수수료·안전결제 스위치처럼 운영자가 바꾸는 값은 코드에 하드코딩하지 않고 여기에 둡니다
--   (CLAUDE.md 원칙 3). 값 변경은 admin_update_platform_setting() RPC 로만 가능하고, 바꿀 때마다
--   admin_logs 에 이전 값/새 값이 남습니다. 값 검증은 트리거가 하므로 SQL Editor 로 직접 바꿔도 같은
--   규칙이 적용됩니다.
--
--   ⚠ 수수료 스냅샷 원칙: 거래에 적용할 수수료는 "결제 시점"의 값을 결제 행(단계 6 errand_payments)에
--     복사해 두고 정산은 그 값으로 합니다. 진행 중인 거래가 나중의 설정 변경에 영향받지 않게 하려는 것입니다.
--
--   ⚠ 안전결제(safe_payment_enabled)는 기본 OFF 입니다. PG 에스크로/지급대행 계약이 확인되고
--     payout_provider 가 'none' 이 아닐 때만 켤 수 있습니다(트리거가 막음). 꺼져 있는 동안 모든 거래는
--     [만나서 직접 결제]로만 진행됩니다.
-- ============================================================================

create table public.platform_settings (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value       jsonb not null,
  value_type  text not null check (value_type in ('number', 'integer', 'boolean', 'text')),
  is_public   boolean not null default false,   -- true 면 비로그인 화면에도 공개(get_public_settings)
  label       text not null,                    -- 어드민 화면 표시 이름
  description text not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id)
);

comment on table public.platform_settings is '운영 설정(수수료·안전결제 스위치 등). 변경은 admin_update_platform_setting() 으로만.';


-- ----------------------------------------------------------------------------
-- 값 검증 — 키마다 타입·범위를 강제합니다. 새 키를 추가할 때는 이 함수에 규칙도 추가하세요.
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
    when 'platform_fee_rate' then          -- 안전결제 수수료율(%), 소수 둘째 자리까지
      if v_num < 0 or v_num > 30 or v_num <> round(v_num, 2) then
        raise exception 'SETTING_OUT_OF_RANGE: 수수료율은 0~30%%, 소수 둘째 자리까지입니다' using errcode = '22023';
      end if;
    when 'min_fee_amount' then             -- 소액 거래 최소 수수료(원)
      if v_num < 0 or v_num > 50000 then
        raise exception 'SETTING_OUT_OF_RANGE: 최소 수수료는 0~50,000원입니다' using errcode = '22023';
      end if;
    when 'errand_min_fee' then             -- 심부름비 하한(원)
      if v_num < 1000 or v_num > 100000 then
        raise exception 'SETTING_OUT_OF_RANGE: 최소 심부름비는 1,000~100,000원입니다' using errcode = '22023';
      end if;
    when 'errand_fee_step' then            -- 심부름비 단위(원)
      if v_num not in (100, 500, 1000) then
        raise exception 'SETTING_OUT_OF_RANGE: 심부름비 단위는 100/500/1,000원 중 하나입니다' using errcode = '22023';
      end if;
    when 'auto_confirm_hours' then         -- 완료 사진 등록 후 자동 구매확정까지(시간)
      if v_num < 1 or v_num > 168 then
        raise exception 'SETTING_OUT_OF_RANGE: 자동 확정 시간은 1~168시간입니다' using errcode = '22023';
      end if;
    when 'payout_provider' then            -- 안전결제 정산(에스크로/지급대행) 연동 대상
      if (new.value #>> '{}') not in ('none', 'portone') then
        raise exception 'SETTING_OUT_OF_RANGE: payout_provider 는 none / portone 중 하나입니다' using errcode = '22023';
      end if;
    when 'safe_payment_enabled' then
      null; -- 아래 교차 검사
    else
      raise exception 'UNKNOWN_SETTING_KEY: %', new.key using errcode = '22023';
  end case;

  -- 3) 교차 검사: 안전결제를 켜려면 정산 연동 대상이 지정돼 있어야 합니다.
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

create trigger platform_settings_validate before insert or update on public.platform_settings
  for each row execute function public.validate_platform_setting();


-- ----------------------------------------------------------------------------
-- 초기값
-- ----------------------------------------------------------------------------
insert into public.platform_settings (key, value, value_type, is_public, label, description) values
  ('platform_fee_rate',    '0',       'number',  true,  '안전결제 수수료율(%)',
   '안전결제 거래 금액에서 떼는 플랫폼 수수료 비율. 결제 시점 값이 그 거래에 고정됩니다.'),
  ('min_fee_amount',       '0',       'integer', true,  '최소 수수료(원)',
   '수수료율로 계산한 금액이 이보다 작으면 이 금액을 수수료로 받습니다(거래 금액을 넘지 않음).'),
  ('payout_provider',      '"none"',  'text',    false, '정산 연동',
   '안전결제 정산(에스크로/지급대행) 연동 대상. PG 계약 전에는 none 입니다.'),
  ('safe_payment_enabled', 'false',   'boolean', true,  '안전결제 사용',
   '켜면 심부름 등록 시 [앱 내 안전결제]를 고를 수 있습니다. 정산 연동이 지정된 뒤에만 켤 수 있습니다.'),
  ('errand_min_fee',       '5000',    'integer', true,  '최소 심부름비(원)',
   '심부름 등록 시 제안할 수 있는 최저 금액.'),
  ('errand_fee_step',      '1000',    'integer', true,  '심부름비 단위(원)',
   '심부름비는 이 단위로만 올릴 수 있습니다.'),
  ('auto_confirm_hours',   '24',      'integer', true,  '자동 구매확정(시간)',
   '헬퍼가 완료 사진을 올린 뒤 의뢰인의 이의 제기가 없으면 이 시간 후 자동으로 거래가 완료됩니다.');


-- ----------------------------------------------------------------------------
-- 접근 권한 — 관리자는 전체 조회, 일반 화면은 get_public_settings() 로 공개 항목만.
-- ----------------------------------------------------------------------------
alter table public.platform_settings enable row level security;
create policy platform_settings_select_admin on public.platform_settings
  for select to authenticated using (public.is_admin());
revoke all on public.platform_settings from anon, authenticated;
grant  select on public.platform_settings to authenticated;

create or replace function public.get_public_settings()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.platform_settings where is_public;
$$;
revoke all on function public.get_public_settings() from public;
grant  execute on function public.get_public_settings() to anon, authenticated;

-- 서버 함수(RPC·Edge Function)가 쓰는 내부 조회 — 키가 없으면 오류(조용히 0 으로 계산되는 사고 방지)
create or replace function public.platform_setting(p_key text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  select value into v from public.platform_settings where key = p_key;
  if v is null then
    raise exception 'UNKNOWN_SETTING_KEY: %', p_key using errcode = 'P0002';
  end if;
  return v;
end $$;
revoke all on function public.platform_setting(text) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 관리자: 설정 변경 (이전/새 값 로그)
-- ----------------------------------------------------------------------------
create or replace function public.admin_update_platform_setting(p_key text, p_value jsonb)
returns public.platform_settings
language plpgsql security definer set search_path = public as $$
declare
  v_old public.platform_settings;
  v_new public.platform_settings;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  select * into v_old from public.platform_settings where key = p_key for update;
  if v_old.key is null then
    raise exception 'UNKNOWN_SETTING_KEY: %', p_key using errcode = 'P0002';
  end if;
  if v_old.value = p_value then
    return v_old;
  end if;

  update public.platform_settings
     set value = p_value, updated_by = auth.uid()
   where key = p_key
  returning * into v_new;

  perform public.log_admin_action('update_platform_setting', 'platform_settings', p_key,
    jsonb_build_object('before', v_old.value, 'after', v_new.value));
  return v_new;
end $$;
revoke all on function public.admin_update_platform_setting(text, jsonb) from public, anon;
grant  execute on function public.admin_update_platform_setting(text, jsonb) to authenticated;


-- ----------------------------------------------------------------------------
-- 수수료 계산
--   compute_platform_fee: 순수 계산(값을 넣으면 항상 같은 결과) — 결제 시점 스냅샷 값으로 정산할 때 사용
--   quote_platform_fee:   현재 설정값으로 계산(결제 화면 안내용)
--
--   fee    = min(금액, max(floor(금액 × 수수료율 / 100), 최소 수수료))
--   payout = 금액 − fee        (fee + payout 은 항상 금액과 정확히 같습니다)
-- ----------------------------------------------------------------------------
create or replace function public.compute_platform_fee(p_amount integer, p_fee_rate numeric, p_min_fee integer)
returns table (amount integer, fee_rate numeric, min_fee integer, fee integer, payout integer)
language plpgsql immutable set search_path = public as $$
declare
  v_fee integer;
begin
  if p_amount is null or p_amount < 0 then
    raise exception 'INVALID_AMOUNT' using errcode = '22023';
  end if;
  if p_fee_rate is null or p_fee_rate < 0 or p_fee_rate > 100 or p_min_fee is null or p_min_fee < 0 then
    raise exception 'INVALID_FEE_SETTING' using errcode = '22023';
  end if;
  v_fee := least(p_amount, greatest(floor(p_amount * p_fee_rate / 100)::integer, p_min_fee));
  return query select p_amount, p_fee_rate, p_min_fee, v_fee, p_amount - v_fee;
end $$;
revoke all on function public.compute_platform_fee(integer, numeric, integer) from public;
grant  execute on function public.compute_platform_fee(integer, numeric, integer) to anon, authenticated;

create or replace function public.quote_platform_fee(p_amount integer)
returns table (amount integer, fee_rate numeric, min_fee integer, fee integer, payout integer)
language sql stable security definer set search_path = public as $$
  select * from public.compute_platform_fee(
    p_amount,
    (public.platform_setting('platform_fee_rate') #>> '{}')::numeric,
    (public.platform_setting('min_fee_amount') #>> '{}')::integer
  );
$$;
revoke all on function public.quote_platform_fee(integer) from public;
grant  execute on function public.quote_platform_fee(integer) to anon, authenticated;

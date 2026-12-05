-- ============================================================================
-- 동네 심부름 플랫폼 — 회원 동네·위치 (4/5)
--
--   region_code      내 동네(읍/면/동). 피드·배너·fallback 의 기준.
--   location         내 기준 위치(정확한 좌표). 위치정보 이용 동의가 있을 때만 저장합니다.
--                    본인만 읽을 수 있고(profiles RLS), 다른 회원에게는 절대 내보내지 않습니다.
--   search_radius_m  피드 노출 반경(기본값은 platform_settings.default_search_radius_m, 화면은 2km/3km 선택).
--
--   좌표가 없으면(동의 안 함 / 동만 고름) 피드는 동네 대표 지점·행정동·시군구 기준으로 fallback 합니다(단계 2).
--
--   ⚠ 위치정보법: 정확한 좌표를 수집·이용하려면 위치기반서비스사업 신고와 위치정보 이용약관 동의가
--     필요합니다. location_consent_at 은 그 동의 시각이며, clear_my_location() 으로 철회합니다.
-- ============================================================================

alter table public.profiles
  add column region_code         text references public.regions(code),
  add column location            extensions.geography(Point, 4326),
  add column search_radius_m     integer not null default 3000 check (search_radius_m between 1000 and 5000),
  add column location_consent_at timestamptz,
  add column location_updated_at timestamptz,
  add constraint profiles_location_requires_consent check (location is null or location_consent_at is not null);

create index profiles_region_idx on public.profiles (region_code);

-- 정확한 좌표(location)는 API 로 직접 읽을 수 없게 컬럼 단위로 막습니다 — 관리자도 마찬가지.
-- 본인은 get_my_location() 으로만 봅니다. (새 컬럼을 추가하면 아래 목록에도 넣어야 API 로 보입니다.)
revoke select on public.profiles from authenticated;
grant select (id, role, name, nickname, phone, phone_verified_at, notify_service, notify_marketing, withdrawn_at,
              created_at, updated_at, region_code, search_radius_m, location_consent_at, location_updated_at)
  on public.profiles to authenticated;


-- ----------------------------------------------------------------------------
-- 내 동네·위치 조회 (본인)
-- ----------------------------------------------------------------------------
create or replace function public.get_my_location()
returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
           'region_code',         p.region_code,
           'region_name',         r.name,
           'region_full_name',    r.full_name,
           'sigungu_code',        r.sigungu_code,
           'sido_code',           r.sido_code,
           'has_point',           p.location is not null,
           'lat',                 case when p.location is null then null else round(st_y(p.location::geometry)::numeric, 6) end,
           'lng',                 case when p.location is null then null else round(st_x(p.location::geometry)::numeric, 6) end,
           'search_radius_m',     p.search_radius_m,
           'location_consent_at', p.location_consent_at,
           'location_updated_at', p.location_updated_at
         )
    from public.profiles p
    left join public.regions r on r.code = p.region_code
   where p.id = auth.uid();
$$;
revoke all on function public.get_my_location() from public, anon;
grant  execute on function public.get_my_location() to authenticated;


-- ----------------------------------------------------------------------------
-- 내 동네·위치 설정
--   (a) 좌표만:        좌표가 속한 읍/면/동을 내 동네로 지정
--   (b) 동만:          그 동을 내 동네로 지정합니다. 다른 동으로 바꾸면 예전 좌표는 지웁니다(다른 동의
--                      좌표가 남지 않게). 같은 동이면(반경만 바꾸는 경우 등) 좌표를 그대로 둡니다.
--   (c) 좌표 + 동:     좌표가 그 동 경계에서 3km 이내여야 합니다(엉뚱한 동 지정 방지)
--   좌표를 저장하려면 이번 요청에서 동의(p_location_consent=true)했거나 이미 동의한 상태여야 합니다.
-- ----------------------------------------------------------------------------
create or replace function public.set_my_location(
  p_region_code      text default null,
  p_lat              double precision default null,
  p_lng              double precision default null,
  p_radius_m         integer default null,
  p_location_consent boolean default false
)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_profile  public.profiles;
  v_point    geometry;
  v_region   public.regions;
  v_detected text;
  v_radius   integer;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  select * into v_profile from public.profiles where id = auth.uid() and withdrawn_at is null for update;
  if v_profile.id is null then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if (p_lat is null) <> (p_lng is null) then
    raise exception 'POINT_INCOMPLETE' using errcode = '22023';
  end if;
  if p_lat is null and p_region_code is null then
    raise exception 'REGION_OR_POINT_REQUIRED' using errcode = '22004';
  end if;

  if p_lat is not null then
    if not coalesce(p_location_consent, false) and v_profile.location_consent_at is null then
      raise exception 'LOCATION_CONSENT_REQUIRED' using errcode = '42501';
    end if;
    if p_lat not between 32 and 39.5 or p_lng not between 124 and 132 then
      raise exception 'POINT_OUT_OF_RANGE' using errcode = '22023';
    end if;
    v_point := st_setsrid(st_makepoint(p_lng, p_lat), 4326);
    select code into v_detected from public.region_at_point(p_lat, p_lng);
  end if;

  if p_region_code is not null then
    select * into v_region from public.regions where code = p_region_code;
    if v_region.code is null or v_region.level <> 3 or not v_region.is_active then
      raise exception 'INVALID_REGION' using errcode = '22023';
    end if;
    if v_point is not null and v_detected is distinct from v_region.code
       and not st_dwithin(v_region.boundary::geography, v_point::geography, 3000) then
      raise exception 'REGION_POINT_MISMATCH' using errcode = '22023';
    end if;
  else
    if v_detected is null then
      raise exception 'REGION_NOT_FOUND_AT_POINT' using errcode = 'P0002';
    end if;
    select * into v_region from public.regions where code = v_detected;
  end if;

  v_radius := coalesce(p_radius_m, v_profile.search_radius_m);
  if v_radius not between 1000 and 5000 then
    raise exception 'INVALID_RADIUS' using errcode = '22023';
  end if;

  update public.profiles
     set region_code         = v_region.code,
         location            = case
                                 when v_point is not null then v_point::geography
                                 when v_region.code = v_profile.region_code then location
                                 else null
                               end,
         search_radius_m     = v_radius,
         location_consent_at = case
                                 when v_point is not null then coalesce(location_consent_at, now())
                                 else location_consent_at
                               end,
         location_updated_at = now()
   where id = auth.uid();

  return public.get_my_location();
end $$;
revoke all on function public.set_my_location(text, double precision, double precision, integer, boolean) from public, anon;
grant  execute on function public.set_my_location(text, double precision, double precision, integer, boolean) to authenticated;


-- 위치정보 이용 동의 철회 — 정확한 좌표와 동의 기록을 지웁니다(동네 코드는 유지).
create or replace function public.clear_my_location()
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  update public.profiles
     set location = null, location_consent_at = null, location_updated_at = now()
   where id = auth.uid();
  return public.get_my_location();
end $$;
revoke all on function public.clear_my_location() from public, anon;
grant  execute on function public.clear_my_location() to authenticated;


-- 탈퇴 시 위치 정보도 지우도록 확장
create or replace function public.deactivate_own_account()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '28000';
  end if;
  update public.profiles
     set name                = '탈퇴한 회원',
         nickname            = null,
         phone               = null,
         phone_verified_at   = null,
         notify_service      = false,
         notify_marketing    = false,
         region_code         = null,
         location            = null,
         location_consent_at = null,
         location_updated_at = now(),
         withdrawn_at        = now()
   where id = auth.uid();
end $$;
revoke all on function public.deactivate_own_account() from public, anon;
grant  execute on function public.deactivate_own_account() to authenticated;

-- ============================================================================
-- 동네 심부름 플랫폼 — 전국 행정구역 (2/5)
--
--   level 1 시/도(코드 2자리) → level 2 시/군/구(5자리) → level 3 읍/면/동(행정동, 10자리)
--   코드는 행정안전부 행정동 코드(adm_cd2) 체계이며, 카카오 로컬 API coord2regioncode 의
--   region_type = 'H'(행정동) code 와 같습니다.
--
--   데이터는 다음 마이그레이션(…_regions_data.sql)이 넣습니다. 그 파일은
--   scripts/regions/build-regions-migration.sh 로 다시 만들 수 있습니다(출처·라이선스는 그 스크립트 참고).
--
--   행정동이 통폐합되면 새 데이터 버전으로 upsert 하고, 사라진 동은 지우지 않고 is_active = false 로
--   둡니다 — 회원 위치·심부름 글이 옛 코드를 참조하고 있을 수 있기 때문입니다.
-- ============================================================================

create table public.regions (
  code          text primary key,
  level         smallint not null check (level in (1, 2, 3)),
  parent_code   text references public.regions(code),
  sido_code     text not null,
  sigungu_code  text,
  name          text not null,   -- 이 단계 이름: '인천광역시' / '남동구' / '구월1동'
  full_name     text not null,   -- '인천광역시 남동구 구월1동'
  center_lat    double precision not null check (center_lat between 32 and 39.5),
  center_lng    double precision not null check (center_lng between 124 and 132),
  -- 대표 지점(경계 안쪽 점, ST_PointOnSurface). 좌표가 없는 회원·글의 fallback 기준점으로 씁니다.
  center        extensions.geography(Point, 4326)
                generated always as (extensions.st_setsrid(extensions.st_makepoint(center_lng, center_lat), 4326)::extensions.geography) stored,
  -- 읍/면/동 경계(약 50m 단순화). 좌표 → 동네 판정(region_at_point)에 씁니다. 상위 단계는 null.
  boundary      extensions.geometry(MultiPolygon, 4326),
  is_active     boolean not null default true,
  data_version  text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint regions_code_format check (
    (level = 1 and code ~ '^\d{2}$' and parent_code is null) or
    (level = 2 and code ~ '^\d{5}$' and parent_code = left(code, 2)) or
    (level = 3 and code ~ '^\d{10}$' and parent_code = left(code, 5))
  ),
  constraint regions_boundary_only_emd check (boundary is null or level = 3)
);

comment on table public.regions is '전국 행정구역(시/도·시/군/구·읍/면/동). 출처: 통계청 SGIS 행정동 경계(공공누리 1유형), vuski/admdongkor(CC BY 4.0) 가공.';

create index regions_parent_idx   on public.regions (parent_code) where is_active;
create index regions_level_idx    on public.regions (level) where is_active;
create index regions_center_gix   on public.regions using gist (center);
create index regions_boundary_gix on public.regions using gist (boundary);

create trigger regions_set_updated_at before update on public.regions
  for each row execute function public.set_updated_at();

-- 공개 참조 데이터 — 누구나 읽을 수 있지만, 무거운 geometry 컬럼은 API 로 내보내지 않습니다.
alter table public.regions enable row level security;
create policy regions_select_all on public.regions for select to anon, authenticated using (true);
revoke all on public.regions from anon, authenticated;
grant select (code, level, parent_code, sido_code, sigungu_code, name, full_name, center_lat, center_lng, is_active)
  on public.regions to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 단계별 선택 목록: 부모 코드가 없으면 시/도, 있으면 그 하위 목록
-- ----------------------------------------------------------------------------
create or replace function public.region_children(p_parent_code text default null)
returns table (code text, level smallint, name text, full_name text, center_lat double precision, center_lng double precision)
language sql stable security definer set search_path = public as $$
  select r.code, r.level, r.name, r.full_name, r.center_lat, r.center_lng
    from public.regions r
   where r.is_active
     and ((p_parent_code is null and r.level = 1) or r.parent_code = p_parent_code)
   order by case when r.level = 1 then r.code end, r.name;
$$;
revoke all on function public.region_children(text) from public;
grant  execute on function public.region_children(text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 이름 검색: '구월', '남동 구월', '인천 논현' 처럼 공백으로 나눈 모든 단어가 들어간 읍/면/동
-- ----------------------------------------------------------------------------
create or replace function public.region_search(p_query text, p_limit integer default 20)
returns table (code text, level smallint, name text, full_name text, center_lat double precision, center_lng double precision)
language plpgsql stable security definer set search_path = public as $$
declare
  v_tokens text[];
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 50);
begin
  -- LIKE 특수문자(%, _, \)는 글자 그대로 찾도록 이스케이프
  select array_agg(replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_'))
    into v_tokens
    from unnest(regexp_split_to_array(btrim(coalesce(p_query, '')), '\s+')) as t
   where t <> '';

  if v_tokens is null or char_length(array_to_string(v_tokens, '')) < 1 then
    return;
  end if;

  return query
    select r.code, r.level, r.name, r.full_name, r.center_lat, r.center_lng
      from public.regions r
     where r.is_active and r.level = 3
       and not exists (
         select 1 from unnest(v_tokens) as tok where r.full_name not like '%' || tok || '%'
       )
     order by (r.name like v_tokens[array_length(v_tokens, 1)] || '%') desc, char_length(r.full_name), r.full_name
     limit v_limit;
end $$;
revoke all on function public.region_search(text, integer) from public;
grant  execute on function public.region_search(text, integer) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 좌표 → 읍/면/동. 경계 안에 있으면 그 동, 단순화 오차·해안선 때문에 밖이면 2km 이내 가장 가까운 동.
-- ----------------------------------------------------------------------------
create or replace function public.region_at_point(p_lat double precision, p_lng double precision)
returns table (code text, level smallint, name text, full_name text, center_lat double precision, center_lng double precision)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_point geometry;
begin
  if p_lat is null or p_lng is null or p_lat not between 32 and 39.5 or p_lng not between 124 and 132 then
    raise exception 'POINT_OUT_OF_RANGE' using errcode = '22023';
  end if;
  v_point := st_setsrid(st_makepoint(p_lng, p_lat), 4326);

  return query
    select r.code, r.level, r.name, r.full_name, r.center_lat, r.center_lng
      from public.regions r
     where r.is_active and r.level = 3 and st_covers(r.boundary, v_point)
     limit 1;
  if found then
    return;
  end if;

  return query
    select r.code, r.level, r.name, r.full_name, r.center_lat, r.center_lng
      from public.regions r
     where r.is_active and r.level = 3
       and st_dwithin(r.boundary::geography, v_point::geography, 2000)
     order by r.boundary <-> v_point
     limit 1;
end $$;
revoke all on function public.region_at_point(double precision, double precision) from public;
grant  execute on function public.region_at_point(double precision, double precision) to anon, authenticated;

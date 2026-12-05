-- 실행: npx supabase test db
-- 전국 지역 데이터, 좌표→동네 판정, 내 동네 설정 규칙을 검사합니다.
begin;
select plan(17);

create function pg_temp.login(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- ── 데이터 ──
select is((select count(*) from public.regions where level = 1 and is_active)::int, 16, '시/도 16개');
select ok((select count(*) from public.regions where level = 3 and is_active) > 3000, '읍/면/동 3,000개 이상');
select is((select count(*) from public.regions where level = 3 and boundary is null)::int, 0, '모든 읍/면/동에 경계가 있다');
select is((select count(*) from public.regions r where level = 3
            and not extensions.st_covers(r.boundary, extensions.st_setsrid(extensions.st_makepoint(r.center_lng, r.center_lat), 4326)))::int,
          0, '모든 읍/면/동의 대표 지점이 자기 경계 안에 있다');

-- ── 조회 함수(익명 허용) ──
set local role anon;
select is((select count(*) from public.region_children('28'))::int > 5, true, '인천 하위 구/군 목록');
select is((select full_name from public.region_at_point(37.4488, 126.7052)), '인천광역시 남동구 구월1동', '좌표 → 구월1동');
select is((select count(*) from public.region_search('구월'))::int > 0, true, '이름 검색');
select is((select count(*) from public.region_search('%'))::int, 0, 'LIKE 특수문자는 글자 그대로 검색');
select throws_ok($$ select * from public.region_at_point(10, 10) $$, '22023', null, '국외 좌표는 거부');
select throws_ok($$ select boundary from public.regions limit 1 $$, '42501', null, '경계 geometry 는 API 로 내보내지 않는다');
reset role;

-- ── 내 동네 설정 ──
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select throws_ok($$ select public.set_my_location(null, 37.4488, 126.7052) $$, '42501', 'LOCATION_CONSENT_REQUIRED', '좌표 저장은 위치정보 동의가 필요하다');
select is((public.set_my_location(null, 37.4488, 126.7052, 2000, true))->>'region_code', '2820051000', '동의 후 좌표만으로 동네 지정');
select throws_ok($$ select public.set_my_location('2820051000', 37.5663, 126.9779) $$, '22023', 'REGION_POINT_MISMATCH', '좌표와 먼 동은 거부');
select throws_ok($$ select public.set_my_location('28200') $$, '22023', 'INVALID_REGION', '읍/면/동이 아닌 코드는 거부');
select is((public.set_my_location('2820051000', null, null, 3000))->>'has_point', 'true', '같은 동에서 반경만 바꾸면 좌표는 유지된다');
select is((public.set_my_location('2818578000'))->>'has_point', 'false', '다른 동으로 바꾸면 예전 좌표는 지워진다');
select is((public.clear_my_location())->>'location_consent_at', null, '동의 철회 시 동의 기록이 지워진다');

select * from finish();
rollback;

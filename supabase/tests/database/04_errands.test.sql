-- 실행: npx supabase test db
-- 심부름 등록 검증, 매칭 전 비공개 정보 차단, 반경 목록, 취소·마감·탈퇴, 빈 동네 요약을 검사합니다.
-- seed.sql 회원: …03 구월1동(위치 점 없음 → 동 중심), …04 구월3동(약 1.2km), …05 논현고잔동(같은 남동구, 약 5.5km),
--               …06 송도2동(연수구, 약 7.8km), …01/…02 관리자(동네 없음, 휴대폰 없음)
begin;
select plan(50);

create function pg_temp.login(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
$$;
-- 목록 결과에서 특정 심부름 찾기
create function pg_temp.item(p_list jsonb, p_id text) returns jsonb language sql as $$
  select i from jsonb_array_elements(p_list -> 'items') i where i ->> 'id' = p_id;
$$;

-- ── 종류(퀵버튼) · 직접 접근 차단 ──
select pg_temp.anon();
select is(jsonb_array_length(public.list_errand_catalog()), 5, '비로그인도 대분류 5개를 본다');
select results_eq($$ select i ->> 'code', (i ->> 'default_fee')::int
                       from jsonb_array_elements(public.list_errand_catalog()) c, jsonb_array_elements(c -> 'items') i
                      where (i ->> 'is_featured')::boolean order by 2 $$,
                  $$ values ('trash_out'::text, 5000), ('conv_pickup', 6000), ('heavy_carry', 15000) $$, '자주 찾는 심부름 5,000 / 6,000 / 15,000원');
select throws_ok($$ select * from public.errands $$, '42501', null, '비로그인: errands 직접 조회 불가');
select throws_ok($$ select public.errands_nearby() $$, '42501', null, '비로그인: 주변 목록 RPC 불가');
select throws_ok($$ select public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_prohibited_ack => true) $$,
                 '42501', null, '비로그인: 등록 RPC 불가');

select pg_temp.login('00000000-0000-4000-a000-000000000004');
select throws_ok($$ select * from public.errands $$, '42501', null, '회원: errands 직접 조회 불가');
select throws_ok($$ select * from public.errand_private $$, '42501', null, '회원: errand_private 직접 조회 불가');
select throws_ok($$ select public.errand_field_key() $$, '42501', null, '회원: 암호화 키 함수 호출 불가');
select throws_ok($$ select public.expire_open_errands() $$, '42501', null, '회원: 정기 작업 함수 호출 불가');
select throws_ok($$ select public.errand_purge_private(array[gen_random_uuid()]) $$, '42501', null, '회원: 비공개 삭제 함수 호출 불가');

-- ── 등록 검증 (의뢰인 …03) ──
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select throws_like($$ select public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요') $$,
                   '%PROHIBITED_ACK_REQUIRED%', '금지 품목 확인 동의가 없으면 거부');
select throws_like($$ select public.create_errand('trash_out', 4000, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_prohibited_ack => true) $$,
                   '%INVALID_FEE%', '최소 심부름비 미만 거부');
select throws_like($$ select public.create_errand('trash_out', 5500, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_prohibited_ack => true) $$,
                   '%INVALID_FEE%', '1,000원 단위가 아니면 거부');
select throws_like($$ select public.create_errand('trash_out', 400000, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_prohibited_ack => true) $$,
                   '%INVALID_FEE%', '최대 심부름비 초과 거부');
select throws_like($$ select public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_payment_method => 'safe', p_prohibited_ack => true) $$,
                   '%SAFE_PAYMENT_NOT_AVAILABLE%', '안전결제 선택은 아직 거부');
select throws_like($$ select public.create_errand('trash_out', 5000, 'scheduled', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_desired_at => now() - interval '1 hour', p_prohibited_ack => true) $$,
                   '%INVALID_DESIRED_TIME%', '지난 시각 지정 거부');
select throws_like($$ select public.create_errand('nope', 5000, 'asap', p_prohibited_ack => true) $$,
                   '%INVALID_ITEM%', '없는 항목 거부');
select throws_like($$ select public.create_errand('custom', 5000, 'asap', p_custom_title => '화분 분갈이 도움', p_description => '짧음', p_prohibited_ack => true) $$,
                   '%INVALID_DESCRIPTION%', '설명 5자 미만 거부');

select lives_ok($$
  select set_config('t.e1', public.create_errand(
    'trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', '문 앞 재활용 봉투 2개 버려 주세요',
    p_landmark => '구월 롯데마트 근처', p_address_detail => '101동 1203호', p_entrance_code => '#1234*',
    p_private_note => '봉투는 문 손잡이에 걸어 둘게요', p_prohibited_ack => true)::text, true)
$$, '심부름 등록 성공');

reset role;
select ok((select position('1234'::bytea in entrance_code_enc) = 0 from public.errand_private
            where errand_id = current_setting('t.e1')::uuid), '공동현관 비밀번호는 평문으로 저장되지 않는다');
select ok((select extensions.st_distance(e.approx_location, r.center) <= 215
             from public.errands e join public.regions r on r.code = e.region_code
            where e.id = current_setting('t.e1')::uuid), '공개 위치는 기준점에서 300m 격자 칸 안(≤ 215m)');
select is((select region_code from public.errands where id = current_setting('t.e1')::uuid), '2820051000', '내 동네가 심부름 동네로 저장');

select pg_temp.login('00000000-0000-4000-a000-000000000003');
select is((public.get_errand_private(current_setting('t.e1')::uuid) ->> 'entrance_code'), '#1234*', '의뢰인 본인은 비공개 정보를 본다');
select is((public.get_errand_private(current_setting('t.e1')::uuid) ->> 'contact_phone'), '821000000003', '연락처는 프로필 휴대폰');

-- ── 가까운 이웃(…04, 약 1.2km) ──
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select throws_ok($$ select public.get_errand_private(current_setting('t.e1')::uuid) $$, '42501', null, '다른 회원은 비공개 정보를 못 본다');
select is((pg_temp.item(public.errands_nearby(), current_setting('t.e1')) ->> 'is_nearby'), 'true', '반경 안 이웃의 목록에 보인다');
select ok((select (i ->> 'distance_m')::int % 100 = 0 and (i ->> 'distance_m')::int >= 300
             from pg_temp.item(public.errands_nearby(), current_setting('t.e1')) i), '거리는 100m 단위, 최소 300m');
select ok((select not (i ?| array['address_detail', 'entrance_code', 'private_note', 'exact_location', 'approx_location', 'requester_id'])
             from pg_temp.item(public.errands_nearby(), current_setting('t.e1')) i), '목록에 비공개 항목·좌표·의뢰인 id 가 없다');
select ok((select (d ->> 'has_entrance_code')::boolean and not (d ? 'entrance_code') and not (d ? 'address_detail')
             from public.errand_detail(current_setting('t.e1')::uuid) d), '상세: 비공개 항목은 있는지만 알려 준다');
select throws_ok($$ select public.cancel_errand(current_setting('t.e1')::uuid) $$, '42501', null, '남의 심부름은 취소할 수 없다');

-- ── 같은 남동구지만 반경 밖(…05) → 반경 안 글이 적으면 '조금 멀어요'로 보인다 ──
select pg_temp.login('00000000-0000-4000-a000-000000000005');
select is((pg_temp.item(public.errands_nearby(), current_setting('t.e1')) ->> 'is_nearby'), 'false', '같은 구 반경 밖: 조금 먼 심부름으로 보인다');

-- ── 다른 구(…06 송도) ──
select pg_temp.login('00000000-0000-4000-a000-000000000006');
select ok(pg_temp.item(public.errands_nearby(), current_setting('t.e1')) is null, '다른 구 반경 밖: 보이지 않는다');
select ok(pg_temp.item(public.errands_nearby(5000), current_setting('t.e1')) is null, '반경을 넓혀도 5km 밖은 보이지 않는다');

-- ── 도배 방지(동시 모집 3개) · 내 목록 ──
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select lives_ok($$
  select set_config('t.e2', public.create_errand('shop_pickup', 6000, 'today', '{"store":"구월약국","paid":"이미 결제함"}', '감기약 받아다 주세요', p_prohibited_ack => true)::text, true),
         set_config('t.e3', public.create_errand('heavy_carry', 15000, 'scheduled', '{"weight":"10~20kg","count":"1~3개","stairs":"계단 4층 이상"}', '생수 2묶음 5층까지', p_desired_at => now() + interval '2 hours', p_prohibited_ack => true)::text, true)
$$, '두 건 더 등록');
select throws_like($$ select public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', '음식물 쓰레기 버려 주세요', p_prohibited_ack => true) $$,
                   '%RATE_LIMITED_OPEN%', '동시 모집 한도 초과 거부');
select is(jsonb_array_length(public.my_errands()), 3, '내 목록에 3건');

-- ── 취소: 상태 변경 + 비공개 정보 즉시 삭제 ──
select lives_ok($$ select public.cancel_errand(current_setting('t.e1')::uuid, '해결됐어요') $$, '의뢰인이 취소');
select is((public.errand_detail(current_setting('t.e1')::uuid) ->> 'status'), 'cancelled', '의뢰인은 취소된 글을 계속 본다');
reset role;
select ok((select entrance_code_enc is null and address_detail is null and purged_at is not null
             from public.errand_private where errand_id = current_setting('t.e1')::uuid), '취소하면 비공개 정보가 바로 지워진다');
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select throws_ok($$ select public.errand_detail(current_setting('t.e1')::uuid) $$, 'P0002', null, '취소된 글은 다른 회원에게 안 보인다');

-- ── 마감(정기 작업) ──
reset role;
update public.errands set expires_at = now() - interval '1 minute' where id = current_setting('t.e2')::uuid;
select is(public.expire_open_errands(), 1, '마감 시각이 지난 1건 마감');
select ok((select e.status = 'expired' and p.purged_at is not null
             from public.errands e join public.errand_private p on p.errand_id = e.id
            where e.id = current_setting('t.e2')::uuid), '마감되면 상태 expired + 비공개 정보 삭제');
select is((select count(*) from cron.job where jobname in ('errands-expire', 'errands-purge-private'))::int, 2, '정기 작업 2개 등록');

-- ── 빈 동네 요약(비로그인) ──
select pg_temp.anon();
select is((public.region_neighbor_summary('2820051000') -> 'neighbors'), 'null'::jsonb, '이웃 5명 미만이면 숫자를 숨긴다');
select is((public.region_neighbor_summary('2820051000') ->> 'open_errands')::int, 1, '모집 중 심부름 수(e3)');

-- ── 등록 조건: 휴대폰 · 내 동네 ──
reset role;
update public.profiles set phone = null where id = '00000000-0000-4000-a000-000000000004';
update public.profiles set phone = '821000000001' where id = '00000000-0000-4000-a000-000000000001';
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select throws_like($$ select public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_prohibited_ack => true) $$,
                   '%PHONE_REQUIRED%', '휴대폰 번호가 없으면 등록 불가');
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select throws_like($$ select public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', '분리수거 부탁해요', p_prohibited_ack => true) $$,
                   '%NO_LOCATION%', '내 동네가 없으면 등록 불가');
select throws_like($$ select public.errands_nearby() $$, '%NO_LOCATION%', '내 동네가 없으면 목록 불가');

-- ── 탈퇴하면 모집 중인 글을 닫는다 ──
reset role;
update public.profiles set withdrawn_at = now() where id = '00000000-0000-4000-a000-000000000003';
select is((select status from public.errands where id = current_setting('t.e3')::uuid), 'cancelled', '탈퇴 시 모집 중 심부름 취소');

-- ── 설정 교차 검사 ──
select throws_ok($$ update public.platform_settings set value = '400000' where key = 'errand_min_fee' $$,
                 '22023', null, '최소 심부름비는 최대 심부름비를 넘을 수 없다');

select * from finish();
rollback;

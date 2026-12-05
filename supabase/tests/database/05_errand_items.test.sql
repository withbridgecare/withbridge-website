-- 실행: npx supabase test db
-- 대분류 → 세부 항목 → 핵심 조건 → 기타 요청사항 흐름의 서버 규칙:
-- 조건 양식 검증, 실내 작업 동석, 직접 입력, 금지 키워드, 공개 표시 모양.
begin;
select plan(30);

create function pg_temp.login(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
$$;

-- 한도에 걸리지 않게(테스트 트랜잭션 안에서만)
update public.platform_settings set value = '20' where key = 'errand_max_open_per_user';
update public.platform_settings set value = '50' where key = 'errand_max_daily_per_user';

-- ── 카탈로그 ──
select is((select count(*) from public.errand_items where is_active)::int, 15, '초기 세부 항목 15개');
select ok(not exists (select 1 from public.errand_categories where code in ('trash', 'pickup', 'heavy')), '초안 종류(trash/pickup/heavy)는 정리됨');
select pg_temp.anon();
select results_eq($$ select c ->> 'code', jsonb_array_length(c -> 'items') from jsonb_array_elements(public.list_errand_catalog()) c $$,
                  $$ values ('delivery'::text, 5), ('cleaning', 4), ('moving', 3), ('proxy', 2), ('other', 1) $$,
                  '대분류별 세부 항목 수 5/4/3/2/1');
select ok((select bool_and(i ? 'condition_schema') from jsonb_array_elements(public.list_errand_catalog()) c, jsonb_array_elements(c -> 'items') i),
          '카탈로그에 조건 양식이 함께 온다');
select throws_ok($$ select * from public.errand_blocked_keywords $$, '42501', null, '비로그인: 금지 키워드 표 조회 불가');

-- ── 조건 검증 ──
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select throws_like($$ select public.create_errand('conv_pickup', 6000, 'asap', '{"amount":"1~3개","weight":"가벼움(5kg 미만)"}', p_prohibited_ack => true) $$,
                   '%INVALID_CONDITION%가게%', '필수 조건(가게) 없으면 거부');
select throws_like($$ select public.create_errand('conv_pickup', 6000, 'asap', '{"store":"GS25","amount":"100개","weight":"가벼움(5kg 미만)"}', p_prohibited_ack => true) $$,
                   '%INVALID_CONDITION%', '선택지에 없는 값 거부');
select throws_like($$ select public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투","hack":"x"}', p_prohibited_ack => true) $$,
                   '%INVALID_CONDITION%', '양식에 없는 조건 키 거부');
select throws_like($$ select public.create_errand('conv_pickup', 6000, 'asap', '{"store":"GS25","amount":"1~3개","weight":"가벼움(5kg 미만)","goods_price":999999}', p_prohibited_ack => true) $$,
                   '%INVALID_CONDITION%', '숫자 범위 밖 거부');
select throws_like($$ select public.create_errand('conv_pickup', 6000, 'asap', '{"store":"가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다라마바사아자차카타파하","amount":"1~3개","weight":"가벼움(5kg 미만)"}', p_prohibited_ack => true) $$,
                   '%INVALID_CONDITION%', '글자 수 초과 거부');
select lives_ok($$
  select set_config('t.p', public.create_errand('conv_pickup', 6000, 'asap',
    '{"store":"  구월동 GS25  ","amount":"1~3개","weight":"가벼움(5kg 미만)","goods_price":12000}', p_prohibited_ack => true)::text, true)
$$, '조건을 갖춘 픽업 등록 성공(기타 요청사항은 비워도 됨)');
reset role;
select is((select conditions from public.errands where id = current_setting('t.p')::uuid),
          '{"store":"구월동 GS25","amount":"1~3개","weight":"가벼움(5kg 미만)","goods_price":12000}'::jsonb, '조건은 다듬어서 저장');
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select ok((select d -> 'conditions' @> '[{"label":"가게","value":"구월동 GS25"},{"label":"예상 물건값","value":"12,000원"}]'::jsonb
                  and (d ->> 'involves_purchase')::boolean and d ->> 'title' = '편의점·마트 픽업'
             from public.errand_detail(current_setting('t.p')::uuid) d), '상세: 조건 표시·물건값 정산 안내 플래그·제목');

-- ── 실내 작업: 의뢰인 동석 필수 ──
select throws_like($$ select public.create_errand('dishes', 10000, 'today', '{"amount":"하루치"}', p_prohibited_ack => true) $$,
                   '%INDOOR_PRESENCE_REQUIRED%', '실내 항목은 동석 확인 없이 거부');
select lives_ok($$
  select set_config('t.in', public.create_errand('dishes', 10000, 'today', '{"amount":"하루치"}',
    p_indoor_presence_ack => true, p_prohibited_ack => true)::text, true)
$$, '동석 확인하면 실내 항목 등록');
select throws_like($$ select public.create_errand('heavy_carry', 15000, 'asap', '{"weight":"10kg 미만","count":"1~3개","stairs":"같은 층"}', p_needs_indoor => true, p_prohibited_ack => true) $$,
                   '%INDOOR_PRESENCE_REQUIRED%', '선택형 항목도 실내를 고르면 동석 확인 필요');
select lives_ok($$
  select set_config('t.out', public.create_errand('trash_out', 5000, 'asap', '{"bags":"1~2봉투"}', p_needs_indoor => true, p_prohibited_ack => true)::text, true)
$$, '실외 항목은 실내 요청을 무시');
reset role;
select ok((select needs_indoor and indoor_presence_ack_at is not null from public.errands where id = current_setting('t.in')::uuid), '실내 항목: 동석 확인 시각 저장');
select ok((select not needs_indoor from public.errands where id = current_setting('t.out')::uuid), '실외 항목: needs_indoor = false');
select throws_ok($$ update public.errands set indoor_presence_ack_at = null where id = current_setting('t.in')::uuid $$,
                 '23514', null, 'DB 제약: 실내 작업은 동석 확인이 꼭 있어야 한다');

-- ── 기타(직접 입력) ──
select pg_temp.login('00000000-0000-4000-a000-000000000005');
select throws_like($$ select public.create_errand('custom', 5000, 'asap', p_description => '화분 분갈이를 도와주세요', p_prohibited_ack => true) $$,
                   '%INVALID_TITLE%', '직접 입력은 제목 필수');
select lives_ok($$
  select set_config('t.c', public.create_errand('custom', 5000, 'asap', p_custom_title => '화분 분갈이 도움',
    p_description => '베란다 밖 화분 2개 분갈이를 도와주세요', p_prohibited_ack => true)::text, true)
$$, '직접 입력 등록');
select is((public.errand_detail(current_setting('t.c')::uuid) ->> 'title'), '화분 분갈이 도움', '직접 입력 제목이 목록 제목');
select throws_like($$ select public.create_errand('custom', 4000, 'asap', p_custom_title => '화분 분갈이 도움', p_description => '화분 2개 분갈이', p_prohibited_ack => true) $$,
                   '%INVALID_FEE%', '직접 입력도 최소 5,000원');

-- ── 금지 키워드 (모든 글자 입력) ──
select throws_like($$ select public.create_errand('conv_pickup', 6000, 'asap', '{"store":"GS25","amount":"1~3개","weight":"가벼움(5kg 미만)"}', '소주 2병 사다 주세요', p_prohibited_ack => true) $$,
                   '%BLOCKED_KEYWORD: 주류·담배 대리 구매%', '요청사항의 금지 키워드 차단');
select throws_like($$ select public.create_errand('conv_pickup', 6000, 'asap', '{"store":"담배 가게","amount":"1~3개","weight":"가벼움(5kg 미만)"}', p_prohibited_ack => true) $$,
                   '%BLOCKED_KEYWORD%', '조건 글자의 금지 키워드 차단');
select throws_like($$ select public.create_errand('custom', 10000, 'asap', p_custom_title => '현금 전달 부탁', p_description => '봉투 하나 전해 주세요', p_prohibited_ack => true) $$,
                   '%BLOCKED_KEYWORD: 현금·귀중품 전달%', '띄어쓰기를 넣어도 차단(현금 전달)');
select throws_like($$ select public.create_errand('short_delivery', 7000, 'asap', '{"item":"서류 봉투","distance":"1km 이내","weight":"가벼움(5kg 미만)"}', p_private_note => '아이 좀 태워 주세요', p_prohibited_ack => true) $$,
                   '%BLOCKED_KEYWORD%', '비공개 메모도 검사');
reset role;
update public.errand_blocked_keywords set is_active = false where keyword = '소주';
select pg_temp.login('00000000-0000-4000-a000-000000000005');
select lives_ok($$ select public.create_errand('conv_pickup', 6000, 'asap', '{"store":"GS25","amount":"1~3개","weight":"가벼움(5kg 미만)"}', '소주잔 2개 사다 주세요', p_prohibited_ack => true) $$,
                '운영자가 끈 키워드는 통과');

-- ── 양식 모양 검사(운영자 변경 대비) ──
reset role;
select throws_ok($$ update public.errand_items set condition_schema = '[{"key":"x","label":"x","type":"select","options":["하나"]}]' where code = 'trash_out' $$,
                 '22023', null, '선택지가 1개뿐인 양식 거부');

select * from finish();
rollback;

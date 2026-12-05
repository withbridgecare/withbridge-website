-- 실행: npx supabase test db   (로컬 스택 + seed.sql 계정 필요)
-- 권한·RLS·역할 보호·관리자 로그를 검사합니다. 모든 변경은 트랜잭션 롤백으로 원복됩니다.
begin;
select plan(17);

-- 테스트용 로그인 흉내: request.jwt.claims 의 sub 가 auth.uid() 가 됩니다.
create function pg_temp.login(p_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.logout() returns void language sql as $$
  reset role;
  select set_config('request.jwt.claims', '', true);
$$;

-- ── 익명 사용자 ──
set local role anon;
select throws_ok($$ select id from public.profiles limit 1 $$, '42501', null, '익명은 profiles 를 읽을 수 없다');
select throws_ok($$ select key from public.platform_settings limit 1 $$, '42501', null, '익명은 platform_settings 를 직접 읽을 수 없다');
select ok((public.get_public_settings() ? 'platform_fee_rate'), '익명도 공개 설정은 읽을 수 있다');
select ok(not (public.get_public_settings() ? 'payout_provider'), '비공개 설정(payout_provider)은 공개되지 않는다');
select is((select count(*) from public.notices)::int, 1, '익명은 공개된 공지를 읽을 수 있다');
reset role;

-- ── 일반 회원 ──
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select is((select count(*) from public.profiles)::int, 1, '일반 회원은 자기 프로필만 보인다');
select throws_ok($$ update public.profiles set role = 'admin' $$, '42501', null, '일반 회원은 profiles 를 직접 수정할 수 없다');
select throws_ok($$ select location from public.profiles $$, '42501', null, '정확한 좌표 컬럼은 API 로 읽을 수 없다');
select throws_ok($$ select public.admin_update_platform_setting('platform_fee_rate', '5') $$, '42501', null, '일반 회원은 설정을 바꿀 수 없다');
select throws_ok($$ select public.log_admin_action('x') $$, '42501', null, '일반 회원은 관리자 로그를 남길 수 없다');
select lives_ok($$ select public.update_my_profile('홍길동', '구월이웃', true, false) $$, '본인 프로필은 RPC 로 수정할 수 있다');
select pg_temp.logout();

-- ── 역할 보호: 로그인 사용자 맥락에서는 플래그 없이 역할을 못 바꾼다(SECURITY DEFINER 우회 시도 포함) ──
select pg_temp.login('00000000-0000-4000-a000-000000000002');
reset role; -- 테이블 소유자 권한이지만 auth.uid() 는 남아 있는 상태
select throws_ok($$ update public.profiles set role = 'super_admin' where id = '00000000-0000-4000-a000-000000000002' $$,
                 '42501', 'ROLE_CHANGE_NOT_ALLOWED', '로그인 맥락의 역할 변경은 트리거가 막는다');
select pg_temp.logout();

-- ── 관리자 ──
select pg_temp.login('00000000-0000-4000-a000-000000000002');
select ok((select count(*) from public.profiles) >= 3, '관리자는 전체 프로필을 볼 수 있다');
select is((public.admin_update_platform_setting('platform_fee_rate', '3.5')).value, '3.5'::jsonb, '관리자는 수수료율을 바꿀 수 있다');
select is((select detail from public.admin_logs where action_type = 'update_platform_setting' order by created_at desc limit 1),
          '{"before": 0, "after": 3.5}'::jsonb, '설정 변경은 이전/새 값과 함께 로그에 남는다');
select throws_ok($$ select public.super_admin_grant_admin('user@local.test') $$, '42501', null, '일반 관리자는 관리자를 지정할 수 없다');
select pg_temp.logout();

-- ── 최고관리자 ──
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select is((select role from public.super_admin_grant_admin('user@local.test')), 'admin', '최고관리자는 관리자를 지정할 수 있다');
select pg_temp.logout();

select * from finish();
rollback;

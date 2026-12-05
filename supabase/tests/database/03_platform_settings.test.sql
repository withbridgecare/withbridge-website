-- 실행: npx supabase test db
-- 운영 설정 검증 규칙, 안전결제 스위치, 수수료 계산을 검사합니다.
begin;
select plan(13);

-- ── 기본값: 안전결제 OFF, 수수료 0 ──
select is(public.platform_setting('safe_payment_enabled'), 'false'::jsonb, '안전결제 기본 OFF');
select is(public.platform_setting('payout_provider'), '"none"'::jsonb, '정산 연동 기본 none');
select is(public.platform_setting('platform_fee_rate'), '0'::jsonb, '수수료율 기본 0');
select is(public.platform_setting('min_fee_amount'), '0'::jsonb, '최소 수수료 기본 0');

-- ── 검증 규칙(트리거라 SQL 로 직접 바꿔도 적용) ──
select throws_ok($$ update public.platform_settings set value = 'true' where key = 'safe_payment_enabled' $$,
                 '22023', null, '정산 연동 없이 안전결제를 켤 수 없다');
select throws_ok($$ update public.platform_settings set value = '31' where key = 'platform_fee_rate' $$,
                 '22023', null, '수수료율 상한 30%');
select throws_ok($$ update public.platform_settings set value = '1.234' where key = 'platform_fee_rate' $$,
                 '22023', null, '수수료율은 소수 둘째 자리까지');
select throws_ok($$ update public.platform_settings set value = '"5"' where key = 'min_fee_amount' $$,
                 '22023', null, '타입이 다르면 거부');
select throws_ok($$ insert into public.platform_settings (key, value, value_type, label, description) values ('foo', '1', 'integer', 'x', 'x') $$,
                 '22023', null, '규칙 없는 새 키는 거부');

update public.platform_settings set value = '"portone"' where key = 'payout_provider';
update public.platform_settings set value = 'true' where key = 'safe_payment_enabled';
select throws_ok($$ update public.platform_settings set value = '"none"' where key = 'payout_provider' $$,
                 '22023', null, '안전결제가 켜진 동안 정산 연동을 none 으로 바꿀 수 없다');

-- ── 수수료 계산 ──
select results_eq($$ select fee, payout from public.compute_platform_fee(15000, 3.3, 0) $$,
                  $$ values (495, 14505) $$, '15,000원 × 3.3% = 495원(내림)');
select results_eq($$ select fee, payout from public.compute_platform_fee(5000, 1, 300) $$,
                  $$ values (300, 4700) $$, '수수료율 금액이 최소 수수료보다 작으면 최소 수수료');
select ok(not exists (
            select 1 from generate_series(5000, 100000, 1000) a, (values (0::numeric), (2.5), (9.99), (30)) r(rate),
                          lateral public.compute_platform_fee(a, r.rate, 500) f
             where f.fee + f.payout <> a or f.fee < 0 or f.payout < 0),
          '모든 금액에서 수수료 + 지급액 = 결제액, 음수 없음');

select * from finish();
rollback;

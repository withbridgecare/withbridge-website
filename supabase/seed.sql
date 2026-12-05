-- ============================================================================
-- 로컬 개발용 시드 — `npx supabase db reset` 때만 실행됩니다(원격 DB 에는 적용되지 않음).
--
--   super@local.test / password123   최고관리자
--   admin@local.test / password123   관리자
--   user@local.test  / password123   일반 회원(인천 남동구 구월1동)
--   near@local.test  / password123   이웃(구월3동, 약 1.2km)          — 반경 목록 확인용
--   far@local.test   / password123   이웃(남동구 논현고잔동, 약 5.5km) — 같은 구지만 반경 밖
--   songdo@local.test/ password123   이웃(연수구 송도2동, 약 7.8km)   — 다른 구
--
-- ⚠ 로컬 전용 계정입니다. 운영/개발 원격 프로젝트에 이 파일을 실행하지 마세요.
-- ============================================================================

do $$
declare
  v_users constant jsonb := '[
    {"id":"00000000-0000-4000-a000-000000000001","email":"super@local.test","name":"최고관리자","role":"super_admin"},
    {"id":"00000000-0000-4000-a000-000000000002","email":"admin@local.test","name":"관리자","role":"admin"},
    {"id":"00000000-0000-4000-a000-000000000003","email":"user@local.test","name":"테스트회원","role":"user"},
    {"id":"00000000-0000-4000-a000-000000000004","email":"near@local.test","name":"가까운이웃","role":"user"},
    {"id":"00000000-0000-4000-a000-000000000005","email":"far@local.test","name":"먼이웃","role":"user"},
    {"id":"00000000-0000-4000-a000-000000000006","email":"songdo@local.test","name":"송도이웃","role":"user"}
  ]';
  u jsonb;
begin
  for u in select * from jsonb_array_elements(v_users) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', (u->>'id')::uuid, 'authenticated', 'authenticated',
            u->>'email', extensions.crypt('password123', extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', jsonb_build_object('name', u->>'name'), now(), now(),
            '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), (u->>'id')::uuid, u->>'id',
            jsonb_build_object('sub', u->>'id', 'email', u->>'email', 'email_verified', true),
            'email', now(), now(), now());
    -- 서버 맥락(auth.uid() 없음)이라 역할 보호 트리거를 통과합니다.
    update public.profiles set role = u->>'role' where id = (u->>'id')::uuid;
  end loop;

  update public.profiles p
     set nickname = v.nickname, region_code = v.region_code, phone = v.phone
    from (values
      ('00000000-0000-4000-a000-000000000003'::uuid, '구월동이웃', '2820051000', '821000000003'),
      ('00000000-0000-4000-a000-000000000004'::uuid, '구월3동이웃', '2820052100', '821000000004'),
      ('00000000-0000-4000-a000-000000000005'::uuid, '논현이웃',   '2820071000', '821000000005'),
      ('00000000-0000-4000-a000-000000000006'::uuid, '송도이웃',   '2818583000', '821000000006')
    ) as v (id, nickname, region_code, phone)
   where p.id = v.id;
end $$;

insert into public.notices (title, category, badge, pinned, body, created_by) values
  ('동네 심부름 서비스 준비 중입니다', 'service', 'important', true,
   '우리 동네 이웃끼리 작은 심부름을 주고받는 서비스를 준비하고 있습니다.' || E'\n\n' ||
   '지금은 인천 지역부터 먼저 열고, 전국으로 넓혀 갈 예정입니다.',
   '00000000-0000-4000-a000-000000000002');

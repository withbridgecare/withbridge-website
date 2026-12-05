-- =============================================================================
-- 심부름 요청 흐름 개편: 대분류 → 세부 항목 → 핵심 조건 → 기타 요청사항·금액
--
--   errand_categories  = 대분류 5개 (배달·퀵 / 청소·분리수거 / 운반·생활보조 / 대행·돌봄보조 / 기타)
--   errand_items       = 초기 운영에서 감당 가능한 세부 항목. 항목마다
--       condition_schema  핵심 조건 입력 양식(선택지·글자·숫자·예/아니오) — 서버가 이 양식대로 검증
--       indoor_mode       none(실외) / required(집 안 작업) / optional(의뢰인이 고름)
--       involves_purchase 물건값·택배비 등을 '영수증 확인 후 현장 별도 정산'하는 항목
--       is_custom         기타(직접 입력) — 제목을 직접 적음
--   errand_blocked_keywords = 금지 품목 키워드. 모든 항목의 글자 입력(제목·할 일·근처 장소·조건)을 검사합니다.
--
-- 실내 작업 정책(2026-12-05 결정): 의뢰인이 함께 있을 때만 허용. 실내 작업이면 '의뢰인 동석' 확인이 필수이고
-- (indoor_presence_ack_at), 금지 품목 문구는 '의뢰인이 없는 집 안 작업'으로 바뀝니다(lib/legal.ts).
--
-- 공개/비공개 분리(errands / errand_private)는 그대로입니다. 핵심 조건은 공개 정보이므로 주소·비밀번호를 적지
-- 않도록 화면에서 안내합니다.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 대분류
-- ----------------------------------------------------------------------------
insert into public.errand_categories (code, label, short_label, description, default_fee, icon, sort_order) values
  ('delivery', '배달·퀵',        '배달·퀵',   '가까운 가게·카페·우체국에서 받아 오거나 물건을 전해 드려요.', 6000,  'shopping-bag', 10),
  ('cleaning', '청소·분리수거',  '청소·분리수거', '분리수거, 간단한 청소와 정리를 도와 드려요.',               5000,  'recycle',      20),
  ('moving',   '운반·생활보조',  '운반·생활보조', '무거운 짐 운반, 물건 옮기기, 간단한 교체를 도와 드려요.',   8000,  'package',      30),
  ('proxy',    '대행·돌봄보조',  '대행·돌봄보조', '줄 서기, 반려동물·화분 돌봄을 잠깐 대신해 드려요.',        8000,  'clock',        40),
  ('other',    '기타(직접 입력)', '기타',      '목록에 없는 심부름을 직접 적어 주세요.',                     5000,  'pencil',       90);


-- ----------------------------------------------------------------------------
-- 세부 항목
-- ----------------------------------------------------------------------------
create table public.errand_items (
  code               text primary key check (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  category_code      text not null references public.errand_categories (code),
  label              text not null check (char_length(label) between 2 and 40),
  short_label        text not null check (char_length(short_label) between 2 and 16),
  description        text not null default '' check (char_length(description) <= 200),
  default_fee        integer not null check (default_fee > 0),
  indoor_mode        text not null default 'none' check (indoor_mode in ('none', 'required', 'optional')),
  involves_purchase  boolean not null default false,
  is_custom          boolean not null default false,
  is_featured        boolean not null default false,   -- 홈 '자주 찾는 심부름'
  condition_schema   jsonb not null default '[]'::jsonb,
  sort_order         integer not null default 0,
  is_active          boolean not null default true,
  updated_at         timestamptz not null default now()
);
create index errand_items_category_idx on public.errand_items (category_code, sort_order);
create trigger errand_items_updated_at before update on public.errand_items
  for each row execute function public.set_updated_at();

-- 조건 양식 모양 검사 — 운영자가 바꿔도 깨진 양식이 들어가지 않게
create or replace function public.validate_errand_item() returns trigger
language plpgsql set search_path = public as $$
declare
  f    jsonb;
  keys text[] := '{}';
begin
  if jsonb_typeof(new.condition_schema) <> 'array' or jsonb_array_length(new.condition_schema) > 6 then
    raise exception 'INVALID_CONDITION_SCHEMA: 조건은 6개까지의 배열이어야 합니다' using errcode = '22023';
  end if;
  for f in select * from jsonb_array_elements(new.condition_schema) loop
    if coalesce(f ->> 'key', '') !~ '^[a-z][a-z0-9_]{0,29}$'
       or coalesce(f ->> 'label', '') = ''
       or coalesce(f ->> 'type', '') not in ('select', 'text', 'number', 'boolean') then
      raise exception 'INVALID_CONDITION_SCHEMA: %', f using errcode = '22023';
    end if;
    if f ->> 'key' = any (keys) then
      raise exception 'INVALID_CONDITION_SCHEMA: 중복 키 %', f ->> 'key' using errcode = '22023';
    end if;
    keys := keys || (f ->> 'key');
    if f ->> 'type' = 'select' and (jsonb_typeof(f -> 'options') <> 'array' or jsonb_array_length(f -> 'options') < 2) then
      raise exception 'INVALID_CONDITION_SCHEMA: % 선택지는 2개 이상', f ->> 'key' using errcode = '22023';
    end if;
  end loop;
  if new.is_custom and new.category_code <> 'other' then
    raise exception 'INVALID_CONDITION_SCHEMA: 직접 입력 항목은 기타 대분류에만' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.validate_errand_item() from public, anon, authenticated;
create trigger errand_items_validate before insert or update on public.errand_items
  for each row execute function public.validate_errand_item();

insert into public.errand_items
  (code, category_code, label, short_label, description, default_fee, indoor_mode, involves_purchase, is_custom, is_featured, sort_order, condition_schema)
values
  -- 배달·퀵
  ('conv_pickup', 'delivery', '편의점·마트 픽업', '편의점·마트', '가까운 편의점·마트에서 물건을 사거나 받아 문 앞까지 전해 드려요.', 6000, 'none', true, false, true, 10,
   '[{"key":"store","label":"가게","type":"text","required":true,"max":40,"placeholder":"예) 구월동 GS25, 홈플러스 익스프레스"},
     {"key":"amount","label":"물건 양","type":"select","required":true,"options":["1~3개","4~10개","10개 이상"]},
     {"key":"weight","label":"무게","type":"select","required":true,"options":["가벼움(5kg 미만)","보통(5~10kg)","무거움(10kg 이상)"]},
     {"key":"goods_price","label":"예상 물건값","type":"number","min":0,"max":200000,"unit":"원"}]'),
  ('shop_pickup', 'delivery', '약국·동네 상가 픽업', '약국·상가', '약국·세탁소·동네 가게에서 맡겨 둔 물건을 받아 와요.', 6000, 'none', true, false, false, 20,
   '[{"key":"store","label":"가게","type":"text","required":true,"max":40,"placeholder":"예) ○○약국, △△세탁소"},
     {"key":"paid","label":"결제","type":"select","required":true,"options":["이미 결제함","현장 결제 필요"]},
     {"key":"goods_price","label":"예상 물건값","type":"number","min":0,"max":200000,"unit":"원"}]'),
  ('food_pickup', 'delivery', '카페·음식 픽업', '카페·음식', '주문해 둔 커피·음식을 받아 와요.', 6000, 'none', true, false, false, 30,
   '[{"key":"store","label":"가게","type":"text","required":true,"max":40,"placeholder":"예) ○○카페 구월점"},
     {"key":"paid","label":"결제","type":"select","required":true,"options":["앱으로 미리 결제함","현장 결제 필요"]},
     {"key":"keep_warm","label":"식기 전에 빨리","type":"boolean"}]'),
  ('parcel', 'delivery', '우편·택배·반택 접수/수령', '우편·택배', '우체국·편의점 택배·반값택배를 대신 보내거나 받아 와요.', 6000, 'none', true, false, false, 40,
   '[{"key":"task","label":"할 일","type":"select","required":true,"options":["접수(보내기)","수령(받아 오기)"]},
     {"key":"place","label":"장소","type":"text","required":true,"max":40,"placeholder":"예) 구월우체국, GS25 반값택배"},
     {"key":"size","label":"크기","type":"select","required":true,"options":["소형(신발 상자 이하)","중형","대형(우체국 5호 이상)"]}]'),
  ('short_delivery', 'delivery', '단거리 물품 전달', '물품 전달', '가까운 곳에 물건을 전해 드려요(현금·귀중품 제외).', 7000, 'none', false, false, false, 50,
   '[{"key":"item","label":"전달할 물건","type":"text","required":true,"max":40,"placeholder":"예) 서류 봉투, 빌린 책"},
     {"key":"distance","label":"거리","type":"select","required":true,"options":["1km 이내","1~2km","2~3km"]},
     {"key":"weight","label":"무게","type":"select","required":true,"options":["가벼움(5kg 미만)","보통(5~10kg)","무거움(10kg 이상)"]}]'),

  -- 청소·분리수거
  ('trash_out', 'cleaning', '문 앞 분리수거 & 음식물 배출', '분리수거', '문 앞에 내놓은 재활용·음식물 쓰레기를 지정된 곳에 버려 드려요.', 5000, 'none', false, false, true, 10,
   '[{"key":"bags","label":"양","type":"select","required":true,"options":["1~2봉투","3~4봉투","5봉투 이상"]},
     {"key":"food_waste","label":"음식물 쓰레기 포함","type":"boolean"}]'),
  ('room_cleaning', 'cleaning', '방·원룸 간단 청소', '간단 청소', '청소기·걸레질 같은 간단한 청소를 도와 드려요.', 15000, 'required', false, false, false, 20,
   '[{"key":"size","label":"공간","type":"select","required":true,"options":["원룸","방 1개","방 2개 이상"]},
     {"key":"duration","label":"예상 시간","type":"select","required":true,"options":["30분","1시간","2시간"]},
     {"key":"tools","label":"청소 도구","type":"select","required":true,"options":["집에 있음","헬퍼가 준비"]}]'),
  ('tidy', 'cleaning', '정리 정돈', '정리 정돈', '옷장·책상·현관 같은 곳을 함께 정리해 드려요.', 12000, 'required', false, false, false, 30,
   '[{"key":"area","label":"정리할 곳","type":"text","required":true,"max":40,"placeholder":"예) 옷장, 신발장"},
     {"key":"duration","label":"예상 시간","type":"select","required":true,"options":["30분","1시간","2시간"]}]'),
  ('dishes', 'cleaning', '설거지·주방 간단 정리', '설거지', '설거지와 싱크대 주변 정리를 도와 드려요.', 10000, 'required', false, false, false, 40,
   '[{"key":"amount","label":"양","type":"select","required":true,"options":["1~2인 한 끼","하루치","그 이상"]}]'),

  -- 운반·생활보조
  ('heavy_carry', 'moving', '무거운 짐·박스 운반', '짐 운반', '생수·택배 상자 같은 무거운 짐을 옮기거나 빈 박스를 정리해 드려요.', 15000, 'optional', false, false, true, 10,
   '[{"key":"weight","label":"무게","type":"select","required":true,"options":["10kg 미만","10~20kg","20kg 이상"]},
     {"key":"count","label":"개수","type":"select","required":true,"options":["1~3개","4~10개","10개 이상"]},
     {"key":"stairs","label":"동선","type":"select","required":true,"options":["같은 층","엘리베이터 있음","계단 1~3층","계단 4층 이상"]}]'),
  ('furniture_move', 'moving', '가구·물건 자리 이동 보조', '자리 이동', '혼자 옮기기 힘든 가구·물건을 함께 옮겨 드려요.', 15000, 'required', false, false, false, 20,
   '[{"key":"item","label":"옮길 물건","type":"text","required":true,"max":40,"placeholder":"예) 3단 서랍장, 소파 위치"},
     {"key":"weight","label":"무게","type":"select","required":true,"options":["혼자 들 수 있음","둘이 들어야 함"]}]'),
  ('small_fix', 'moving', '전구·건전지 등 간단 생활용품 교체 보조', '간단 교체', '전구·건전지·필터 같은 소모품 교체를 도와 드려요(전기 공사 제외).', 8000, 'required', true, false, false, 30,
   '[{"key":"target","label":"교체할 것","type":"text","required":true,"max":40,"placeholder":"예) 거실 전구, 화재경보기 건전지"},
     {"key":"parts","label":"부품","type":"select","required":true,"options":["집에 있음","헬퍼가 사 오기"]},
     {"key":"ladder","label":"사다리","type":"select","required":true,"options":["필요 없음","집에 있음","헬퍼가 준비"]}]'),

  -- 대행·돌봄보조
  ('queue', 'proxy', '줄 서기·현장 대기', '줄 서기', '가게·민원 창구 앞에서 대신 줄을 서거나 기다려 드려요.', 10000, 'none', false, false, false, 10,
   '[{"key":"place","label":"장소","type":"text","required":true,"max":40,"placeholder":"예) ○○베이커리 앞"},
     {"key":"duration","label":"예상 시간","type":"select","required":true,"options":["30분 이내","1시간","2시간","2시간 이상"]}]'),
  ('pet_plant', 'proxy', '반려동물·화분 간단 돌봄 보조', '반려동물·화분', '밥·물 챙기기, 짧은 산책, 화분 물 주기를 도와 드려요(차량 이동 제외).', 8000, 'optional', false, false, false, 20,
   '[{"key":"task","label":"할 일","type":"select","required":true,"options":["반려동물 밥·물 챙기기","반려동물 짧은 산책","화분 물 주기"]},
     {"key":"count","label":"마리·개수","type":"text","max":20,"placeholder":"예) 강아지 1마리"}]'),

  -- 기타(직접 입력)
  ('custom', 'other', '기타(직접 입력)', '직접 입력', '목록에 없는 동네 심부름을 직접 적어 주세요.', 5000, 'optional', false, true, false, 10, '[]');

alter table public.errand_items enable row level security;
create policy errand_items_select on public.errand_items
  for select to anon, authenticated using (is_active or public.is_admin());
create policy errand_items_admin_write on public.errand_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.errand_items from anon, authenticated;
grant select on public.errand_items to anon, authenticated;
grant update (label, short_label, description, default_fee, indoor_mode, involves_purchase, is_featured,
              condition_schema, sort_order, is_active)
  on public.errand_items to authenticated;   -- RLS 가 관리자만 통과시킴


-- ----------------------------------------------------------------------------
-- 금지 키워드 — 공백을 빼고 소문자로 비교합니다. 운영자가 추가·끌 수 있습니다.
-- ----------------------------------------------------------------------------
create table public.errand_blocked_keywords (
  keyword     text primary key check (char_length(keyword) between 1 and 30),
  reason      text not null check (char_length(reason) between 1 and 60),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
insert into public.errand_blocked_keywords (keyword, reason) values
  ('현금전달', '현금·귀중품 전달'), ('현금배달', '현금·귀중품 전달'), ('돈전달', '현금·귀중품 전달'),
  ('송금대행', '현금·귀중품 전달'), ('귀금속', '현금·귀중품 전달'), ('금반지', '현금·귀중품 전달'),
  ('골드바', '현금·귀중품 전달'), ('상품권', '현금·귀중품 전달'), ('명품', '고가 물품 전달'),
  ('주류', '주류·담배 대리 구매'), ('소주', '주류·담배 대리 구매'), ('맥주', '주류·담배 대리 구매'),
  ('막걸리', '주류·담배 대리 구매'), ('양주', '주류·담배 대리 구매'), ('와인', '주류·담배 대리 구매'),
  ('담배', '주류·담배 대리 구매'), ('전자담배', '주류·담배 대리 구매'),
  ('태워', '사람·반려동물 탑승 이동'), ('탑승', '사람·반려동물 탑승 이동'), ('카풀', '사람·반려동물 탑승 이동'),
  ('대리운전', '사람·반려동물 탑승 이동'), ('등하원', '사람·반려동물 탑승 이동'),
  ('마약', '불법 물품'), ('대리출석', '불법·부정 행위'), ('대리시험', '불법·부정 행위');

alter table public.errand_blocked_keywords enable row level security;
create policy errand_blocked_keywords_admin on public.errand_blocked_keywords
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.errand_blocked_keywords from anon, authenticated;
grant select, insert, update, delete on public.errand_blocked_keywords to authenticated;   -- RLS: 관리자만

/** 금지 키워드가 들어 있으면 그 사유, 없으면 null */
create or replace function public.errand_blocked_reason(p_text text) returns text
language sql stable security definer set search_path = public as $$
  select k.reason
    from public.errand_blocked_keywords k
   where k.is_active
     and position(lower(regexp_replace(k.keyword, '\s', '', 'g'))
                  in lower(regexp_replace(coalesce(p_text, ''), '\s', '', 'g'))) > 0
   order by char_length(k.keyword) desc
   limit 1;
$$;
revoke all on function public.errand_blocked_reason(text) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- errands: 세부 항목·조건·직접 입력 제목·실내 동석
-- ----------------------------------------------------------------------------
alter table public.errands
  add column item_code              text references public.errand_items (code),
  add column conditions             jsonb not null default '{}'::jsonb,
  add column custom_title           text check (custom_title is null or char_length(custom_title) between 2 and 40),
  add column needs_indoor           boolean not null default false,
  add column indoor_presence_ack_at timestamptz;

-- 기존(단계 2 초안) 데이터 옮기기: trash → 청소·분리수거/분리수거, pickup → 배달·퀵/약국·상가, heavy → 운반/짐 운반
update public.errands set
  item_code = case category_code when 'trash' then 'trash_out' when 'pickup' then 'shop_pickup' when 'heavy' then 'heavy_carry' end,
  category_code = case category_code when 'trash' then 'cleaning' when 'pickup' then 'delivery' when 'heavy' then 'moving' end
 where category_code in ('trash', 'pickup', 'heavy');
delete from public.errand_categories where code in ('trash', 'pickup', 'heavy');

alter table public.errands
  alter column item_code set not null,
  add constraint errands_indoor_ack check (not needs_indoor or indoor_presence_ack_at is not null),
  add constraint errands_conditions_object check (jsonb_typeof(conditions) = 'object');
-- '기타 요청사항'은 선택(직접 입력 항목은 서버가 5자 이상 요구)
alter table public.errands drop constraint errands_description_check;
alter table public.errands add constraint errands_description_check check (char_length(description) <= 500);
create index errands_item_idx on public.errands (item_code);


-- ----------------------------------------------------------------------------
-- 조건 검증 — 양식에 있는 키만, 필수 확인, 선택지·길이·범위 검사. 깨끗한 jsonb 를 돌려줍니다.
-- ----------------------------------------------------------------------------
create or replace function public.errand_validate_conditions(p_schema jsonb, p_input jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  f      jsonb;
  v      jsonb;
  k      text;
  out_   jsonb := '{}'::jsonb;
  n      numeric;
  t      text;
begin
  p_input := coalesce(p_input, '{}'::jsonb);
  if jsonb_typeof(p_input) <> 'object' then
    raise exception 'INVALID_CONDITION: 조건 형식이 올바르지 않습니다' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p_input) loop
    if not exists (select 1 from jsonb_array_elements(p_schema) e where e ->> 'key' = k) then
      raise exception 'INVALID_CONDITION: 알 수 없는 조건 %', k using errcode = '22023';
    end if;
  end loop;

  for f in select * from jsonb_array_elements(p_schema) loop
    v := p_input -> (f ->> 'key');
    if v is null or v = 'null'::jsonb or (jsonb_typeof(v) = 'string' and btrim(v #>> '{}') = '') then
      if coalesce((f ->> 'required')::boolean, false) then
        raise exception 'INVALID_CONDITION: % 을(를) 입력해 주세요', f ->> 'label' using errcode = '22023';
      end if;
      continue;
    end if;
    case f ->> 'type'
      when 'select' then
        if jsonb_typeof(v) <> 'string' or not (f -> 'options') ? (v #>> '{}') then
          raise exception 'INVALID_CONDITION: % 선택지가 올바르지 않습니다', f ->> 'label' using errcode = '22023';
        end if;
        out_ := out_ || jsonb_build_object(f ->> 'key', v);
      when 'text' then
        t := btrim(v #>> '{}');
        if jsonb_typeof(v) <> 'string' or char_length(t) > coalesce((f ->> 'max')::int, 60) then
          raise exception 'INVALID_CONDITION: % 은(는) %자까지입니다', f ->> 'label', coalesce((f ->> 'max')::int, 60) using errcode = '22023';
        end if;
        out_ := out_ || jsonb_build_object(f ->> 'key', t);
      when 'number' then
        if jsonb_typeof(v) <> 'number' then
          raise exception 'INVALID_CONDITION: % 은(는) 숫자여야 합니다', f ->> 'label' using errcode = '22023';
        end if;
        n := (v #>> '{}')::numeric;
        if n <> trunc(n) or n < coalesce((f ->> 'min')::numeric, 0) or n > coalesce((f ->> 'max')::numeric, 1000000) then
          raise exception 'INVALID_CONDITION: % 범위를 확인해 주세요', f ->> 'label' using errcode = '22023';
        end if;
        out_ := out_ || jsonb_build_object(f ->> 'key', n);
      when 'boolean' then
        if jsonb_typeof(v) <> 'boolean' then
          raise exception 'INVALID_CONDITION: % 값이 올바르지 않습니다', f ->> 'label' using errcode = '22023';
        end if;
        if v = 'true'::jsonb then out_ := out_ || jsonb_build_object(f ->> 'key', true); end if;
    end case;
  end loop;
  return out_;
end $$;
revoke all on function public.errand_validate_conditions(jsonb, jsonb) from public, anon, authenticated;

-- 조건을 '라벨: 값' 목록으로 (목록·상세 표시용)
create or replace function public.errand_conditions_display(p_schema jsonb, p_conditions jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'label', f ->> 'label',
           'value', case f ->> 'type'
                      when 'boolean' then '예'
                      when 'number' then to_char((p_conditions ->> (f ->> 'key'))::numeric, 'FM999,999,999') || coalesce(f ->> 'unit', '')
                      else p_conditions ->> (f ->> 'key') end)
           order by ord), '[]'::jsonb)
    from jsonb_array_elements(p_schema) with ordinality as s (f, ord)
   where p_conditions ? (f ->> 'key');
$$;
revoke all on function public.errand_conditions_display(jsonb, jsonb) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 공개 정보 모양 — 대분류·세부 항목·조건·안내 플래그 추가
-- ----------------------------------------------------------------------------
create or replace function public.errand_public_json(e public.errands, p_distance double precision, p_viewer uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id,
    'category_code', e.category_code,
    'category_label', c.label,
    'category_short_label', c.short_label,
    'category_icon', c.icon,
    'item_code', e.item_code,
    'item_label', i.label,
    'item_short_label', i.short_label,
    'title', coalesce(e.custom_title, i.label),
    'custom_title', e.custom_title,
    'conditions', public.errand_conditions_display(i.condition_schema, e.conditions),
    'involves_purchase', i.involves_purchase,
    'needs_indoor', e.needs_indoor,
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
  from public.errand_categories c, public.errand_items i, public.regions r, public.profiles p
  where c.code = e.category_code and i.code = e.item_code and r.code = e.region_code and p.id = e.requester_id;
$$;
revoke all on function public.errand_public_json(public.errands, double precision, uuid) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 대분류 + 세부 항목 (누구나)
-- ----------------------------------------------------------------------------
drop function public.list_errand_categories();

create or replace function public.list_errand_catalog() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'code', c.code, 'label', c.label, 'short_label', c.short_label, 'description', c.description, 'icon', c.icon,
           'items', (select coalesce(jsonb_agg(jsonb_build_object(
                              'code', i.code, 'label', i.label, 'short_label', i.short_label, 'description', i.description,
                              'default_fee', i.default_fee, 'indoor_mode', i.indoor_mode,
                              'involves_purchase', i.involves_purchase, 'is_custom', i.is_custom,
                              'is_featured', i.is_featured, 'condition_schema', i.condition_schema)
                            order by i.sort_order, i.code), '[]'::jsonb)
                       from public.errand_items i where i.category_code = c.code and i.is_active))
           order by c.sort_order, c.code), '[]'::jsonb)
    from public.errand_categories c
   where c.is_active
     and exists (select 1 from public.errand_items i where i.category_code = c.code and i.is_active);
$$;
revoke all on function public.list_errand_catalog() from public;
grant execute on function public.list_errand_catalog() to anon, authenticated;


-- ----------------------------------------------------------------------------
-- RPC: 심부름 등록 (세부 항목 기준으로 바뀜)
-- ----------------------------------------------------------------------------
drop function public.create_errand(text, text, integer, text, timestamptz, text, text, text, text, text, boolean);

create or replace function public.create_errand(
  p_item_code            text,
  p_fee                  integer,
  p_desired_time_type    text,
  p_conditions           jsonb default '{}'::jsonb,
  p_description          text default null,
  p_custom_title         text default null,
  p_desired_at           timestamptz default null,
  p_landmark             text default null,
  p_needs_indoor         boolean default false,
  p_indoor_presence_ack  boolean default false,
  p_address_detail       text default null,
  p_entrance_code        text default null,
  p_private_note         text default null,
  p_payment_method       text default 'direct',
  p_prohibited_ack       boolean default false
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid        uuid := auth.uid();
  v_profile    public.profiles;
  v_item       public.errand_items;
  v_base       record;
  v_min        integer := (public.platform_setting('errand_min_fee') #>> '{}')::int;
  v_max        integer := (public.platform_setting('errand_max_fee') #>> '{}')::int;
  v_step       integer := (public.platform_setting('errand_fee_step') #>> '{}')::int;
  v_open_hours integer := (public.platform_setting('errand_open_hours') #>> '{}')::int;
  v_max_open   integer := (public.platform_setting('errand_max_open_per_user') #>> '{}')::int;
  v_max_daily  integer := (public.platform_setting('errand_max_daily_per_user') #>> '{}')::int;
  v_desc       text := coalesce(btrim(p_description), '');
  v_title      text := nullif(btrim(p_custom_title), '');
  v_landmark   text := nullif(btrim(p_landmark), '');
  v_address    text := nullif(btrim(p_address_detail), '');
  v_entrance   text := nullif(btrim(p_entrance_code), '');
  v_note       text := nullif(btrim(p_private_note), '');
  v_conditions jsonb;
  v_indoor     boolean;
  v_blocked    text;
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
  select i.* into v_item from public.errand_items i
    join public.errand_categories c on c.code = i.category_code and c.is_active
   where i.code = p_item_code and i.is_active;
  if v_item.code is null then
    raise exception 'INVALID_ITEM' using errcode = '22023';
  end if;

  -- 직접 입력: 제목·내용 필수
  if v_item.is_custom then
    if v_title is null or char_length(v_title) < 2 or char_length(v_title) > 40 then
      raise exception 'INVALID_TITLE: 심부름 제목을 2~40자로 적어 주세요' using errcode = '22023';
    end if;
    if char_length(v_desc) < 5 then
      raise exception 'INVALID_DESCRIPTION: 직접 입력 심부름은 할 일을 5자 이상 적어 주세요' using errcode = '22023';
    end if;
  else
    v_title := null;
  end if;
  if char_length(v_desc) > 500 then
    raise exception 'INVALID_DESCRIPTION: 요청사항은 500자까지입니다' using errcode = '22023';
  end if;
  if char_length(v_landmark) > 40 then
    raise exception 'INVALID_LANDMARK: 근처 장소는 40자까지입니다' using errcode = '22023';
  end if;
  if char_length(v_address) > 100 or char_length(v_entrance) > 30 or char_length(v_note) > 300 then
    raise exception 'INVALID_PRIVATE_FIELD: 비공개 정보가 너무 깁니다' using errcode = '22023';
  end if;

  v_conditions := public.errand_validate_conditions(v_item.condition_schema, p_conditions);

  -- 실내 작업: 의뢰인 동석이 있어야만
  v_indoor := case v_item.indoor_mode when 'required' then true when 'none' then false
                                      else coalesce(p_needs_indoor, false) end;
  if v_indoor and not coalesce(p_indoor_presence_ack, false) then
    raise exception 'INDOOR_PRESENCE_REQUIRED: 집 안 작업은 의뢰인이 함께 있을 때만 요청할 수 있어요' using errcode = '22023';
  end if;

  -- 금지 키워드 — 공개되는 글자와 비공개 메모 모두
  v_blocked := public.errand_blocked_reason(
    concat_ws(' ', v_title, v_desc, v_landmark, v_note,
              (select string_agg(value, ' ') from jsonb_each_text(v_conditions))));
  if v_blocked is not null then
    raise exception 'BLOCKED_KEYWORD: %', v_blocked using errcode = '22023';
  end if;

  if p_fee is null or p_fee < v_min or p_fee > v_max or p_fee % v_step <> 0 then
    raise exception 'INVALID_FEE: 심부름비는 %원~%원, %원 단위입니다', v_min, v_max, v_step using errcode = '22023';
  end if;
  if coalesce(p_payment_method, 'direct') <> 'direct' then
    raise exception 'SAFE_PAYMENT_NOT_AVAILABLE: 지금은 만나서 직접 결제만 가능합니다' using errcode = '22023';
  end if;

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

  perform pg_advisory_xact_lock(hashtextextended('create_errand:' || v_uid::text, 0));
  if (select count(*) from public.errands
       where requester_id = v_uid and status = 'open' and expires_at > now()) >= v_max_open then
    raise exception 'RATE_LIMITED_OPEN: 동시에 모집할 수 있는 심부름은 %개까지입니다', v_max_open using errcode = 'P0001';
  end if;
  if (select count(*) from public.errands
       where requester_id = v_uid and created_at > now() - interval '24 hours') >= v_max_daily then
    raise exception 'RATE_LIMITED_DAILY: 하루에 등록할 수 있는 심부름은 %개까지입니다', v_max_daily using errcode = 'P0001';
  end if;

  insert into public.errands (requester_id, category_code, item_code, custom_title, conditions, description, landmark,
                              fee, payment_method, desired_time_type, desired_at, region_code, sigungu_code,
                              approx_location, expires_at, prohibited_ack_at, needs_indoor, indoor_presence_ack_at)
  values (v_uid, v_item.category_code, v_item.code, v_title, v_conditions, v_desc, v_landmark,
          p_fee, 'direct', p_desired_time_type, p_desired_at, v_base.region_code, v_base.sigungu_code,
          public.errand_approx_point(v_base.point), v_expires, now(), v_indoor, case when v_indoor then now() end)
  returning id into v_id;

  insert into public.errand_private (errand_id, address_detail, entrance_code_enc, private_note, exact_location)
  values (v_id, v_address,
          case when v_entrance is null then null else pgp_sym_encrypt(v_entrance, public.errand_field_key()) end,
          v_note,
          case when v_base.has_exact then v_base.point end);

  return v_id;
end $$;
revoke all on function public.create_errand(text, integer, text, jsonb, text, text, timestamptz, text, boolean, boolean, text, text, text, text, boolean)
  from public, anon;
grant execute on function public.create_errand(text, integer, text, jsonb, text, text, timestamptz, text, boolean, boolean, text, text, text, text, boolean)
  to authenticated;

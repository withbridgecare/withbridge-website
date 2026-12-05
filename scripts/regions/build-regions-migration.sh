#!/usr/bin/env bash
# =============================================================================
# 전국 행정구역 데이터 마이그레이션 생성기
#
#   행정동 경계 GeoJSON → supabase/migrations/<timestamp>_regions_data.sql
#
# 데이터 출처(반드시 서비스 화면/약관의 '오픈소스·데이터 출처'에 표기):
#   - 통계청 통계지리정보서비스(SGIS) 행정동 경계 — 공공누리 제1유형(출처표시)
#   - vuski/admdongkor (https://github.com/vuski/admdongkor) 가공본 — CC BY 4.0
#     파일: ver<YYYYMMDD>/HangJeongDong_ver<YYYYMMDD>.geojson (WGS84)
#
# 사용법:
#   1) 로컬 개발 DB 실행:   npx supabase start
#   2) GeoJSON 받기(약 35MB):
#        curl -L -o /tmp/hjd.geojson \
#          https://raw.githubusercontent.com/vuski/admdongkor/master/ver20261001/HangJeongDong_ver20261001.geojson
#   3) 생성:
#        scripts/regions/build-regions-migration.sh /tmp/hjd.geojson 20261001 \
#          supabase/migrations/20261205090200_regions_data.sql
#      (DATABASE_URL 을 지정하지 않으면 로컬 개발 DB postgres://postgres:postgres@127.0.0.1:54322/postgres 사용)
#
# 생성된 SQL 은 "upsert + 이번 버전에 없는 동은 is_active=false" 방식이라, 새 버전 데이터로 다시 만든
# 파일을 새 마이그레이션으로 추가하면 행정동 통폐합이 그대로 반영됩니다(옛 코드는 지우지 않음).
#
# 경계 단순화: ST_SimplifyPreserveTopology 0.0005°(약 50m) + 0.00001° 격자 스냅 → 약 5MB.
# 대표 지점: 원본 경계의 ST_PointOnSurface(항상 경계 안쪽에 있는 점).
# =============================================================================
set -euo pipefail

GEOJSON="${1:?GeoJSON 경로를 지정하세요}"
VERSION="${2:?데이터 버전(예: 20261001)을 지정하세요}"
OUT="${3:?출력 SQL 경로를 지정하세요}"
DB="${DATABASE_URL:-postgres://postgres:postgres@127.0.0.1:54322/postgres}"

if ! [[ "$VERSION" =~ ^[0-9]{8}$ ]]; then
  echo "VERSION 은 YYYYMMDD 형식이어야 합니다: $VERSION" >&2
  exit 1
fi

TMP_SQL="$(mktemp)"
trap 'rm -f "$TMP_SQL"' EXIT

psql "$DB" -v ON_ERROR_STOP=1 -q -X -v geojson_path="$GEOJSON" <<'SQL'
drop schema if exists regions_build cascade;
create schema regions_build;
create table regions_build.raw (j jsonb);
\set content `cat :geojson_path`
insert into regions_build.raw select jsonb_array_elements(:'content'::jsonb -> 'features');

create table regions_build.dong as
select j->'properties'->>'adm_cd2' as code,
       j->'properties'->>'adm_nm'  as adm_nm,
       j->'properties'->>'sido'    as sido,
       j->'properties'->>'sidonm'  as sidonm,
       j->'properties'->>'sgg'     as sgg,
       -- '포항시남구' → '포항시 남구' (일반구가 있는 시)
       regexp_replace(j->'properties'->>'sggnm', '^([가-힣]+시)([가-힣]+구)$', '\1 \2') as sggnm,
       extensions.st_setsrid(extensions.st_geomfromgeojson(j->>'geometry'), 4326) as g
  from regions_build.raw;

-- 데이터 검증: 코드 형식과 상하위 코드 일치
do $$
declare v_bad integer;
begin
  select count(*) into v_bad from regions_build.dong
   where code !~ '^\d{10}$' or sgg !~ '^\d{5}$' or sido !~ '^\d{2}$'
      or left(code, 5) <> sgg or left(sgg, 2) <> sido
      or coalesce(sidonm, '') = '' or coalesce(sggnm, '') = '';
  if v_bad > 0 then
    raise exception '형식이 맞지 않는 행정동 % 건', v_bad;
  end if;
  select count(*) - count(distinct code) into v_bad from regions_build.dong;
  if v_bad > 0 then
    raise exception '중복 코드 % 건', v_bad;
  end if;
end $$;

alter table regions_build.dong add column simple extensions.geometry;
update regions_build.dong
   set simple = extensions.st_multi(extensions.st_collectionextract(extensions.st_makevalid(
                  extensions.st_snaptogrid(extensions.st_simplifypreservetopology(g, 0.0005), 0.00001)), 3));
-- 단순화로 아주 작은 동이 사라지면 원본을 씁니다.
update regions_build.dong set simple = extensions.st_multi(g) where simple is null or extensions.st_isempty(simple);

create table regions_build.out as
select 1::smallint as level, sido as code, null::text as parent_code, sido as sido_code, null::text as sigungu_code,
       min(sidonm) as name, min(sidonm) as full_name,
       extensions.st_pointonsurface(extensions.st_union(simple)) as pt, null::text as wkt
  from regions_build.dong group by sido
union all
select 2, sgg, min(sido), min(sido), sgg, min(sggnm), min(sidonm) || ' ' || min(sggnm),
       extensions.st_pointonsurface(extensions.st_union(simple)), null
  from regions_build.dong group by sgg
union all
select 3, code, sgg, sido, sgg, split_part(adm_nm, ' ', 3), sidonm || ' ' || sggnm || ' ' || split_part(adm_nm, ' ', 3),
       extensions.st_pointonsurface(g), extensions.st_astext(simple)
  from regions_build.dong;
SQL

{
  cat <<EOF
-- ============================================================================
-- 동네 심부름 플랫폼 — 전국 행정구역 데이터 (3/5)   ※ 자동 생성 파일, 직접 고치지 마세요.
--   생성: scripts/regions/build-regions-migration.sh (데이터 버전 ${VERSION})
--   출처: 통계청 SGIS 행정동 경계(공공누리 제1유형), vuski/admdongkor 가공본(CC BY 4.0)
-- ============================================================================

create temp table _regions_import (
  code text primary key, level smallint not null, parent_code text, sido_code text not null,
  sigungu_code text, name text not null, full_name text not null,
  center_lat double precision not null, center_lng double precision not null, boundary_wkt text
) on commit drop;

EOF
} > "$OUT"

psql "$DB" -v ON_ERROR_STOP=1 -q -X -A -t <<'SQL' >> "$OUT"
with numbered as (
  select o.*, row_number() over (order by level, code) as rn from regions_build.out o
)
select 'insert into _regions_import values' || E'\n' ||
       string_agg(
         format('(%L,%s,%L,%L,%L,%L,%L,%s,%s,%L)',
                code, level, parent_code, sido_code, sigungu_code, name, full_name,
                round(extensions.st_y(pt)::numeric, 6), round(extensions.st_x(pt)::numeric, 6), wkt),
         E',\n' order by rn) || ';' || E'\n'
  from numbered
 group by (rn - 1) / 200
 order by min(rn);
SQL

cat >> "$OUT" <<EOF

insert into public.regions as r
  (code, level, parent_code, sido_code, sigungu_code, name, full_name, center_lat, center_lng, boundary, is_active, data_version)
select code, level, parent_code, sido_code, sigungu_code, name, full_name, center_lat, center_lng,
       case when boundary_wkt is null then null else extensions.st_geomfromtext(boundary_wkt, 4326) end,
       true, '${VERSION}'
  from _regions_import
on conflict (code) do update
   set level = excluded.level, parent_code = excluded.parent_code, sido_code = excluded.sido_code,
       sigungu_code = excluded.sigungu_code, name = excluded.name, full_name = excluded.full_name,
       center_lat = excluded.center_lat, center_lng = excluded.center_lng, boundary = excluded.boundary,
       is_active = true, data_version = excluded.data_version;

-- 이번 버전에 없는 구역(통폐합 등)은 지우지 않고 비활성화
update public.regions set is_active = false
 where is_active and code not in (select code from _regions_import);
EOF

psql "$DB" -q -X -c 'drop schema if exists regions_build cascade' >/dev/null
echo "생성 완료: $OUT ($(du -h "$OUT" | cut -f1))"

/**
 * 전국 행정구역(시/도 → 시/군/구 → 읍/면/동) 조회.
 * 데이터: supabase/migrations/*_regions*.sql — 통계청 SGIS 행정동 경계(공공누리 1유형), vuski/admdongkor(CC BY 4.0).
 *
 * 원칙 2: 화면은 이 함수들을 쓰고 supabase 를 직접 부르지 않습니다.
 * 이 파일에는 next/* 와 브라우저 전용 코드를 넣지 않습니다.
 */
import type { WBSupabaseClient } from '@/lib/supabase/client';

export type RegionLevel = 1 | 2 | 3;

export type Region = {
  code: string;
  level: RegionLevel;
  name: string;
  fullName: string;
  centerLat: number;
  centerLng: number;
};

type RegionRow = {
  code: string;
  level: number;
  name: string;
  full_name: string;
  center_lat: number;
  center_lng: number;
};

function toRegion(row: RegionRow): Region {
  return {
    code: row.code,
    level: row.level as RegionLevel,
    name: row.name,
    fullName: row.full_name,
    centerLat: row.center_lat,
    centerLng: row.center_lng,
  };
}

/** 부모 코드가 없으면 시/도 목록, 있으면 그 하위(시/군/구 또는 읍/면/동) 목록 */
export async function listRegionChildren(client: WBSupabaseClient, parentCode?: string | null): Promise<Region[]> {
  const { data, error } = await client.rpc('region_children', parentCode ? { p_parent_code: parentCode } : {});
  if (error) throw error;
  return ((data ?? []) as RegionRow[]).map(toRegion);
}

/** 읍/면/동 이름 검색 — '구월', '남동 구월'처럼 공백으로 나눈 단어가 모두 들어간 동 */
export async function searchRegions(client: WBSupabaseClient, query: string, limit = 20): Promise<Region[]> {
  const q = query.trim();
  if (!q) return [];
  const { data, error } = await client.rpc('region_search', { p_query: q, p_limit: limit });
  if (error) throw error;
  return ((data ?? []) as RegionRow[]).map(toRegion);
}

/** 좌표가 속한 읍/면/동 (없으면 null) */
export async function findRegionAtPoint(client: WBSupabaseClient, lat: number, lng: number): Promise<Region | null> {
  const { data, error } = await client.rpc('region_at_point', { p_lat: lat, p_lng: lng });
  if (error) throw error;
  const row = ((data ?? []) as RegionRow[])[0];
  return row ? toRegion(row) : null;
}

/** 시/도 코드(2자리) · 시/군/구 코드(5자리) — 읍/면/동 코드(10자리)에서 상위 코드를 꺼냅니다 */
export function parentCodesOf(emdCode: string): { sido: string; sigungu: string } {
  return { sido: emdCode.slice(0, 2), sigungu: emdCode.slice(0, 5) };
}

/** '구월1동' → '구월1동을', '송도' → '송도를' (받침 유무로 목적격 조사 선택; 숫자로 끝나면 읽는 소리 기준) */
export function withObjectParticle(word: string): string {
  const last = word.trim().slice(-1);
  if (!last) return word;
  const code = last.charCodeAt(0);
  let hasFinal: boolean;
  if (code >= 0xac00 && code <= 0xd7a3) hasFinal = (code - 0xac00) % 28 !== 0;
  else if (/[0-9]/.test(last)) hasFinal = '013678'.includes(last); // 영·일·삼·육·칠·팔
  else hasFinal = false;
  return word + (hasFinal ? '을' : '를');
}

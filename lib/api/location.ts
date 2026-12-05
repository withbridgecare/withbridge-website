/**
 * 내 동네·기준 위치 (profiles.region_code / location / search_radius_m).
 *
 * 정확한 좌표는 위치정보 이용 동의가 있을 때만 저장되고, 본인만 get_my_location() 으로 볼 수 있습니다
 * (profiles.location 컬럼은 API 로 직접 읽을 수 없음 — supabase/migrations/*_profile_location.sql).
 */
import type { WBSupabaseClient } from '@/lib/supabase/client';

/** 화면에서 고를 수 있는 노출 반경(m). DB 는 1,000~5,000m 를 허용합니다. */
export const RADIUS_OPTIONS_M = [2000, 3000] as const;

export type MyLocation = {
  regionCode: string | null;
  regionName: string | null;
  regionFullName: string | null;
  sigunguCode: string | null;
  sidoCode: string | null;
  hasPoint: boolean;
  lat: number | null;
  lng: number | null;
  searchRadiusM: number;
  locationConsentAt: string | null;
  locationUpdatedAt: string | null;
};

type MyLocationRow = {
  region_code: string | null;
  region_name: string | null;
  region_full_name: string | null;
  sigungu_code: string | null;
  sido_code: string | null;
  has_point: boolean;
  lat: number | null;
  lng: number | null;
  search_radius_m: number;
  location_consent_at: string | null;
  location_updated_at: string | null;
};

function toMyLocation(row: MyLocationRow | null): MyLocation | null {
  if (!row) return null;
  return {
    regionCode: row.region_code,
    regionName: row.region_name,
    regionFullName: row.region_full_name,
    sigunguCode: row.sigungu_code,
    sidoCode: row.sido_code,
    hasPoint: !!row.has_point,
    lat: row.lat,
    lng: row.lng,
    searchRadiusM: row.search_radius_m,
    locationConsentAt: row.location_consent_at,
    locationUpdatedAt: row.location_updated_at,
  };
}

export async function getMyLocation(client: WBSupabaseClient): Promise<MyLocation | null> {
  const { data, error } = await client.rpc('get_my_location');
  if (error) throw error;
  return toMyLocation(data as MyLocationRow | null);
}

export type SetMyLocationInput = {
  /** 읍/면/동 코드(10자리). 좌표만 줄 때는 생략 — 서버가 좌표로 동을 찾습니다. */
  regionCode?: string | null;
  lat?: number | null;
  lng?: number | null;
  radiusM?: number | null;
  /** 이번에 위치정보 이용에 동의했는지(좌표를 보낼 때 필요, 이미 동의했다면 생략 가능) */
  locationConsent?: boolean;
};

export async function setMyLocation(client: WBSupabaseClient, input: SetMyLocationInput): Promise<MyLocation | null> {
  const { data, error } = await client.rpc('set_my_location', {
    p_region_code: input.regionCode ?? undefined,
    p_lat: input.lat ?? undefined,
    p_lng: input.lng ?? undefined,
    p_radius_m: input.radiusM ?? undefined,
    p_location_consent: input.locationConsent ?? false,
  });
  if (error) throw error;
  return toMyLocation(data as MyLocationRow | null);
}

/** 위치정보 이용 동의 철회 — 정확한 좌표와 동의 기록을 지웁니다(동네는 유지). */
export async function clearMyLocation(client: WBSupabaseClient): Promise<MyLocation | null> {
  const { data, error } = await client.rpc('clear_my_location');
  if (error) throw error;
  return toMyLocation(data as MyLocationRow | null);
}

/** set_my_location 오류 코드를 사용자 문구로 */
export function locationErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  if (msg.includes('LOCATION_CONSENT_REQUIRED')) return '현재 위치를 쓰려면 위치정보 이용에 동의해 주세요.';
  if (msg.includes('REGION_POINT_MISMATCH')) return '현재 위치와 선택한 동네가 너무 멀어요. 동네를 다시 골라 주세요.';
  if (msg.includes('REGION_NOT_FOUND_AT_POINT') || msg.includes('POINT_OUT_OF_RANGE'))
    return '현재 위치에서 동네를 찾지 못했어요. 목록에서 직접 골라 주세요.';
  if (msg.includes('INVALID_REGION')) return '읍/면/동까지 선택해 주세요.';
  if (msg.includes('NOT_AUTHENTICATED')) return '로그인이 필요합니다.';
  return '동네를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

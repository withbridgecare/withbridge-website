/**
 * 운영 설정(platform_settings) — 수수료율·최소 수수료·안전결제 스위치 등.
 *
 * 원칙 3: 운영자가 바꾸는 값은 코드가 아니라 DB 에 둡니다. 화면은 여기 값을 읽어 안내만 하고,
 * 실제 금액 검증·수수료 계산은 서버(RPC)가 합니다.
 */
import type { WBSupabaseClient } from '@/lib/supabase/client';
import type { Json } from '@/lib/types/database';

/** 비로그인 화면에도 공개되는 설정 (get_public_settings) */
export type PublicSettings = {
  platformFeeRate: number;
  minFeeAmount: number;
  safePaymentEnabled: boolean;
  errandMinFee: number;
  errandFeeStep: number;
  errandMaxFee: number;
  errandOpenHours: number;
  autoConfirmHours: number;
};

/** DB 를 읽지 못했을 때 화면이 쓰는 안전한 기본값 — 안전결제는 꺼진 것으로 봅니다. */
export const FALLBACK_PUBLIC_SETTINGS: PublicSettings = {
  platformFeeRate: 0,
  minFeeAmount: 0,
  safePaymentEnabled: false,
  errandMinFee: 5000,
  errandFeeStep: 1000,
  errandMaxFee: 300000,
  errandOpenHours: 24,
  autoConfirmHours: 24,
};

export async function getPublicSettings(client: WBSupabaseClient): Promise<PublicSettings> {
  const { data, error } = await client.rpc('get_public_settings');
  if (error) throw error;
  const s = (data ?? {}) as Record<string, unknown>;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  return {
    platformFeeRate: num(s.platform_fee_rate, FALLBACK_PUBLIC_SETTINGS.platformFeeRate),
    minFeeAmount: num(s.min_fee_amount, FALLBACK_PUBLIC_SETTINGS.minFeeAmount),
    safePaymentEnabled: s.safe_payment_enabled === true,
    errandMinFee: num(s.errand_min_fee, FALLBACK_PUBLIC_SETTINGS.errandMinFee),
    errandFeeStep: num(s.errand_fee_step, FALLBACK_PUBLIC_SETTINGS.errandFeeStep),
    errandMaxFee: num(s.errand_max_fee, FALLBACK_PUBLIC_SETTINGS.errandMaxFee),
    errandOpenHours: num(s.errand_open_hours, FALLBACK_PUBLIC_SETTINGS.errandOpenHours),
    autoConfirmHours: num(s.auto_confirm_hours, FALLBACK_PUBLIC_SETTINGS.autoConfirmHours),
  };
}

export type FeeQuote = { amount: number; feeRate: number; minFee: number; fee: number; payout: number };

/** 현재 설정 기준 수수료 미리보기(결제 화면 안내용). 실제 거래는 결제 시점 값이 고정됩니다. */
export async function quotePlatformFee(client: WBSupabaseClient, amount: number): Promise<FeeQuote> {
  const { data, error } = await client.rpc('quote_platform_fee', { p_amount: amount });
  if (error) throw error;
  const row = (data ?? [])[0];
  if (!row) throw new Error('수수료를 계산하지 못했습니다.');
  return { amount: row.amount, feeRate: Number(row.fee_rate), minFee: row.min_fee, fee: row.fee, payout: row.payout };
}

// ── 관리자 ──────────────────────────────────────────────────────────────

export type SettingValueType = 'number' | 'integer' | 'boolean' | 'text';

export type PlatformSetting = {
  key: string;
  value: Json;
  valueType: SettingValueType;
  isPublic: boolean;
  label: string;
  description: string;
  updatedAt: string;
  updatedBy: string | null;
};

type SettingRow = {
  key: string;
  value: Json;
  value_type: string;
  is_public: boolean;
  label: string;
  description: string;
  updated_at: string;
  updated_by: string | null;
};

function toSetting(row: SettingRow): PlatformSetting {
  return {
    key: row.key,
    value: row.value,
    valueType: row.value_type as SettingValueType,
    isPublic: row.is_public,
    label: row.label,
    description: row.description,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

/** 전체 설정 목록 — RLS 로 관리자만 행이 보입니다(일반 회원은 빈 목록). */
export async function listPlatformSettings(client: WBSupabaseClient): Promise<PlatformSetting[]> {
  const { data, error } = await client
    .from('platform_settings')
    .select('key, value, value_type, is_public, label, description, updated_at, updated_by')
    .order('key');
  if (error) throw error;
  return (data ?? []).map(toSetting);
}

/** 설정 변경 — 서버가 값 범위를 검증하고 admin_logs 에 이전/새 값을 남깁니다. */
export async function updatePlatformSetting(client: WBSupabaseClient, key: string, value: Json): Promise<PlatformSetting> {
  const { data, error } = await client.rpc('admin_update_platform_setting', { p_key: key, p_value: value });
  if (error) throw error;
  return toSetting(data as SettingRow);
}

/** 설정 변경 오류를 관리자에게 보여줄 문구로 (서버 메시지의 ':' 뒤 설명을 씁니다) */
export function settingErrorMessage(error: unknown): string {
  const msg = String((error as { message?: string })?.message ?? error);
  if (msg.includes('NOT_ADMIN')) return '관리자만 바꿀 수 있습니다.';
  const idx = msg.indexOf(':');
  return idx >= 0 ? msg.slice(idx + 1).trim() : msg;
}

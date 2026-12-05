/**
 * 동네 심부름 — 종류(퀵버튼)·등록·주변 목록·상세·내 글·취소·빈 동네 요약.
 *
 * 매칭 전 개인정보(동·호수, 공동현관 비밀번호, 메모, 연락처)는 DB 에서 별도 테이블(errand_private)에 있고
 * 의뢰인 본인만 getErrandPrivate() 로 받습니다. 목록·상세 응답에는 그 값이 아예 들어 있지 않습니다
 * (화면에서 숨기는 것이 아님 — supabase/migrations/*_errands.sql).
 *
 * 금액·한도·시간 검증은 서버(create_errand)가 합니다. 화면 검사는 안내용입니다.
 */
import { isSupabaseConfigured, type WBSupabaseClient } from '@/lib/supabase/client';
import catalogFixture from '@/lib/api/fixtures/errand-catalog.json';

/** 핵심 조건 입력 양식 한 칸 (errand_items.condition_schema) */
export type ConditionField =
  | { key: string; label: string; type: 'select'; options: string[]; required?: boolean }
  | { key: string; label: string; type: 'text'; max?: number; placeholder?: string; required?: boolean }
  | { key: string; label: string; type: 'number'; min?: number; max?: number; unit?: string; required?: boolean }
  | { key: string; label: string; type: 'boolean'; required?: boolean };

export type ConditionValues = Record<string, string | number | boolean>;

export type IndoorMode = 'none' | 'required' | 'optional';

/** 세부 항목 */
export type ErrandItem = {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  defaultFee: number;
  indoorMode: IndoorMode;
  involvesPurchase: boolean;
  isCustom: boolean;
  isFeatured: boolean;
  conditionSchema: ConditionField[];
};

/** 대분류 + 그 아래 세부 항목 */
export type ErrandCategory = {
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
  items: ErrandItem[];
};

export type DesiredTimeType = 'asap' | 'today' | 'scheduled';
export type ErrandStatus = 'open' | 'matched' | 'in_progress' | 'completed' | 'cancelled' | 'expired';

export type ErrandSummary = {
  id: string;
  categoryCode: string;
  categoryLabel: string;
  categoryShortLabel: string;
  categoryIcon: string;
  itemCode: string;
  itemLabel: string;
  /** 직접 입력 제목, 아니면 세부 항목 이름 */
  title: string;
  /** 핵심 조건 '라벨: 값' (공개 정보) */
  conditions: { label: string; value: string }[];
  involvesPurchase: boolean;
  needsIndoor: boolean;
  description: string;
  landmark: string | null;
  fee: number;
  paymentMethod: 'direct' | 'safe';
  desiredTimeType: DesiredTimeType;
  desiredAt: string | null;
  regionCode: string;
  regionName: string;
  regionFullName: string;
  status: ErrandStatus;
  expiresAt: string;
  createdAt: string;
  /** 100m 단위로 반올림한 거리(최소 300). 기준점이 없으면 null */
  distanceM: number | null;
  isMine: boolean;
  requesterNickname: string;
  /** 주변 목록에서만: 반경 안이면 true, 같은 시/군/구의 조금 먼 글이면 false */
  isNearby?: boolean;
  closedAt?: string | null;
};

export type ErrandDetail = ErrandSummary & {
  hasAddressDetail: boolean;
  hasEntranceCode: boolean;
  hasPrivateNote: boolean;
  closedAt: string | null;
  cancelReason: string | null;
};

export type ErrandPrivate = {
  addressDetail: string | null;
  entranceCode: string | null;
  privateNote: string | null;
  contactPhone: string | null;
  purgedAt: string | null;
};

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown) => (typeof v === 'string' ? v : null);
const numOrNull = (v: unknown) => (typeof v === 'number' ? v : null);

function toSummary(r: Row): ErrandSummary {
  return {
    id: str(r.id),
    categoryCode: str(r.category_code),
    categoryLabel: str(r.category_label),
    categoryShortLabel: str(r.category_short_label),
    categoryIcon: str(r.category_icon),
    itemCode: str(r.item_code),
    itemLabel: str(r.item_label),
    title: str(r.title) || str(r.item_label),
    conditions: Array.isArray(r.conditions)
      ? (r.conditions as Row[]).map((c) => ({ label: str(c.label), value: str(c.value) }))
      : [],
    involvesPurchase: r.involves_purchase === true,
    needsIndoor: r.needs_indoor === true,
    description: str(r.description),
    landmark: strOrNull(r.landmark),
    fee: Number(r.fee ?? 0),
    paymentMethod: r.payment_method === 'safe' ? 'safe' : 'direct',
    desiredTimeType: (r.desired_time_type as DesiredTimeType) ?? 'asap',
    desiredAt: strOrNull(r.desired_at),
    regionCode: str(r.region_code),
    regionName: str(r.region_name),
    regionFullName: str(r.region_full_name),
    status: (r.status as ErrandStatus) ?? 'open',
    expiresAt: str(r.expires_at),
    createdAt: str(r.created_at),
    distanceM: numOrNull(r.distance_m),
    isMine: r.is_mine === true,
    requesterNickname: str(r.requester_nickname) || '이웃',
    isNearby: typeof r.is_nearby === 'boolean' ? r.is_nearby : undefined,
    closedAt: 'closed_at' in r ? strOrNull(r.closed_at) : undefined,
  };
}

/** 대분류와 세부 항목(조건 양식 포함) — 누구나 */
export async function listErrandCatalog(client: WBSupabaseClient): Promise<ErrandCategory[]> {
  // 로컬 미리보기 모드(Supabase 연결 정보 없음): DB 에서 뽑아 둔 사본으로 화면만 그립니다(npm run db:types 가 갱신).
  if (!isSupabaseConfigured()) return parseCatalog(catalogFixture as unknown);
  const { data, error } = await client.rpc('list_errand_catalog');
  if (error) throw error;
  return parseCatalog(data);
}

function parseCatalog(data: unknown): ErrandCategory[] {
  return (Array.isArray(data) ? (data as Row[]) : []).map((c) => ({
    code: str(c.code),
    label: str(c.label),
    shortLabel: str(c.short_label),
    description: str(c.description),
    icon: str(c.icon),
    items: (Array.isArray(c.items) ? (c.items as Row[]) : []).map((i) => ({
      code: str(i.code),
      label: str(i.label),
      shortLabel: str(i.short_label),
      description: str(i.description),
      defaultFee: Number(i.default_fee ?? 0),
      indoorMode: (i.indoor_mode as IndoorMode) ?? 'none',
      involvesPurchase: i.involves_purchase === true,
      isCustom: i.is_custom === true,
      isFeatured: i.is_featured === true,
      conditionSchema: Array.isArray(i.condition_schema) ? (i.condition_schema as ConditionField[]) : [],
    })),
  }));
}

export type CreateErrandInput = {
  itemCode: string;
  conditions: ConditionValues;
  /** 기타 요청사항(직접 입력 항목은 필수 5자 이상) */
  description: string;
  /** 직접 입력 항목의 제목 */
  customTitle?: string | null;
  fee: number;
  desiredTimeType: DesiredTimeType;
  /** desiredTimeType 이 'scheduled' 일 때만 (ISO 문자열) */
  desiredAt?: string | null;
  landmark?: string | null;
  /** 실내 여부를 고르는 항목(optional)에서 '집 안 작업'을 골랐는지 */
  needsIndoor?: boolean;
  /** 집 안 작업일 때 '의뢰인 동석' 확인 */
  indoorPresenceAck?: boolean;
  addressDetail?: string | null;
  entranceCode?: string | null;
  privateNote?: string | null;
  prohibitedAck: boolean;
};

/** 심부름 등록 — 새 심부름 id */
export async function createErrand(client: WBSupabaseClient, input: CreateErrandInput): Promise<string> {
  const { data, error } = await client.rpc('create_errand', {
    p_item_code: input.itemCode,
    p_fee: input.fee,
    p_desired_time_type: input.desiredTimeType,
    p_conditions: input.conditions,
    p_description: input.description || undefined,
    p_custom_title: input.customTitle || undefined,
    p_desired_at: input.desiredTimeType === 'scheduled' ? (input.desiredAt ?? undefined) : undefined,
    p_landmark: input.landmark || undefined,
    p_needs_indoor: input.needsIndoor ?? false,
    p_indoor_presence_ack: input.indoorPresenceAck ?? false,
    p_address_detail: input.addressDetail || undefined,
    p_entrance_code: input.entranceCode || undefined,
    p_private_note: input.privateNote || undefined,
    p_payment_method: 'direct',
    p_prohibited_ack: input.prohibitedAck,
  });
  if (error) throw error;
  return data as string;
}

export type NearbyErrands = {
  radiusM: number;
  regionCode: string;
  /** 'point' = 저장한 현재 위치 기준, 'region' = 동네 중심 기준 */
  basis: 'point' | 'region';
  items: ErrandSummary[];
};

export async function listNearbyErrands(
  client: WBSupabaseClient,
  opts: { radiusM?: number | null; categoryCode?: string | null; limit?: number } = {},
): Promise<NearbyErrands> {
  const { data, error } = await client.rpc('errands_nearby', {
    p_radius_m: opts.radiusM ?? undefined,
    p_category_code: opts.categoryCode ?? undefined,
    p_limit: opts.limit ?? undefined,
  });
  if (error) throw error;
  const d = (data ?? {}) as Row;
  return {
    radiusM: Number(d.radius_m ?? 3000),
    regionCode: str(d.region_code),
    basis: d.basis === 'point' ? 'point' : 'region',
    items: Array.isArray(d.items) ? (d.items as Row[]).map(toSummary) : [],
  };
}

export async function getErrandDetail(client: WBSupabaseClient, errandId: string): Promise<ErrandDetail> {
  const { data, error } = await client.rpc('errand_detail', { p_errand_id: errandId });
  if (error) throw error;
  const r = (data ?? {}) as Row;
  return {
    ...toSummary(r),
    hasAddressDetail: r.has_address_detail === true,
    hasEntranceCode: r.has_entrance_code === true,
    hasPrivateNote: r.has_private_note === true,
    closedAt: strOrNull(r.closed_at),
    cancelReason: strOrNull(r.cancel_reason),
  };
}

/** 비공개 정보 — 의뢰인 본인만(다른 회원은 서버가 거부) */
export async function getErrandPrivate(client: WBSupabaseClient, errandId: string): Promise<ErrandPrivate> {
  const { data, error } = await client.rpc('get_errand_private', { p_errand_id: errandId });
  if (error) throw error;
  const r = (data ?? {}) as Row;
  return {
    addressDetail: strOrNull(r.address_detail),
    entranceCode: strOrNull(r.entrance_code),
    privateNote: strOrNull(r.private_note),
    contactPhone: strOrNull(r.contact_phone),
    purgedAt: strOrNull(r.purged_at),
  };
}

export async function listMyErrands(client: WBSupabaseClient): Promise<ErrandSummary[]> {
  const { data, error } = await client.rpc('my_errands');
  if (error) throw error;
  return Array.isArray(data) ? (data as Row[]).map(toSummary) : [];
}

export async function cancelErrand(client: WBSupabaseClient, errandId: string, reason?: string): Promise<void> {
  const { error } = await client.rpc('cancel_errand', { p_errand_id: errandId, p_reason: reason || undefined });
  if (error) throw error;
}

export type NeighborSummary = {
  code: string;
  name: string;
  fullName: string;
  /** 5명 미만이면 null (몇 명인지 숨김) */
  neighbors: number | null;
  openErrands: number;
};

export async function getNeighborSummary(client: WBSupabaseClient, regionCode: string): Promise<NeighborSummary> {
  const { data, error } = await client.rpc('region_neighbor_summary', { p_region_code: regionCode });
  if (error) throw error;
  const r = (data ?? {}) as Row;
  return {
    code: str(r.code),
    name: str(r.name),
    fullName: str(r.full_name),
    neighbors: numOrNull(r.neighbors),
    openErrands: Number(r.open_errands ?? 0),
  };
}

// ── 화면 표시 도우미 (순수 함수) ──────────────────────────────────────────

export const ERRAND_STATUS_LABEL: Record<ErrandStatus, string> = {
  open: '모집 중',
  matched: '매칭됨',
  in_progress: '진행 중',
  completed: '완료',
  cancelled: '취소됨',
  expired: '마감됨',
};

export function formatFee(won: number): string {
  return `${won.toLocaleString('ko-KR')}원`;
}

/** '821012345678'(DB 정규화 형식) → '010-1234-5678' */
export function formatPhone(raw: string | null): string {
  if (!raw) return '';
  const d = raw.replace(/\D/g, '').replace(/^82/, '0');
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return d;
}

export function formatDistance(m: number | null): string {
  if (m == null) return '';
  if (m <= 300) return '300m 이내';
  if (m < 1000) return `약 ${m}m`;
  return `약 ${(m / 1000).toFixed(1)}km`;
}

export function formatDesiredTime(type: DesiredTimeType, at: string | null): string {
  if (type === 'asap') return '지금 바로';
  if (type === 'today') return '오늘 중';
  if (!at) return '시간 지정';
  const d = new Date(at);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  return sameDay ? `오늘 ${time}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`;
}

export function formatTimeAgo(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  return `${Math.floor(h / 24)}일 전`;
}

/** 서버 오류 코드를 사용자 문구로 */
export function errandErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error);
  const after = (code: string) => msg.split(`${code}:`)[1]?.trim();
  if (msg.includes('OFFLINE')) return '로컬 미리보기 모드라 저장·조회가 꺼져 있어요. Supabase 연결 정보를 넣으면 쓸 수 있어요.';
  if (msg.includes('PHONE_REQUIRED')) return '연락받을 휴대폰 번호를 먼저 등록해 주세요.';
  if (msg.includes('NO_LOCATION')) return '내 동네를 먼저 설정해 주세요.';
  if (msg.includes('PROHIBITED_ACK_REQUIRED')) return '금지 품목 안내를 확인하고 체크해 주세요.';
  if (msg.includes('INVALID_FEE')) return after('INVALID_FEE') ?? '심부름비를 다시 확인해 주세요.';
  if (msg.includes('INVALID_DESIRED_TIME')) return after('INVALID_DESIRED_TIME') ?? '희망 시간을 다시 골라 주세요.';
  if (msg.includes('INVALID_DESCRIPTION')) return after('INVALID_DESCRIPTION') ?? '요청사항을 다시 확인해 주세요.';
  if (msg.includes('INVALID_ITEM')) return '심부름 항목을 다시 골라 주세요.';
  if (msg.includes('INVALID_TITLE')) return '심부름 제목을 2~40자로 적어 주세요.';
  if (msg.includes('INVALID_CONDITION')) return after('INVALID_CONDITION') ?? '조건을 다시 확인해 주세요.';
  if (msg.includes('INDOOR_PRESENCE_REQUIRED')) return '집 안 작업은 의뢰인이 함께 있을 때만 요청할 수 있어요. 동석 확인에 체크해 주세요.';
  if (msg.includes('BLOCKED_KEYWORD'))
    return `요청할 수 없는 내용이 들어 있어요(${after('BLOCKED_KEYWORD') ?? '금지 품목'}). 금지 품목 안내를 확인하고 내용을 고쳐 주세요.`;
  if (msg.includes('INVALID_LANDMARK')) return '근처 장소는 40자까지 적을 수 있어요.';
  if (msg.includes('INVALID_PRIVATE_FIELD')) return '동·호수나 메모가 너무 길어요.';
  if (msg.includes('SAFE_PAYMENT_NOT_AVAILABLE')) return '지금은 만나서 직접 결제만 가능해요.';
  if (msg.includes('RATE_LIMITED_OPEN')) return after('RATE_LIMITED_OPEN') ?? '모집 중인 심부름이 너무 많아요.';
  if (msg.includes('RATE_LIMITED_DAILY')) return after('RATE_LIMITED_DAILY') ?? '오늘은 더 등록할 수 없어요.';
  if (msg.includes('INVALID_STATUS')) return '모집 중인 심부름만 취소할 수 있어요.';
  if (msg.includes('NOT_FOUND')) return '심부름을 찾을 수 없어요. 마감됐거나 취소됐을 수 있어요.';
  if (msg.includes('FORBIDDEN') || msg.includes('AUTH_REQUIRED')) return '로그인이 필요하거나 권한이 없어요.';
  return '처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

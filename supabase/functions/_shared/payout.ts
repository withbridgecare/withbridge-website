// =============================================================================
// 안전결제 정산(에스크로 / 지급대행) 연동 경계
//
// 왜 이 파일이 있나:
//   플랫폼 운영자 계좌에 돈을 모아 두고 사람이 직접 송금하는 구조는 금지입니다. 안전결제 거래의 돈은
//   PG 의 에스크로/지급대행 상품을 통해서만 의뢰인 → 헬퍼로 움직여야 합니다. 그런데 어느 PG·상품을 쓸지는
//   계약이 끝나야 정해지므로, 심부름·결제 로직(단계 6)은 이 인터페이스에만 의존하고 실제 PG 호출은
//   PayoutProvider 구현체 하나에 가둡니다. 계약이 끝나면 구현체를 추가하고 platform_settings 의
//   payout_provider 를 바꾼 뒤 safe_payment_enabled 를 켜면 됩니다(DB 트리거가 순서를 강제).
//
// 지금 상태(단계 1):
//   payout_provider = 'none', safe_payment_enabled = false → resolvePayoutProvider() 는 항상
//   DisabledPayoutProvider 를 돌려주고, 모든 호출은 SAFE_PAYMENT_DISABLED 로 거절됩니다.
//   'portone' 구현은 PG 계약 상품(파트너 정산/지급대행 등)의 API 가 확정되면 단계 6에서 작성합니다.
// =============================================================================
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type PayoutProviderId = "none" | "portone";

/** 결제 시점에 고정한 금액(스냅샷). fee + payout = amount 가 항상 성립해야 합니다(compute_platform_fee). */
export interface SettlementAmounts {
  amount: number;
  fee: number;
  payout: number;
  feeRate: number;
  minFee: number;
}

export interface SettlementRequest {
  /** 우리 쪽 결제 식별자(PG paymentId 와 같게 맞춤) — 같은 요청을 다시 보내도 한 번만 처리되게(멱등 키) */
  paymentId: string;
  errandId: string;
  helperId: string;
  amounts: SettlementAmounts;
}

export type SettlementStatus = "PENDING" | "SCHEDULED" | "PAID_OUT" | "CANCELLED" | "FAILED";

export interface SettlementResult {
  status: SettlementStatus;
  /** PG 쪽 정산/지급 건 식별자 */
  providerReference: string | null;
}

export interface PayoutProvider {
  readonly id: PayoutProviderId;
  /** 거래 완료(구매 확정) 후 헬퍼 몫 지급을 PG 에 요청합니다. 같은 paymentId 로 다시 불러도 안전해야 합니다. */
  requestSettlement(req: SettlementRequest): Promise<SettlementResult>;
  /** 지급 전 거래 취소·환불 시 정산 요청을 취소합니다. 이미 지급됐다면 FAILED 로 알려 운영자가 처리하게 합니다. */
  cancelSettlement(paymentId: string, reason: string): Promise<SettlementResult>;
  /** 정산 상태 재조회(웹훅 누락 대비). */
  getSettlement(paymentId: string): Promise<SettlementResult>;
}

export class SafePaymentDisabledError extends Error {
  readonly code = "SAFE_PAYMENT_DISABLED";
  constructor(detail = "안전결제가 꺼져 있거나 정산 연동이 지정되지 않았습니다.") {
    super(detail);
  }
}

/** 안전결제가 꺼져 있을 때의 구현 — 어떤 요청도 처리하지 않습니다(fail closed). */
export class DisabledPayoutProvider implements PayoutProvider {
  readonly id = "none" as const;
  requestSettlement(): Promise<SettlementResult> {
    return Promise.reject(new SafePaymentDisabledError());
  }
  cancelSettlement(): Promise<SettlementResult> {
    return Promise.reject(new SafePaymentDisabledError());
  }
  getSettlement(): Promise<SettlementResult> {
    return Promise.reject(new SafePaymentDisabledError());
  }
}

/** platform_settings 의 스위치 두 개를 읽습니다. */
export async function readSafePaymentSwitch(
  admin: SupabaseClient,
): Promise<{ enabled: boolean; provider: PayoutProviderId }> {
  const { data, error } = await admin
    .from("platform_settings")
    .select("key, value")
    .in("key", ["safe_payment_enabled", "payout_provider"]);
  if (error) throw error;
  const map = new Map((data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
  const provider = map.get("payout_provider");
  return {
    enabled: map.get("safe_payment_enabled") === true,
    provider: provider === "portone" ? "portone" : "none",
  };
}

/**
 * 지금 설정에 맞는 정산 구현을 돌려줍니다. 스위치가 꺼져 있으면 항상 DisabledPayoutProvider.
 * 새 PG 구현을 추가할 때는 여기 분기만 늘리면 됩니다.
 */
export async function resolvePayoutProvider(admin: SupabaseClient): Promise<PayoutProvider> {
  const { enabled, provider } = await readSafePaymentSwitch(admin);
  if (!enabled || provider === "none") return new DisabledPayoutProvider();
  // provider === "portone": PG 계약 상품의 정산 API 가 확정되면 단계 6에서 구현합니다.
  throw new SafePaymentDisabledError(`정산 연동 '${provider}' 구현이 아직 없습니다. 안전결제를 끄고 운영자에게 알리세요.`);
}

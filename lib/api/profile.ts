/**
 * 내 정보(프로필) 조회·수정·탈퇴.
 * 수정은 update_my_profile() RPC 로만 합니다 — profiles 에는 직접 쓰기 권한이 없습니다
 * (supabase/migrations/*_foundation_profiles_admin.sql).
 */
import type { WBSupabaseClient } from '@/lib/supabase/client';
import { invokeEdgeFunction } from './edge-functions';

export type MyProfile = {
  name: string | null;
  nickname: string | null;
  phone: string | null;
  phone_verified_at: string | null;
  notify_service: boolean | null;
  notify_marketing: boolean | null;
};

export async function getMyProfile(client: WBSupabaseClient, userId: string): Promise<MyProfile | null> {
  const { data, error } = await client
    .from('profiles')
    .select('name, nickname, phone, phone_verified_at, notify_service, notify_marketing')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as MyProfile | null) ?? null;
}

/** 이름·닉네임·알림 설정 저장. 휴대폰 번호는 여기서 바꿀 수 없습니다(본인인증 경로 전용). */
export async function updateMyProfile(
  client: WBSupabaseClient,
  input: { name: string; nickname: string | null; notifyService: boolean; notifyMarketing: boolean },
) {
  const { error } = await client.rpc('update_my_profile', {
    p_name: input.name,
    p_nickname: input.nickname ?? undefined,
    p_notify_service: input.notifyService,
    p_notify_marketing: input.notifyMarketing,
  });
  if (error) throw error;
  try {
    await client.auth.updateUser({ data: { name: input.name } });
  } catch (e) {
    console.warn('[profile] user_metadata.name 동기화 실패(저장은 완료):', e);
  }
}

export async function requestEmailChange(client: WBSupabaseClient, newEmail: string) {
  return client.auth.updateUser({ email: newEmail });
}

/**
 * 회원 탈퇴: ① DB 에서 개인정보 비식별화(deactivate_own_account) → ② delete-account Edge Function 이
 * 로그인 계정 삭제. 어느 단계에서 실패했는지 돌려줍니다.
 */
export async function withdrawAccount(client: WBSupabaseClient): Promise<'ok' | 'db_failed' | 'function_failed'> {
  const db = await client.rpc('deactivate_own_account');
  if (db.error) {
    console.error('[profile] deactivate_own_account 실패:', db.error);
    return 'db_failed';
  }
  const fn = await invokeEdgeFunction(client, 'delete-account', {});
  if (fn.error) return 'function_failed';
  await client.auth.signOut();
  return 'ok';
}

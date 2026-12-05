'use client';

/**
 * 로그인이 필요한 화면용 — 세션이 없으면 로그인 화면으로 보내고, 로그인 뒤 이 화면으로 돌아오게 합니다.
 * 실제 차단은 서버 RPC 가 합니다(원칙 4). 이 훅은 안내용입니다.
 *
 * 로컬 미리보기 모드(Supabase 연결 정보 없음)에서는 로그인 화면으로 보내지 않고 offline: true 를 돌려줍니다.
 * 화면은 이 값을 보고 미리보기 안내(또는 요청서처럼 화면만 그려 보기)를 보여 줍니다.
 */
import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { rememberPostLoginRedirect } from '@/lib/browser/storage';
import { ROUTES } from '@/lib/config';

type SignedInState = { checking: boolean; user: User | null; offline: boolean };

/** @param returnTo 로그인 뒤 돌아올 주소(맨 앞 '/' 없이, 예: 'errands/new?item=trash_out') */
export function useSignedIn(returnTo: string): SignedInState {
  const [state, setState] = useState<SignedInState>(() =>
    isSupabaseConfigured() ? { checking: true, user: null, offline: false } : { checking: false, user: null, offline: true },
  );
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    getSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (cancelled) return;
        const user = data.session?.user ?? null;
        if (!user) {
          rememberPostLoginRedirect(returnTo);
          window.location.href = ROUTES.login + '?redirect=' + encodeURIComponent(returnTo);
          return;
        }
        setState({ checking: false, user, offline: false });
      });
    return () => {
      cancelled = true;
    };
  }, [returnTo]);
  return state;
}

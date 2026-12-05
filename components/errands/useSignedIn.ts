'use client';

/**
 * 로그인이 필요한 화면용 — 세션이 없으면 로그인 화면으로 보내고, 로그인 뒤 이 화면으로 돌아오게 합니다.
 * 실제 차단은 서버 RPC 가 합니다(원칙 4). 이 훅은 안내용입니다.
 */
import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { getSupabase } from '@/lib/supabase/client';
import { rememberPostLoginRedirect } from '@/lib/browser/storage';
import { ROUTES } from '@/lib/config';

/** @param returnTo 로그인 뒤 돌아올 주소(맨 앞 '/' 없이, 예: 'errands/new?category=trash') */
export function useSignedIn(returnTo: string): { checking: boolean; user: User | null } {
  const [state, setState] = useState<{ checking: boolean; user: User | null }>({ checking: true, user: null });
  useEffect(() => {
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
        setState({ checking: false, user });
      });
    return () => {
      cancelled = true;
    };
  }, [returnTo]);
  return state;
}

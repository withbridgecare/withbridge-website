'use client';

/**
 * 메인의 "내 동네" 카드.
 *  - 비로그인: 동네 설정을 위해 로그인 안내
 *  - 로그인 + 동네 없음: 동네 설정 버튼
 *  - 로그인 + 동네 있음: '구월1동 · 반경 3km' 와 변경 버튼
 */
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/site/AuthProvider';
import { getSupabase } from '@/lib/supabase/client';
import { getMyLocation, type MyLocation } from '@/lib/api/location';
import { ROUTES } from '@/lib/config';

export function HomeLocationCard() {
  const { ready, user, goIfLoggedIn } = useAuth();
  const [loc, setLoc] = useState<{ userId: string; value: MyLocation | null } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getMyLocation(getSupabase())
      .then((value) => !cancelled && setLoc({ userId: user.id, value }))
      .catch((e) => {
        console.warn('[home] 내 동네 조회 실패:', e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const current = user && loc?.userId === user.id ? loc.value : null;
  const loading = !ready || (!!user && !loc && !failed);

  return (
    <section className="er-card" aria-busy={loading}>
      <h2 className="er-card-title">내 동네</h2>
      {loading ? (
        <p className="er-card-desc">불러오는 중…</p>
      ) : current?.regionCode ? (
        <>
          <p className="er-card-desc">
            <span className="er-region-pill">
              {current.regionName} · 반경 {Math.round(current.searchRadiusM / 1000)}km
            </span>
            <br />
            <span style={{ fontSize: 13, color: 'var(--er-ink-faint)' }}>
              {current.regionFullName}
              {current.hasPoint ? ' · 현재 위치 기준' : ' · 동네 중심 기준'}
            </span>
          </p>
          <a href={ROUTES.location} className="er-btn er-btn-ghost">
            동네 변경
          </a>
        </>
      ) : (
        <>
          <p className="er-card-desc">동네를 설정하면 내 주변 2~3km 안의 심부름과 헬퍼를 볼 수 있어요.</p>
          <a href={ROUTES.location} className="er-btn er-btn-primary" onClick={(e) => goIfLoggedIn(e, ROUTES.location)}>
            {user ? '내 동네 설정하기' : '로그인하고 동네 설정하기'}
          </a>
        </>
      )}
    </section>
  );
}

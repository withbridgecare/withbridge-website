'use client';

/**
 * 메인(/) 전용 헤더 — 로고 · (PC) 메뉴 · 로그인(또는 내 요청 + 프로필) · 요청서 쓰기.
 * 높이는 61px(60 + 테두리 1)로 공통 헤더와 같게 둡니다: 768px 이하에서 site-chrome.css 가
 * <header> 를 fixed 로 띄우고 body 에 padding-top 61px 을 주기 때문.
 * 지역 선택은 첫 화면 위쪽 칩(app/(site)/(home)/HomeRequest.tsx RegionChip)에 있습니다.
 */
import '@/app/styles/ui-theme.css';
import { useEffect, useState } from 'react';
import { useAuth } from './AuthProvider';
import { DesktopAuthMenu } from './AuthMenu';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { getMyLocation } from '@/lib/api/location';
import { ROUTES } from '@/lib/config';

/** 로그인 + 내 동네가 설정돼 있으면 동 이름('구월1동'), 아니면 null */
export function useMyRegionName(userId: string | null): string | null {
  const [result, setResult] = useState<{ userId: string; name: string | null } | null>(null);
  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) return;
    let cancelled = false;
    getMyLocation(getSupabase())
      .then((loc) => !cancelled && setResult({ userId, name: loc?.regionCode ? loc.regionName : null }))
      .catch((e) => console.warn('[home] 내 동네 조회 실패:', e));
    return () => {
      cancelled = true;
    };
  }, [userId]);
  return result && result.userId === userId ? result.name : null;
}

const NAV = [
  { label: '심부름 요청', href: ROUTES.errandNew },
  { label: '주변 심부름', href: ROUTES.errands },
  { label: '내 동네', href: ROUTES.location },
  { label: '공지사항', href: ROUTES.notice },
];

export function HomeHeader() {
  const { ready, user, goIfLoggedIn } = useAuth();

  return (
    <div className="site-chrome">
      <header className="wb-ui sticky top-0 z-50 border-b bg-card" style={{ fontFamily: 'inherit' }}>
        <div className="mx-auto flex h-[60px] w-full max-w-6xl items-center gap-2 px-4 md:px-6">
          <a href={ROUTES.home} className="mr-3 flex items-center" aria-label="위드브릿지 홈">
            <img src="/images/logo_main.webp" alt="위드브릿지" width={116} height={28} className="h-7 w-auto" />
          </a>

          <nav aria-label="주요 메뉴" className="hidden items-center gap-7 text-[15px] font-semibold lg:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hover:text-primary">
                {n.label}
              </a>
            ))}
          </nav>

          <div className={'ml-auto flex items-center gap-3 text-[14px] font-semibold' + (ready ? '' : ' invisible')}>
            {user ? (
              <>
                <a href={ROUTES.myErrands} className="hidden hover:text-primary sm:inline">
                  내 요청
                </a>
                <DesktopAuthMenu />
              </>
            ) : (
              <a href={ROUTES.login} className="hover:text-primary">
                로그인
              </a>
            )}
            <a
              href={ROUTES.errandNew}
              onClick={(e) => {
                if (isSupabaseConfigured()) goIfLoggedIn(e, ROUTES.errandNew);
              }}
              className="flex h-10 items-center rounded-lg bg-primary px-4 text-[14px] font-bold text-primary-foreground hover:bg-primary/90"
            >
              요청서 쓰기
            </a>
          </div>
        </div>
      </header>
    </div>
  );
}

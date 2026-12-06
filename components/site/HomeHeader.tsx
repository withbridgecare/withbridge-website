'use client';

/**
 * 메인(/) 전용 간단 헤더 — 로고 · 지역 선택 칩 · (PC) 메뉴 · 로그인(또는 내 요청 + 프로필).
 * 높이는 61px(60 + 테두리 1)로 공통 헤더와 같게 둡니다: 768px 이하에서 site-chrome.css 가
 * <header> 를 fixed 로 띄우고 body 에 padding-top 61px 을 주기 때문.
 *
 * 지역: 전국 이용 가능. 로그인 + 내 동네가 설정됐으면 '구월1동', 아니면 '지역 선택'. 누르면 /location.
 */
import '@/app/styles/ui-theme.css';
import { useEffect, useState } from 'react';
import { ChevronDown, MapPin } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { DesktopAuthMenu } from './AuthMenu';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { getMyLocation } from '@/lib/api/location';
import { ROUTES } from '@/lib/config';

function useRegionName(userId: string | null): string | null {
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

export function HomeHeader() {
  const { ready, user, goIfLoggedIn } = useAuth();
  const regionName = useRegionName(user?.id ?? null);

  return (
    <div className="site-chrome">
      <header className="wb-ui sticky top-0 z-50 border-b bg-card" style={{ fontFamily: 'inherit' }}>
        <div className="mx-auto flex h-[60px] w-full max-w-5xl items-center gap-2 px-4 md:px-6">
          <a href={ROUTES.home} className="mr-1 flex items-center" aria-label="위드브릿지 홈">
            <img src="/images/logo_main.webp" alt="위드브릿지" width={116} height={28} className="h-7 w-auto" />
          </a>

          <a
            href={ROUTES.location}
            onClick={(e) => {
              if (isSupabaseConfigured() && !user) goIfLoggedIn(e, ROUTES.location);
            }}
            className="flex h-9 min-w-0 items-center gap-1 rounded-full bg-secondary px-3 text-[13px] font-semibold hover:bg-accent"
            data-region-chip
          >
            <MapPin className="size-4 text-primary" aria-hidden="true" />
            <span className="truncate">{regionName ?? '지역 선택'}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </a>

          <nav aria-label="주요 메뉴" className="ml-4 hidden items-center gap-5 text-[14px] font-semibold md:flex">
            <a href={ROUTES.errandNew} className="hover:text-primary">
              심부름 요청
            </a>
            <a href={ROUTES.errands} className="hover:text-primary">
              주변 심부름
            </a>
            <a href={ROUTES.notice} className="hover:text-primary">
              공지사항
            </a>
          </nav>

          <div className={'ml-auto flex items-center gap-3 text-sm font-semibold' + (ready ? '' : ' invisible')}>
            {user ? (
              <>
                <a href={ROUTES.myErrands} className="text-foreground hover:text-primary">
                  내 요청
                </a>
                <DesktopAuthMenu />
              </>
            ) : (
              <a href={ROUTES.login} className="text-foreground hover:text-primary">
                로그인
              </a>
            )}
          </div>
        </div>
      </header>
    </div>
  );
}

'use client';

/**
 * 메인 "내 동네" 카드.
 *  - 로컬 미리보기: 동네 설정은 로그인·DB 가 있어야 한다는 안내
 *  - 비로그인: 인천 우선 오픈 안내 + 로그인하고 동네 설정
 *  - 로그인 + 동네 없음: 동네 설정 버튼
 *  - 로그인 + 동네 있음: '구월1동 · 반경 3km' 와 변경 버튼
 */
import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { useAuth } from '@/components/site/AuthProvider';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { getMyLocation, type MyLocation } from '@/lib/api/location';
import { ROUTES } from '@/lib/config';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { RequestLink } from './RequestLink';

export function HomeRegionCard() {
  const { ready, user } = useAuth();
  const [loc, setLoc] = useState<{ userId: string; value: MyLocation | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const offline = !isSupabaseConfigured();

  useEffect(() => {
    if (!user || offline) return;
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
  }, [user, offline]);

  const current = user && loc?.userId === user.id ? loc.value : null;
  const loading = !offline && (!ready || (!!user && !loc && !failed));

  let title: React.ReactNode;
  let desc: React.ReactNode;
  let action: React.ReactNode = null;

  if (offline) {
    title = '내 동네 설정';
    desc = '로컬 미리보기 모드라 동네 설정은 꺼져 있어요. 로그인·DB 연결 후에 쓸 수 있어요.';
  } else if (loading) {
    title = '내 동네';
    desc = '불러오는 중…';
  } else if (current?.regionCode) {
    title = (
      <>
        {current.regionName}
        <span className="ml-1.5 text-sm font-medium text-muted-foreground">반경 {Math.round(current.searchRadiusM / 1000)}km</span>
      </>
    );
    desc = `${current.regionFullName ?? ''}${current.hasPoint ? ' · 현재 위치 기준' : ' · 동네 중심 기준'}`;
    action = (
      <a href={ROUTES.location} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        변경
      </a>
    );
  } else {
    title = '내 동네를 설정해 주세요';
    desc = '동네를 정하면 반경 2~3km 안의 심부름만 보여요.';
    action = (
      <RequestLink href={ROUTES.location} className={buttonVariants({ size: 'sm' })}>
        {user ? '설정하기' : '로그인하고 설정'}
      </RequestLink>
    );
  }

  return (
    <Card aria-busy={loading} data-home-region>
      <CardContent className="flex items-center gap-3 pt-5">
        <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <MapPin className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">{title}</p>
          <p className="text-[13px] leading-snug text-muted-foreground">{desc}</p>
        </div>
        {action}
      </CardContent>
      <div className="border-t px-5 py-3 text-[13px] text-muted-foreground">
        지금은 <b className="font-semibold text-foreground">인천</b>부터 순서대로 열고 있어요.
      </div>
    </Card>
  );
}

'use client';

/**
 * 메인(/) 상단 슬라이드 배너 — 배경 이미지(public/images/banners) 위에 Pretendard 텍스트를 웹 레이어로 얹습니다.
 *
 * 배경 이미지는 1200×120 이고 3D 오브제가 오른쪽 x≈904~1024 에 있습니다(오른쪽 끝에서 176px 안쪽).
 *  - 데스크톱(높이 120px): object-position '100% 50%' → 오브제가 오른쪽 끝에서 176~296px 구간.
 *    글자는 calc(100% - 320px) 까지만, 화살표·인디케이터는 오브제 오른쪽 176px 빈 영역에만 둡니다.
 *  - 모바일(높이 96px, 0.8배): object-position 'calc(100% + 96px) 50%' → 오브제가 오른쪽 끝에서 44~140px 구간.
 *    글자는 calc(100% - 156px) 까지만, 화살표는 숨기고(스와이프) 점 인디케이터를 오브제 아래쪽 오른쪽 귀퉁이에 둡니다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ROUTES, SITE } from '@/lib/config';
import { cn } from '@/lib/utils';
import { RequestLink } from './RequestLink';

type Slide = {
  src: string;
  title: string;
  cta: string;
  href: string;
  /** 로그인 필요한 화면이면 RequestLink, 외부 링크면 새 창 */
  kind: 'request' | 'anchor' | 'external';
};

const SLIDES: Slide[] = [
  {
    src: '/images/banners/banner_01_peach_3.png',
    title: '혼자 하기 번거로운 일, 가까운 헬퍼에게 맡겨 보세요.',
    cta: '심부름 요청하기',
    href: ROUTES.errandNew,
    kind: 'request',
  },
  {
    src: '/images/banners/banner_02_blue.png',
    title: '원하는 시간과 내용을 적고, 지원한 헬퍼를 직접 선택해요.',
    cta: '이용 방법 보기',
    href: '#home-steps',
    kind: 'anchor',
  },
  {
    src: '/images/banners/banner_03_green.png',
    title: '남는 시간에 가까운 심부름을 돕고 수익을 만들어 보세요.',
    cta: '헬퍼 지원하기',
    // 헬퍼 지원 화면이 아직 없어 기존 '헬퍼 문의하기'와 같은 카카오 채널로 연결합니다.
    href: SITE.kakaoChannelUrl,
    kind: 'external',
  },
];

const INTERVAL_MS = 5000;
const FONT = "Pretendard, 'Apple SD Gothic Neo', sans-serif";

export function HomeBanner() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = SLIDES.length;

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [index, paused, go]);

  return (
    <section
      className="relative h-[96px] overflow-hidden rounded-2xl md:h-[120px]"
      style={{ fontFamily: FONT }}
      aria-roledescription="carousel"
      aria-label="안내 배너"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        if (start == null) return;
        const dx = (e.changedTouches[0]?.clientX ?? start) - start;
        if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="flex h-full transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${index * 100}%)` }}>
        {SLIDES.map((s, i) => {
          const linkClass = 'mt-1 inline-flex w-fit text-[13px] font-bold underline-offset-4 hover:underline md:mt-1.5 md:text-[15px]';
          const label = `${s.cta} →`;
          const hidden = i !== index;
          return (
            <div
              key={s.src}
              className="relative h-full w-full shrink-0"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} / ${count}`}
              aria-hidden={hidden}
              inert={hidden}
            >
              <img
                src={s.src}
                alt=""
                width={1200}
                height={120}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'auto'}
                className="absolute inset-0 h-full w-full object-cover [object-position:calc(100%+96px)_50%] md:[object-position:100%_50%]"
              />
              <div className="relative flex h-full flex-col justify-center px-4 md:px-8" style={{ color: '#22252A' }}>
                <div className="max-w-[calc(100%-156px)] md:max-w-[min(560px,calc(100%-320px))]">
                  <p className="m-0 text-[13px] font-bold leading-[1.35] tracking-[-0.02em] [text-wrap:balance] [word-break:keep-all] md:text-[19px] md:font-extrabold">
                    {s.title}
                  </p>
                  {s.kind === 'request' ? (
                    <RequestLink href={s.href} className={linkClass}>
                      {label}
                    </RequestLink>
                  ) : s.kind === 'external' ? (
                    <a href={s.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      {label}
                    </a>
                  ) : (
                    <a href={s.href} className={linkClass}>
                      {label}
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 우측 하단 컨트롤 — 오브제 오른쪽 빈 영역(데스크톱 176px / 모바일 44px)에만 둡니다 */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1 md:bottom-3 md:right-4 md:gap-1.5" style={{ color: '#22252A' }}>
        <button
          type="button"
          onClick={() => go(index - 1)}
          className="hidden size-7 items-center justify-center rounded-full bg-white/70 hover:bg-white md:flex"
          aria-label="이전 배너"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <span className="hidden min-w-[42px] rounded-full bg-black/25 px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums text-white md:inline-block" aria-live="polite">
          {index + 1} / {count}
        </span>
        <button
          type="button"
          onClick={() => go(index + 1)}
          className="hidden size-7 items-center justify-center rounded-full bg-white/70 hover:bg-white md:flex"
          aria-label="다음 배너"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
        {/* 모바일: 점 인디케이터 */}
        <div className="flex gap-1 md:hidden">
          {SLIDES.map((s, i) => (
            <button
              key={s.src}
              type="button"
              onClick={() => go(i)}
              className={cn('h-1.5 rounded-full transition-all', i === index ? 'w-3 bg-[#22252A]' : 'w-1.5 bg-[#22252A]/30')}
              aria-label={`${i + 1}번째 배너 보기`}
              aria-current={i === index}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

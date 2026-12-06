'use client';

/**
 * 메인 첫 화면 — 한 줄 헤드라인 + 한 줄 요청 입력창 + 5개 대분류 + 자주 찾는 심부름 칩.
 * 종류·이름은 DB(list_errand_catalog)에서 읽고, 로컬 미리보기 모드에서는 fixture 사본을 씁니다.
 *
 * 입력창: 적은 말을 세부 항목 이름과 맞춰 보고
 *  - 맞는 항목이 있으면 /errands/new?item=코드 (요청서 3단계 '핵심 조건'부터)
 *  - 없으면 /errands/new?item=custom&title=적은 말 (기타 · 제목 채워 둠)
 * 대분류 → ?group=코드(2단계), 기타 → ?item=custom.
 */
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { useAuth } from '@/components/site/AuthProvider';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { listErrandCatalog, type ErrandCategory, type ErrandItem } from '@/lib/api/errands';
import { ROUTES } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { RequestLink } from './RequestLink';

const itemHref = (code: string) => `${ROUTES.errandNew}?item=${encodeURIComponent(code)}`;
const groupHref = (code: string) => `${ROUTES.errandNew}?group=${encodeURIComponent(code)}`;

/** 이름을 2글자 이상 낱말로 쪼갬: '문 앞 분리수거 & 음식물 배출' → 분리수거, 음식물, 배출 */
const words = (s: string) => s.split(/[\s·&/(),]+/).filter((w) => w.length >= 2);

/** 입력한 말과 가장 많이 겹치는 세부 항목(직접 입력 제외). 동점이면 자주 찾는 항목 우선. */
export function matchItem(catalog: ErrandCategory[], text: string): ErrandItem | null {
  const q = text.replace(/\s+/g, '');
  if (q.length < 2) return null;
  let best: { item: ErrandItem; score: number } | null = null;
  for (const g of catalog) {
    for (const item of g.items) {
      if (item.isCustom) continue;
      const tokens = new Set([...words(item.label), ...words(item.shortLabel)]);
      let score = 0;
      tokens.forEach((t) => {
        if (q.includes(t)) score += t.length;
        else if (t.includes(q)) score += q.length;
      });
      if (score === 0) continue;
      if (item.isFeatured) score += 0.5;
      if (!best || score > best.score) best = { item, score };
    }
  }
  return best?.item ?? null;
}

export function HomeRequest() {
  const { goIfLoggedIn } = useAuth();
  const [catalog, setCatalog] = useState<ErrandCategory[] | null>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    listErrandCatalog(getSupabase())
      .then(setCatalog)
      .catch((e) => {
        console.warn('[home] 심부름 목록 조회 실패:', e);
        setCatalog([]);
      });
  }, []);

  const custom = useMemo(() => catalog?.flatMap((g) => g.items).find((i) => i.isCustom) ?? null, [catalog]);
  const match = useMemo(() => (catalog ? matchItem(catalog, text) : null), [catalog, text]);
  const chips = useMemo(() => {
    const all = (catalog ?? []).flatMap((g) => g.items.filter((i) => !i.isCustom));
    return [...all.filter((i) => i.isFeatured), ...all.filter((i) => !i.isFeatured)];
  }, [catalog]);

  const go = (href: string) => {
    if (isSupabaseConfigured()) goIfLoggedIn(null, href);
    else window.location.href = href;
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (match) return go(itemHref(match.code));
    if (t && custom) return go(`${itemHref(custom.code)}&title=${encodeURIComponent(t.slice(0, 40))}`);
    go(ROUTES.errandNew);
  };

  return (
    <>
      <section className="pt-6 md:pt-10" id="home-request">
        <h1 className="text-[24px] font-bold leading-snug tracking-tight md:text-[28px]">무엇을 도와드릴까요?</h1>

        <form onSubmit={onSubmit} className="mt-4" role="search" aria-label="심부름 요청">
          <label htmlFor="home-q" className="sr-only">
            필요한 심부름
          </label>
          <div className="flex h-[52px] items-center gap-2 rounded-xl border-2 border-foreground/80 bg-card pl-3.5 pr-1.5 focus-within:border-primary">
            <Search className="size-5 text-muted-foreground" aria-hidden="true" />
            <input
              id="home-q"
              name="q"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="예) 분리수거, 편의점 픽업"
              className="h-full min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
            />
            <button type="submit" className="h-10 shrink-0 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90">
              요청
            </button>
          </div>
          <p className="mt-2 h-5 text-[13px] text-muted-foreground" aria-live="polite">
            {match ? (
              <>
                <b className="font-semibold text-primary">{match.label}</b>(으)로 요청해요
              </>
            ) : text.trim().length >= 2 ? (
              '직접 입력으로 요청해요'
            ) : null}
          </p>
        </form>
      </section>

      <nav aria-label="심부름 종류" className="mt-1">
        <ul className="grid grid-cols-5 gap-1 md:gap-3">
          {(catalog ?? Array.from({ length: 5 }, () => null)).map((g, idx) =>
            g ? (
              <li key={g.code}>
                <RequestLink
                  href={g.items.length === 1 ? itemHref(g.items[0].code) : groupHref(g.code)}
                  data-group={g.code}
                  className="flex flex-col items-center gap-1.5 rounded-xl py-2 hover:bg-secondary"
                >
                  <span className="flex size-[52px] items-center justify-center rounded-2xl bg-accent text-accent-foreground md:size-14">
                    <ErrandIcon name={g.icon} size={26} />
                  </span>
                  <span className="text-center text-[12px] font-semibold leading-tight md:text-[13px]">{g.shortLabel || g.label}</span>
                </RequestLink>
              </li>
            ) : (
              <li key={idx} aria-hidden="true" className="flex flex-col items-center gap-1.5 py-2">
                <span className="size-[52px] animate-pulse rounded-2xl bg-secondary md:size-14" />
                <span className="h-3 w-10 rounded bg-secondary" />
              </li>
            ),
          )}
        </ul>
      </nav>

      {chips.length > 0 && (
        <section className="mt-6" aria-labelledby="home-chips">
          <h2 id="home-chips" className="text-[15px] font-bold">
            자주 찾는 심부름
          </h2>
          <ul className="-mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
            {chips.map((i) => (
              <li key={i.code} className="shrink-0">
                <RequestLink
                  href={itemHref(i.code)}
                  data-item={i.code}
                  className="flex h-9 items-center rounded-full border bg-card px-3.5 text-[13px] font-medium hover:border-primary hover:text-primary"
                >
                  {i.shortLabel || i.label}
                </RequestLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** 하단 고정 버튼 — 첫 화면의 입력창이 보이지 않을 때만 나타남(중복 버튼 방지) */
export function HomeStickyCta() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById('home-request');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      data-home-cta
      aria-hidden={!show}
      className={
        'sticky bottom-0 z-40 mt-8 border-t bg-card/95 backdrop-blur transition-opacity duration-200 ' +
        (show ? 'opacity-100' : 'pointer-events-none opacity-0')
      }
    >
      <div className="mx-auto w-full max-w-3xl px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <RequestLink
          href={ROUTES.errandNew}
          tabIndex={show ? undefined : -1}
          className="flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-primary text-[15px] font-bold text-primary-foreground hover:bg-primary/90"
        >
          심부름 요청하기
          <ArrowRight className="size-4" aria-hidden="true" />
        </RequestLink>
      </div>
    </div>
  );
}

'use client';

/**
 * 메인의 심부름 요청 영역 — 지역 칩 · 빠른 요청 입력창 · 카테고리 타일 · 심부름 카드.
 * 종류·이름·설명·실내/구매 여부는 DB(list_errand_catalog)에서 읽고(원칙 3),
 * 로컬 미리보기 모드에서는 lib/api/fixtures/errand-catalog.json 사본을 씁니다.
 * 심부름비는 요청자가 요청서에서 직접 정하므로 메인에는 금액을 표시하지 않습니다.
 *
 * 연결: 세부 항목 → /errands/new?item=코드(3단계 핵심 조건부터), 대분류 → ?group=코드(2단계),
 *       기타 → ?item=custom. 입력창은 적은 말을 세부 항목과 맞춰 보고, 없으면 ?item=custom&title=적은 말.
 */
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, House, LayoutGrid, MapPin, Receipt, Search } from 'lucide-react';
import { useAuth } from '@/components/site/AuthProvider';
import { useMyRegionName } from '@/components/site/HomeHeader';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { listErrandCatalog, type ErrandCategory, type ErrandItem } from '@/lib/api/errands';
import { ROUTES } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { Badge } from '@/components/ui/badge';
import { RequestLink } from './RequestLink';

const itemHref = (code: string) => `${ROUTES.errandNew}?item=${encodeURIComponent(code)}`;
const groupHref = (code: string) => `${ROUTES.errandNew}?group=${encodeURIComponent(code)}`;

/** 이름을 2글자 이상 낱말로 쪼갬: '문 앞 분리수거 & 음식물 배출' → 분리수거, 음식물, 배출 */
const words = (s: string) => s.split(/[\s·&/(),]+/).filter((w) => w.length >= 2);

/** 입력한 말과 가장 많이 겹치는 세부 항목(직접 입력 제외). 동점이면 자주 찾는 항목 우선. */
function matchItem(catalog: ErrandCategory[], text: string): ErrandItem | null {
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

// ── 카탈로그를 한 번만 불러와 아래 섹션들이 함께 씀 ──────────────────────────
const CatalogContext = createContext<ErrandCategory[] | null>(null);

export function HomeCatalogProvider({ children }: { children: React.ReactNode }) {
  const [catalog, setCatalog] = useState<ErrandCategory[] | null>(null);
  useEffect(() => {
    listErrandCatalog(getSupabase())
      .then(setCatalog)
      .catch((e) => {
        console.warn('[home] 심부름 목록 조회 실패:', e);
        setCatalog([]);
      });
  }, []);
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

const useCatalog = () => useContext(CatalogContext);

// ── 지역 칩 ────────────────────────────────────────────────────────────────
export function RegionChip() {
  const { user, goIfLoggedIn } = useAuth();
  const regionName = useMyRegionName(user?.id ?? null);
  return (
    <div className="inline-flex max-w-full items-center gap-2 self-start rounded-full bg-card px-3.5 py-2 text-[13px] shadow-sm">
      <MapPin className="size-4 text-primary" aria-hidden="true" />
      <a
        href={ROUTES.location}
        onClick={(e) => {
          if (isSupabaseConfigured() && !user) goIfLoggedIn(e, ROUTES.location);
        }}
        className="flex shrink-0 items-center gap-0.5 font-bold"
        data-region-chip
      >
        {regionName ?? '지역 선택'}
        <ChevronDown className="size-3.5 text-primary" aria-hidden="true" />
      </a>
      <span className="truncate text-muted-foreground">· 전국 어디서나 요청할 수 있어요</span>
    </div>
  );
}

// ── 빠른 요청 입력창 + 인기 검색 ───────────────────────────────────────────
export function QuickRequest() {
  const catalog = useCatalog();
  const { goIfLoggedIn } = useAuth();
  const [text, setText] = useState('');

  const custom = useMemo(() => catalog?.flatMap((g) => g.items).find((i) => i.isCustom) ?? null, [catalog]);
  const match = useMemo(() => (catalog ? matchItem(catalog, text) : null), [catalog, text]);
  const popular = useMemo(() => {
    const all = (catalog ?? []).flatMap((g) => g.items.filter((i) => !i.isCustom));
    return [...all.filter((i) => i.isFeatured), ...all.filter((i) => !i.isFeatured)].slice(0, 5);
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
    <div>
      <form onSubmit={onSubmit} role="search" aria-label="심부름 요청">
        <label htmlFor="home-q" className="sr-only">
          필요한 심부름
        </label>
        <div className="flex h-[68px] max-w-[580px] items-center gap-2 rounded-2xl border-[2.5px] border-foreground bg-card pl-5 pr-2 shadow-[0_6px_20px_rgba(31,36,33,0.08)] focus-within:border-primary">
          <input
            id="home-q"
            name="q"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={40}
            autoComplete="off"
            placeholder="예) 편의점 생수 픽업"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[17px] font-medium outline-none placeholder:font-normal placeholder:text-muted-foreground"
          />
          <button type="submit" className="flex h-[52px] shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-[16px] font-extrabold text-primary-foreground hover:bg-primary/90 sm:px-6">
            <Search className="size-5 sm:hidden" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">요청서 쓰기</span>
          </button>
        </div>
        {text.trim().length >= 2 && (
          <p className="mt-2 text-[13px] text-muted-foreground" aria-live="polite">
            {match ? (
              <>
                <b className="font-semibold text-primary">{match.label}</b> 요청서로 이어져요
              </>
            ) : (
              '기타(직접 입력) 요청서로 이어져요'
            )}
          </p>
        )}
      </form>

      {popular.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-0.5 text-[13px] font-bold">인기 검색</span>
          {popular.map((i) => (
            <RequestLink
              key={i.code}
              href={itemHref(i.code)}
              data-item={i.code}
              className="rounded-full border border-foreground/15 bg-card px-3.5 py-1.5 text-[13px] font-semibold hover:border-primary hover:text-primary"
            >
              {i.shortLabel || i.label}
            </RequestLink>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 카테고리 타일 (5개 대분류 + 전체보기) ─────────────────────────────────
export function CategoryTiles() {
  const catalog = useCatalog();
  const tiles = catalog ?? Array.from({ length: 5 }, () => null);
  return (
    <ul className="grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-6 sm:gap-x-4">
      {tiles.map((g, idx) =>
        g ? (
          <li key={g.code}>
            <RequestLink href={g.items.length === 1 ? itemHref(g.items[0].code) : groupHref(g.code)} data-group={g.code} className="group flex flex-col items-center gap-2.5">
              <span className="flex aspect-square w-full max-w-[88px] items-center justify-center rounded-[22px] bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <ErrandIcon name={g.icon} size={34} />
              </span>
              <span className="text-center text-[13px] font-bold leading-tight sm:text-[15px]">{g.items.length === 1 ? '기타(직접 입력)' : g.label}</span>
            </RequestLink>
          </li>
        ) : (
          <li key={idx} aria-hidden="true" className="flex flex-col items-center gap-2.5">
            <span className="aspect-square w-full max-w-[88px] animate-pulse rounded-[22px] bg-secondary" />
            <span className="h-3 w-14 rounded bg-secondary" />
          </li>
        ),
      )}
      <li>
        <RequestLink href={ROUTES.errandNew} className="group flex flex-col items-center gap-2.5">
          <span className="flex aspect-square w-full max-w-[88px] items-center justify-center rounded-[22px] bg-foreground text-card transition-colors group-hover:bg-primary">
            <LayoutGrid className="size-8" aria-hidden="true" />
          </span>
          <span className="text-center text-[13px] font-bold leading-tight sm:text-[15px]">전체보기</span>
        </RequestLink>
      </li>
    </ul>
  );
}

// ── 심부름 카드 (세부 항목) ────────────────────────────────────────────────
export function ErrandItemCards({ limit = 8 }: { limit?: number }) {
  const catalog = useCatalog();
  const cards = useMemo(() => {
    const all = (catalog ?? []).flatMap((g) => g.items.filter((i) => !i.isCustom).map((item) => ({ item, group: g })));
    return [...all.filter((x) => x.item.isFeatured), ...all.filter((x) => !x.item.isFeatured)].slice(0, limit);
  }, [catalog, limit]);
  if (!catalog || cards.length === 0) return null;
  return (
    <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
      {cards.map(({ item, group }) => (
        <li key={item.code} className="w-[260px] shrink-0 snap-start md:w-auto">
          <RequestLink href={itemHref(item.code)} data-item={item.code} className="flex h-full flex-col rounded-2xl border bg-card p-5 transition-shadow hover:shadow-md">
            <span className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">{group.shortLabel || group.label}</Badge>
              {item.indoorMode === 'required' && (
                <Badge variant="outline">
                  <House aria-hidden="true" />
                  의뢰인 동석
                </Badge>
              )}
              {item.indoorMode === 'optional' && (
                <Badge variant="outline">
                  <House aria-hidden="true" />
                  실내면 동석
                </Badge>
              )}
              {item.involvesPurchase && (
                <Badge variant="outline">
                  <Receipt aria-hidden="true" />
                  물건값 별도
                </Badge>
              )}
            </span>
            <span className="mt-3 text-[17px] font-bold leading-snug">{item.label}</span>
            <span className="mb-4 mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{item.description}</span>
            <span className="mt-auto flex items-center justify-between border-t pt-3.5 text-[14px]">
              <span className="font-semibold">
                심부름비 <span className="text-primary">직접 정하기</span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </span>
          </RequestLink>
        </li>
      ))}
    </ul>
  );
}

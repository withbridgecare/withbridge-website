'use client';

/**
 * 메인의 심부름 요청 영역 — 빠른 요청 입력창 · 5개 대분류 · 자주 찾는 심부름.
 * 종류·이름·기본 금액·실내/구매 여부는 DB(list_errand_catalog)에서 읽고(원칙 3),
 * 로컬 미리보기 모드에서는 lib/api/fixtures/errand-catalog.json 사본을 씁니다.
 *
 * 연결: 세부 항목 → /errands/new?item=코드(3단계 핵심 조건부터), 대분류 → ?group=코드(2단계),
 *       기타 → ?item=custom. 입력창은 적은 말을 세부 항목과 맞춰 보고, 없으면 ?item=custom&title=적은 말.
 */
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ChevronRight, House, Receipt, Search } from 'lucide-react';
import { useAuth } from '@/components/site/AuthProvider';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { formatFee, listErrandCatalog, type ErrandCategory, type ErrandItem } from '@/lib/api/errands';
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

/** 실내 동석 / 물건값 별도 표시 */
function ItemBadges({ item }: { item: ErrandItem }) {
  if (item.indoorMode === 'none' && !item.involvesPurchase) return null;
  return (
    <span className="flex flex-wrap gap-1">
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
        <Badge variant="secondary">
          <Receipt aria-hidden="true" />
          물건값 별도
        </Badge>
      )}
    </span>
  );
}

// ── 1. 빠른 요청 입력창 + 많이 찾는 항목 ────────────────────────────────────
export function QuickRequest() {
  const catalog = useCatalog();
  const { goIfLoggedIn } = useAuth();
  const [text, setText] = useState('');

  const custom = useMemo(() => catalog?.flatMap((g) => g.items).find((i) => i.isCustom) ?? null, [catalog]);
  const match = useMemo(() => (catalog ? matchItem(catalog, text) : null), [catalog, text]);
  const popular = useMemo(() => (catalog ?? []).flatMap((g) => g.items.filter((i) => i.isFeatured)), [catalog]);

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
        <div className="flex h-[58px] items-center gap-2 rounded-xl border-2 border-foreground bg-card pl-4 pr-1.5 focus-within:border-primary">
          <Search className="size-5 text-muted-foreground" aria-hidden="true" />
          <input
            id="home-q"
            name="q"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={40}
            autoComplete="off"
            placeholder="예) 분리수거, 장보기"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
          />
          <button type="submit" className="h-11 shrink-0 rounded-lg bg-primary px-4 text-[15px] font-bold text-primary-foreground hover:bg-primary/90">
            요청서 쓰기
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
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[13px] font-semibold text-muted-foreground">많이 찾는</span>
          {popular.map((i) => (
            <RequestLink
              key={i.code}
              href={itemHref(i.code)}
              data-item={i.code}
              className="rounded-full border bg-card px-3 py-1.5 text-[13px] font-medium hover:border-primary hover:text-primary"
            >
              {i.shortLabel || i.label}
            </RequestLink>
          ))}
        </div>
      )}
    </div>
  );
}

// ── 2. 5개 대분류 ─────────────────────────────────────────────────────────
export function CategoryGrid() {
  const catalog = useCatalog();
  if (catalog && catalog.length === 0) {
    return (
      <RequestLink href={ROUTES.errandNew} className="block rounded-xl border bg-card p-5 text-[15px] font-semibold">
        요청서에서 종류 고르기 →
      </RequestLink>
    );
  }
  return (
    <ul className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:grid-cols-5">
      {(catalog ?? Array.from({ length: 5 }, () => null)).map((g, idx) =>
        g ? (
          <li key={g.code}>
            <RequestLink
              href={g.items.length === 1 ? itemHref(g.items[0].code) : groupHref(g.code)}
              data-group={g.code}
              className="group flex h-full flex-col items-center gap-2 rounded-xl border bg-card px-2 py-3 text-center transition-colors hover:border-sage hover:bg-sage-soft/40 sm:items-stretch sm:gap-2.5 sm:p-4 sm:text-left"
            >
              <span className="flex items-center justify-center sm:justify-between">
                <span className="flex size-11 sm:size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <ErrandIcon name={g.icon} size={26} />
                </span>
                <ChevronRight className="hidden size-4 text-muted-foreground group-hover:text-primary sm:block" aria-hidden="true" />
              </span>
              <span className="text-[13px] font-bold leading-tight sm:text-[16px]">{g.items.length === 1 ? '기타(직접 입력)' : g.label}</span>
              <span className="hidden text-[13px] leading-snug text-muted-foreground sm:line-clamp-2">
                {g.items.length === 1 ? '목록에 없는 일 직접 쓰기' : g.items.map((i) => i.shortLabel || i.label).join(' · ')}
              </span>
            </RequestLink>
          </li>
        ) : (
          <li key={idx} aria-hidden="true" className="h-[96px] animate-pulse rounded-xl border bg-card sm:h-[148px]" />
        ),
      )}
    </ul>
  );
}

// ── 3. 자주 찾는 심부름 (2열 콤팩트 목록) ─────────────────────────────────
export function PopularList({ limit = 8 }: { limit?: number }) {
  const catalog = useCatalog();
  const items = useMemo(() => {
    const all = (catalog ?? []).flatMap((g) => g.items.filter((i) => !i.isCustom).map((i) => ({ item: i, icon: g.icon })));
    return [...all.filter((x) => x.item.isFeatured), ...all.filter((x) => !x.item.isFeatured)].slice(0, limit);
  }, [catalog, limit]);
  if (!catalog || items.length === 0) return null;
  return (
    <ul className="grid gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-2">
      {items.map(({ item, icon }) => (
        <li key={item.code} className="bg-card">
          <RequestLink href={itemHref(item.code)} data-item={item.code} className="flex min-h-[64px] items-center gap-3 px-4 py-3 hover:bg-sage-soft/40">
            <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-foreground">
              <ErrandIcon name={icon} size={19} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-[15px] font-semibold">{item.label}</span>
              <ItemBadges item={item} />
            </span>
            <span className="shrink-0 text-[14px] font-bold text-primary">{formatFee(item.defaultFee)}~</span>
          </RequestLink>
        </li>
      ))}
    </ul>
  );
}

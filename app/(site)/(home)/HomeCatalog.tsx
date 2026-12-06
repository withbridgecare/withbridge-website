'use client';

/**
 * 메인의 심부름 종류 — 자주 찾는 심부름(is_featured) + 대분류별 세부 항목 목록.
 * 이름·설명·기본 금액·실내/구매 여부는 DB(list_errand_catalog)에서 읽습니다(원칙 3).
 * 로컬 미리보기 모드에서는 lib/api/fixtures/errand-catalog.json 사본을 씁니다.
 * 누르면 4단계 요청서로 바로 이동: 세부 항목 → ?item=코드(3단계 핵심 조건부터), 대분류 → ?group=코드(2단계 세부 항목부터).
 */
import { useEffect, useState } from 'react';
import { ChevronRight, House, Receipt } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { formatFee, listErrandCatalog, type ErrandCategory, type ErrandItem } from '@/lib/api/errands';
import { ROUTES } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RequestLink } from './RequestLink';

const itemHref = (code: string) => `${ROUTES.errandNew}?item=${encodeURIComponent(code)}`;
const groupHref = (code: string) => `${ROUTES.errandNew}?group=${encodeURIComponent(code)}`;

/** 세부 항목의 이용 조건 표시 — 실내 동석 / 물건값 별도 */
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

function SectionHead({ id, title, desc }: { id: string; title: string; desc?: string }) {
  return (
    <div className="mb-4 flex flex-col gap-1">
      <h2 id={id} className="text-xl font-bold tracking-tight md:text-[22px]">
        {title}
      </h2>
      {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
    </div>
  );
}

export function HomeCatalog() {
  const [catalog, setCatalog] = useState<ErrandCategory[] | null>(null);

  useEffect(() => {
    listErrandCatalog(getSupabase())
      .then(setCatalog)
      .catch((e) => {
        console.warn('[home] 심부름 목록 조회 실패:', e);
        setCatalog([]);
      });
  }, []);

  if (catalog === null) {
    return (
      <section className="mx-auto w-full max-w-[1080px] px-5 py-10" aria-busy="true" aria-label="심부름 종류">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <div key={n} className="h-[104px] animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      </section>
    );
  }

  if (catalog.length === 0) {
    return (
      <section className="mx-auto w-full max-w-[1080px] px-5 py-10">
        <Card className="items-start gap-3 p-5">
          <p className="text-sm text-muted-foreground">심부름 종류를 불러오지 못했어요. 요청서에서 바로 골라 주세요.</p>
          <RequestLink href={ROUTES.errandNew} className={buttonVariants()}>
            요청서 쓰기
          </RequestLink>
        </Card>
      </section>
    );
  }

  const featured = catalog.flatMap((g) => g.items.filter((i) => i.isFeatured).map((i) => ({ item: i, icon: g.icon })));

  return (
    <>
      {featured.length > 0 && (
        <section className="mx-auto w-full max-w-[1080px] px-5 pt-10" aria-labelledby="home-featured">
          <SectionHead id="home-featured" title="자주 찾는 심부름" desc="누르면 요청서의 조건 입력 단계로 바로 이동해요." />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map(({ item, icon }) => (
              <li key={item.code}>
                <RequestLink
                  href={itemHref(item.code)}
                  data-item={item.code}
                  className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-sage/60 hover:bg-sage-soft/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="flex size-11 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <ErrandIcon name={icon} size={22} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-[15px] font-bold">{item.label}</span>
                    <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{item.description}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-primary">{formatFee(item.defaultFee)}~</span>
                      <ItemBadges item={item} />
                    </span>
                  </span>
                  <ChevronRight className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
                </RequestLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mx-auto w-full max-w-[1080px] px-5 pt-10" aria-labelledby="home-categories">
        <SectionHead id="home-categories" title="카테고리별로 찾기" desc="세부 항목을 누르면 그 항목으로 요청서가 열려요. 금액은 요청서에서 바꿀 수 있어요." />
        <div className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
          {catalog.map((g) => {
            const single = g.items.length === 1 && g.items[0].isCustom;
            return (
              <Card key={g.code} data-group={g.code} className="overflow-hidden">
                <RequestLink
                  href={single ? itemHref(g.items[0].code) : groupHref(g.code)}
                  className="flex items-center gap-3 px-4 py-4 transition-colors hover:bg-sage-soft/50"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <ErrandIcon name={g.icon} size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-base font-bold">{g.label}</span>
                    <span className="text-[13px] leading-snug text-muted-foreground">{g.description}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </RequestLink>
                {!single && (
                  <ul className="border-t">
                    {g.items.map((i) => (
                      <li key={i.code} className="border-b last:border-b-0">
                        <RequestLink
                          href={itemHref(i.code)}
                          data-item={i.code}
                          className="flex min-h-[48px] items-center gap-2 px-4 py-2.5 text-sm transition-colors hover:bg-sage-soft/50"
                        >
                          <span className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="font-medium">{i.label}</span>
                            <ItemBadges item={i} />
                          </span>
                          <span className="text-[13px] text-muted-foreground">{formatFee(i.defaultFee)}~</span>
                        </RequestLink>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </>
  );
}

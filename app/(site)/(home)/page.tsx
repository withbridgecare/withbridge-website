import '../../styles/errand.css';
import '../../styles/ui-theme.css';
import type { Metadata } from 'next';
import { ArrowRight, Ban, House, MapPinned, MessageCircle, Receipt } from 'lucide-react';
import { PROHIBITED_ERRAND_ITEMS } from '@/lib/legal';
import { ROUTES, SITE } from '@/lib/config';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CategoryGrid, HomeCatalogProvider, PopularList, QuickRequest } from './HomeRequest';
import { RequestLink } from './RequestLink';

export const metadata: Metadata = {
  title: { absolute: '위드브릿지 | 우리 동네 심부름' },
  description: '분리수거, 편의점·약국 픽업, 무거운 짐 운반까지 — 우리 동네 이웃에게 작은 심부름을 부탁하고 도와주세요.',
};

const WRAP = 'mx-auto w-full max-w-5xl px-4 md:px-6';

/** 요청서 예시 — 실제 요청이 아니라 4단계 요청서가 무엇을 묻는지 보여 주는 견본 */
const SAMPLE_ROWS: [string, string][] = [
  ['1. 분류', '청소·분리수거'],
  ['2. 세부 항목', '문 앞 분리수거'],
  ['3. 핵심 조건', '봉투 2개 · 오늘 저녁'],
  ['4. 심부름비', '직접 정해요'],
];

const STEPS = [
  { title: '요청서 작성', desc: '종류·조건·금액을 골라요' },
  { title: '근처 헬퍼 수락', desc: '주소는 매칭 후에만 공개' },
  { title: '완료 확인·결제', desc: '사진 확인 후 만나서 결제' },
];

function SectionTitle({ id, title, more }: { id: string; title: string; more?: { href: string; label: string } }) {
  return (
    <div className="mb-3.5 flex items-end justify-between gap-3">
      <h2 id={id} className="text-[19px] font-bold tracking-tight md:text-[22px]">
        {title}
      </h2>
      {more && (
        <RequestLink href={more.href} className="shrink-0 text-[13px] font-semibold text-muted-foreground hover:text-primary">
          {more.label} →
        </RequestLink>
      )}
    </div>
  );
}

/**
 * 메인 — 동네 심부름 (해주세요식 요청 흐름: 빠른 요청 → 카테고리 → 이용 단계 → 하단 고정 버튼).
 * 스타일: shadcn/ui 프리셋 bIkeymG + 세이지 포인트(app/styles/ui-theme.css, .wb-ui 안에서만).
 * 종류·금액은 DB(HomeRequest.tsx), 금지 품목은 lib/legal.ts. 헤더는 components/site/HomeHeader.tsx.
 */
export default function HomePage() {
  return (
    <main className="wb-ui" data-home>
      <HomeCatalogProvider>
        {/* 1. 빠른 요청 */}
        <section className="border-b bg-sage-soft">
          <div className={cn(WRAP, 'grid items-center gap-8 py-6 md:py-12 lg:grid-cols-[minmax(0,1fr)_340px]')}>
            <div className="flex flex-col gap-3 md:gap-4">
              <Badge variant="outline" className="bg-card px-2.5 py-1 text-[12px]">
                전국 어디서나 요청 가능
              </Badge>
              <h1 className="text-[27px] font-bold leading-[1.3] tracking-tight md:text-[36px]">
                동네 심부름,
                <br />
                근처 헬퍼에게 맡기세요
              </h1>
              <p className="text-[15px] text-muted-foreground md:text-base">배달부터 분리수거·짐 운반까지 가까이에서 해결해요</p>
              <QuickRequest />
            </div>

            <div className="hidden rounded-2xl border bg-card p-5 lg:block" aria-label="요청서 예시">
              <div className="flex items-center justify-between">
                <p className="text-[15px] font-bold">요청서는 이렇게 써요</p>
                <Badge variant="secondary">예시</Badge>
              </div>
              <dl className="mt-3 divide-y text-[14px]">
                {SAMPLE_ROWS.map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="m-0 font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <RequestLink href={ROUTES.errandNew} className={buttonVariants({ variant: 'outline', className: 'mt-3 w-full' })}>
                요청서 열기
              </RequestLink>
            </div>
          </div>
        </section>

        {/* 2. 카테고리 */}
        <section className={cn(WRAP, 'pt-6 md:pt-9')} aria-labelledby="home-cat">
          <SectionTitle id="home-cat" title="어떤 도움이 필요하세요?" />
          <CategoryGrid />
        </section>

        {/* 3. 자주 찾는 심부름 */}
        <section className={cn(WRAP, 'pt-9')} aria-labelledby="home-popular">
          <SectionTitle id="home-popular" title="자주 찾는 심부름" more={{ href: ROUTES.errandNew, label: '전체 보기' }} />
          <PopularList />
        </section>
      </HomeCatalogProvider>

      {/* 4. 이용 단계 */}
      <section className={cn(WRAP, 'pt-10')} aria-labelledby="home-steps">
        <SectionTitle id="home-steps" title="이용 방법" />
        <ol className="grid gap-2.5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative flex items-center gap-3 rounded-xl border bg-card p-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-primary-foreground">
                {i + 1}
              </span>
              <span className="flex flex-col">
                <span className="text-[15px] font-bold">{s.title}</span>
                <span className="text-[13px] text-muted-foreground">{s.desc}</span>
              </span>
              {i < STEPS.length - 1 && (
                <ArrowRight className="absolute -right-[15px] top-1/2 z-10 hidden size-5 -translate-y-1/2 rounded-full bg-background text-muted-foreground md:block" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
      </section>

      {/* 5. 안전 기준 */}
      <section className={cn(WRAP, 'pt-10')} aria-labelledby="home-safety">
        <SectionTitle id="home-safety" title="이것만은 꼭 지켜요" />
        <div className="grid gap-2.5 md:grid-cols-3">
          <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-4">
            <House className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-1 text-[15px] font-bold">실내 작업은 의뢰인 동석</h3>
            <p className="text-[13px] leading-snug text-muted-foreground">집 안 일은 처음부터 끝까지 함께 있어야 해요</p>
          </div>
          <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-4">
            <Receipt className="size-6 text-primary" aria-hidden="true" />
            <h3 className="mt-1 text-[15px] font-bold">물건값은 현장 별도 정산</h3>
            <p className="text-[13px] leading-snug text-muted-foreground">픽업·구매비는 영수증 보고 따로 정산해요</p>
          </div>
          <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-4">
            <Ban className="size-6 text-destructive" aria-hidden="true" />
            <h3 className="mt-1 text-[15px] font-bold">금지 품목은 요청 불가</h3>
            <ul className="mt-0.5 flex flex-wrap gap-1">
              {PROHIBITED_ERRAND_ITEMS.map((item) => (
                <li key={item}>
                  <Badge variant="destructive" className="font-medium">
                    {item}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 6. 주변 심부름 · 운영 지역 */}
      <section className={cn(WRAP, 'pt-10')} aria-label="주변 심부름과 운영 안내">
        <div className="grid gap-2.5 md:grid-cols-2">
          <RequestLink href={ROUTES.errands} className="group flex items-center gap-4 rounded-xl bg-accent p-5 hover:bg-accent/70">
            <MapPinned className="size-8 text-primary" aria-hidden="true" />
            <span className="flex flex-1 flex-col">
              <span className="text-[16px] font-bold">내 주변 심부름 보기</span>
              <span className="text-[13px] text-muted-foreground">반경 2~3km 요청을 모아 봐요</span>
            </span>
            <ArrowRight className="size-5 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </RequestLink>
          <a
            href={SITE.kakaoChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-4 rounded-xl border bg-card p-5 hover:border-sage"
          >
            <MessageCircle className="size-8 text-primary" aria-hidden="true" />
            <span className="flex flex-1 flex-col">
              <span className="text-[16px] font-bold">인천은 대표가 직접 챙겨요</span>
              <span className="text-[13px] text-muted-foreground">전국 이용 가능 · 궁금한 점은 문의하기</span>
            </span>
            <ArrowRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* 7. 하단 고정 버튼 — main 안에서만 붙어 바닥글을 가리지 않아요 */}
      <div className="sticky bottom-0 z-40 mt-10 border-t bg-card/95 backdrop-blur" data-home-cta>
        <div className={cn(WRAP, 'flex items-center gap-2 py-3 pb-[max(12px,env(safe-area-inset-bottom))]')}>
          <p className="hidden flex-1 text-[15px] font-semibold md:block">필요한 일, 근처 헬퍼에게 부탁해 보세요</p>
          <RequestLink href={ROUTES.errands} className={buttonVariants({ variant: 'outline', size: 'lg', className: 'px-4' })}>
            주변 심부름
          </RequestLink>
          <RequestLink href={ROUTES.errandNew} className={buttonVariants({ size: 'lg', className: 'flex-1 md:flex-none md:px-10' })}>
            요청서 쓰기
          </RequestLink>
        </div>
      </div>
    </main>
  );
}

import '../../styles/errand.css';
import '../../styles/ui-theme.css';
import type { Metadata } from 'next';
import { Ban, House, LockKeyhole, Receipt } from 'lucide-react';
import { INDOOR_PRESENCE_NOTICE, PROHIBITED_ERRAND_ITEMS, PURCHASE_SETTLEMENT_NOTICE } from '@/lib/legal';
import { ROUTES } from '@/lib/config';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { HomeCatalog } from './HomeCatalog';
import { HomeRegionCard } from './HomeRegionCard';
import { RequestLink } from './RequestLink';

export const metadata: Metadata = {
  title: { absolute: '위드브릿지 | 우리 동네 심부름' },
  description: '분리수거, 편의점·약국 픽업, 무거운 짐 운반까지 — 우리 동네 이웃에게 작은 심부름을 부탁하고 도와주세요.',
};

const WRAP = 'mx-auto w-full max-w-[1080px] px-5';

const STEPS = [
  { title: '내 동네 설정', desc: '반경 2~3km 안의 심부름만 보여요.' },
  { title: '요청서 작성', desc: '대분류 → 세부 항목 → 핵심 조건 → 요청사항·금액 순서로 적어요.' },
  { title: '근처 헬퍼 수락', desc: '상세 주소·연락처는 매칭된 헬퍼에게만 공개돼요.' },
  { title: '완료 확인·결제', desc: '완료 사진을 확인하고, 만나서 직접 결제하면 끝이에요.' },
];

/**
 * 메인 — 동네 심부름 서비스 (shadcn/ui 프리셋 bIkeymG, 포인트 색 세이지).
 * 화면 영역은 .wb-ui 로 감싸 테마 변수를 이 안에서만 씁니다(app/styles/ui-theme.css).
 * 심부름 종류·금액은 DB 에서 읽고(HomeCatalog), 안내 문구는 lib/legal.ts 를 씁니다.
 */
export default function HomePage() {
  return (
    <main className="wb-ui pb-0" data-home>
      {/* 1. 첫 화면: 지역 + 바로 요청 */}
      <section className="border-b bg-card">
        <div className={cn(WRAP, 'grid gap-6 py-8 md:py-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:gap-10')}>
          <div className="flex flex-col gap-4">
            <Badge variant="brand" className="px-2.5 py-1 text-[13px]">
              인천 지역 우선 오픈
            </Badge>
            <h1 className="text-[28px] font-bold leading-[1.3] tracking-tight md:text-[38px]">
              우리 동네 작은 일,
              <br />
              가까운 이웃에게 부탁하세요
            </h1>
            <p className="max-w-[520px] text-[15px] leading-relaxed text-muted-foreground md:text-base">
              분리수거, 편의점 픽업, 짐 옮기기처럼 금방 끝나는 일을 반경 2~3km 안의 헬퍼에게 맡겨요. 걸어서나 대중교통으로 처리할 수 있는
              일이 중심이에요.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <RequestLink href={ROUTES.errandNew} className={buttonVariants({ size: 'lg' })}>
                요청서 쓰기
              </RequestLink>
              <RequestLink href={ROUTES.errands} className={buttonVariants({ size: 'lg', variant: 'outline' })}>
                주변 심부름 보기
              </RequestLink>
            </div>
          </div>
          <HomeRegionCard />
        </div>
      </section>

      {/* 2. 자주 찾는 심부름 + 5개 대분류 (DB) */}
      <HomeCatalog />

      {/* 3. 이용 기준 */}
      <section className={cn(WRAP, 'pt-12')} aria-labelledby="home-rules">
        <h2 id="home-rules" className="mb-4 text-xl font-bold tracking-tight md:text-[22px]">
          요청 전에 확인해 주세요
        </h2>
        <Card className="divide-y">
          <div className="flex gap-3 p-5">
            <House className="mt-0.5 size-5 text-primary" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-bold">집 안 작업은 의뢰인 동석 필수</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{INDOOR_PRESENCE_NOTICE}</p>
            </div>
          </div>
          <div className="flex gap-3 p-5">
            <Receipt className="mt-0.5 size-5 text-primary" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-bold">물건값은 현장에서 따로 정산</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{PURCHASE_SETTLEMENT_NOTICE}</p>
            </div>
          </div>
          <div className="flex gap-3 p-5">
            <Ban className="mt-0.5 size-5 text-destructive" aria-hidden="true" />
            <div className="flex flex-col gap-2">
              <h3 className="text-[15px] font-bold">요청할 수 없는 심부름</h3>
              <ul className="flex flex-wrap gap-1.5">
                {PROHIBITED_ERRAND_ITEMS.map((item) => (
                  <li key={item}>
                    <Badge variant="destructive" className="py-1 font-medium">
                      {item}
                    </Badge>
                  </li>
                ))}
              </ul>
              <p className="text-[13px] text-muted-foreground">요청서에서도 같은 기준으로 막혀요.</p>
            </div>
          </div>
          <div className="flex gap-3 p-5">
            <LockKeyhole className="mt-0.5 size-5 text-primary" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-bold">상세 주소·연락처는 매칭 후에만</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                목록에는 동네 이름과 대략적인 거리만 보여요. 동·호수, 공동현관 비밀번호, 연락처는 매칭된 헬퍼에게만 공개돼요.
              </p>
            </div>
          </div>
        </Card>
      </section>

      {/* 4. 이용 방법 */}
      <section className={cn(WRAP, 'pt-12')} aria-labelledby="home-steps">
        <h2 id="home-steps" className="mb-4 text-xl font-bold tracking-tight md:text-[22px]">
          이용 방법
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, idx) => (
            <li key={s.title} className="flex gap-3 rounded-xl border bg-card p-4 lg:flex-col">
              <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-primary-foreground">
                {idx + 1}
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-[15px] font-bold">{s.title}</span>
                <span className="text-[13px] leading-snug text-muted-foreground">{s.desc}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-lg bg-secondary px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
          지금은 심부름 요청과 주변 심부름 보기를 먼저 열었어요. 헬퍼 등록·수락은 곧 열려요.
        </p>
      </section>

      {/* 5. 하단 고정 CTA — main 안에서만 붙어 있어 바닥글을 가리지 않아요 */}
      <div className="sticky bottom-0 z-40 mt-12 border-t bg-card/95 backdrop-blur" data-home-cta>
        <div className={cn(WRAP, 'flex items-center gap-2 py-3 pb-[max(12px,env(safe-area-inset-bottom))]')}>
          <p className="hidden flex-1 text-sm font-medium sm:block">필요한 일을 요청서 한 장으로 부탁해 보세요.</p>
          <RequestLink href={ROUTES.errands} className={buttonVariants({ variant: 'outline', size: 'lg', className: 'px-4' })}>
            주변 심부름
          </RequestLink>
          <RequestLink href={ROUTES.errandNew} className={buttonVariants({ size: 'lg', className: 'flex-1 sm:flex-none sm:px-8' })}>
            요청서 쓰기
          </RequestLink>
        </div>
      </div>
    </main>
  );
}

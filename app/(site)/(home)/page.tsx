import '../../styles/errand.css';
import '../../styles/ui-theme.css';
import type { Metadata } from 'next';
import { ChevronRight, CircleCheck, FilePenLine, Hand, MapPinned, Receipt, ShieldCheck, UserRoundPlus } from 'lucide-react';
import { PROHIBITED_ERRAND_ITEMS } from '@/lib/legal';
import { ROUTES, SITE } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { cn } from '@/lib/utils';
import { CategoryTiles, ErrandItemCards, HomeCatalogProvider, QuickRequest, RegionChip } from './HomeRequest';
import { HomeBanner } from './HomeBanner';
import { RequestLink } from './RequestLink';

export const metadata: Metadata = {
  title: { absolute: '위드브릿지 | 우리 동네 심부름' },
  description: '분리수거, 편의점·약국 픽업, 무거운 짐 운반까지 — 우리 동네 이웃에게 작은 심부름을 부탁하고 도와주세요.',
};

const WRAP = 'mx-auto w-full max-w-6xl px-4 md:px-6';

/**
 * 히어로 오른쪽 '이런 요청이 올라와요' 카드 — 실제 등록된 요청이 아닌 예시 문장입니다(위에 '예시' 표시).
 * 누르면 같은 종류의 요청서가 열립니다. 금액은 쓰지 않습니다(요청자가 직접 제안).
 */
const SAMPLE_REQUESTS = [
  { item: 'conv_pickup', icon: 'shopping-bag', title: '편의점 생수·간식 픽업해 주세요', meta: '배달·퀵 · 오늘 저녁' },
  { item: 'trash_out', icon: 'recycle', title: '분리수거 같이 내려주실 분', meta: '청소·분리수거 · 내일 아침' },
  { item: 'parcel', icon: 'shopping-bag', title: '반품 택배 접수 부탁드려요', meta: '배달·퀵 · 이번 주 평일' },
  { item: 'heavy_carry', icon: 'package', title: '생수 2박스 5층까지 올려주세요', meta: '운반·생활보조 · 주말 오후' },
];

const STEPS = [
  { icon: FilePenLine, title: '요청서 작성', desc: '할 일·시간·장소를 적고 심부름비를 직접 제안해요.' },
  { icon: Hand, title: '근처 헬퍼 수락', desc: '내 동네 헬퍼가 수락하면 주소가 공개돼요.' },
  { icon: Receipt, title: '진행·현장 정산', desc: '물건값은 영수증 보고 현장에서 따로 정산해요.' },
  { icon: CircleCheck, title: '완료 확인', desc: '완료 사진을 확인하고 심부름비를 결제해요.' },
];

const FACTS = [
  { value: '전국', label: '어디서나 요청 가능' },
  { value: '인천', label: '대표 직접 응대 지역' },
  { value: '4단계', label: '요청서 작성' },
  { value: '2~3km', label: '동네 매칭 반경' },
];

function SectionHead({ id, title, desc, more }: { id: string; title: string; desc: string; more?: { href: string; label: string } }) {
  return (
    <div className="mb-7 flex items-end justify-between gap-4">
      <div>
        <h2 id={id} className="scroll-mt-24 text-[24px] font-extrabold tracking-[-0.02em] md:text-[32px]">
          {title}
        </h2>
        <p className="mt-1.5 text-[15px] text-muted-foreground md:text-[16px]">{desc}</p>
      </div>
      {more && (
        <RequestLink href={more.href} className="hidden shrink-0 text-[15px] font-bold hover:text-primary sm:block">
          {more.label} →
        </RequestLink>
      )}
    </div>
  );
}

/**
 * 메인 — 동네 심부름. 섹션 흐름(해주세요 레퍼런스): 빠른 요청(히어로) → 카테고리 → 자주 찾는 심부름
 * → 주변 심부름·헬퍼 안내 → 이용 단계 + 안전 기준 한 줄 → 서비스 기본 정보 → 화면 맨 아래 고정 요청 바.
 * 실제 활동 수치·리뷰는 쓰지 않고(허위 수치 금지), 금액도 표시하지 않습니다(요청자가 직접 제안).
 * 스타일: shadcn/ui 프리셋 bIkeymG + 딥 세이지(app/styles/ui-theme.css). 헤더: components/site/HomeHeader.tsx.
 */
export default function HomePage() {
  return (
    <main className="wb-ui bg-card" data-home>
      {/* 0. 상단 슬라이드 배너 (배경 이미지 + Pretendard 텍스트 레이어) */}
      <div className={cn(WRAP, 'pt-4 md:pt-6')}>
        <HomeBanner />
      </div>

      <HomeCatalogProvider>
        {/* 1. 히어로 — 지역 · 헤드라인 · 빠른 요청 + 요청 예시 카드 */}
        <section className="border-b bg-background">
          <div className={cn(WRAP, 'grid items-center gap-10 py-10 md:py-16 lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-12')}>
            <div className="flex flex-col gap-5 md:gap-6">
              <RegionChip />
              <h1 className="text-[36px] font-extrabold leading-[1.18] tracking-[-0.035em] md:text-[56px]">
                필요한 일이 생기면,
                <br />
                <span className="text-primary">근처 헬퍼</span>에게 맡기세요
              </h1>
              <p className="text-[16px] font-medium text-foreground/75 md:text-[19px]">배달·청소·운반·대행까지, 요청서 한 번이면 돼요.</p>
              <QuickRequest />
            </div>

            <div className="hidden rounded-3xl border bg-card p-6 shadow-[0_12px_40px_rgba(31,36,33,0.08)] lg:block" aria-label="요청 예시">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-[17px] font-extrabold">
                  <span className="relative flex size-2.5" aria-hidden="true">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-sage opacity-60" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
                  </span>
                  이런 요청이 올라와요
                </p>
                <span className="rounded-md bg-secondary px-2 py-0.5 text-[12px] font-semibold text-muted-foreground">예시</span>
              </div>
              <ul className="mt-4 flex flex-col gap-2.5">
                {SAMPLE_REQUESTS.map((r) => (
                  <li key={r.item}>
                    <RequestLink
                      href={`${ROUTES.errandNew}?item=${r.item}`}
                      className="flex items-center gap-3 rounded-2xl bg-secondary px-4 py-3.5 transition-colors hover:bg-accent"
                    >
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-sm">
                        <ErrandIcon name={r.icon} size={22} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[15px] font-bold leading-snug">{r.title}</span>
                        <span className="text-[12px] text-muted-foreground">{r.meta}</span>
                      </span>
                      <span className="shrink-0 text-[13px] font-bold text-primary">금액 직접 제안</span>
                    </RequestLink>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 2. 카테고리 */}
        <section className={cn(WRAP, 'py-12 md:py-16')} aria-labelledby="home-cat">
          <SectionHead id="home-cat" title="어떤 도움이 필요하세요?" desc="카테고리를 고르면 요청서로 바로 이어져요." more={{ href: ROUTES.errandNew, label: '전체 카테고리' }} />
          <CategoryTiles />
        </section>

        {/* 3. 자주 찾는 심부름 */}
        <section className="bg-secondary py-12 md:py-16" aria-labelledby="home-popular">
          <div className={WRAP}>
            <SectionHead id="home-popular" title="자주 찾는 심부름" desc="누르면 그 항목으로 바로 요청서를 써요." more={{ href: ROUTES.errandNew, label: '요청서 쓰기' }} />
            <ErrandItemCards />
          </div>
        </section>
      </HomeCatalogProvider>

      {/* 4. 주변 심부름 · 헬퍼 안내 */}
      <section className={cn(WRAP, 'pt-12 md:pt-16')} aria-label="주변 심부름과 헬퍼 안내">
        <div className="grid gap-4 md:grid-cols-2">
          <RequestLink href={ROUTES.errands} className="flex min-h-[180px] items-center justify-between gap-4 rounded-3xl bg-accent p-7 md:p-8">
            <span className="flex flex-col gap-2">
              <span className="text-[21px] font-extrabold">내 주변 심부름 보기</span>
              <span className="text-[15px] leading-relaxed text-muted-foreground">
                내 동네 반경 2~3km 안에 올라온
                <br />
                심부름을 확인해요.
              </span>
              <span className="mt-2 text-[15px] font-bold text-primary">주변 심부름 보기 →</span>
            </span>
            <MapPinned className="size-16 shrink-0 text-primary" strokeWidth={1.4} aria-hidden="true" />
          </RequestLink>
          <a
            href={SITE.kakaoChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[180px] items-center justify-between gap-4 rounded-3xl bg-foreground p-7 text-card md:p-8"
          >
            <span className="flex flex-col gap-2">
              <span className="text-[21px] font-extrabold">동네 헬퍼가 되어 보세요</span>
              <span className="text-[15px] leading-relaxed text-card/75">
                헬퍼 등록은 곧 열려요.
                <br />
                인천 지역은 대표가 직접 안내해 드려요.
              </span>
              <span className="mt-2 text-[15px] font-bold" style={{ color: '#C9D8BE' }}>
                헬퍼 문의하기 →
              </span>
            </span>
            <UserRoundPlus className="size-16 shrink-0" style={{ color: '#C9D8BE' }} strokeWidth={1.4} aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* 5. 이용 단계 + 안전 기준 한 줄 */}
      <section className={cn(WRAP, 'py-14 md:py-20')} aria-labelledby="home-steps">
        <SectionHead id="home-steps" title="요청서만 올리면 돼요" desc="헬퍼를 찾아다닐 필요 없이, 근처 헬퍼가 수락해요." />
        <ol className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2 rounded-2xl bg-secondary p-4 sm:gap-3 sm:p-6">
              <span className="text-[13px] font-extrabold tracking-wide text-primary">STEP {i + 1}</span>
              <s.icon className="size-8 text-primary" strokeWidth={1.6} aria-hidden="true" />
              <span className="text-[16px] font-extrabold sm:text-[18px]">{s.title}</span>
              <span className="text-[13px] leading-relaxed text-muted-foreground sm:text-[14px]">{s.desc}</span>
            </li>
          ))}
        </ol>

        <details className="group mt-4 rounded-2xl border bg-card" data-home-safety>
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 text-[14px] [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-1.5 font-extrabold text-primary">
              <ShieldCheck className="size-[18px]" aria-hidden="true" />
              안전 기준
            </span>
            <span className="font-semibold">실내 작업은 의뢰인 동석</span>
            <span className="text-muted-foreground" aria-hidden="true">·</span>
            <span className="font-semibold">물건값은 현장 별도 정산</span>
            <span className="text-muted-foreground" aria-hidden="true">·</span>
            <span className="font-semibold">금지 품목 요청 불가</span>
            <span className="ml-auto flex items-center gap-0.5 text-[13px] font-semibold text-muted-foreground">
              <span className="group-open:hidden">자세히</span>
              <span className="hidden group-open:inline">접기</span>
              <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
            </span>
          </summary>
          <div className="border-t px-5 py-4 text-[13px] leading-relaxed text-muted-foreground">
            <p>집 안 일은 의뢰인이 처음부터 끝까지 함께 있을 때만 진행해요. 픽업·구매 비용은 심부름비와 따로 영수증을 보고 정산해요.</p>
            <p className="mt-1.5">요청할 수 없는 심부름: {PROHIBITED_ERRAND_ITEMS.join(' · ')}</p>
          </div>
        </details>
      </section>

      {/* 6. 서비스 기본 정보 (활동 수치가 아닌 운영 기준) */}
      <section className="bg-primary text-primary-foreground" aria-label="서비스 기본 정보">
        <dl className={cn(WRAP, 'grid grid-cols-2 gap-y-8 py-12 text-center md:grid-cols-4 md:py-14')}>
          {FACTS.map((f) => (
            <div key={f.value} className="flex flex-col-reverse gap-1">
              <dt className="text-[14px] font-medium opacity-90">{f.label}</dt>
              <dd className="m-0 text-[32px] font-extrabold tracking-tight md:text-[40px]">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 7. 화면 맨 아래 고정 요청 바 — 페이지 끝 여백은 ui-theme.css 의 body:has([data-home]) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-foreground text-card" data-home-cta>
        <div className={cn(WRAP, 'flex h-[76px] items-center gap-3 pb-[env(safe-area-inset-bottom)]')}>
          <p className="min-w-0 flex-1 truncate text-[15px] font-bold md:text-[17px]">
            <span className="hidden sm:inline">요청서 한 장이면 </span>
            <span style={{ color: '#C9D8BE' }}>동네 헬퍼</span>가 수락해요
          </p>
          <RequestLink
            href={ROUTES.errandNew}
            className="flex h-[52px] shrink-0 items-center rounded-xl px-5 text-[16px] font-extrabold md:px-9"
            style={{ backgroundColor: '#C9D8BE', color: '#1F2421' }}
          >
            요청서 쓰기
          </RequestLink>
        </div>
      </div>
    </main>
  );
}

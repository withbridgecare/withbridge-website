import '../../styles/errand.css';
import '../../styles/ui-theme.css';
import type { Metadata } from 'next';
import { Ban, CircleCheck, FilePenLine, Hand, House, MapPinned, MessageCircle, Receipt, UserRoundPlus } from 'lucide-react';
import { PROHIBITED_ERRAND_ITEMS } from '@/lib/legal';
import { ROUTES, SITE } from '@/lib/config';
import { cn } from '@/lib/utils';
import { CategoryTiles, ErrandItemCards, HomeCatalogProvider, QuickRequest, RegionChip } from './HomeRequest';
import { RequestLink } from './RequestLink';

export const metadata: Metadata = {
  title: { absolute: '위드브릿지 | 우리 동네 심부름' },
  description: '분리수거, 편의점·약국 픽업, 무거운 짐 운반까지 — 우리 동네 이웃에게 작은 심부름을 부탁하고 도와주세요.',
};

const WRAP = 'mx-auto w-full max-w-6xl px-4 md:px-6';

const STEPS = [
  { icon: FilePenLine, title: '요청서 작성', desc: ['무엇을, 언제, 어디서 할지 적고', '심부름비는 직접 정해요.'] },
  { icon: Hand, title: '근처 헬퍼 수락', desc: ['내 동네 반경의 헬퍼가 수락해요.', '주소·연락처는 매칭 후에만 공개돼요.'] },
  { icon: Receipt, title: '진행·현장 정산', desc: ['물건을 사야 하는 일이라면', '물건값은 영수증 보고 따로 정산해요.'] },
  { icon: CircleCheck, title: '완료 확인', desc: ['완료 사진을 확인하고', '만나서 심부름비를 결제해요.'] },
];

const FACTS = [
  { value: '전국', label: '어디서나 요청 가능' },
  { value: '인천', label: '대표 직접 응대 지역' },
  { value: '4단계', label: '요청서 작성' },
  { value: '2~3km', label: '동네 매칭 반경' },
];

function SectionHead({ id, title, desc, more }: { id: string; title: string; desc: string; more?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 id={id} className="text-[22px] font-bold tracking-tight md:text-[28px]">
          {title}
        </h2>
        <p className="mt-1.5 text-[14px] text-muted-foreground md:text-[15px]">{desc}</p>
      </div>
      {more && (
        <RequestLink href={more.href} className="hidden shrink-0 text-[14px] font-semibold hover:text-primary sm:block">
          {more.label} →
        </RequestLink>
      )}
    </div>
  );
}

/**
 * 메인 — 동네 심부름. 섹션 흐름: 빠른 요청(히어로) → 카테고리 → 자주 찾는 심부름 → 주변 심부름·헬퍼 안내
 * → 이용 단계 → 안전 기준 → 서비스 기본 정보 → 하단 고정 요청 바.
 * 실제 요청·헬퍼 수·리뷰 같은 활동 데이터는 쓰지 않고(허위 수치 금지), 금액도 표시하지 않습니다(요청자가 직접 정함).
 * 스타일: shadcn/ui 프리셋 bIkeymG + 세이지(app/styles/ui-theme.css). 헤더: components/site/HomeHeader.tsx.
 */
export default function HomePage() {
  return (
    <main className="wb-ui bg-card" data-home>
      <HomeCatalogProvider>
        {/* 1. 히어로 — 지역 · 헤드라인 · 빠른 요청 */}
        <section className="bg-sage-soft">
          <div className={cn(WRAP, 'grid items-center gap-10 py-10 md:py-16 lg:grid-cols-[minmax(0,1fr)_380px]')}>
            <div className="flex flex-col gap-5">
              <RegionChip />
              <h1 className="text-[32px] font-extrabold leading-[1.25] tracking-tight md:text-[48px]">
                필요한 일이 생기면,
                <br />
                근처 헬퍼에게 맡기세요
              </h1>
              <p className="text-[15px] text-muted-foreground md:text-[17px]">배달·청소·운반·대행까지. 요청서를 올리면 동네 헬퍼가 수락해요.</p>
              <QuickRequest />
            </div>

            <div className="hidden rounded-3xl bg-card p-6 shadow-[0_8px_30px_rgba(0,0,0,0.06)] lg:block" aria-label="요청서 예시">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-[16px] font-bold">
                  <span className="size-2 rounded-full bg-sage" aria-hidden="true" />
                  요청서 예시
                </p>
                <span className="text-[13px] text-muted-foreground">이렇게 올라가요</span>
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-secondary p-4">
                <span className="flex size-11 items-center justify-center rounded-xl bg-card text-primary">
                  <House className="size-5" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-bold">문 앞 분리수거 부탁해요</span>
                  <span className="text-[12px] text-muted-foreground">청소·분리수거 · 오늘 저녁</span>
                </span>
                <span className="shrink-0 text-[13px] font-bold text-primary">금액 직접</span>
              </div>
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
            <SectionHead id="home-popular" title="자주 찾는 심부름" desc="누르면 그 항목으로 요청서를 쓸 수 있어요." more={{ href: ROUTES.errandNew, label: '요청서 쓰기' }} />
            <ErrandItemCards />
          </div>
        </section>
      </HomeCatalogProvider>

      {/* 4. 주변 심부름 · 헬퍼 안내 */}
      <section className={cn(WRAP, 'pt-12 md:pt-16')} aria-label="주변 심부름과 헬퍼 안내">
        <div className="grid gap-4 md:grid-cols-2">
          <RequestLink href={ROUTES.errands} className="flex min-h-[180px] items-center justify-between gap-4 rounded-3xl bg-sage-soft p-7 md:p-8">
            <span className="flex flex-col gap-2">
              <span className="text-[20px] font-bold">내 주변 심부름 보기</span>
              <span className="text-[14px] leading-relaxed text-muted-foreground">
                내 동네 반경 2~3km 안에 올라온
                <br />
                심부름을 확인해요.
              </span>
              <span className="mt-2 text-[14px] font-bold text-primary">주변 심부름 보기 →</span>
            </span>
            <MapPinned className="size-16 shrink-0 text-sage" strokeWidth={1.4} aria-hidden="true" />
          </RequestLink>
          <a
            href={SITE.kakaoChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[180px] items-center justify-between gap-4 rounded-3xl p-7 text-white md:p-8"
            style={{ backgroundColor: '#2F3A2C' }}
          >
            <span className="flex flex-col gap-2">
              <span className="text-[20px] font-bold">동네 헬퍼가 되어 보세요</span>
              <span className="text-[14px] leading-relaxed text-white/75">
                헬퍼 등록은 곧 열려요.
                <br />
                인천 지역은 대표가 직접 안내해 드려요.
              </span>
              <span className="mt-2 text-[14px] font-bold" style={{ color: '#C9D8BE' }}>
                헬퍼 문의하기 →
              </span>
            </span>
            <UserRoundPlus className="size-16 shrink-0" style={{ color: '#C9D8BE' }} strokeWidth={1.4} aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* 5. 이용 단계 */}
      <section className={cn(WRAP, 'pt-14 md:pt-20')} aria-labelledby="home-steps">
        <SectionHead id="home-steps" title="요청서만 올리면 돼요" desc="헬퍼를 찾아다닐 필요 없이, 근처 헬퍼가 먼저 수락해요." />
        <ol className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-2 rounded-2xl bg-secondary p-4 sm:gap-3 sm:p-6">
              <span className="text-[13px] font-extrabold tracking-wide text-primary">STEP {i + 1}</span>
              <s.icon className="size-8 text-primary" strokeWidth={1.6} aria-hidden="true" />
              <span className="text-[15px] font-bold sm:text-[17px]">{s.title}</span>
              <span className="text-[13px] leading-relaxed text-muted-foreground sm:text-[14px]">
                {s.desc[0]}{' '}
                <br className="hidden sm:inline" />
                {s.desc[1]}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* 6. 안전 기준 */}
      <section className={cn(WRAP, 'py-14 md:py-20')} aria-labelledby="home-safety">
        <SectionHead id="home-safety" title="이것만은 꼭 지켜요" desc="모든 요청에 똑같이 적용되는 기준이에요." />
        <div className="grid gap-3 md:grid-cols-3">
          <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-6">
            <House className="size-8 text-primary" strokeWidth={1.6} aria-hidden="true" />
            <span className="text-[17px] font-bold">실내 작업은 의뢰인 동석 필수</span>
            <span className="text-[14px] leading-relaxed text-muted-foreground">집 안 일은 의뢰인이 처음부터 끝까지 함께 있을 때만 진행해요.</span>
          </div>
          <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-6">
            <Receipt className="size-8 text-primary" strokeWidth={1.6} aria-hidden="true" />
            <span className="text-[17px] font-bold">물건값은 현장에서 별도 정산</span>
            <span className="text-[14px] leading-relaxed text-muted-foreground">픽업·구매 비용은 심부름비와 따로, 영수증을 보고 정산해요.</span>
          </div>
          <div className="flex flex-col gap-3 rounded-2xl bg-secondary p-6">
            <Ban className="size-8 text-destructive" strokeWidth={1.6} aria-hidden="true" />
            <span className="text-[17px] font-bold">금지 품목은 요청할 수 없어요</span>
            <ul className="flex flex-col gap-0.5 text-[14px] leading-relaxed text-muted-foreground">
              {PROHIBITED_ERRAND_ITEMS.map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 7. 서비스 기본 정보 (활동 수치가 아닌 운영 기준) */}
      <section className="bg-primary text-primary-foreground" aria-label="서비스 기본 정보">
        <dl className={cn(WRAP, 'grid grid-cols-2 gap-y-8 py-12 text-center md:grid-cols-4 md:py-14')}>
          {FACTS.map((f) => (
            <div key={f.value} className="flex flex-col-reverse gap-1">
              <dt className="text-[14px] font-medium opacity-90">{f.label}</dt>
              <dd className="m-0 text-[30px] font-extrabold tracking-tight md:text-[38px]">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 8. 하단 고정 요청 바 — main 안에서만 붙어 바닥글을 가리지 않아요 */}
      <div className="sticky bottom-0 z-40 text-white" style={{ backgroundColor: '#2F3A2C' }} data-home-cta>
        <div className={cn(WRAP, 'flex items-center gap-3 py-3 pb-[max(12px,env(safe-area-inset-bottom))]')}>
          <MessageCircle className="hidden size-5 shrink-0 sm:block" style={{ color: '#C9D8BE' }} aria-hidden="true" />
          <p className="min-w-0 flex-1 truncate text-[14px] font-semibold md:text-[16px]">
            요청서 한 장이면 <span style={{ color: '#C9D8BE' }}>동네 헬퍼</span>가 수락해요
          </p>
          <RequestLink
            href={ROUTES.errandNew}
            className="flex h-12 shrink-0 items-center rounded-xl px-5 text-[15px] font-bold md:px-8"
            style={{ backgroundColor: '#C9D8BE', color: '#1F2A1C' }}
          >
            요청서 쓰기
          </RequestLink>
        </div>
      </div>
    </main>
  );
}

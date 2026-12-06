import '../../styles/errand.css';
import '../../styles/ui-theme.css';
import type { Metadata } from 'next';
import { Ban, House, Receipt } from 'lucide-react';
import { PROHIBITED_ERRAND_ITEMS } from '@/lib/legal';
import { HomeRequest, HomeStickyCta } from './HomeRequest';

export const metadata: Metadata = {
  title: { absolute: '위드브릿지 | 우리 동네 심부름' },
  description: '분리수거, 편의점·약국 픽업, 무거운 짐 운반까지 — 우리 동네 이웃에게 작은 심부름을 부탁하고 도와주세요.',
};

const STEPS = ['요청서 작성', '근처 헬퍼 수락', '완료 후 직접 결제'];

/**
 * 메인 — 동네 심부름 (shadcn/ui 프리셋 bIkeymG, 포인트 색 세이지).
 * 첫 화면은 헤드라인·입력창·5개 대분류만 둡니다(헤더는 components/site/HomeHeader.tsx).
 * PC 도 모바일과 같은 동선으로 가운데 좁은 폭(max-w-3xl)에 둡니다.
 * 안전 기준 자세한 문구는 요청서 화면에서 lib/legal.ts 그대로 보여 주고, 여기서는 한 줄 요약만 둡니다.
 */
export default function HomePage() {
  return (
    <main className="wb-ui min-h-[70vh]" data-home>
      <div className="mx-auto w-full max-w-3xl px-4">
        <HomeRequest />

        <section className="mt-8 grid gap-3 md:grid-cols-2" aria-label="이용 안내">
          <div className="rounded-xl bg-secondary p-4">
            <h2 className="text-[14px] font-bold">이용 방법</h2>
            <ol className="mt-2.5 flex flex-col gap-1.5 text-[14px]">
              {STEPS.map((s, i) => (
                <li key={s} className="flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl bg-secondary p-4">
            <h2 className="text-[14px] font-bold">안전 기준</h2>
            <ul className="mt-2.5 flex flex-col gap-1.5 text-[14px]">
              <li className="flex items-center gap-2">
                <House className="size-4 text-primary" aria-hidden="true" />
                실내 작업은 의뢰인 동석
              </li>
              <li className="flex items-center gap-2">
                <Receipt className="size-4 text-primary" aria-hidden="true" />
                물건값은 현장에서 따로 정산
              </li>
              <li>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                    <Ban className="size-4 text-destructive" aria-hidden="true" />
                    금지 품목은 요청 불가
                    <span className="text-[12px] text-muted-foreground underline underline-offset-2 group-open:hidden">보기</span>
                  </summary>
                  <ul className="mt-1.5 flex flex-col gap-0.5 pl-6 text-[13px] text-muted-foreground">
                    {PROHIBITED_ERRAND_ITEMS.map((item) => (
                      <li key={item}>· {item}</li>
                    ))}
                  </ul>
                </details>
              </li>
            </ul>
          </div>
        </section>

        <p className="mt-3 text-[13px] text-muted-foreground">전국 어디서나 요청할 수 있어요. 인천 지역은 대표가 직접 챙겨요.</p>
      </div>

      <HomeStickyCta />
    </main>
  );
}

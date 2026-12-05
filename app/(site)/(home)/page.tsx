import '../../styles/errand.css';
import type { Metadata } from 'next';
import { MediationDisclaimer } from '@/components/site/MediationDisclaimer';
import { HomeLocationCard } from './HomeLocationCard';
import { HomeQuickButtons } from './HomeQuickButtons';

export const metadata: Metadata = {
  title: { absolute: '위드브릿지 | 우리 동네 심부름' },
  description: '분리수거, 편의점·약국 픽업, 무거운 짐 운반까지 — 우리 동네 이웃에게 작은 심부름을 부탁하고 도와주세요.',
};

/**
 * 메인 — 동네 심부름 서비스.
 * 퀵버튼 3종(단계 2) → 요청서, 내 동네 카드. 동네 배너는 단계 7에서 들어옵니다.
 */
export default function HomePage() {
  return (
    <main className="er-main" style={{ paddingTop: 0 }}>
      <section className="er-hero">
        <div className="er-wrap">
          <p className="er-hero-eyebrow">우리 동네 심부름</p>
          <h1 className="er-hero-title">
            작은 일은 이웃에게,
            <br />
            가까운 동네에서 바로.
          </h1>
          <p className="er-sub" style={{ marginBottom: 0 }}>
            분리수거, 편의점·약국 픽업, 무거운 짐 옮기기처럼 혼자 하기 번거로운 일을 내 주변 2~3km 이웃에게 부탁하고, 시간이 날
            때는 이웃을 도와 용돈을 벌어 보세요.
          </p>
        </div>
      </section>

      <div className="er-wrap">
        <HomeQuickButtons />
        <HomeLocationCard />

        <section className="er-card">
          <h2 className="er-card-title">이렇게 이용해요</h2>
          <ol className="er-steps">
            <li>
              <b>1</b> 내 동네를 설정하면 반경 2~3km 안의 심부름만 보여요.
            </li>
            <li>
              <b>2</b> 해야 할 일과 심부름비를 적어 요청하면, 근처 헬퍼가 수락해요. 상세 주소·연락처는 매칭된 헬퍼에게만 공개돼요.
            </li>
            <li>
              <b>3</b> 헬퍼가 완료 사진을 올리면 확인하고, 만나서 직접 결제하면 끝이에요.
            </li>
          </ol>
        </section>

        <section className="er-card">
          <h2 className="er-card-title">지금은 준비 중이에요</h2>
          <p className="er-card-desc" style={{ marginBottom: 0 }}>
            인천 지역부터 먼저 문을 열 예정이에요. 지금은 심부름을 올리고 주변 심부름을 볼 수 있고, 헬퍼 등록·수락은 곧 열려요.
          </p>
        </section>

        <MediationDisclaimer />
      </div>
    </main>
  );
}

import '../../../styles/errand.css';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NeighborhoodLanding } from './NeighborhoodLanding';

export const metadata: Metadata = {
  title: '우리 동네 심부름',
  description: '우리 동네 이웃끼리 분리수거·픽업·짐 옮기기 같은 작은 심부름을 주고받아요.',
};

/** 동네 소개(빈 동네 공유 링크) — 비로그인도 볼 수 있고, 개인 정보는 없습니다. */
export default async function NeighborhoodPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d{10}$/.test(code)) notFound();
  return (
    <main className="er-main">
      <div className="er-wrap">
        <NeighborhoodLanding code={code} />
      </div>
    </main>
  );
}

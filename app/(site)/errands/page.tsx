import '../../styles/errand.css';
import type { Metadata } from 'next';
import { NearbyErrands } from './NearbyErrands';

export const metadata: Metadata = {
  title: '내 주변 심부름',
  robots: { index: false, follow: false },
};

export default function ErrandsPage() {
  return (
    <main className="er-main">
      <div className="er-wrap">
        <h1 className="er-title">내 주변 심부름</h1>
        <p className="er-sub">내 동네 반경 안에서 이웃이 부탁한 심부름이에요. 거리는 대략적인 값으로 보여 드려요.</p>
        <NearbyErrands />
      </div>
    </main>
  );
}

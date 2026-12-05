import '../../../styles/errand.css';
import type { Metadata } from 'next';
import { MyErrands } from './MyErrands';

export const metadata: Metadata = {
  title: '내 요청',
  robots: { index: false, follow: false },
};

export default function MyErrandsPage() {
  return (
    <main className="er-main">
      <div className="er-wrap">
        <h1 className="er-title">내 요청</h1>
        <p className="er-sub">내가 올린 심부름이에요. 모집 중인 심부름은 상세 화면에서 취소할 수 있어요.</p>
        <MyErrands />
      </div>
    </main>
  );
}

import '../../styles/errand.css';
import type { Metadata } from 'next';
import { LocationForm } from './LocationForm';

export const metadata: Metadata = {
  title: '내 동네 설정',
  description: '내 동네와 심부름을 볼 반경을 설정합니다.',
  robots: { index: false, follow: false },
};

export default function LocationPage() {
  return (
    <main className="er-main">
      <div className="er-wrap">
        <h1 className="er-title">내 동네 설정</h1>
        <p className="er-sub">설정한 동네를 기준으로 반경 2~3km 안의 심부름과 헬퍼를 보여 드려요. 전국 어디든 설정할 수 있어요.</p>
        <LocationForm />
      </div>
    </main>
  );
}

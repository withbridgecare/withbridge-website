import '../../../styles/errand.css';
import type { Metadata } from 'next';
import { ErrandForm } from './ErrandForm';

export const metadata: Metadata = {
  title: '심부름 요청하기',
  robots: { index: false, follow: false },
};

export default function NewErrandPage() {
  return (
    <main className="er-main">
      <div className="er-wrap">
        <h1 className="er-title">심부름 요청하기</h1>
        <p className="er-sub">내 동네 반경 안의 이웃 헬퍼에게 요청이 보여요. 상세 주소·공동현관 비밀번호·연락처는 매칭된 헬퍼에게만 공개돼요.</p>
        <ErrandForm />
      </div>
    </main>
  );
}

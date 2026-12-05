import '../admin-shared.css';
import type { Metadata } from 'next';
import { NotoSansKr } from '@/components/site/NotoSansKr';
import { AdminConsole } from './AdminConsole';

export const metadata: Metadata = {
  title: '운영 설정',
  robots: { index: false, follow: false },
};

/**
 * 어드민 — 동네 심부름 서비스 (개편 단계 1: 운영 설정).
 * 이후 단계에서 헬퍼 검수·정지(단계 3), 이의 제기 처리·동네 배너(단계 7) 메뉴가 이 화면에 추가됩니다.
 * 접근 판단은 화면에서도 하지만, 실제 차단은 DB 의 RLS·RPC(is_admin)가 합니다(원칙 4).
 */
export default function AdminPage() {
  return (
    <>
      <NotoSansKr weights="400;500;700;800" />
      <AdminConsole />
    </>
  );
}

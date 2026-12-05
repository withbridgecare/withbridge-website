/**
 * 로컬 미리보기 모드(Supabase 연결 정보 없음) 안내. 로그인·데이터가 필요한 화면 대신 보여 줍니다.
 */
import { OFFLINE_MESSAGE } from '@/lib/supabase/client';
import { ROUTES } from '@/lib/config';

export function OfflinePreviewNotice({ what }: { what: string }) {
  return (
    <section className="er-card" data-offline-preview>
      <h2 className="er-card-title">로컬 미리보기 모드</h2>
      <p className="er-card-desc">
        {OFFLINE_MESSAGE} {what} 화면은 로그인과 DB 가 있어야 보여요.
      </p>
      <a className="er-btn er-btn-primary" href={ROUTES.errandNew}>
        요청서 화면 미리보기
      </a>
    </section>
  );
}

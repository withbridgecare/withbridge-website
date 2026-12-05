'use client';

import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { errandErrorMessage, listMyErrands, type ErrandSummary } from '@/lib/api/errands';
import { ROUTES } from '@/lib/config';
import { ErrandCard } from '@/components/errands/ErrandCard';
import { useSignedIn } from '@/components/errands/useSignedIn';
import { OfflinePreviewNotice } from '@/components/errands/OfflinePreviewNotice';

export function MyErrands() {
  const { user, offline } = useSignedIn('errands/mine');
  const [list, setList] = useState<ErrandSummary[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    listMyErrands(getSupabase())
      .then(setList)
      .catch((e) => {
        console.error('[my-errands] 실패:', e);
        setError(errandErrorMessage(e));
      });
  }, [user]);

  if (offline) return <OfflinePreviewNotice what="내 요청 목록" />;
  if (error) return <div className="er-banner is-error">{error}</div>;
  if (!list) return <p className="er-note">불러오는 중…</p>;

  return (
    <>
      <div className="er-toolbar">
        <a className="er-btn er-btn-ghost" href={ROUTES.errands}>
          주변 심부름
        </a>
        <a className="er-btn er-btn-primary" href={ROUTES.errandNew}>
          심부름 요청하기
        </a>
      </div>
      {list.length === 0 ? (
        <section className="er-card er-empty">
          <p className="er-card-desc" style={{ marginBottom: 0 }}>
            아직 올린 심부름이 없어요.
          </p>
        </section>
      ) : (
        <div className="er-errands" aria-label="내 요청 목록">
          {list.map((e) => (
            <ErrandCard key={e.id} errand={e} showStatus />
          ))}
        </div>
      )}
    </>
  );
}

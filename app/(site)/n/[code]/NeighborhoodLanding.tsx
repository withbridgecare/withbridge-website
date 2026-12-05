'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/components/site/AuthProvider';
import { getSupabase } from '@/lib/supabase/client';
import { getNeighborSummary, listErrandCatalog, formatFee, type ErrandCategory, type NeighborSummary } from '@/lib/api/errands';
import { withObjectParticle } from '@/lib/api/regions';
import { ROUTES } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { ShareNeighborhood } from '@/components/errands/ShareNeighborhood';
import { MediationDisclaimer } from '@/components/site/MediationDisclaimer';

export function NeighborhoodLanding({ code }: { code: string }) {
  const { goIfLoggedIn } = useAuth();
  const [summary, setSummary] = useState<NeighborSummary | null>(null);
  const [categories, setCategories] = useState<ErrandCategory[]>([]);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const client = getSupabase();
    getNeighborSummary(client, code)
      .then(setSummary)
      .catch(() => setMissing(true));
    listErrandCatalog(client)
      .then(setCategories)
      .catch(() => setCategories([]));
  }, [code]);

  if (missing) {
    return (
      <section className="er-card">
        <h1 className="er-card-title">동네를 찾을 수 없어요</h1>
        <a className="er-btn er-btn-primary" href={ROUTES.home}>
          홈으로
        </a>
      </section>
    );
  }
  if (!summary) return <p className="er-note">불러오는 중…</p>;

  return (
    <>
      <p className="er-hero-eyebrow">{summary.fullName}</p>
      <h1 className="er-title">{summary.name} 이웃끼리 작은 심부름을 주고받아요</h1>
      <p className="er-sub">분리수거, 편의점·약국 픽업, 무거운 짐 옮기기 — 내 주변 2~3km 이웃에게 부탁하고, 시간이 날 때는 이웃을 도와 보세요.</p>

      <section className="er-card er-empty">
        <div className="er-stat">
          <div>
            <b>{summary.neighbors != null ? `${summary.neighbors}명` : '5명 미만'}</b>
            <span>{summary.name} 이웃</span>
          </div>
          <div>
            <b>{summary.openErrands}건</b>
            <span>모집 중 심부름</span>
          </div>
        </div>
        <div className="er-share">
          <a className="er-btn er-btn-primary" href={ROUTES.location} onClick={(e) => goIfLoggedIn(e, ROUTES.location)}>
            {withObjectParticle(summary.name)} 내 동네로 설정하기
          </a>
          <ShareNeighborhood regionCode={summary.code} regionName={summary.name} />
        </div>
      </section>

      {categories.length > 0 && (
        <section className="er-card">
          <h2 className="er-card-title">이런 심부름을 부탁할 수 있어요</h2>
          <div className="er-pick-list">
            {categories.map((c) => (
              <a key={c.code} className="er-pick" href={`${ROUTES.errandNew}?group=${c.code}`} onClick={(e) => goIfLoggedIn(e, `${ROUTES.errandNew}?group=${c.code}`)} style={{ textDecoration: 'none' }}>
                <span className="er-quick-icon">
                  <ErrandIcon name={c.icon} />
                </span>
                <span className="er-pick-body">
                  <strong>{c.label}</strong>
                  <span>{c.items.map((i) => i.shortLabel).join(' · ')}</span>
                </span>
                <span className="er-pick-fee">{formatFee(Math.min(...c.items.map((i) => i.defaultFee)))}~</span>
              </a>
            ))}
          </div>
        </section>
      )}
      <MediationDisclaimer />
    </>
  );
}

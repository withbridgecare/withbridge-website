'use client';

/**
 * 내 주변 심부름 목록.
 *  - 반경(2/3km)·종류 필터는 보기용입니다(저장된 내 반경은 '내 동네 설정'에서 바꿈).
 *  - 반경 안 글이 적으면 서버가 같은 시/군/구의 조금 먼 글을 '조금 멀어요'로 덧붙여 줍니다.
 *  - 비어 있으면 동네 요약과 공유 버튼(빈 동네 UX)을 보여 줍니다.
 */
import { useEffect, useRef, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import {
  errandErrorMessage,
  getNeighborSummary,
  listErrandCatalog,
  listNearbyErrands,
  type ErrandCategory,
  type NearbyErrands as NearbyResult,
  type NeighborSummary,
} from '@/lib/api/errands';
import { getMyLocation, RADIUS_OPTIONS_M, type MyLocation } from '@/lib/api/location';
import { ROUTES } from '@/lib/config';
import { ErrandCard } from '@/components/errands/ErrandCard';
import { ShareNeighborhood } from '@/components/errands/ShareNeighborhood';
import { useSignedIn } from '@/components/errands/useSignedIn';
import { OfflinePreviewNotice } from '@/components/errands/OfflinePreviewNotice';

type Base = { location: MyLocation | null; categories: ErrandCategory[]; summary: NeighborSummary | null };

export function NearbyErrands() {
  const { user, offline } = useSignedIn('errands');
  const [base, setBase] = useState<Base | null>(null);
  const [radius, setRadius] = useState<number | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [result, setResult] = useState<{ key: string; data: NearbyResult } | null>(null);
  const [error, setError] = useState('');
  const seq = useRef(0);

  useEffect(() => {
    if (!user) return;
    const client = getSupabase();
    (async () => {
      try {
        const [location, categories] = await Promise.all([getMyLocation(client), listErrandCatalog(client)]);
        const summary = location?.regionCode ? await getNeighborSummary(client, location.regionCode).catch(() => null) : null;
        setBase({ location, categories, summary });
        if (location?.searchRadiusM) setRadius(location.searchRadiusM);
      } catch (e) {
        console.error('[errands] 불러오기 실패:', e);
        setError('목록을 불러오지 못했어요. 새로고침해 주세요.');
      }
    })();
  }, [user]);

  const key = `${radius}|${category}`;
  useEffect(() => {
    if (!base?.location?.regionCode || radius == null) return;
    const my = ++seq.current;
    listNearbyErrands(getSupabase(), { radiusM: radius, categoryCode: category })
      .then((data) => my === seq.current && setResult({ key, data }))
      .catch((e) => {
        console.error('[errands] 목록 실패:', e);
        if (my === seq.current) setError(errandErrorMessage(e));
      });
  }, [base, radius, category, key]);

  if (offline) return <OfflinePreviewNotice what="주변 심부름 목록" />;
  if (error) return <div className="er-banner is-error">{error}</div>;
  if (!base) return <p className="er-note">불러오는 중…</p>;

  const loc = base.location;
  if (!loc?.regionCode) {
    return (
      <section className="er-card">
        <h2 className="er-card-title">먼저 내 동네를 설정해 주세요</h2>
        <p className="er-card-desc">내 동네를 기준으로 반경 2~3km 안의 심부름을 보여 드려요.</p>
        <a className="er-btn er-btn-primary" href={ROUTES.location}>
          내 동네 설정하기
        </a>
      </section>
    );
  }

  const data = result?.key === key ? result.data : null;
  const nearbyCount = data?.items.filter((i) => i.isNearby).length ?? 0;

  return (
    <>
      <div className="er-toolbar">
        <span className="er-region-pill">
          {loc.regionName} · {loc.hasPoint ? '현재 위치' : '동네 중심'} 기준
        </span>
        <span style={{ display: 'flex', gap: 8 }}>
          <a className="er-btn er-btn-ghost" href={ROUTES.myErrands}>
            내 요청
          </a>
          <a className="er-btn er-btn-primary" href={ROUTES.errandNew}>
            심부름 요청하기
          </a>
        </span>
      </div>

      <div className="er-chips" role="group" aria-label="반경" style={{ marginBottom: 8 }}>
        {RADIUS_OPTIONS_M.map((r) => (
          <button key={r} type="button" className="er-chip" aria-pressed={radius === r} onClick={() => setRadius(r)}>
            {r / 1000}km
          </button>
        ))}
      </div>
      <div className="er-chips" role="group" aria-label="대분류" style={{ marginBottom: 16 }}>
        <button type="button" className="er-chip" aria-pressed={category === null} onClick={() => setCategory(null)}>
          전체
        </button>
        {base.categories.map((c) => (
          <button key={c.code} type="button" className="er-chip" aria-pressed={category === c.code} onClick={() => setCategory(c.code)}>
            {c.shortLabel}
          </button>
        ))}
      </div>

      {!data ? (
        <p className="er-note">불러오는 중…</p>
      ) : data.items.length === 0 ? (
        <EmptyNeighborhood loc={loc} summary={base.summary} radiusM={data.radiusM} filtered={category !== null} />
      ) : (
        <>
          <div className="er-errands" aria-label="심부름 목록">
            {data.items.map((e) => (
              <ErrandCard key={e.id} errand={e} />
            ))}
          </div>
          {nearbyCount < 3 && (
            <section className="er-card er-empty" style={{ marginTop: 16 }}>
              <p className="er-card-desc">
                {loc.regionName} 근처 이웃이 아직 많지 않아요. 이웃이 늘수록 심부름이 더 빨리 매칭돼요.
              </p>
              <ShareNeighborhood regionCode={loc.regionCode} regionName={loc.regionName ?? '우리 동네'} />
            </section>
          )}
        </>
      )}
    </>
  );
}

function EmptyNeighborhood({
  loc,
  summary,
  radiusM,
  filtered,
}: {
  loc: MyLocation;
  summary: NeighborSummary | null;
  radiusM: number;
  filtered: boolean;
}) {
  return (
    <section className="er-card er-empty" aria-label="빈 동네 안내">
      <h2 className="er-card-title">
        {filtered ? '이 종류의 심부름은 아직 없어요' : `반경 ${radiusM / 1000}km 안에 아직 심부름이 없어요`}
      </h2>
      <div className="er-stat">
        <div>
          <b>{summary?.neighbors != null ? `${summary.neighbors}명` : '5명 미만'}</b>
          <span>{loc.regionName} 이웃</span>
        </div>
        <div>
          <b>{summary?.openErrands ?? 0}건</b>
          <span>모집 중 심부름</span>
        </div>
      </div>
      <p className="er-card-desc">
        첫 심부름을 올리거나, 우리 동네 이웃에게 알려 주세요. 이웃이 모일수록 서로 돕기 쉬워져요.
      </p>
      <div className="er-share">
        <a className="er-btn er-btn-ghost" href={ROUTES.errandNew}>
          첫 심부름 요청하기
        </a>
        {loc.regionCode && <ShareNeighborhood regionCode={loc.regionCode} regionName={loc.regionName ?? '우리 동네'} />}
      </div>
    </section>
  );
}

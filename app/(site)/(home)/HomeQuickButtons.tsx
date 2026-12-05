'use client';

/**
 * 메인 퀵버튼 — 자주 찾는 심부름(세부 항목, is_featured) + 대분류.
 * 이름·기본 금액·노출 여부는 DB(errand_categories / errand_items)에서 읽습니다(원칙 3).
 * 누르면 요청서의 해당 단계(항목 → 핵심 조건, 대분류 → 세부 항목)로 이동하고, 비로그인이면 로그인 안내가 먼저 뜹니다.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/site/AuthProvider';
import { getSupabase } from '@/lib/supabase/client';
import { formatFee, listErrandCatalog, type ErrandCategory } from '@/lib/api/errands';
import { ROUTES } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';

export function HomeQuickButtons() {
  const { goIfLoggedIn } = useAuth();
  const [catalog, setCatalog] = useState<ErrandCategory[] | null>(null);

  useEffect(() => {
    listErrandCatalog(getSupabase())
      .then(setCatalog)
      .catch((e) => {
        console.warn('[home] 심부름 목록 조회 실패:', e);
        setCatalog([]);
      });
  }, []);

  const featured = (catalog ?? []).flatMap((g) => g.items.filter((i) => i.isFeatured).map((i) => ({ ...i, icon: g.icon })));

  return (
    <section className="er-card" aria-label="빠른 심부름 요청">
      <h2 className="er-card-title">무엇을 부탁할까요?</h2>
      <p className="er-card-desc">누르면 바로 요청서로 이동해요. 금액은 요청서에서 바꿀 수 있어요.</p>
      {catalog === null ? (
        <p className="er-note">불러오는 중…</p>
      ) : catalog.length === 0 ? (
        <a className="er-btn er-btn-primary" href={ROUTES.errandNew} onClick={(e) => goIfLoggedIn(e, ROUTES.errandNew)}>
          심부름 요청하기
        </a>
      ) : (
        <>
          {featured.length > 0 && (
            <div className="er-quick" aria-label="자주 찾는 심부름">
              {featured.map((i) => {
                const href = `${ROUTES.errandNew}?item=${i.code}`;
                return (
                  <a key={i.code} href={href} data-item={i.code} onClick={(e) => goIfLoggedIn(e, href)}>
                    <span className="er-quick-icon">
                      <ErrandIcon name={i.icon} />
                    </span>
                    <span className="er-quick-label">{i.label}</span>
                    <span className="er-quick-fee">{formatFee(i.defaultFee)}~</span>
                  </a>
                );
              })}
            </div>
          )}
          <div className="er-chips" role="group" aria-label="대분류" style={{ marginTop: 14 }}>
            {catalog.map((g) => {
              const href = `${ROUTES.errandNew}?group=${g.code}`;
              return (
                <a key={g.code} className="er-chip" href={href} data-group={g.code} onClick={(e) => goIfLoggedIn(e, href)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', color: 'inherit' }}>
                  <ErrandIcon name={g.icon} size={17} />
                  {g.label}
                </a>
              );
            })}
          </div>
        </>
      )}
      <p style={{ margin: '14px 0 0' }}>
        <a className="er-btn er-btn-ghost" href={ROUTES.errands} onClick={(e) => goIfLoggedIn(e, ROUTES.errands)}>
          내 주변 심부름 보기
        </a>
      </p>
    </section>
  );
}

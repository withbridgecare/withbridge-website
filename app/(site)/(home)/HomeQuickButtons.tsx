'use client';

/**
 * 메인 퀵버튼 3종 — 종류·이름·기본 금액은 DB(errand_categories)에서 읽습니다(원칙 3).
 * 누르면 요청서로 가며, 종류와 기본 금액이 미리 채워집니다. 비로그인이면 로그인 안내가 먼저 뜹니다.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/site/AuthProvider';
import { getSupabase } from '@/lib/supabase/client';
import { formatFee, listErrandCategories, type ErrandCategory } from '@/lib/api/errands';
import { ROUTES } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';

export function HomeQuickButtons() {
  const { goIfLoggedIn } = useAuth();
  const [list, setList] = useState<ErrandCategory[] | null>(null);

  useEffect(() => {
    listErrandCategories(getSupabase())
      .then(setList)
      .catch((e) => {
        console.warn('[home] 심부름 종류 조회 실패:', e);
        setList([]);
      });
  }, []);

  return (
    <section className="er-card" aria-label="빠른 심부름 요청">
      <h2 className="er-card-title">무엇을 부탁할까요?</h2>
      <p className="er-card-desc">누르면 바로 요청서로 이동해요. 금액은 요청서에서 바꿀 수 있어요.</p>
      {list === null ? (
        <p className="er-note">불러오는 중…</p>
      ) : list.length === 0 ? (
        <a className="er-btn er-btn-primary" href={ROUTES.errandNew} onClick={(e) => goIfLoggedIn(e, ROUTES.errandNew)}>
          심부름 요청하기
        </a>
      ) : (
        <div className="er-quick">
          {list.map((c) => {
            const href = `${ROUTES.errandNew}?category=${c.code}`;
            return (
              <a key={c.code} href={href} data-category={c.code} onClick={(e) => goIfLoggedIn(e, href)}>
                <span className="er-quick-icon">
                  <ErrandIcon name={c.icon} />
                </span>
                <span className="er-quick-label">{c.label}</span>
                <span className="er-quick-fee">{formatFee(c.defaultFee)}~</span>
              </a>
            );
          })}
        </div>
      )}
      <p style={{ margin: '14px 0 0' }}>
        <a className="er-btn er-btn-ghost" href={ROUTES.errands} onClick={(e) => goIfLoggedIn(e, ROUTES.errands)}>
          내 주변 심부름 보기
        </a>
      </p>
    </section>
  );
}

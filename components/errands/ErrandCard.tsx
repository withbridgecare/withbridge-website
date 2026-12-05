/**
 * 심부름 목록의 한 줄 — 공개 정보만 받습니다(비공개 항목은 서버 응답에 애초에 없음).
 */
import { errandDetailPath } from '@/lib/config';
import {
  ERRAND_STATUS_LABEL,
  formatDesiredTime,
  formatDistance,
  formatFee,
  formatTimeAgo,
  type ErrandSummary,
} from '@/lib/api/errands';
import { ErrandIcon } from './ErrandIcon';

export function ErrandCard({ errand, showStatus = false }: { errand: ErrandSummary; showStatus?: boolean }) {
  const dist = formatDistance(errand.distanceM);
  return (
    <a className="er-errand" href={errandDetailPath(errand.id)} data-errand-id={errand.id}>
      <span className="er-errand-icon">
        <ErrandIcon name={errand.categoryIcon} />
      </span>
      <span className="er-errand-body">
        <span className="er-errand-top">
          <span className="er-errand-cat">{errand.title}</span>
          {errand.needsIndoor && <span className="er-status is-indoor">집 안 · 동석</span>}
          {showStatus && (
            <span className={`er-status is-${errand.status}`}>{ERRAND_STATUS_LABEL[errand.status]}</span>
          )}
          {errand.isMine && !showStatus && <span className="er-status is-mine">내 글</span>}
          {errand.isNearby === false && <span className="er-status is-far">조금 멀어요</span>}
        </span>
        {errand.conditions.length > 0 && (
          <span className="er-conds">
            {errand.conditions.slice(0, 3).map((c) => (
              <span key={c.label}>
                {c.label} {c.value}
              </span>
            ))}
          </span>
        )}
        {errand.description && <span className="er-errand-desc">{errand.description}</span>}
        <span className="er-errand-meta">
          {[errand.regionName, dist, formatDesiredTime(errand.desiredTimeType, errand.desiredAt), formatTimeAgo(errand.createdAt)]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="er-errand-fee">{formatFee(errand.fee)}</span>
    </a>
  );
}

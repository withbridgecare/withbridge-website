'use client';

/**
 * 심부름 상세.
 *  - 다른 회원: 공개 정보만. 비공개 항목은 서버 응답에 값이 없고 '있는지'만 오므로 '매칭 후 공개'로 표시합니다.
 *  - 의뢰인 본인: [비공개 정보 보기]로 get_errand_private 를 불러 확인, 모집 중이면 취소.
 *  - 헬퍼 수락은 단계 3(헬퍼 등록·본인인증)에서 엽니다.
 */
import { Fragment, useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import {
  cancelErrand,
  ERRAND_STATUS_LABEL,
  errandErrorMessage,
  formatDesiredTime,
  formatDistance,
  formatFee,
  formatPhone,
  formatTimeAgo,
  getErrandDetail,
  getErrandPrivate,
  type ErrandDetail,
  type ErrandPrivate,
} from '@/lib/api/errands';
import { ROUTES } from '@/lib/config';
import { INDOOR_PRESENCE_NOTICE, PURCHASE_SETTLEMENT_NOTICE } from '@/lib/legal';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { useSignedIn } from '@/components/errands/useSignedIn';
import { OfflinePreviewNotice } from '@/components/errands/OfflinePreviewNotice';
import { MediationDisclaimer } from '@/components/site/MediationDisclaimer';

const LOCK = '🔒 매칭 후 공개';

export function ErrandDetailView({ id }: { id: string }) {
  const { user, offline } = useSignedIn('errands/' + id);
  const [detail, setDetail] = useState<ErrandDetail | null>(null);
  const [error, setError] = useState('');
  const [priv, setPriv] = useState<ErrandPrivate | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!user) return;
    getErrandDetail(getSupabase(), id)
      .then((d) => {
        setDetail(d);
        if (d.isMine && new URLSearchParams(window.location.search).get('created') === '1') {
          setNotice('심부름을 올렸어요. 근처 이웃에게 지금부터 보여요.');
        }
      })
      .catch((e) => {
        console.error('[errand] 상세 실패:', e);
        setError(errandErrorMessage(e));
      });
  }, [user, id]);

  if (offline) return <OfflinePreviewNotice what="심부름 상세" />;
  if (error) {
    return (
      <section className="er-card">
        <p className="er-banner is-error" style={{ marginTop: 0 }}>
          {error}
        </p>
        <a className="er-btn er-btn-ghost" href={ROUTES.errands}>
          주변 심부름 보기
        </a>
      </section>
    );
  }
  if (!detail) return <p className="er-note">불러오는 중…</p>;

  const loadPrivate = async () => {
    setBusy(true);
    try {
      setPriv(await getErrandPrivate(getSupabase(), id));
    } catch (e) {
      setNotice(errandErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    const reason = window.prompt('심부름을 취소할까요? 취소 이유를 적어 주세요(선택).', '');
    if (reason === null) return;
    setBusy(true);
    try {
      await cancelErrand(getSupabase(), id, reason);
      setPriv(null);
      setDetail(await getErrandDetail(getSupabase(), id));
      setNotice('심부름을 취소했어요. 비공개 정보는 바로 지웠어요.');
    } catch (e) {
      setNotice(errandErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const isOpen = detail.status === 'open';

  return (
    <>
      {notice && (
        <div className="er-banner is-success" role="status">
          {notice}
        </div>
      )}

      <section className="er-card">
        <div className="er-errand-top" style={{ marginBottom: 10 }}>
          <span className="er-quick-icon" style={{ width: 34, height: 34 }}>
            <ErrandIcon name={detail.categoryIcon} size={18} />
          </span>
          <span className="er-errand-cat">
            {detail.categoryLabel} › {detail.title}
          </span>
          <span className={`er-status is-${detail.status}`}>{ERRAND_STATUS_LABEL[detail.status]}</span>
          {detail.isMine && <span className="er-status is-mine">내 글</span>}
        </div>
        {detail.description && (
          <p style={{ margin: 0, fontSize: 16.5, lineHeight: 1.7, whiteSpace: 'pre-wrap', wordBreak: 'keep-all' }}>{detail.description}</p>
        )}
        <p className="er-detail-fee">{formatFee(detail.fee)}</p>
        <p className="er-note">
          {detail.requesterNickname} · {formatTimeAgo(detail.createdAt)}
        </p>
      </section>

      <section className="er-card">
        <dl className="er-dl" id="erConditions">
          {detail.conditions.map((c) => (
            <Fragment key={c.label}>
              <dt>{c.label}</dt>
              <dd>{c.value}</dd>
            </Fragment>
          ))}
          <dt>동네</dt>
          <dd>
            {detail.regionName}
            {detail.distanceM != null && !detail.isMine && ` · ${formatDistance(detail.distanceM)}`}
          </dd>
          {detail.landmark && (
            <>
              <dt>근처 장소</dt>
              <dd>{detail.landmark}</dd>
            </>
          )}
          <dt>희망 시간</dt>
          <dd>{formatDesiredTime(detail.desiredTimeType, detail.desiredAt)}</dd>
          <dt>결제</dt>
          <dd>만나서 직접 결제</dd>
          {isOpen && (
            <>
              <dt>모집 마감</dt>
              <dd>{new Date(detail.expiresAt).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</dd>
            </>
          )}
        </dl>
      </section>

      {(detail.needsIndoor || detail.involvesPurchase) && (
        <section className="er-card">
          {detail.needsIndoor && (
            <div className="er-callout is-indoor" data-notice="indoor">
              <strong>집 안 작업 · 의뢰인 동석</strong>
              <p>{INDOOR_PRESENCE_NOTICE}</p>
            </div>
          )}
          {detail.involvesPurchase && (
            <div className="er-callout" data-notice="purchase" style={{ marginTop: detail.needsIndoor ? 10 : 0 }}>
              <strong>물건값은 현장에서 따로 정산해요</strong>
              <p>{PURCHASE_SETTLEMENT_NOTICE}</p>
            </div>
          )}
        </section>
      )}

      <section className="er-card" aria-label="비공개 정보">
        <h2 className="er-card-title">
          상세 주소·연락처 <span className="er-lock">🔒 비공개</span>
        </h2>
        {detail.isMine ? (
          priv ? (
            priv.purgedAt ? (
              <p className="er-card-desc" style={{ marginBottom: 0 }}>
                거래가 끝나 비공개 정보를 지웠어요.
              </p>
            ) : (
              <dl className="er-dl" id="erPrivate">
                <dt>동·호수</dt>
                <dd>{priv.addressDetail ?? '—'}</dd>
                <dt>공동현관</dt>
                <dd>
                  {priv.entranceCode ? (
                    <>
                      {showCode ? priv.entranceCode : '••••'}{' '}
                      <button type="button" className="er-btn er-btn-ghost" style={{ minHeight: 30, padding: '0 10px', fontSize: 13 }} onClick={() => setShowCode((v) => !v)}>
                        {showCode ? '가리기' : '보기'}
                      </button>
                    </>
                  ) : (
                    '—'
                  )}
                </dd>
                <dt>남길 말</dt>
                <dd>{priv.privateNote ?? '—'}</dd>
                <dt>연락처</dt>
                <dd>{formatPhone(priv.contactPhone) || '—'}</dd>
              </dl>
            )
          ) : (
            <>
              <p className="er-card-desc">수락한 헬퍼에게만 공개돼요. 지금은 나만 볼 수 있어요.</p>
              <button type="button" className="er-btn er-btn-ghost" onClick={loadPrivate} disabled={busy}>
                내가 적은 비공개 정보 보기
              </button>
            </>
          )
        ) : (
          <dl className="er-dl">
            {detail.hasAddressDetail && (
              <>
                <dt>동·호수</dt>
                <dd className="er-masked">{LOCK}</dd>
              </>
            )}
            {detail.hasEntranceCode && (
              <>
                <dt>공동현관</dt>
                <dd className="er-masked">{LOCK}</dd>
              </>
            )}
            {detail.hasPrivateNote && (
              <>
                <dt>남길 말</dt>
                <dd className="er-masked">{LOCK}</dd>
              </>
            )}
            <dt>연락처</dt>
            <dd className="er-masked">{LOCK}</dd>
          </dl>
        )}
      </section>

      {isOpen && detail.isMine && (
        <button type="button" className="er-btn er-btn-ghost er-btn-block" onClick={cancel} disabled={busy}>
          심부름 취소하기
        </button>
      )}
      {isOpen && !detail.isMine && (
        <>
          <button type="button" className="er-btn er-btn-primary er-btn-block" disabled>
            수락하기 — 헬퍼 등록 후 가능 (준비 중)
          </button>
          <p className="er-note" style={{ marginTop: 8, textAlign: 'center' }}>
            헬퍼 등록(휴대폰 본인인증)이 열리면 바로 수락할 수 있어요.
          </p>
        </>
      )}
      {detail.status === 'cancelled' && detail.cancelReason && <p className="er-note">취소 이유: {detail.cancelReason}</p>}

      <p style={{ margin: '20px 0 16px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <a className="er-btn er-btn-ghost" href={ROUTES.errands}>
          주변 심부름
        </a>
        <a className="er-btn er-btn-ghost" href={ROUTES.myErrands}>
          내 요청
        </a>
      </p>
      <MediationDisclaimer />
    </>
  );
}

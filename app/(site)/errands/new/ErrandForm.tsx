'use client';

/**
 * 심부름 요청서.
 *  - 퀵버튼에서 오면 ?category=trash 처럼 종류가 정해지고 기본 금액이 채워집니다.
 *  - 공개 칸(할 일·근처 장소·금액·희망 시간)과 비공개 칸(동·호수·공동현관 비밀번호·메모)을 눈에 띄게 나눕니다.
 *  - 금액·시간·한도 검증은 서버(create_errand)가 다시 합니다. 여기서는 안내만 합니다(원칙 1·4).
 */
import { useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { createErrand, errandErrorMessage, formatFee, listErrandCategories, type DesiredTimeType, type ErrandCategory } from '@/lib/api/errands';
import { getMyLocation, type MyLocation } from '@/lib/api/location';
import { getMyProfile } from '@/lib/api/profile';
import { FALLBACK_PUBLIC_SETTINGS, getPublicSettings, type PublicSettings } from '@/lib/api/settings';
import { errandDetailPath, ROUTES } from '@/lib/config';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { ProhibitedNotice } from '@/components/errands/ProhibitedNotice';
import { useSignedIn } from '@/components/errands/useSignedIn';
import { MediationDisclaimer } from '@/components/site/MediationDisclaimer';

const PLACEHOLDER: Record<string, string> = {
  trash: '예) 문 앞에 재활용 봉투 2개, 음식물 쓰레기 1개 내놓을게요. 아파트 분리수거장에 버려 주세요.',
  pickup: '예) ○○약국에 처방전 접수해 두었어요. 약 받아서 문 앞에 두고 사진 남겨 주세요.',
  heavy: '예) 1층 현관에 있는 생수 2묶음을 5층 문 앞까지 옮겨 주세요. 엘리베이터 있어요.',
};
const DESC_MAX = 500;

type Loaded = {
  categories: ErrandCategory[];
  settings: PublicSettings;
  location: MyLocation | null;
  hasPhone: boolean;
  /** 시간 지정 입력 범위(불러온 시각 기준) */
  minDesired: string;
  maxDesired: string;
};

/** datetime-local 입력값 형식(YYYY-MM-DDTHH:mm, 내 시간대) */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ErrandForm() {
  const [returnTo] = useState(() =>
    typeof window === 'undefined' ? 'errands/new' : 'errands/new' + window.location.search,
  );
  const { checking, user } = useSignedIn(returnTo);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState('');

  const [category, setCategory] = useState('');
  const [fee, setFee] = useState(0);
  const [description, setDescription] = useState('');
  const [landmark, setLandmark] = useState('');
  const [timeType, setTimeType] = useState<DesiredTimeType>('asap');
  const [desiredAt, setDesiredAt] = useState('');
  const [addressDetail, setAddressDetail] = useState('');
  const [entranceCode, setEntranceCode] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [ack, setAck] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    const client = getSupabase();
    (async () => {
      try {
        const [categories, settings, location, profile] = await Promise.all([
          listErrandCategories(client),
          getPublicSettings(client).catch(() => FALLBACK_PUBLIC_SETTINGS),
          getMyLocation(client),
          getMyProfile(client, user.id),
        ]);
        const wanted = new URLSearchParams(window.location.search).get('category');
        const first = categories.find((c) => c.code === wanted) ?? categories[0];
        const now = Date.now();
        setLoaded({
          categories,
          settings,
          location,
          hasPhone: !!profile?.phone,
          minDesired: toLocalInput(new Date(now + 35 * 60 * 1000)),
          maxDesired: toLocalInput(new Date(now + 7 * 24 * 60 * 60 * 1000 - 60 * 1000)),
        });
        if (first) {
          setCategory(first.code);
          setFee(Math.max(first.defaultFee, settings.errandMinFee));
        }
      } catch (e) {
        console.error('[errand-new] 불러오기 실패:', e);
        setLoadError('요청서를 불러오지 못했어요. 새로고침해 주세요.');
      }
    })();
  }, [user]);

  const settings = loaded?.settings ?? FALLBACK_PUBLIC_SETTINGS;
  const current = useMemo(() => loaded?.categories.find((c) => c.code === category), [loaded, category]);

  if (checking || (!loaded && !loadError)) return <p className="er-note">불러오는 중…</p>;
  if (loadError) return <div className="er-banner is-error">{loadError}</div>;
  if (!loaded) return null;

  if (!loaded.location?.regionCode) {
    return (
      <section className="er-card">
        <h2 className="er-card-title">먼저 내 동네를 설정해 주세요</h2>
        <p className="er-card-desc">심부름은 내 동네를 기준으로 반경 2~3km 안의 이웃에게 보여요.</p>
        <a className="er-btn er-btn-primary" href={ROUTES.location}>
          내 동네 설정하기
        </a>
      </section>
    );
  }
  if (!loaded.hasPhone) {
    return (
      <section className="er-card">
        <h2 className="er-card-title">연락받을 휴대폰 번호가 필요해요</h2>
        <p className="er-card-desc">매칭된 헬퍼만 볼 수 있어요. 내 정보 수정에서 휴대폰 번호를 등록한 뒤 다시 와 주세요.</p>
        <a className="er-btn er-btn-primary" href={ROUTES.profileEdit}>
          휴대폰 번호 등록하기
        </a>
      </section>
    );
  }

  const pickCategory = (c: ErrandCategory) => {
    setCategory(c.code);
    setFee(Math.min(Math.max(c.defaultFee, settings.errandMinFee), settings.errandMaxFee));
  };
  const step = settings.errandFeeStep;
  const changeFee = (delta: number) =>
    setFee((f) => Math.min(Math.max(f + delta, settings.errandMinFee), settings.errandMaxFee));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const desc = description.trim();
    if (desc.length < 5) return setError('할 일을 5자 이상 적어 주세요.');
    if (timeType === 'scheduled' && !desiredAt) return setError('희망 시각을 골라 주세요.');
    if (!ack) return setError('금지 품목 안내를 확인하고 체크해 주세요.');
    setSubmitting(true);
    try {
      const id = await createErrand(getSupabase(), {
        categoryCode: category,
        description: desc,
        fee,
        desiredTimeType: timeType,
        desiredAt: timeType === 'scheduled' ? new Date(desiredAt).toISOString() : null,
        landmark: landmark.trim(),
        addressDetail: addressDetail.trim(),
        entranceCode: entranceCode.trim(),
        privateNote: privateNote.trim(),
        prohibitedAck: ack,
      });
      window.location.href = errandDetailPath(id) + '?created=1';
    } catch (err) {
      console.error('[errand-new] 등록 실패:', err);
      setError(errandErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <section className="er-card">
        <h2 className="er-card-title">어떤 심부름인가요?</h2>
        <div className="er-chips" role="group" aria-label="심부름 종류" style={{ marginTop: 10 }}>
          {loaded.categories.map((c) => (
            <button
              key={c.code}
              type="button"
              className="er-chip"
              aria-pressed={c.code === category}
              data-category={c.code}
              onClick={() => pickCategory(c)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ErrandIcon name={c.icon} size={18} />
              {c.shortLabel}
            </button>
          ))}
        </div>
        {current && (
          <p className="er-note" style={{ marginTop: 10 }}>
            {current.label} — {current.description}
          </p>
        )}

        <div className="er-form-section">
          <label className="er-label" htmlFor="erDesc">
            할 일
          </label>
          <textarea
            id="erDesc"
            className="er-textarea"
            maxLength={DESC_MAX}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={PLACEHOLDER[category] ?? '해야 할 일을 구체적으로 적어 주세요.'}
          />
          <p className="er-counter">
            {description.length}/{DESC_MAX} · 동·호수, 비밀번호, 연락처는 여기 말고 아래 비공개 칸에 적어 주세요.
          </p>
        </div>

        <div className="er-form-section">
          <label className="er-label" htmlFor="erLandmark">
            근처 장소 <span style={{ fontWeight: 400, color: 'var(--er-ink-faint)' }}>(선택 · 공개)</span>
          </label>
          <input
            id="erLandmark"
            className="er-input"
            maxLength={40}
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder="예) 구월 롯데마트 근처, ○○초등학교 앞"
          />
          <p className="er-note" style={{ marginTop: 6 }}>
            다른 이웃에게는 동 이름과 대략적인 거리만 보여요. 단지 이름까지 적으면 집이 드러날 수 있으니 주의해 주세요.
          </p>
        </div>
      </section>

      <section className="er-card">
        <h2 className="er-card-title">심부름비</h2>
        <p className="er-card-desc">
          {formatFee(settings.errandMinFee)}부터 {formatFee(step)} 단위로 정할 수 있어요. 헬퍼에게 만나서 직접 드려요.
        </p>
        <div className="er-fee">
          <button type="button" aria-label={`${step}원 내리기`} onClick={() => changeFee(-step)} disabled={fee <= settings.errandMinFee}>
            −
          </button>
          <output id="erFee" aria-live="polite">
            {formatFee(fee)}
          </output>
          <button type="button" aria-label={`${step}원 올리기`} onClick={() => changeFee(step)} disabled={fee >= settings.errandMaxFee}>
            +
          </button>
        </div>

        <div className="er-form-section">
          <span className="er-label">희망 시간</span>
          <div className="er-chips" role="group" aria-label="희망 시간">
            {(
              [
                ['asap', '지금 바로'],
                ['today', '오늘 중'],
                ['scheduled', '시간 지정'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                className="er-chip"
                aria-pressed={timeType === v}
                onClick={() => setTimeType(v)}
              >
                {label}
              </button>
            ))}
          </div>
          {timeType === 'scheduled' && (
            <input
              type="datetime-local"
              className="er-input"
              aria-label="희망 시각"
              style={{ marginTop: 10, maxWidth: 280 }}
              min={loaded.minDesired}
              max={loaded.maxDesired}
              value={desiredAt}
              onChange={(e) => setDesiredAt(e.target.value)}
            />
          )}
          <p className="er-note" style={{ marginTop: 6 }}>
            {timeType === 'scheduled'
              ? '30분 뒤부터 7일 안으로 정할 수 있어요. 그 시각까지 매칭되지 않으면 자동으로 마감돼요.'
              : `${settings.errandOpenHours}시간 안에 매칭되지 않으면 자동으로 마감돼요.`}
          </p>
        </div>
      </section>

      <section className="er-card">
        <h2 className="er-card-title">
          매칭된 헬퍼에게만 보여요 <span className="er-lock">🔒 비공개</span>
        </h2>
        <p className="er-card-desc">
          수락한 헬퍼 한 명에게만 공개되고, 거래가 끝나면 지워져요. 공동현관 비밀번호는 암호화해서 보관해요. 연락처는 내 정보의 휴대폰 번호가 쓰여요.
        </p>
        <div className="er-field">
          <label className="er-label" htmlFor="erAddress">
            동·호수 <span style={{ fontWeight: 400, color: 'var(--er-ink-faint)' }}>(선택)</span>
          </label>
          <input id="erAddress" className="er-input" maxLength={100} value={addressDetail} onChange={(e) => setAddressDetail(e.target.value)} placeholder="예) 101동 1203호" autoComplete="off" />
        </div>
        <div className="er-field" style={{ marginTop: 12 }}>
          <label className="er-label" htmlFor="erEntrance">
            공동현관 비밀번호 <span style={{ fontWeight: 400, color: 'var(--er-ink-faint)' }}>(선택)</span>
          </label>
          <input id="erEntrance" className="er-input" maxLength={30} value={entranceCode} onChange={(e) => setEntranceCode(e.target.value)} placeholder="예) #1234*" autoComplete="off" />
        </div>
        <div className="er-field" style={{ marginTop: 12 }}>
          <label className="er-label" htmlFor="erNote">
            헬퍼에게 남길 말 <span style={{ fontWeight: 400, color: 'var(--er-ink-faint)' }}>(선택)</span>
          </label>
          <input id="erNote" className="er-input" maxLength={300} value={privateNote} onChange={(e) => setPrivateNote(e.target.value)} placeholder="예) 봉투는 문 손잡이에 걸어 둘게요" autoComplete="off" />
        </div>
      </section>

      <section className="er-card">
        <h2 className="er-card-title">결제 방식</h2>
        <div className="er-pay" role="radiogroup" aria-label="결제 방식">
          <label>
            <input type="radio" name="erPay" checked readOnly /> 만나서 직접 결제 (현금·계좌이체)
          </label>
          <label className="is-disabled">
            <input type="radio" name="erPay" disabled /> 앱 내 안전결제 — 준비 중
          </label>
        </div>
        <p className="er-note" style={{ marginTop: 8 }}>
          심부름비는 일이 끝난 뒤 헬퍼에게 직접 드려요. 플랫폼은 돈을 받거나 보관하지 않아요.
        </p>
      </section>

      <section className="er-card">
        <ProhibitedNotice />
        <label className="er-check" style={{ marginTop: 14 }}>
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>[필수] 위 금지 품목이 아닌 심부름이며, 안내를 확인했습니다.</span>
        </label>
      </section>

      {error && (
        <div className="er-banner is-error" role="alert">
          {error}
        </div>
      )}

      <button type="submit" className="er-btn er-btn-primary er-btn-block" disabled={submitting}>
        {submitting ? '등록 중…' : `${formatFee(fee)}에 심부름 요청하기`}
      </button>

      <div style={{ marginTop: 16 }}>
        <MediationDisclaimer />
      </div>
    </form>
  );
}

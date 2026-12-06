'use client';

/**
 * 심부름 요청서 — 4단계.
 *   1) 대분류 → 2) 세부 항목 → 3) 핵심 조건(항목별 양식, 실내 동석, 물건값 정산 안내) → 4) 기타 요청사항·금액·비공개 정보
 *
 *  - 대분류·세부 항목·조건 양식은 DB(errand_categories / errand_items)에서 읽습니다(원칙 3).
 *  - ?item=conv_pickup 또는 ?group=delivery 로 들어오면 해당 단계부터 시작합니다(홈 버튼).
 *  - 조건 검증·금지 키워드·실내 동석·금액 검증은 서버(create_errand)가 다시 합니다. 여기서는 안내만 합니다(원칙 1·4).
 *  - 공개 칸(조건·요청사항·근처 장소)과 비공개 칸(동·호수·공동현관·메모)은 서버에서 다른 테이블에 저장됩니다.
 */
import { useEffect, useMemo, useState } from 'react';
import { getSupabase, OFFLINE_MESSAGE } from '@/lib/supabase/client';
import {
  createErrand,
  errandErrorMessage,
  formatFee,
  listErrandCatalog,
  type ConditionField,
  type ConditionValues,
  type DesiredTimeType,
  type ErrandCategory,
  type ErrandItem,
} from '@/lib/api/errands';
import { getMyLocation, type MyLocation } from '@/lib/api/location';
import { withObjectParticle } from '@/lib/api/regions';
import { getMyProfile } from '@/lib/api/profile';
import { FALLBACK_PUBLIC_SETTINGS, getPublicSettings, type PublicSettings } from '@/lib/api/settings';
import { errandDetailPath, ROUTES } from '@/lib/config';
import { INDOOR_PRESENCE_NOTICE, PURCHASE_SETTLEMENT_NOTICE } from '@/lib/legal';
import { ErrandIcon } from '@/components/errands/ErrandIcon';
import { ProhibitedNotice } from '@/components/errands/ProhibitedNotice';
import { useSignedIn } from '@/components/errands/useSignedIn';
import { MediationDisclaimer } from '@/components/site/MediationDisclaimer';

const DESC_MAX = 500;
const STEPS = ['대분류', '세부 항목', '핵심 조건', '요청사항·금액'] as const;
type Step = 0 | 1 | 2 | 3;

type Loaded = {
  catalog: ErrandCategory[];
  settings: PublicSettings;
  location: MyLocation | null;
  hasPhone: boolean;
  /** 로컬 미리보기 모드: Supabase 연결 정보가 없어 화면만 그려 봅니다(등록 안 됨) */
  preview: boolean;
  minDesired: string;
  maxDesired: string;
};

/** datetime-local 입력값 형식(YYYY-MM-DDTHH:mm, 내 시간대) */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const hint = (text: string) => <span style={{ fontWeight: 400, color: 'var(--er-ink-faint)' }}>{text}</span>;

export function ErrandForm() {
  const [returnTo] = useState(() => (typeof window === 'undefined' ? 'errands/new' : 'errands/new' + window.location.search));
  const { checking, user, offline } = useSignedIn(returnTo);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState('');

  const [step, setStep] = useState<Step>(0);
  const [groupCode, setGroupCode] = useState('');
  const [itemCode, setItemCode] = useState('');

  // 3단계
  const [conditions, setConditions] = useState<Record<string, string | boolean>>({});
  const [customTitle, setCustomTitle] = useState('');
  const [indoorChoice, setIndoorChoice] = useState<boolean | null>(null);
  const [presenceAck, setPresenceAck] = useState(false);

  // 4단계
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
    if (!user && !offline) return;
    const client = getSupabase();
    (async () => {
      try {
        const [catalog, settings, location, profile] = await Promise.all([
          listErrandCatalog(client),
          offline ? FALLBACK_PUBLIC_SETTINGS : getPublicSettings(client).catch(() => FALLBACK_PUBLIC_SETTINGS),
          user ? getMyLocation(client) : null,
          user ? getMyProfile(client, user.id) : null,
        ]);
        const now = Date.now();
        setLoaded({
          catalog,
          settings,
          location,
          hasPhone: !!profile?.phone,
          preview: offline,
          minDesired: toLocalInput(new Date(now + 35 * 60 * 1000)),
          maxDesired: toLocalInput(new Date(now + 7 * 24 * 60 * 60 * 1000 - 60 * 1000)),
        });
        // 홈 버튼에서 온 경우 해당 단계부터
        const q = new URLSearchParams(window.location.search);
        const wantedItem = q.get('item');
        const wantedGroup = q.get('group');
        const group = catalog.find((g) => g.items.some((i) => i.code === wantedItem)) ?? catalog.find((g) => g.code === wantedGroup);
        if (group) {
          setGroupCode(group.code);
          const item = group.items.find((i) => i.code === wantedItem) ?? (group.items.length === 1 ? group.items[0] : undefined);
          if (item) {
            setItemCode(item.code);
            // 홈 검색창에서 맞는 항목이 없어 '기타(직접 입력)'로 온 경우: 입력한 말을 제목으로 채워 둠(수정 가능)
            const wantedTitle = (q.get('title') ?? '').trim();
            if (item.isCustom && wantedTitle) setCustomTitle(wantedTitle.slice(0, 40));
            setFee(Math.min(Math.max(item.defaultFee, settings.errandMinFee), settings.errandMaxFee));
            setStep(2);
          } else setStep(1);
        }
      } catch (e) {
        console.error('[errand-new] 불러오기 실패:', e);
        setLoadError('요청서를 불러오지 못했어요. 새로고침해 주세요.');
      }
    })();
  }, [user, offline]);

  const group = useMemo(() => loaded?.catalog.find((g) => g.code === groupCode) ?? null, [loaded, groupCode]);
  const item = useMemo(() => group?.items.find((i) => i.code === itemCode) ?? null, [group, itemCode]);

  if (checking || (!loaded && !loadError)) return <p className="er-note">불러오는 중…</p>;
  if (loadError) return <div className="er-banner is-error">{loadError}</div>;
  if (!loaded) return null;

  if (!loaded.preview && !loaded.location?.regionCode) {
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
  if (!loaded.preview && !loaded.hasPhone) {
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

  const settings = loaded.settings;
  const step$ = settings.errandFeeStep;
  const needsIndoor = item?.indoorMode === 'required' || (item?.indoorMode === 'optional' && indoorChoice === true);

  const go = (next: Step) => {
    setError('');
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pickGroup = (g: ErrandCategory) => {
    if (g.code !== groupCode) setItemCode('');
    setGroupCode(g.code);
    // 하위 항목이 하나뿐이면(기타) 바로 고름
    if (g.items.length === 1) return pickItem(g.items[0]);
    go(1);
  };
  const pickItem = (i: ErrandItem) => {
    if (i.code !== itemCode) {
      setConditions({});
      setIndoorChoice(null);
      setPresenceAck(false);
      setFee(Math.min(Math.max(i.defaultFee, settings.errandMinFee), settings.errandMaxFee));
    }
    setItemCode(i.code);
    go(2);
  };

  /** 3단계 → 4단계: 필수 조건·제목·실내 동석 확인 */
  const checkConditions = (): string | null => {
    if (!item) return '세부 항목을 골라 주세요.';
    if (item.isCustom && customTitle.trim().length < 2) return '심부름 제목을 2자 이상 적어 주세요.';
    for (const f of item.conditionSchema) {
      const v = conditions[f.key];
      if (f.required && (v === undefined || v === '' || v === false)) return `${withObjectParticle(f.label)} ${f.type === 'select' ? '골라' : '입력해'} 주세요.`;
      if (f.type === 'number' && typeof v === 'string' && v !== '') {
        const n = Number(v.replace(/,/g, ''));
        if (!Number.isInteger(n) || n < (f.min ?? 0) || n > (f.max ?? 1_000_000)) return `${f.label} 범위를 확인해 주세요.`;
      }
    }
    if (item.indoorMode === 'optional' && indoorChoice === null) return '집 안에 들어가야 하는지 골라 주세요.';
    if (needsIndoor && !presenceAck) return '집 안 작업은 의뢰인이 함께 있어야 해요. 동석 확인에 체크해 주세요.';
    return null;
  };

  const buildConditions = (): ConditionValues => {
    const out: ConditionValues = {};
    for (const f of item?.conditionSchema ?? []) {
      const v = conditions[f.key];
      if (v === undefined || v === '' || v === false) continue;
      out[f.key] = f.type === 'number' && typeof v === 'string' ? Number(v.replace(/,/g, '')) : v;
    }
    return out;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setError('');
    const condErr = checkConditions();
    if (condErr) {
      setStep(2);
      return setError(condErr);
    }
    const desc = description.trim();
    if (item.isCustom && desc.length < 5) return setError('직접 입력 심부름은 할 일을 5자 이상 적어 주세요.');
    if (timeType === 'scheduled' && !desiredAt) return setError('희망 시각을 골라 주세요.');
    if (!ack) return setError('금지 품목 안내를 확인하고 체크해 주세요.');
    if (loaded?.preview) return setError('로컬 미리보기 모드라 실제로 등록되지는 않아요. 입력 확인까지는 모두 통과했어요.');
    setSubmitting(true);
    try {
      const id = await createErrand(getSupabase(), {
        itemCode: item.code,
        conditions: buildConditions(),
        customTitle: item.isCustom ? customTitle.trim() : null,
        description: desc,
        fee,
        desiredTimeType: timeType,
        desiredAt: timeType === 'scheduled' ? new Date(desiredAt).toISOString() : null,
        landmark: landmark.trim(),
        needsIndoor,
        indoorPresenceAck: needsIndoor && presenceAck,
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

  const changeFee = (delta: number) => setFee((f) => Math.min(Math.max(f + delta, settings.errandMinFee), settings.errandMaxFee));

  return (
    <form onSubmit={submit} noValidate>
      {loaded.preview && (
        <p className="er-banner is-info" data-offline-preview role="status" style={{ marginTop: 0 }}>
          {OFFLINE_MESSAGE} 요청서 화면과 입력 확인만 해 볼 수 있어요.
        </p>
      )}
      <ol className="er-stepper" aria-label="요청 단계">
        {STEPS.map((label, i) => (
          <li key={label} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
            <b>{i + 1}</b>
            <span>{label}</span>
          </li>
        ))}
      </ol>

      {/* 선택 요약 — 앞 단계로 돌아가기 */}
      {step > 0 && group && (
        <p className="er-picked">
          <button type="button" onClick={() => go(0)}>
            {group.label}
          </button>
          {step > 1 && item && (
            <>
              {' › '}
              <button type="button" onClick={() => go(1)} disabled={group.items.length === 1}>
                {item.label}
              </button>
            </>
          )}
        </p>
      )}

      {/* ── 1. 대분류 ── */}
      {step === 0 && (
        <section className="er-card">
          <h2 className="er-card-title">어떤 종류의 심부름인가요?</h2>
          <div className="er-pick-list">
            {loaded.catalog.map((g) => (
              <button key={g.code} type="button" className="er-pick" data-group={g.code} aria-pressed={g.code === groupCode} onClick={() => pickGroup(g)}>
                <span className="er-quick-icon">
                  <ErrandIcon name={g.icon} />
                </span>
                <span className="er-pick-body">
                  <strong>{g.label}</strong>
                  <span>{g.description}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ── 2. 세부 항목 ── */}
      {step === 1 && group && (
        <section className="er-card">
          <h2 className="er-card-title">{group.label} — 무엇을 도와드릴까요?</h2>
          <div className="er-pick-list">
            {group.items.map((i) => (
              <button key={i.code} type="button" className="er-pick" data-item={i.code} aria-pressed={i.code === itemCode} onClick={() => pickItem(i)}>
                <span className="er-pick-body">
                  <strong>{i.label}</strong>
                  <span>{i.description}</span>
                  <span className="er-pick-tags">
                    {i.indoorMode === 'required' && <em className="er-status is-indoor">집 안 · 의뢰인 동석</em>}
                    {i.involvesPurchase && <em className="er-status is-far">물건값 별도 정산</em>}
                  </span>
                </span>
                <span className="er-pick-fee">{formatFee(Math.max(i.defaultFee, settings.errandMinFee))}~</span>
              </button>
            ))}
          </div>
          <button type="button" className="er-btn er-btn-ghost" onClick={() => go(0)} style={{ marginTop: 14 }}>
            ← 대분류 다시 고르기
          </button>
        </section>
      )}

      {/* ── 3. 핵심 조건 ── */}
      {step === 2 && item && (
        <section className="er-card">
          <h2 className="er-card-title">{item.isCustom ? '어떤 심부름인지 알려 주세요' : '핵심 조건을 알려 주세요'}</h2>
          <p className="er-card-desc">헬퍼가 수락 전에 보는 정보예요. 이웃에게 공개되니 주소·비밀번호·연락처는 적지 마세요.</p>

          {item.isCustom && (
            <div className="er-field">
              <label className="er-label" htmlFor="erTitle">
                심부름 제목
              </label>
              <input id="erTitle" className="er-input" maxLength={40} value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} placeholder="예) 베란다 밖 화분 분갈이 도움" />
              <p className="er-note" style={{ marginTop: 6 }}>
                아래 금지 품목에 해당하는 심부름은 등록되지 않아요.
              </p>
            </div>
          )}

          {item.conditionSchema.map((f) => (
            <ConditionInput key={f.key} field={f} value={conditions[f.key]} onChange={(v) => setConditions((c) => ({ ...c, [f.key]: v }))} />
          ))}

          {item.indoorMode === 'optional' && (
            <div className="er-field" style={{ marginTop: 16 }}>
              <span className="er-label">집 안에 들어가야 하나요?</span>
              <div className="er-chips" role="group" aria-label="집 안 작업 여부">
                <button type="button" className="er-chip" aria-pressed={indoorChoice === false} onClick={() => setIndoorChoice(false)}>
                  아니요, 문 앞·밖에서
                </button>
                <button type="button" className="er-chip" aria-pressed={indoorChoice === true} onClick={() => setIndoorChoice(true)}>
                  네, 집 안에서
                </button>
              </div>
            </div>
          )}

          {needsIndoor && (
            <div className="er-callout is-indoor" style={{ marginTop: 16 }}>
              <strong>집 안 작업 안내</strong>
              <p>{INDOOR_PRESENCE_NOTICE}</p>
              <label className="er-check">
                <input type="checkbox" id="erPresence" checked={presenceAck} onChange={(e) => setPresenceAck(e.target.checked)} />
                <span>[필수] 작업하는 동안 제가(의뢰인) 집에 함께 있겠습니다.</span>
              </label>
            </div>
          )}

          {item.involvesPurchase && (
            <div className="er-callout" style={{ marginTop: 16 }} data-notice="purchase">
              <strong>물건값은 현장에서 따로 정산해요</strong>
              <p>{PURCHASE_SETTLEMENT_NOTICE}</p>
            </div>
          )}

          {error && (
            <div className="er-banner is-error" role="alert" style={{ marginTop: 16 }}>
              {error}
            </div>
          )}
          <div className="er-btn-row" style={{ marginTop: 18 }}>
            <button type="button" className="er-btn er-btn-ghost" onClick={() => go(group && group.items.length > 1 ? 1 : 0)}>
              이전
            </button>
            <button
              type="button"
              className="er-btn er-btn-primary"
              onClick={() => {
                const msg = checkConditions();
                if (msg) return setError(msg);
                go(3);
              }}
            >
              다음
            </button>
          </div>
        </section>
      )}

      {/* ── 4. 기타 요청사항·금액·비공개 정보 ── */}
      {step === 3 && item && (
        <>
          <section className="er-card">
            <h2 className="er-card-title">{item.isCustom ? '할 일을 자세히 적어 주세요' : '기타 요청사항'}</h2>
            <textarea
              id="erDesc"
              className="er-textarea"
              maxLength={DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={item.isCustom ? '무엇을, 어디서, 어떻게 도와주면 되는지 적어 주세요.' : '(선택) 헬퍼가 알아 두면 좋은 점을 적어 주세요.'}
            />
            <p className="er-counter">
              {description.length}/{DESC_MAX} · 공개 정보예요. 동·호수·비밀번호·연락처는 아래 비공개 칸에 적어 주세요.
            </p>

            <div className="er-form-section">
              <label className="er-label" htmlFor="erLandmark">
                근처 장소 {hint('(선택 · 공개)')}
              </label>
              <input id="erLandmark" className="er-input" maxLength={40} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="예) 구월 롯데마트 근처, ○○초등학교 앞" />
              <p className="er-note" style={{ marginTop: 6 }}>
                다른 이웃에게는 동 이름과 대략적인 거리만 보여요. 단지 이름까지 적으면 집이 드러날 수 있으니 주의해 주세요.
              </p>
            </div>
          </section>

          <section className="er-card">
            <h2 className="er-card-title">심부름비</h2>
            <p className="er-card-desc">
              {formatFee(settings.errandMinFee)}부터 {formatFee(step$)} 단위로 정할 수 있어요. 일이 끝나면 헬퍼에게 만나서 직접 드려요.
              {item.involvesPurchase && ' 물건값은 포함하지 말고 현장에서 영수증을 보고 따로 정산해 주세요.'}
            </p>
            <div className="er-fee">
              <button type="button" aria-label={`${step$}원 내리기`} onClick={() => changeFee(-step$)} disabled={fee <= settings.errandMinFee}>
                −
              </button>
              <output id="erFee" aria-live="polite">
                {formatFee(fee)}
              </output>
              <button type="button" aria-label={`${step$}원 올리기`} onClick={() => changeFee(step$)} disabled={fee >= settings.errandMaxFee}>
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
                  <button key={v} type="button" className="er-chip" aria-pressed={timeType === v} onClick={() => setTimeType(v)}>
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
                동·호수 {hint('(선택)')}
              </label>
              <input id="erAddress" className="er-input" maxLength={100} value={addressDetail} onChange={(e) => setAddressDetail(e.target.value)} placeholder="예) 101동 1203호" autoComplete="off" />
            </div>
            <div className="er-field" style={{ marginTop: 12 }}>
              <label className="er-label" htmlFor="erEntrance">
                공동현관 비밀번호 {hint('(선택)')}
              </label>
              <input id="erEntrance" className="er-input" maxLength={30} value={entranceCode} onChange={(e) => setEntranceCode(e.target.value)} placeholder="예) #1234*" autoComplete="off" />
            </div>
            <div className="er-field" style={{ marginTop: 12 }}>
              <label className="er-label" htmlFor="erNote">
                헬퍼에게 남길 말 {hint('(선택)')}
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
              <input type="checkbox" id="erAck" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              <span>[필수] 위 금지 품목이 아닌 심부름이며, 안내를 확인했습니다.</span>
            </label>
          </section>

          {error && (
            <div className="er-banner is-error" role="alert">
              {error}
            </div>
          )}

          <div className="er-btn-row">
            <button type="button" className="er-btn er-btn-ghost" onClick={() => go(2)}>
              이전
            </button>
            <button type="submit" className="er-btn er-btn-primary" style={{ flex: 1 }} disabled={submitting}>
              {submitting ? '등록 중…' : `${formatFee(fee)}에 심부름 요청하기`}
            </button>
          </div>
        </>
      )}

      <div style={{ marginTop: 16 }}>
        <MediationDisclaimer />
      </div>
    </form>
  );
}

/** 조건 양식 한 칸 */
function ConditionInput({
  field,
  value,
  onChange,
}: {
  field: ConditionField;
  value: string | boolean | undefined;
  onChange: (v: string | boolean) => void;
}) {
  const id = `erCond_${field.key}`;
  const label = (
    <>
      {field.label} {!field.required && field.type !== 'boolean' && hint('(선택)')}
    </>
  );
  if (field.type === 'select') {
    return (
      <div className="er-field er-cond" data-cond={field.key}>
        <span className="er-label">{label}</span>
        <div className="er-chips" role="group" aria-label={field.label}>
          {field.options.map((o) => (
            <button key={o} type="button" className="er-chip" aria-pressed={value === o} onClick={() => onChange(o)}>
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (field.type === 'boolean') {
    return (
      <div className="er-field er-cond" data-cond={field.key}>
        <label className="er-check">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <span>{field.label}</span>
        </label>
      </div>
    );
  }
  return (
    <div className="er-field er-cond" data-cond={field.key}>
      <label className="er-label" htmlFor={id}>
        {label}
      </label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          id={id}
          className="er-input"
          inputMode={field.type === 'number' ? 'numeric' : undefined}
          maxLength={field.type === 'text' ? (field.max ?? 60) : 9}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(field.type === 'number' ? e.target.value.replace(/[^\d]/g, '') : e.target.value)}
          placeholder={field.type === 'text' ? field.placeholder : undefined}
          style={field.type === 'number' ? { maxWidth: 200 } : undefined}
        />
        {field.type === 'number' && field.unit && <span>{field.unit}</span>}
      </div>
    </div>
  );
}

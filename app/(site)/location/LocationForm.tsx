'use client';

/**
 * 내 동네 설정.
 *  (A) 현재 위치로 찾기 — 위치정보 이용 동의 → 브라우저 위치 → 서버가 좌표로 읍/면/동을 찾음 → 확인 후 저장
 *  (B) 직접 고르기 — 시/도 → 시/군/구 → 읍/면/동 단계 선택, 또는 동 이름 검색
 *  반경은 2km / 3km 중에서 고릅니다.
 *
 * 저장·검증은 서버 RPC(set_my_location)가 합니다. 이 화면은 입력을 모으고 결과를 보여 줄 뿐입니다(원칙 1·4).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { findRegionAtPoint, listRegionChildren, parentCodesOf, searchRegions, withObjectParticle, type Region } from '@/lib/api/regions';
import {
  clearMyLocation,
  getMyLocation,
  locationErrorMessage,
  RADIUS_OPTIONS_M,
  setMyLocation,
  type MyLocation,
} from '@/lib/api/location';
import { rememberPostLoginRedirect } from '@/lib/browser/storage';
import { ROUTES } from '@/lib/config';

type Banner = { kind: 'error' | 'success'; text: string } | null;
type Detected = { region: Region; lat: number; lng: number } | null;

export function LocationForm() {
  const client = getSupabase();
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState<MyLocation | null>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [busy, setBusy] = useState(false);
  const [radius, setRadius] = useState<number>(3000);

  // (A) 현재 위치
  const [consent, setConsent] = useState(false);
  const [locating, setLocating] = useState(false);
  const [detected, setDetected] = useState<Detected>(null);

  // (B) 직접 선택
  const [sidos, setSidos] = useState<Region[]>([]);
  const [sigungus, setSigungus] = useState<Region[]>([]);
  const [emds, setEmds] = useState<Region[]>([]);
  const [sido, setSido] = useState('');
  const [sigungu, setSigungu] = useState('');
  const [emd, setEmd] = useState('');
  const [query, setQuery] = useState('');
  // 검색 결과는 '어떤 검색어에 대한 것인지'와 함께 저장 — 검색어가 바뀌면 이전 결과는 자동으로 숨김
  const [found, setFound] = useState<{ q: string; list: Region[] } | null>(null);
  const searchSeq = useRef(0);

  const show = (kind: 'error' | 'success', text: string) => setBanner({ kind, text });

  const loadSigungus = useCallback(
    async (sidoCode: string) => {
      setSigungus([]);
      setEmds([]);
      if (!sidoCode) return [];
      const list = await listRegionChildren(client, sidoCode);
      setSigungus(list);
      return list;
    },
    [client],
  );
  const loadEmds = useCallback(
    async (sigunguCode: string) => {
      setEmds([]);
      if (!sigunguCode) return [];
      const list = await listRegionChildren(client, sigunguCode);
      setEmds(list);
      return list;
    },
    [client],
  );

  /** 단계 선택 상자를 특정 읍/면/동에 맞춥니다(검색 결과 선택·현재 동네 표시용) */
  const selectEmd = useCallback(
    async (emdCode: string) => {
      const { sido: s, sigungu: g } = parentCodesOf(emdCode);
      setSido(s);
      await loadSigungus(s);
      setSigungu(g);
      await loadEmds(g);
      setEmd(emdCode);
    },
    [loadEmds, loadSigungus],
  );

  // 로그인 확인 + 현재 값 불러오기
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await client.auth.getSession();
      if (!data.session?.user) {
        rememberPostLoginRedirect('location');
        window.location.href = ROUTES.login + '?redirect=' + encodeURIComponent('location');
        return;
      }
      try {
        const [loc, sidoList] = await Promise.all([getMyLocation(client), listRegionChildren(client)]);
        if (cancelled) return;
        setSidos(sidoList);
        setCurrent(loc);
        if (loc) {
          setRadius(loc.searchRadiusM);
          if (loc.locationConsentAt) setConsent(true);
          if (loc.regionCode) await selectEmd(loc.regionCode);
        }
      } catch (e) {
        console.error('[location] 불러오기 실패:', e);
        if (!cancelled) show('error', '동네 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, selectEmd]);

  // 동 이름 검색(입력 후 잠시 멈추면)
  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      try {
        const list = await searchRegions(client, q, 15);
        if (seq === searchSeq.current) setFound({ q, list });
      } catch (e) {
        console.warn('[location] 동 검색 실패:', e);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [client, query]);

  const save = async (input: Parameters<typeof setMyLocation>[1], successText: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const loc = await setMyLocation(client, input);
      setCurrent(loc);
      setDetected(null);
      if (loc?.regionCode) await selectEmd(loc.regionCode);
      show('success', successText);
    } catch (e) {
      console.error('[location] 저장 실패:', e);
      show('error', locationErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const locate = () => {
    setBanner(null);
    if (!consent) return show('error', '현재 위치를 쓰려면 위치정보 이용에 먼저 동의해 주세요.');
    if (!('geolocation' in navigator)) return show('error', '이 브라우저에서는 현재 위치를 쓸 수 없어요. 목록에서 직접 골라 주세요.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude: lat, longitude: lng } = pos.coords;
          const region = await findRegionAtPoint(client, lat, lng);
          if (!region) show('error', '현재 위치에서 동네를 찾지 못했어요. 목록에서 직접 골라 주세요.');
          else setDetected({ region, lat, lng });
        } catch (e) {
          console.warn('[location] 좌표 → 동네 실패:', e);
          show('error', locationErrorMessage(e));
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        show(
          'error',
          err.code === err.PERMISSION_DENIED
            ? '위치 권한이 꺼져 있어요. 브라우저 설정에서 위치 권한을 허용하거나, 목록에서 직접 골라 주세요.'
            : '현재 위치를 가져오지 못했어요. 잠시 후 다시 시도하거나 목록에서 직접 골라 주세요.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const withdrawConsent = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const loc = await clearMyLocation(client);
      setCurrent(loc);
      setConsent(false);
      show('success', '위치정보 이용 동의를 철회했어요. 저장된 현재 위치가 지워졌고, 이제 동네 중심을 기준으로 보여 드려요.');
    } catch (e) {
      console.error('[location] 동의 철회 실패:', e);
      show('error', '동의 철회에 실패했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <p className="er-note">불러오는 중…</p>;

  const results = found && query.trim() && found.q === query.trim() ? found.list : null;

  const changedRegion = !!emd && emd !== current?.regionCode;
  const changedRadius = !!current?.regionCode && radius !== current.searchRadiusM;

  return (
    <>
      {banner && (
        <p className={'er-banner ' + (banner.kind === 'error' ? 'is-error' : 'is-success')} role={banner.kind === 'error' ? 'alert' : 'status'}>
          {banner.text}
        </p>
      )}

      <section className="er-card">
        <h2 className="er-card-title">지금 내 동네</h2>
        {current?.regionCode ? (
          <p className="er-card-desc" style={{ marginBottom: 0 }}>
            <span className="er-region-pill">{current.regionName}</span> {current.regionFullName}
            <br />
            {current.hasPoint ? '현재 위치' : '동네 중심'} 기준 반경 {Math.round(current.searchRadiusM / 1000)}km
          </p>
        ) : (
          <p className="er-card-desc" style={{ marginBottom: 0 }}>
            아직 동네를 설정하지 않았어요. 아래에서 현재 위치로 찾거나 직접 골라 주세요.
          </p>
        )}
      </section>

      <section className="er-card">
        <h2 className="er-card-title">심부름을 볼 반경</h2>
        <p className="er-card-desc">가까울수록 빨리 매칭돼요. 주변 심부름이 적다면 3km로 넓혀 보세요.</p>
        <div className="er-chips" role="group" aria-label="반경 선택">
          {RADIUS_OPTIONS_M.map((m) => (
            <button key={m} type="button" className="er-chip" aria-pressed={radius === m} onClick={() => setRadius(m)}>
              {m / 1000}km
            </button>
          ))}
        </div>
        {changedRadius && !changedRegion && (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="er-btn er-btn-primary"
              disabled={busy}
              onClick={() => save({ regionCode: current!.regionCode, radiusM: radius }, `반경을 ${radius / 1000}km로 바꿨어요.`)}
            >
              반경 저장
            </button>
          </div>
        )}
      </section>

      <section className="er-card">
        <h2 className="er-card-title">현재 위치로 찾기</h2>
        <p className="er-card-desc">현재 위치를 기준점으로 저장하면 동네 중심보다 더 정확하게 가까운 심부름을 보여 드려요.</p>
        <label className="er-check" style={{ marginBottom: 14 }}>
          <input type="checkbox" checked={consent} disabled={!!current?.locationConsentAt} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            [필수] 위치정보 이용에 동의합니다. 현재 위치는 주변 심부름을 찾는 데에만 쓰이며, 다른 회원에게 공개되지 않아요. 언제든 동의를
            철회할 수 있어요.{' '}
            <a href={ROUTES.privacy} target="_blank" rel="noopener" style={{ color: 'var(--er-brand-strong)' }}>
              자세히
            </a>
          </span>
        </label>
        {detected ? (
          <div>
            <p className="er-card-desc">
              현재 위치는 <strong>{detected.region.fullName}</strong> 이에요. 이 동네로 설정할까요?
            </p>
            <div className="er-btn-row">
              <button
                type="button"
                className="er-btn er-btn-primary"
                disabled={busy}
                onClick={() =>
                  save(
                    { lat: detected.lat, lng: detected.lng, radiusM: radius, locationConsent: true },
                    `${withObjectParticle(detected.region.name)} 내 동네로 설정했어요.`,
                  )
                }
              >
                네, 이 동네로 설정
              </button>
              <button type="button" className="er-btn er-btn-ghost" disabled={busy} onClick={() => setDetected(null)}>
                아니요
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="er-btn er-btn-ghost" disabled={locating || busy} onClick={locate}>
            {locating ? '위치 확인 중…' : '현재 위치로 찾기'}
          </button>
        )}
        {current?.locationConsentAt && (
          <p className="er-note" style={{ marginTop: 14 }}>
            위치정보 이용에 동의했어요.{' '}
            <button
              type="button"
              disabled={busy}
              onClick={withdrawConsent}
              style={{ border: 0, background: 'none', padding: 0, color: 'var(--er-danger)', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
            >
              동의 철회하기
            </button>
          </p>
        )}
      </section>

      <section className="er-card">
        <h2 className="er-card-title">직접 고르기</h2>
        <div className="er-field">
          <label className="er-label" htmlFor="erRegionSearch">
            동 이름으로 찾기
          </label>
          <input
            id="erRegionSearch"
            className="er-input"
            type="search"
            placeholder="예: 구월동, 송도, 남동 논현"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {results &&
            (results.length ? (
              <ul className="er-list">
                {results.map((r) => (
                  <li key={r.code}>
                    <button
                      type="button"
                      onClick={async () => {
                        setQuery('');
                        await selectEmd(r.code);
                      }}
                    >
                      {r.fullName}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="er-note">검색 결과가 없어요. 아래에서 단계별로 골라 주세요.</p>
            ))}
        </div>

        <div className="er-grid-3">
          <div className="er-field">
            <label className="er-label" htmlFor="erSido">
              시/도
            </label>
            <select
              id="erSido"
              className="er-select"
              value={sido}
              onChange={async (e) => {
                setSido(e.target.value);
                setSigungu('');
                setEmd('');
                await loadSigungus(e.target.value);
              }}
            >
              <option value="">선택</option>
              {sidos.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="er-field">
            <label className="er-label" htmlFor="erSigungu">
              시/군/구
            </label>
            <select
              id="erSigungu"
              className="er-select"
              value={sigungu}
              disabled={!sido}
              onChange={async (e) => {
                setSigungu(e.target.value);
                setEmd('');
                await loadEmds(e.target.value);
              }}
            >
              <option value="">선택</option>
              {sigungus.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="er-field">
            <label className="er-label" htmlFor="erEmd">
              읍/면/동
            </label>
            <select id="erEmd" className="er-select" value={emd} disabled={!sigungu} onChange={(e) => setEmd(e.target.value)}>
              <option value="">선택</option>
              {emds.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {changedRegion && current?.hasPoint && (
          <p className="er-note" style={{ marginBottom: 12 }}>
            다른 동으로 바꾸면 저장된 현재 위치는 지워지고 새 동네의 중심을 기준으로 보여 드려요.
          </p>
        )}
        <button
          type="button"
          className="er-btn er-btn-primary er-btn-block"
          disabled={!changedRegion || busy}
          onClick={() => {
            const name = emds.find((r) => r.code === emd)?.name ?? '선택한 동네';
            save({ regionCode: emd, radiusM: radius }, `${withObjectParticle(name)} 내 동네로 설정했어요.`);
          }}
        >
          {busy ? '저장 중…' : '이 동네로 설정'}
        </button>
      </section>
    </>
  );
}

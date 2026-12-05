'use client';

/**
 * 운영 설정 화면 — platform_settings 의 값을 보고 바꿉니다.
 *  - 값 검증(범위·타입·안전결제 교차 조건)은 서버 트리거가 하고, 바꿀 때마다 admin_logs 에 이전/새 값이 남습니다.
 *  - 안전결제 스위치는 정산 연동(payout_provider)이 지정돼 있어야 켤 수 있습니다(PG 에스크로/지급대행 계약 후).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase/client';
import { lookupAdmin } from '@/lib/api/auth';
import { listPlatformSettings, settingErrorMessage, updatePlatformSetting, type PlatformSetting } from '@/lib/api/settings';
import { rememberPostLoginRedirect } from '@/lib/browser/storage';
import { ROUTES } from '@/lib/config';
import type { Json } from '@/lib/types/database';

/** 화면에 보여줄 순서와 묶음 */
const GROUPS: { title: string; desc: string; keys: string[] }[] = [
  {
    title: '안전결제 · 수수료',
    desc: '안전결제 거래에만 적용됩니다. 결제 시점의 값이 그 거래에 고정되므로, 바꿔도 이미 결제된 거래에는 영향이 없습니다.',
    keys: ['safe_payment_enabled', 'payout_provider', 'platform_fee_rate', 'min_fee_amount'],
  },
  {
    title: '심부름 기본 규칙',
    desc: '심부름 등록·완료 확정에 쓰이는 기준값입니다.',
    keys: ['errand_min_fee', 'errand_max_fee', 'errand_fee_step', 'errand_open_hours', 'auto_confirm_hours'],
  },
  {
    title: '도배 방지 · 개인정보 보관',
    desc: '한 회원이 올릴 수 있는 심부름 수와, 거래가 끝난 뒤 동·호수·공동현관 비밀번호를 지우기까지의 기간입니다.',
    keys: ['errand_max_open_per_user', 'errand_max_daily_per_user', 'errand_private_retention_days'],
  },
];

const PROVIDER_LABEL: Record<string, string> = { none: '연동 없음 (PG 계약 전)', portone: '포트원' };

function formatValue(s: PlatformSetting): string {
  if (s.valueType === 'boolean') return s.value === true ? '켜짐' : '꺼짐';
  if (s.key === 'payout_provider') return PROVIDER_LABEL[String(s.value)] ?? String(s.value);
  if (typeof s.value === 'number') return s.value.toLocaleString('ko-KR');
  return String(s.value);
}

function parseDraft(s: PlatformSetting, draft: string): { value: Json } | { error: string } {
  if (s.valueType === 'boolean') return { value: draft === 'true' };
  if (s.valueType === 'text') return { value: draft };
  const n = Number(draft.replace(/,/g, '').trim());
  if (!draft.trim() || !Number.isFinite(n)) return { error: '숫자를 입력해 주세요.' };
  if (s.valueType === 'integer' && !Number.isInteger(n)) return { error: '정수로 입력해 주세요.' };
  return { value: n };
}

type Access = 'checking' | 'denied' | 'ok';

export function AdminConsole() {
  const client = useMemo(() => getSupabase(), []);
  const [access, setAccess] = useState<Access>('checking');
  const [email, setEmail] = useState('');
  const [settings, setSettings] = useState<PlatformSetting[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setSettings(await listPlatformSettings(client));
      setLoadError(null);
    } catch (e) {
      console.error('[admin] 설정 불러오기 실패:', e);
      setLoadError('설정을 불러오지 못했습니다. 새로고침해 주세요.');
    }
  }, [client]);

  useEffect(() => {
    (async () => {
      const { data } = await client.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        rememberPostLoginRedirect('admin');
        window.location.href = ROUTES.login + '?redirect=admin';
        return;
      }
      setEmail(user.email ?? '');
      const state = await lookupAdmin(client, user.id);
      if (state !== 'yes') {
        setAccess('denied');
        return;
      }
      setAccess('ok');
      await reload();
    })();
  }, [client, reload]);

  const byKey = useMemo(() => new Map(settings.map((s) => [s.key, s])), [settings]);

  return (
    <>
      <header className="admin-header">
        <div className="admin-header-inner">
          <h1 className="admin-title">운영 설정</h1>
          <div className="admin-account" hidden={access !== 'ok'}>
            <span className="admin-account-name">{email}</span>{' '}
            <a className="admin-refresh-btn" href={ROUTES.adminLogs}>
              관리자 로그
            </a>{' '}
            <a className="admin-refresh-btn" href={ROUTES.superAdmin}>
              관리자 권한
            </a>{' '}
            <a className="admin-refresh-btn" href={ROUTES.home}>
              ← 사이트로
            </a>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {access === 'checking' && <p className="admin-loading">권한 확인 중…</p>}
        {access === 'denied' && (
          <section className="admin-card">
            <p className="admin-error">관리자만 볼 수 있는 화면입니다.</p>
            <a className="admin-btn" href={ROUTES.home}>
              홈으로
            </a>
          </section>
        )}
        {access === 'ok' && (
          <>
            {loadError && <p className="admin-error">{loadError}</p>}
            {GROUPS.map((g) => (
              <section key={g.title} className="admin-card">
                <div className="admin-card-head">
                  <h2>{g.title}</h2>
                </div>
                <p className="admin-card-desc">{g.desc}</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {g.keys.map((k) => {
                    const s = byKey.get(k);
                    return s ? <SettingRow key={k} setting={s} onSaved={reload} /> : null;
                  })}
                </div>
              </section>
            ))}
          </>
        )}
      </main>
    </>
  );
}

function SettingRow({ setting, onSaved }: { setting: PlatformSetting; onSaved: () => Promise<void> }) {
  const client = useMemo(() => getSupabase(), []);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const start = () => {
    setDraft(typeof setting.value === 'string' ? setting.value : JSON.stringify(setting.value));
    setError(null);
    setEditing(true);
  };

  const submit = async () => {
    const parsed = parseDraft(setting, draft);
    if ('error' in parsed) return setError(parsed.error);
    if (setting.key === 'safe_payment_enabled' && parsed.value === true) {
      const ok = window.confirm(
        '안전결제를 켜면 의뢰인이 앱 내 결제를 고를 수 있게 됩니다.\nPG 에스크로/지급대행 계약과 정산 연동 테스트가 끝났나요?',
      );
      if (!ok) return;
    }
    setSaving(true);
    setError(null);
    try {
      await updatePlatformSetting(client, setting.key, parsed.value);
      setEditing(false);
      await onSaved();
    } catch (e) {
      console.error('[admin] 설정 변경 실패:', e);
      setError(settingErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="adm-setting-row" data-key={setting.key} style={{ borderTop: '1px solid #EEF0F2', paddingTop: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 15 }}>{setting.label}</strong>{' '}
          <code style={{ fontSize: 12, color: '#8B9098' }}>{setting.key}</code>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#555B63', wordBreak: 'keep-all' }}>{setting.description}</p>
        </div>
        {!editing && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>{formatValue(setting)}</span>
            <button type="button" className="admin-btn" onClick={start}>
              변경
            </button>
          </div>
        )}
      </div>
      {editing && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
          {setting.valueType === 'boolean' ? (
            <select className="admin-search-input" value={draft} onChange={(e) => setDraft(e.target.value)} style={{ maxWidth: 200 }}>
              <option value="false">꺼짐</option>
              <option value="true">켜짐</option>
            </select>
          ) : setting.key === 'payout_provider' ? (
            <select className="admin-search-input" value={draft} onChange={(e) => setDraft(e.target.value)} style={{ maxWidth: 260 }}>
              {Object.entries(PROVIDER_LABEL).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="admin-search-input"
              inputMode="decimal"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              style={{ maxWidth: 200 }}
              aria-label={setting.label}
            />
          )}
          <button type="button" className="admin-btn is-primary" disabled={saving} onClick={submit}>
            {saving ? '저장 중…' : '저장'}
          </button>
          <button type="button" className="admin-btn" disabled={saving} onClick={() => setEditing(false)}>
            취소
          </button>
          <span style={{ fontSize: 12.5, color: '#8B9098' }}>최근 변경 {new Date(setting.updatedAt).toLocaleString('ko-KR')}</span>
        </div>
      )}
      {error && (
        <p className="admin-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </div>
  );
}

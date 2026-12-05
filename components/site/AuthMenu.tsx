'use client';

/**
 * 헤더 우측 로그인 영역 (예전 js/auth-header.js 의 화면 그리기 부분).
 *  - 로그아웃 상태: '로그인 | 회원가입'
 *  - 로그인 상태(데스크톱): 프로필 사진 버튼 + 카드형 드롭다운
 *  - 로그인 상태(모바일 드로어): 같은 내용을 펼친 목록으로
 */
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from './AuthProvider';
import { ChatIcon, DEFAULT_AVATAR, LogoutIcon, QuestionIcon, ShieldIcon, UserIcon } from './icons';
import { displayIdentity } from '@/lib/api/auth';
import { ROUTES, SITE } from '@/lib/config';

function Avatar({ src, style }: { src: string; style?: React.CSSProperties }) {
  return (
     
    <img
      src={src || DEFAULT_AVATAR}
      alt="프로필 이미지"
      referrerPolicy="no-referrer"
      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...style }}
      onError={(e) => {
        const img = e.currentTarget;
        if (img.src !== DEFAULT_AVATAR) img.src = DEFAULT_AVATAR;
      }}
    />
  );
}

function LoggedOutLinks({ variant }: { variant: 'desktop' | 'drawer' }) {
  const color = '#6B7280';
  return (
    <>
      <a href={ROUTES.login} style={{ textDecoration: 'none', fontWeight: 500, color, transition: 'color 0.2s' }}>
        로그인
      </a>
      <span style={{ color: '#d1d5db', fontSize: variant === 'desktop' ? 13.5 : undefined, fontWeight: 400 }}>|</span>
      <a href={ROUTES.signup} style={{ textDecoration: 'none', fontWeight: 500, color, transition: 'color 0.2s' }}>
        회원가입
      </a>
    </>
  );
}

function useMenuModel() {
  const { user, isAdmin, logout } = useAuth();
  const pathname = usePathname();
  const roleLabel = isAdmin ? '관리자' : '동네 이웃';
  // 개인 화면에서 로그아웃하면 메인으로
  const onLogout = () => logout(pathname === ROUTES.profileEdit || pathname === ROUTES.location ? { redirectTo: ROUTES.home } : undefined);
  const identity = user ? displayIdentity(user) : { avatarUrl: '', name: '' };
  return { user, isAdmin, roleLabel, onLogout, identity };
}

/** 데스크톱 헤더: 아바타 버튼 + 드롭다운 */
export function DesktopAuthMenu() {
  const { ready } = useAuth();
  const m = useMenuModel();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div
      className={'auth-buttons' + (ready ? '' : ' wb-auth-pending')}
      style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, fontWeight: 500, color: '#6B7280', whiteSpace: 'nowrap' }}
    >
      {!m.user ? (
        <LoggedOutLinks variant="desktop" />
      ) : (
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="내 메뉴 열기"
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
            style={{ width: 44, height: 44, padding: 0, borderRadius: '50%', border: '1px solid #e5e7eb', background: '#f3f4f6', overflow: 'hidden', cursor: 'pointer', display: 'block' }}
          >
            <Avatar src={m.identity.avatarUrl} />
          </button>

          {open && (
            <div className="wb-dd-panel" role="menu" onClick={(e) => e.stopPropagation()}>
              <section className="wb-dd-card">
                <div className="wb-dd-profile-top">
                  <div className="wb-dd-avatar">
                    <Avatar src={m.identity.avatarUrl} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p className="wb-dd-name">{m.identity.name}님</p>
                    <p className="wb-dd-role">{m.roleLabel}</p>
                  </div>
                </div>
              </section>

              <section className="wb-dd-card">
                <a href={ROUTES.profileEdit} className="wb-dd-item" role="menuitem">
                  <span aria-hidden="true"><UserIcon /></span>
                  <span>내 정보</span>
                </a>
                <a href={ROUTES.myErrands} className="wb-dd-subitem" role="menuitem">내 요청</a>
                <a href={ROUTES.location} className="wb-dd-subitem" role="menuitem">내 동네 설정</a>
                <a href={ROUTES.profileEdit} className="wb-dd-subitem" role="menuitem">내 정보 수정</a>
                {m.isAdmin && (
                  <a href={ROUTES.admin} className="wb-dd-item" role="menuitem">
                    <span aria-hidden="true"><ShieldIcon /></span>
                    <span>운영 설정</span>
                  </a>
                )}
                <p className="wb-dd-section-label">고객 지원</p>
                <a href={SITE.kakaoChannelUrl} target="_blank" rel="noopener noreferrer" className="wb-dd-item is-slim" role="menuitem">
                  <span aria-hidden="true"><ChatIcon /></span>
                  <span>1:1 문의하기</span>
                </a>
                <a href={ROUTES.notice} className="wb-dd-item is-slim" role="menuitem">
                  <span aria-hidden="true"><QuestionIcon /></span>
                  <span>공지사항</span>
                </a>
              </section>

              <section className="wb-dd-card">
                <button
                  type="button"
                  className="wb-dd-item is-danger"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    m.onLogout();
                  }}
                >
                  <span aria-hidden="true"><LogoutIcon /></span>
                  <span>로그아웃</span>
                </button>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** 모바일 드로어: 펼친 목록 */
export function DrawerAuthMenu() {
  const { ready } = useAuth();
  const m = useMenuModel();
  const rowLink: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, padding: '9px 2px', fontSize: 13, color: '#6B7280', fontWeight: 600 };

  return (
    <div
      className={'auth-buttons wb-drawer-auth-buttons' + (ready ? '' : ' wb-auth-pending')}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, fontSize: 14.5, fontWeight: 500, color: '#6B7280' }}
    >
      {!m.user ? (
        <LoggedOutLinks variant="drawer" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 2px 8px', textAlign: 'left' }}>
            <div style={{ flex: 'none', width: 30, height: 30, borderRadius: '50%', overflow: 'hidden', border: '1px solid #F1F1F1', background: '#F3F4F6' }}>
              <Avatar src={m.identity.avatarUrl} />
            </div>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#374151', wordBreak: 'keep-all' }}>{m.identity.name}님</p>
              <p className="wb-dd-role" style={{ margin: '2px 0 0', fontSize: 11.5, color: '#9CA3AF' }}>{m.roleLabel}</p>
            </div>
          </div>
          <a href={ROUTES.profileEdit} className="wb-dd-item wb-drawer-link" style={rowLink}>
            <span aria-hidden="true"><UserIcon /></span>
            <span>내 정보</span>
          </a>
          <a href={ROUTES.myErrands} className="wb-dd-subitem wb-drawer-link" style={{ padding: '7px 2px 7px 20px' }}>내 요청</a>
          <a href={ROUTES.location} className="wb-dd-subitem wb-drawer-link" style={{ padding: '7px 2px 7px 20px' }}>내 동네 설정</a>
          <a href={ROUTES.profileEdit} className="wb-dd-subitem wb-drawer-link" style={{ padding: '7px 2px 7px 20px' }}>내 정보 수정</a>
          {m.isAdmin && (
            <a href={ROUTES.admin} className="wb-dd-item wb-drawer-link" style={rowLink}>
              <span aria-hidden="true"><ShieldIcon /></span>
              <span>운영 설정</span>
            </a>
          )}
          <p className="wb-dd-section-label">고객 지원</p>
          <a href={SITE.kakaoChannelUrl} target="_blank" rel="noopener noreferrer" className="wb-dd-item is-slim wb-drawer-link" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 2px' }}>
            <span aria-hidden="true"><ChatIcon /></span>
            <span>1:1 문의하기</span>
          </a>
          <a href={ROUTES.notice} className="wb-dd-item is-slim wb-drawer-link" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 2px' }}>
            <span aria-hidden="true"><QuestionIcon /></span>
            <span>공지사항</span>
          </a>
          <button type="button" className="wb-dd-item is-danger wb-drawer-link" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 2px', fontSize: 13 }} onClick={m.onLogout}>
            <span aria-hidden="true"><LogoutIcon /></span>
            <span>로그아웃</span>
          </button>
        </div>
      )}
    </div>
  );
}

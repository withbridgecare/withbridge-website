/**
 * 사이트 공통 바닥글 — 연한 회색의 간단한 국내 서비스형(2026-12 개편, 예전 다크 푸터 대체). 회사 정보가 바뀌면 이 파일만 고치면 됩니다.
 * (원칙 3에 따라 나중에 DB 로 옮겨 관리자 화면에서 고치게 할 대상)
 * 하단에 통신판매중개자 면책 고지와 지역 데이터 출처를 표시합니다.
 */
import { ROUTES, SITE } from '@/lib/config';
import { REGION_DATA_ATTRIBUTION } from '@/lib/legal';
import { MediationDisclaimer } from './MediationDisclaimer';

const COMPANY: [string, React.ReactNode][] = [
  ['상호명', '위드브릿지'],
  ['대표자', '강승수'],
  ['사업자등록번호', '530-20-02322'],
  // ⚠ C2C 중개 서비스는 통신판매중개업 신고 대상입니다 — 신고 후 번호로 바꾸세요.
  ['통신판매업 신고번호', '신고 예정'],
];

const CONTACT: [string, React.ReactNode][] = [
  ['주소', '인천광역시 남동구 인하로507번길 108, 1층 102호(구월동)'],
  [
    '전화번호',
    <a key="tel" href={'tel:' + SITE.phone.replace(/-/g, '')} style={{ color: '#4B5563', textDecoration: 'none' }}>
      {SITE.phone}
    </a>,
  ],
  [
    '이메일',
    <a key="mail" href={'mailto:' + SITE.email} style={{ color: '#4B5563', textDecoration: 'none' }}>
      {SITE.email}
    </a>,
  ],
  [
    '운영시간',
    <>
      평일 08:00 ~ 18:00 (주말·공휴일 휴무)
    </>,
  ],
];

const LINK_STYLE: React.CSSProperties = { color: '#4B5563', textDecoration: 'none' };

/** 한 줄에 '라벨 값' 을 이어 쓰는 국내 서비스형 사업자 정보 */
function InfoLine({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <p style={{ margin: 0, display: 'flex', flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
      {rows.map(([label, value]) => (
        <span key={label} style={{ whiteSpace: 'nowrap', maxWidth: '100%', overflowWrap: 'anywhere' }}>
          <span style={{ color: '#9CA3AF' }}>{label}</span> {value}
        </span>
      ))}
    </p>
  );
}

export function SiteFooter() {
  return (
    <div className="site-footer">
      <footer
        style={{
          backgroundColor: '#F7F7F8',
          borderTop: '1px solid #EBECEF',
          color: '#6B7280',
          padding: '28px 24px 36px',
          fontFamily: "'Pretendard Variable', Pretendard, 'Noto Sans KR', sans-serif",
          fontSize: 12.5,
          lineHeight: 1.7,
          wordBreak: 'keep-all',
        }}
      >
        <div style={{ maxWidth: 1104, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <nav aria-label="약관 및 안내" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 14px', fontSize: 13 }}>
            <a href={ROUTES.terms} target="_blank" rel="noopener" style={LINK_STYLE}>
              이용약관
            </a>
            <a href={ROUTES.privacy} target="_blank" rel="noopener" style={{ ...LINK_STYLE, color: '#1A1D21', fontWeight: 700 }}>
              개인정보처리방침
            </a>
            <a href={ROUTES.notice} style={LINK_STYLE}>
              공지사항
            </a>
            <a href={SITE.kakaoChannelUrl} target="_blank" rel="noopener noreferrer" style={LINK_STYLE}>
              문의하기
            </a>
          </nav>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong style={{ color: '#374151', fontSize: 13, fontWeight: 700 }}>{SITE.name}</strong>
            <InfoLine rows={COMPANY} />
            <InfoLine rows={CONTACT} />
          </div>

          <MediationDisclaimer variant="plain" />
          <p style={{ margin: 0, fontSize: 11.5, color: '#9CA3AF' }}>{REGION_DATA_ATTRIBUTION}</p>
          <p style={{ margin: 0, fontSize: 11.5, color: '#9CA3AF' }}>© 2026 WithBridge</p>
        </div>
      </footer>
    </div>
  );
}

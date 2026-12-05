/**
 * 사이트 전역 설정값 — 여러 화면이 함께 쓰는 주소·연락처를 한 곳에 모읍니다.
 * (NEXTJS_MIGRATION_PLAN.md 원칙 7: 앱으로 확장할 때 바뀔 수 있는 값은 여기서만 관리)
 *
 * 이 파일에는 next/* 나 브라우저 전용 코드(window, localStorage)를 넣지 않습니다.
 */

export const SITE = {
  name: '위드브릿지',
  nameEn: 'WithBridge',
  kakaoChannelUrl: 'http://pf.kakao.com/_PKxemX',
  phone: '010-5530-5760',
  phoneHours: '평일 08:00 ~ 18:00 (주말/공휴일 휴무)',
  email: 'withbridge.care@outlook.kr',
  /**
   * 카카오 지도 JavaScript 키 (브라우저에 공개되는 키 — 카카오 디벨로퍼스 > 플랫폼 > Web 에 등록한 도메인에서만 동작).
   * 개발/운영 앱을 나눌 수 있도록 환경 변수 KAKAO_MAP_APP_KEY 로 받습니다(next.config.ts 가 NEXT_PUBLIC_ 으로 넘김). 비어 있으면 지도 기능을 끕니다.
   * 카카오 REST API 키는 서버 키이므로 여기(브라우저 코드)에 두지 않습니다 — 필요하면 Edge Function Secret 으로.
   */
  kakaoMapAppKey: process.env.NEXT_PUBLIC_KAKAO_MAP_APP_KEY || '',
  /** 신청 오류 시 안내하는 예비 신청서(구글폼) */
  fallbackFormUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSfgRiyXruggtZuztlkBsgHGt9akDqo5zZpr0gnf-bUsLGsIGw/viewform',
} as const;

/**
 * 운영 사이트 주소 (검색엔진 사이트맵·공유 미리보기 기준). Vercel 환경 변수 SITE_URL(또는 NEXT_PUBLIC_SITE_URL)이 우선이고,
 * 없으면 아래 기본값을 씁니다. ⚠ 실제 운영 도메인과 같은지 확인하세요 (VERIFICATION_CHECKLIST.md).
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.withbridge.kr').replace(/\/$/, '');

/**
 * 매니저 [텔레그램 알림 연결] 버튼이 여는 봇(@아이디, '@' 없이). 환경마다 봇이 다르므로 환경 변수
 * TELEGRAM_BOT_USERNAME(또는 NEXT_PUBLIC_TELEGRAM_BOT_USERNAME)으로 바꿉니다 — 그 환경 Supabase 의
 * Edge Function Secret TELEGRAM_BOT_TOKEN 과 같은 봇이어야 연결(/start 토큰)이 그 환경 DB 에 저장됩니다.
 */
export const TELEGRAM_BOT_USERNAME = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'withbridge_alert_bot').replace(/^@/, '');

/** 이용약관 버전 — app/(site)/terms 의 '약관 버전'과 같게 유지 (약관을 개정하면 함께 갱신) */
export const TERMS_VERSION = '2026-10-26';

/** 화면 주소. 없어진 돌봄 서비스 주소는 next.config.ts 의 redirects 가 새 주소로 보냅니다(원칙 6). */
export const ROUTES = {
  home: '/',
  location: '/location',
  errands: '/errands',
  errandNew: '/errands/new',
  myErrands: '/errands/mine',
  notice: '/notice',
  login: '/login',
  signup: '/signup',
  profileEdit: '/profile-edit',
  admin: '/admin',
  superAdmin: '/super-admin',
  adminLogs: '/admin-logs',
  terms: '/terms',
  privacy: '/privacy',
} as const;

/** 심부름 상세 주소 */
export const errandDetailPath = (id: string) => `/errands/${encodeURIComponent(id)}`;
/** 동네 소개(빈 동네 공유) 주소 — 읍/면/동 코드 10자리 */
export const neighborhoodPath = (regionCode: string) => `/n/${encodeURIComponent(regionCode)}`;

/**
 * 로그인·결제 후 돌아올 주소. 웹은 현재 도메인 기준이고,
 * 앱(WebView/Expo)으로 확장하면 이 함수만 바꾸면 됩니다.
 */
export function authRedirectUrl(origin: string, path: string = '/'): string {
  return origin + path;
}

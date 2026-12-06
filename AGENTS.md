# 위드브릿지 웹사이트 — 작업 규칙 (AI·개발자 공용)

이 저장소에서 작업하기 전에 **[NEXTJS_MIGRATION_PLAN.md](NEXTJS_MIGRATION_PLAN.md) 1장 '반드시 지켜야 할 원칙'** 을 따르세요. 요약:

1. 결제·환불·권한·금액 계산·알림 같은 핵심 로직은 **Supabase(Edge Functions, RLS, RPC)** 에 둔다. Next.js Server Actions / API Routes 에 두지 않는다.
2. 화면 코드에서 `supabase.from(...)` 을 직접 부르지 말고 **`lib/api/`** 의 함수를 쓴다. `lib/api/` 에는 `next/*`·브라우저 전용 코드를 넣지 않는다.
3. 운영자가 자주 바꾸는 내용(가격·공지·문구)은 코드가 아니라 DB 에 둔다.
4. 화면에서 숨기는 것은 보안이 아니다 — 차단은 RLS·RPC 권한 검사로.
5. TypeScript. 비밀 키를 `NEXT_PUBLIC_` 환경 변수에 넣지 않는다.
6. 기존 URL 을 바꾸지 않는다(바꾸면 리다이렉트 추가).
7. 결제 redirect 주소 등 앱 확장 때 바뀔 값은 `lib/config.ts` 한 곳에서.

## 구조
- `app/(site)/` 일반 페이지(공통 머리글·바닥글: `components/site/`), `app/(admin)/` 어드민(별도 틀)
- `lib/api/` DB·서버 함수 호출, `lib/browser/` 웹 전용(저장소·스크립트 로더·개인정보 보호), `lib/payments/portone.ts` 결제창
- `*Script.ts`, `applyForm.ts`, `app/(admin)/**/*.ts` 는 예전 HTML 스크립트를 로직 그대로 옮긴 파일(`// @ts-nocheck`).
  고칠 때는 동작이 바뀌지 않게 주의하고, 가능하면 상태 기반 React 컴포넌트로 조금씩 옮기세요.
- 페이지 이동은 일부러 전체 새로 고침(`<a>`)을 씁니다 — 옮긴 스크립트가 페이지가 열릴 때 한 번만 동작을 붙이기 때문.
- 새 화면 UI 는 **shadcn/ui** (`components/ui/`, 프리셋 bIkeymG = base-vega·neutral·lucide, 포인트 색만 세이지). Tailwind 3 + preflight 꺼짐이라
  테마 변수·최소 초기화는 `.wb-ui` 로 감싼 영역에서만 적용됩니다(`app/styles/ui-theme.css`). 새 페이지에서 쓰려면 최상위에 `className="wb-ui"` 를 주고 그 CSS 를 import 하세요.
  `npx shadcn apply` 로 테마를 다시 덮으면 :root 변수·Tailwind 4 CSS 가 들어올 수 있으니 diff 를 꼭 확인하세요.
- 메인(/)은 간단 헤더(`components/site/HomeHeader.tsx`: 로고·지역 선택·로그인/내 요청)를 쓰고, 다른 페이지는 `SiteHeader` 그대로입니다. 상단 띠배너는 없앴고(모바일 body padding-top 61px), 푸터는 밝은 회색 간단형입니다.

## 동네 심부름 개편 (브랜치 `feat/errand-pivot`)
- 서비스가 시니어 돌봄 → **동네 심부름 C2C 중개**로 바뀌는 중입니다. 옛 돌봄 화면·`sql/`·`lib/catalog.json` 은 지웠고, 옛 주소는 `next.config.ts` 가 리다이렉트합니다.
- DB 는 **`supabase/migrations/` 만** 정답입니다(수동 SQL 파일 금지). 로컬 실행·테스트: [supabase/README.md](supabase/README.md), 테스트 주소(Vercel Preview + 개발 DB): [docs/PREVIEW_ENV.md](docs/PREVIEW_ENV.md).
- 운영자가 바꾸는 값(수수료율·최소 수수료·최소 심부름비·자동확정 시간·안전결제 스위치)은 `platform_settings` 테이블 + `/admin` 화면.
- 안전결제는 기본 **꺼짐**. 돈은 PG 에스크로/지급대행으로만 움직이고(운영자 계좌 보관·수동 송금 금지), PG 호출은 `supabase/functions/_shared/payout.ts` 의 `PayoutProvider` 구현에만 둡니다.
- 중개자 고지문·금지 품목 문구는 `lib/legal.ts` 한 곳에서.

## 명령어
- Supabase 연결 정보(SUPABASE_URL / SUPABASE_ANON_KEY)가 없으면 **로컬 미리보기 모드**로 열립니다: 화면과 4단계 요청서는 그려지지만 로그인·저장은 꺼짐(`lib/supabase/client.ts`). 요청서 카탈로그는 `lib/api/fixtures/errand-catalog.json` 사본을 쓰며 `npm run db:types` 가 함께 갱신합니다(CI 가 차이 검사). Vercel 운영 배포에서는 값이 없으면 빌드가 멈춥니다.
- `npm run dev` (http://localhost:5500) · `npm run lint` · `npm run typecheck` · `npm run build` / `npm start`
- `npm run db:test` (pgTAP) · `npm run db:types` (`lib/types/database.ts` 재생성) — 둘 다 로컬 Supabase 가 떠 있어야 함 · `npm run db:push:dev` (연결된 개발 프로젝트에 반영, 운영 ref 거부)
- **운영 Supabase 프로젝트(`layvjisfeivkzowopkco`)에는 이 브랜치의 마이그레이션을 적용하지 마세요.** 개발은 로컬 또는 별도 개발 프로젝트에서만.
  옛 `.env` 가 운영 DB 를 가리킨다면 `.env.local` 로 로컬/개발 주소를 덮어쓰세요.

## 배포 전 확인
[VERIFICATION_CHECKLIST.md](VERIFICATION_CHECKLIST.md) 를 따르세요.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

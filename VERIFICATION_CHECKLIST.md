# 위드브릿지 Next.js 전환 — 운영자 확인 체크리스트

> **2026-12 동네 심부름 개편(`feat/errand-pivot`) 안내** — 이 문서의 돌봄 서비스 항목(신청·패키지·쿠폰·매니저·환불·알림톡,
> `sql/` 폴더, `lib/catalog.json`, `npm run check:prices`)은 개편 브랜치에서 **더 이상 해당되지 않습니다**(파일 삭제됨).
> 새 DB 는 `supabase/migrations/` + [supabase/README.md](supabase/README.md) 를 따르고, 심부름용 점검 항목은 단계 8에서 이 문서를 새로 씁니다.
> '반드시 지켜야 할 원칙'과 보안 항목은 그대로 유효합니다.

> Next.js 로 옮긴 사이트(`nextjs` 브랜치)를 **운영에 내보내기 전에 사람이 직접 확인해야 하는 항목**입니다.
> 코드 쪽 점검(화면 비교·타입·코드 규칙·빌드)은 끝났고, 여기 남은 것은 **실제 계정·실결제·외부 서비스 설정**이 있어야만 확인할 수 있는 것들입니다.
> 확인한 항목은 `[ ]` 를 `[x]` 로 바꿔 두세요. 문제가 있으면 항목 옆에 메모를 남기고 개발 담당(또는 AI)에게 이 파일을 보여 주세요.
>
> 작성: 2026-11-19 · 관련 문서: [NEXTJS_MIGRATION_PLAN.md](NEXTJS_MIGRATION_PLAN.md)

**권장 순서**: 1 → 2 → 3(SQL 붙여 넣기) → Vercel 미리보기 배포 → 5·6(기능 테스트) → 4·7 → 운영 반영

---

## 1. Vercel 배포 설정

- [ ] Project Settings → General → **Framework Preset = Next.js** (Build Command·Output Directory 를 직접 적어 둔 게 있으면 비우기 — `vercel.json` 에 `"framework": "nextjs"` 있음)
- [ ] Project Settings → General → **Node.js 버전 22 이상** (supabase-js 가 20 지원 종료 예고)
- [ ] Environment Variables (Production 과 Preview 각각):
  - [ ] `SUPABASE_URL` — Supabase 프로젝트 주소
  - [ ] `SUPABASE_ANON_KEY` — anon(공개) 키. **service_role 키를 넣으면 안 됩니다**
  - [ ] `SITE_URL` — 운영 주소 (예: `https://www.withbridge.kr`). 비우면 `lib/config.ts` 기본값 `https://www.withbridge.kr` 사용 → **실제 운영 도메인과 같은지 확인**
  - [ ] (선택) `WB_ENV_NAME` = `production` / Preview 는 `development`
- [ ] 미리보기 배포 주소에서 사이트가 열리는지 (`git push` 하면 Vercel 이 자동으로 만듦)
- [ ] GitHub 저장소의 **Actions** 탭에서 `CI` 가 초록색(통과)인지 — 코드 규칙·타입·빌드 자동 점검

## 2. 외부 서비스 설정 (주소·도메인 등록)

새 사이트는 주소 형식이 `/apply.html` → `/apply` 로 바뀌었지만, 예전 주소도 자동으로 새 주소로 이동합니다.

**Supabase → Authentication → URL Configuration**
- [ ] Site URL 이 운영 도메인인지
- [ ] Redirect URLs 에 아래가 들어 있는지 (운영 도메인 + Vercel 미리보기 도메인 각각):
  - `https://<도메인>/index.html` (카카오 로그인 후 돌아오는 곳 — 자동으로 `/` 로 이동)
  - `https://<도메인>/signup.html` (이메일 인증 링크)
  - `https://<도메인>/reset-password.html` (비밀번호 재설정 링크)
- [ ] Authentication → Providers → **Kakao** 사용 중이고 키가 맞는지

**카카오 디벨로퍼스** (내 애플리케이션 → 플랫폼 → Web)
- [ ] 카카오 지도 JS 키는 환경 변수 `KAKAO_MAP_APP_KEY` 로 받습니다(2026-12, 코드에서 제거). 플랫폼 > Web 사이트 도메인에 운영·미리보기·`http://localhost:5500` 만 등록돼 있는지 확인
- [ ] REST API 키는 브라우저 코드에서 제거됨(2026-12). git 기록에 남아 있으므로 **재발급(교체)** 하고, 다시 쓸 때는 Edge Function Secret `KAKAO_REST_API_KEY` 로만

**PortOne (포트원) V2** — Store ID/Channel Key는 Supabase Edge Function Secrets에서 관리합니다. `PORTONE_CHANNEL_KEY`가 테스트/실결제 모드를 결정합니다.
- [ ] 콘솔의 웹훅 주소가 `https://<Supabase 프로젝트>.supabase.co/functions/v1/portone-webhook` 인지 (Next.js 전환과 무관하지만 결제 확정에 필수)
- [ ] Edge Function Secrets: `PORTONE_STORE_ID`, `PORTONE_CHANNEL_KEY`, `PORTONE_API_SECRET`, `PORTONE_WEBHOOK_SECRET`, `PORTONE_VIRTUAL_ACCOUNT_CHANNEL_KEY`
- [ ] 테스트 환경에서는 테스트 채널 키를 `PORTONE_CHANNEL_KEY`로 등록하고, 실서비스 환경에서는 실연동 채널 키를 등록

**Supabase Edge Functions 배포 상태** (`supabase functions list` 또는 대시보드 → Edge Functions)
- [ ] 아래 17개가 모두 배포돼 있음:
  `issue-virtual-account` `confirm-extra-charge-payment` `confirm-package-order-payment` `cancel-payment` `admin-refund-application`
  `cancel-expired-applications` `admin-set-member-status` `delete-account` `generate-care-report` `submit-manager-application`
  `portone-webhook` `get-portone-payment-config` `send-status-alimtalk` `notify-care-request` `notify-care-report-alimtalk` `notify-partner-inquiry` `telegram-webhook`
- [ ] 관리자 취소 신청 환불을 켤 때 `sql/admin_application_refund_system.sql` 실행 후 `sql/admin_refund_button_legacy_payment_status_fix.sql`도 실행하고 `admin-refund-application` Edge Function 을 배포 — 결제 상태 추적 이전의 과거 신청도 실제 PortOne 결제 상태를 확인해 환불할 수 있습니다.
- [ ] 48시간 미매칭 자동 취소 크론을 복구할 때 `sql/fix_48h_matching_expiry_cron.sql` 실행, `cancel-expired-applications` Edge Function 배포, Vault의 `service_role_key`가 현재 운영 키인지 확인 — 실행 후 대상 신청은 PortOne 실제 환불까지 자동 진행됩니다. 이 SQL은 같은 이름의 기존 크론을 교체하고 10분 간격으로 등록합니다.
- [ ] 알림 관련 Secrets: `SOLAPI_*`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_MANAGER_CHAT_ID`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SITE_URL`
- [ ] AI 리포트 초안: `OPENAI_API_KEY` 또는 `GEMINI_API_KEY` (없으면 AI 초안만 꺼지고 직접 작성은 됨)

## 3. DB 점검 — 사이트가 쓰는 테이블·함수가 모두 있는지

Supabase 대시보드 → **SQL Editor** 에 아래를 붙여 넣고 실행하세요. **결과가 0행이면 정상**, 이름이 나오면 그 테이블/함수가 DB 에 없는 것입니다(`sql/` 폴더의 해당 파일을 실행해야 함).

```sql
-- 1) 사이트가 쓰는 테이블 중 DB 에 없는 것
select t as missing_table from unnest(array[
  'admin_logs','admin_member_notes','arrival_verification_logs','care_checkpoints','care_issue_reports',
  'care_reports','care_reviews','care_schedules','guardian_care_reports','manager_applications',
  'manager_telegram_links','managers','notices','package_orders','partner_inquiries','profiles',
  'seniors','service_applications','user_coupons','user_packages'
]) t
where to_regclass('public.' || t) is null;

-- 2) 사이트가 부르는 DB 함수(RPC) 중 DB 에 없는 것
select f as missing_function from unnest(array[
  'accept_care_request','accept_service_application','admin_add_member_note','admin_adjust_member_sessions',
  'admin_adjust_package_session','admin_adjust_user_package','admin_assign_manager','admin_cancel_extra_charge',
  'admin_confirm_manual_payment','admin_delete_member_coupon','admin_force_complete_care','admin_grant_member_coupon',
  'admin_grant_member_package','admin_list_members','admin_manager_care_overview','admin_manager_monthly_settlement_details',
  'admin_manager_monthly_settlements','admin_mark_refund_completed','admin_reassign_care_manager','admin_request_extra_charge',
  'admin_resolve_care_issue','admin_restore_package_session','admin_reveal_manager_account','admin_set_manager_activity_status',
  'admin_update_member_profile','advance_care_status','approve_manager_application','cancel_my_application',
  'claim_service_applications','claim_welcome_coupon','confirm_service_application','deactivate_own_account',
  'is_phone_registered','is_super_admin','manager_my_review_stats','mark_care_report_read','mark_welcome_coupon_notified',
  'my_application_managers','my_application_schedules','record_care_verification','reject_manager_application',
  'report_care_duration_and_bill_extra','request_telegram_link_token','revoke_manager','set_initial_phone_if_missing',
  'super_admin_grant_admin','super_admin_list_admins','super_admin_revoke_admin','update_user_profile',
  -- 결제 금액 서버 검증 (화면이 보낸 금액을 서버가 다시 계산)
  'expected_service_price','expected_overtime_rate_per_30min','expected_addon_total'
]) f
where not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f);

-- 3) 사이트가 쓰는 테이블 중 RLS(행 단위 보안)가 꺼진 것 — 0행이어야 안전
select c.relname as rls_off_table from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  and c.relname = any(array['admin_logs','admin_member_notes','arrival_verification_logs','care_checkpoints','care_issue_reports',
  'care_reports','care_reviews','care_schedules','manager_applications','manager_telegram_links','managers','notices',
  'package_orders','partner_inquiries','profiles','seniors','service_applications','user_coupons','user_packages']);

-- 4) 저장소 버킷이 '비공개'인지 — public 이 false 여야 함
select id, public from storage.buckets where id in ('care-departure-photos','manager-id-cards');
```

- [ ] 1) 테이블 누락 0행
- [ ] 2) 함수 누락 0행
- [ ] 3) RLS 꺼진 테이블 0행
- [ ] 4) 두 버킷 모두 `public = false`

## 4. 보안 점검 — 브라우저가 직접 쓰는(저장·수정·삭제) 데이터

이 사이트는 아래 테이블을 **브라우저에서 직접** 바꿉니다. 보호는 전적으로 DB 의 RLS 정책이 합니다(원칙 4).
각 항목을 **다른 사람 계정·비로그인으로 시도했을 때 막히는지** 확인하세요. (SQL Editor 의 `Run as` 역할 전환 또는 테스트 계정 2개 사용)

| 테이블 | 하는 일 (화면) | 막혀야 하는 것 |
|---|---|---|
| `service_applications` | 신청서 저장(신청서) · 상태 수정(어드민) | 남의 신청서 조회·수정, 비관리자의 상태 수정 |
| `seniors` | 어르신 프로필 등록·수정·삭제(신청서·마이페이지) | 남의 어르신 프로필 조회·수정·삭제 |
| `care_reviews` | 후기 작성(보호자 마이페이지) | 내 일정이 아닌 후기 작성·수정 |
| `care_schedules` | 상태 변경(매니저 마이페이지) | 배정되지 않은 매니저·보호자의 수정 |
| `care_reports`·`care_checkpoints`·`arrival_verification_logs`·`care_issue_reports` | 리포트·인증 기록(매니저) | 배정되지 않은 사람의 기록 추가 |
| `managers` | 활동 상태 변경(매니저) | 남의 매니저 정보 수정, 인증 여부(`certification_verified`) 스스로 변경 |
| `manager_telegram_links` | 텔레그램 연결 해제(매니저) | 남의 연결 삭제 |
| `package_orders` | 패키지 주문서 생성(패키지 구매) | 남의 주문 조회, 결제 없이 충전 (충전은 서버 함수만) |
| `notices` | 공지 등록·수정·삭제(어드민) | 비관리자의 쓰기 |
| `partner_inquiries` | 제휴 문의 저장(누구나) · 상태 수정(어드민) | 비관리자의 문의 목록 조회·수정 |
| 저장소 `manager-id-cards`, `care-departure-photos` | 신분증·출발 인증 사진 | 본인·담당자·관리자 외 열람 |

- [ ] 위 표의 '막혀야 하는 것'을 대표로 3개 이상 직접 시도해 봤고 모두 막힘
- [ ] `profiles.role` 을 사용자가 스스로 `admin` 으로 바꿀 수 없음 (`sql/protect_admin_role.sql`, `role_hierarchy_hardening.sql`)
- [ ] 결제 금액 조작 방지: 신청서에서 금액을 바꿔 보내도(개발자 도구) 서버 결제 확인에서 `AMOUNT_MISMATCH` 로 막힘

## 5. 기능 테스트 — 결제·신청 (미리보기 배포에서)

- [ ] 카드 결제로 신청 → 완료 화면 → 마이페이지에 신청 표시 → 관리자 화면에 결제 완료
- [ ] 계좌이체 결제
- [ ] 결제창을 그냥 닫기 → "결제가 취소되었습니다" 안내, 신청서는 저장된 상태
- [ ] 웰컴 쿠폰 적용 / 적립금 사용 / 긴급 매칭 옵션 → 결제 금액이 화면 요약과 같음
- [ ] 보유 패키지 차감으로 예약 (결제창 없이 접수, 잔여 횟수 1 감소)
- [ ] 패키지(10시간권) 구매 → 완료 모달 → 마이페이지에 잔여 시간 표시
- [ ] 추가 요금 결제 (관리자가 요청 → 보호자 마이페이지에서 결제)
- [ ] 서비스 지역 밖 주소 선택 시 '서비스 준비 중' 안내 + 제출 버튼 비활성
- [ ] 결제 후 알림톡·텔레그램 알림 도착
- [ ] 위 결제 건을 관리자 화면에서 환불(전액/부분) → PortOne 콘솔에도 취소 반영

## 6. 기능 테스트 — 계정별 (미리보기 배포에서, 테스트 계정 권장)

**비로그인**
- [ ] 메인 히어로 슬라이드·FAQ·서비스 지역 지도(카카오) 표시
- [ ] 예약하기 → '로그인이 필요해요' → 로그인 후 신청서로 돌아옴
- [ ] 제휴 문의 제출 → 담당자 메일 도착
- [ ] 휴대폰에서 '홈 화면에 추가' → 위드브릿지 아이콘으로 앱처럼 열림

**회원가입·로그인**
- [ ] 카카오 로그인 → 메인으로 돌아와 헤더에 프로필 사진 표시
- [ ] 이메일 회원가입 → 인증 메일 → [인증 완료 확인] → 로그인
- [ ] 이미 가입된 휴대폰 번호로 가입 시 막힘
- [ ] 내 정보 수정 저장 · 주소 검색(우편번호) · 이메일 변경 메일 · 회원 탈퇴(테스트 계정으로만!)
- [ ] 로그아웃 → 마이페이지에서 로그아웃하면 메인으로 이동

**보호자 마이페이지**
- [ ] 예약 목록·상태 표시, 신청 취소, 매니저 배정 후 확정
- [ ] 케어 진행 단계·체크포인트 사진(비공개 사진이 보이는지)
- [ ] 케어 리포트 열람(읽음 처리) · 후기 작성
- [ ] 어르신 프로필 추가/수정/삭제 (주소 검색, 병원 검색)
- [ ] 쿠폰·적립금·패키지 잔여 표시

**케어 매니저 마이페이지**
- [ ] 헤더 메뉴에서 '케어 매니저 모드로 전환' ↔ '보호자 모드로 전환'
- [ ] 활동 상태 변경, 새 요청 수락(희망 일시 선택)
- [ ] 출발·도착 인증(위치 권한·사진 업로드) → 보호자 마이페이지에 실시간 반영
- [ ] 케어 리포트 작성(AI 초안 버튼 포함) · 실제 소요 시간 보고(추가 요금 자동 산정)
- [ ] 정산 내역 · 텔레그램 연결/해제

**매니저 지원**
- [ ] 4단계 지원서 작성 → 허니팟/서버 레이트리밋 확인 → 제출 → 관리자 화면에 지원서, 텔레그램 알림

**관리자 (`/admin`)**
- [ ] 관리자 계정으로만 열림 (일반 계정은 메인으로)
- [ ] 매니저 지원 승인/반려, 신청 수동 배정·재배정
- [ ] 수동 입금 확인, 환불, 결제 취소, 추가 요금 요청/취소, 케어 강제 완료
- [ ] 정산(월별·상세), 회원 관리(정지·쿠폰·패키지 지급), 공지 등록/수정/삭제, 제휴 문의 상태 변경
- [ ] 관리자 로그(`/admin-logs`) · 엑셀 다운로드
- [ ] 최고 관리자(`/super-admin`)에서 관리자 권한 부여/회수 — 최고 관리자 계정으로만 열림

## 7. 마무리 설정

- [ ] **CSP 실제 적용**: 5·6 테스트 중 브라우저 개발자 도구 콘솔에 `[Report Only]` 경고가 없었다면 `next.config.ts` 의 `ENFORCE_CSP` 를 `true` 로 (경고가 있었다면 그 주소를 목록에 추가)
- [ ] **DB 타입 자동 생성**: `npx supabase login` 후 `npx supabase gen types typescript --project-id <프로젝트 ref> > lib/types/database.ts` (지금은 일부만 손으로 적음)
- [ ] 푸터의 SNS 링크(인스타그램·유튜브·틱톡)가 아직 `#` 임시 주소 → 실제 주소로 (`components/site/SiteFooter.tsx`)
- [ ] 푸터 '통신판매업 신고번호: 신고 예정' → 신고 후 번호로
- [ ] 앱 아이콘 원본이 256px — 512px 이상 원본이 있으면 `public/icons/` 교체
- [ ] 운영 반영 후 `https://<도메인>/sitemap.xml`, `/robots.txt` 가 열리는지, Google Search Console 에 사이트맵 등록

---

## 참고: 이번 점검에서 코드로 고친 것 (2026-11-19)

- **신청서 결제 수단·어드민 환불 유형·공지 '게시' 체크가 바뀌지 않던 문제** 수정 — 처음부터 선택된 항목이 React 에 '고정값'으로 잡혀 다른 항목을 골라도 되돌아가던 버그(3곳)
- React 규칙 위반 수정: 화면을 불필요하게 두 번 그리던 코드 4곳, 매번 새로 만들어지던 부품 1곳
- 코드 규칙 점검(ESLint) 도입 — `npm run lint`, GitHub Actions 자동 점검(`.github/workflows/ci.yml`)
- 검색엔진용 `robots.txt`·`sitemap.xml`, 오류 안내 화면(`app/error.tsx`), 공유 미리보기 기본값, 빈 페이지 설명 2곳 채움
- `X-Powered-By` 헤더 제거, AI·개발자 작업 규칙 파일(`CLAUDE.md`) 추가

---

## 전달 내용

### 1. 가격(요금) 관리 방식 — 2026-11-19 변경

**무엇이 바뀌었나**
- 화면에 보이는 서비스 요금·옵션 금액·패키지 가격이 **`lib/catalog.json` 한 파일**에서 나옵니다.
  메인 요금 카드, 예상 요금 계산 페이지, 신청서(서비스 선택 목록·긴급 옵션·결제 금액·안내 문구), 패키지 구매 페이지, 매니저 모집 페이지의 이용 요금이 모두 이 파일을 읽습니다.
  (전에는 같은 금액이 화면 5곳에 따로 적혀 있었음. 바꾼 뒤에도 모든 화면의 글자·금액이 예전과 똑같은지 비교 확인함)
- 가격은 DB 가 아니라 코드 파일입니다 → **바꾸려면 파일 수정 → 커밋 → 배포**가 필요합니다(관리자 화면에서 바꿀 수 없음).
  자주·직접 바꿔야 하게 되면 DB(`services` 테이블 + 관리자 화면)로 옮기는 것을 검토하세요 — 이 파일이 그대로 출발점이 됩니다.

**가격을 바꿀 때 반드시 함께 바꿀 곳 — 서버 결제 검증**
결제가 끝난 직후 서버가 SQL 함수로 '받아야 할 금액'을 다시 계산해 실제 결제 금액과 비교합니다
(카드·계좌이체는 결제 직후 `issue-virtual-account`, 가상계좌 입금 등은 `portone-webhook`, 패키지는 `confirm-package-order-payment`).
금액이 다르면 **고객 돈은 이미 결제됐는데 신청이 처리되지 않습니다**(`AMOUNT_MISMATCH` → 텔레그램 알림 → 운영자가 수동 처리·환불).

| 바꾸는 것 | 화면 (lib/catalog.json) | 서버 SQL (같은 값으로) |
|---|---|---|
| 서비스 기본 요금 | `services[].basePrice` | `sql/one_hour_light_care_service.sql` → `expected_service_price()` |
| 초과 30분당 요금 | `services[].extraPer30Min` | 같은 파일 → `expected_overtime_rate_per_30min()` |
| 긴급 매칭 옵션 | `addons.urgent.amount` | `sql/user_coupons_checkout.sql` → `expected_addon_total()` |
| 패키지 가격 | `packages[].price` | `sql/user_packages_system.sql` → `expected_package_price()` |

순서: ① SQL 파일 수정 → ② **Supabase SQL Editor 에서 그 함수 부분을 실행(실제 DB 반영)** → ③ `lib/catalog.json` 수정 → ④ `npm run check:prices` 통과 확인 → ⑤ 배포

- [ ] `npm run check:prices` (GitHub 자동 점검에도 포함)가 화면과 SQL **파일**의 금액이 같은지 검사합니다 — 다르면 실패.
- [ ] 단, 이 검사는 **②를 실제로 했는지는 모릅니다.** 가격을 바꾼 뒤에는 위 3장 SQL 대신 아래로 실제 DB 값을 확인하세요:
  ```sql
  select expected_service_price('시니어 병원 동행'), expected_overtime_rate_per_30min('시니어 병원 동행'),
         expected_addon_total(array['URGENT_MATCHING']), expected_package_price('10_hours');
  ```
- [ ] 가격 변경 후 소액 결제 1건으로 신청이 '매칭 대기'로 넘어가는지 확인

**자동으로 바뀌지 않는 곳 (가격을 바꿀 때 직접 확인)**
- 이용약관 요금표(`app/(site)/terms`) — 법적 문서라 약관 개정 절차(버전·시행일)와 함께 직접 수정
- 매니저 시급 15,000원(매니저 모집 페이지 문구) — 고객 요금이 아니라 정산 기준이며 서버 정산 SQL 과 함께 관리
- 웰컴 쿠폰 5,000원 문구 — 실제 할인액은 DB 쿠폰 데이터가 정함
- 패키지 유효기간(180일)·FAQ 등 문장 속 숫자
- 서비스 **이름**은 DB 의 `service_type` 값과 같아야 하므로 바꾸지 마세요(바꾸려면 DB·SQL 함수까지 함께 이전 필요)

### 2. 현장 인증 사진 비공개 전환 — 2026-11-19 변경

**무엇이 바뀌었나**
- 매니저가 출발 인증 때 찍는 현장 사진을 저장하는 Storage 버킷 `care-departure-photos` 를 **공개(public) → 비공개(private)** 로 바꿨습니다.
  (`sql/private_storage_and_pii_hardening.sql`, 운영 반영본 `sql/release/prod/2026-11-19_2_after_deploy.sql`)
- 사진은 이제 **그 일정을 볼 수 있는 사람(담당 매니저 · 보호자 · 관리자)** 만, 로그인한 상태에서 **1시간짜리 임시 주소(서명 URL)** 로 볼 수 있습니다.
  누가 볼 수 있는지는 `care_schedules` 의 기존 RLS 를 그대로 따릅니다.
- 업로드도 **그 일정의 담당 매니저만, 그 일정 폴더(`<일정 id>/...`)에만** 할 수 있습니다.
- 같은 SQL 로 신분증 버킷 `manager-id-cards` 도 비공개를 다시 확인하고, 로그인하지 않은 사용자의 업로드와 남의 폴더 업로드를 막았습니다.

**왜 바꿨나 (변경 전 문제)**
- 버킷이 공개였고 "누구나 조회" 정책까지 있어서, **로그인하지 않은 누구나** 사이트에 공개된 키(anon key, 사이트 소스에 원래 노출되는 값)만으로
  버킷 목록을 조회해 **모든 케어 현장 사진을 내려받을 수 있었습니다.**
- 이 사진에는 어르신 얼굴, 집 앞, 차량 번호 같은 정보와, 워터마크로 찍힌 촬영 시각·위치가 들어갑니다.
  어르신의 거주지와 병원 방문 일정을 알아낼 수 있는 **민감한 개인정보**입니다.
- 사진 주소만 알면 로그인 없이 열리기 때문에, 주소가 메신저나 브라우저 기록 등으로 한 번 퍼지면 회수할 방법이 없었습니다.

**화면에서는 어떻게 보이나**
- DB 에 저장된 사진 주소는 **바꾸지 않았습니다**(예전 공개 주소 형식 그대로).
  화면이 그 주소를 발견하면 로그인 사용자 권한으로 임시 주소를 받아 자동으로 바꿔 보여줍니다.
  - 예전 HTML 사이트: `js/privacy-guard.js`
  - Next.js: `lib/browser/privacy.ts` (`AuthProvider`, 어드민은 `legacy-shims` 경유)
- 권한이 없는 사람에게는 사진 대신 "사진을 볼 권한이 없습니다" 가 표시됩니다.
- 임시 주소는 1시간이 지나면 열리지 않습니다. 화면을 새로 고치면 새 주소를 받습니다.

**확인 방법**
- [ ] SQL Editor 에서 두 버킷 모두 `public = false` 인지 확인
  ```sql
  select id, public from storage.buckets where id in ('care-departure-photos', 'manager-id-cards');
  ```
  `true` 로 나오면: Storage → `care-departure-photos` → ⋯ → **Edit bucket** → **Public bucket 끄기** → Save
- [ ] 보호자 마이페이지 · 관리자 '배정 완료 케어 현황'에서 인증 사진이 보이는지
- [ ] 로그아웃 상태에서 예전 사진 주소(`.../storage/v1/object/public/care-departure-photos/...`)를 직접 열면 **열리지 않는지**

**주의**
- 사진을 다른 사람에게 보여줘야 할 때 주소를 복사해 보내도, 1시간 뒤에는 열리지 않습니다. 필요하면 관리자 화면에서 다시 열어 주세요.
- 버킷을 다시 공개로 바꾸면 위 문제가 그대로 되살아납니다. **공개로 되돌리지 마세요.**

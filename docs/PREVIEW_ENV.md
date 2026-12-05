# 개편 브랜치 테스트 환경 (`feat/errand-pivot`)

목표: 기존 도메인(withbridge.care / withbridge.kr)과 운영 DB(`layvjisfeivkzowopkco`)는 그대로 두고,
**개발용 Supabase + Vercel Preview 주소** 로만 개편 사이트를 띄웁니다.

```
feat/errand-pivot ──push──▶ Vercel Preview (브랜치 전용 환경 변수)
                               └──▶ 개발용 Supabase (withbridge-errand-dev)
main ──────────────push──▶ Vercel Production (withbridge.care / .kr) ──▶ 운영 Supabase  ← 손대지 않음
```

## 1. 개발용 Supabase 프로젝트

대시보드에서 만들어도 되고(New project → 이름 `withbridge-errand-dev`, 리전 Northeast Asia (Seoul)), CLI 로는:

```bash
npx supabase login                       # 브라우저로 로그인 (또는 SUPABASE_ACCESS_TOKEN 환경 변수)
npx supabase orgs list                   # ORG_ID 확인
npx supabase projects create withbridge-errand-dev \
  --org-id <ORG_ID> --region ap-northeast-2 --db-password '<강한 DB 비밀번호>'
npx supabase projects list               # 새 project-ref 확인 (운영 ref 와 다른지!)
npx supabase projects api-keys --project-ref <DEV_REF>   # anon key 확인 (Vercel 에 넣을 값)
```

스키마·함수 올리기:

```bash
npx supabase link --project-ref <DEV_REF>
npm run db:push:dev                      # 운영 ref 면 스크립트가 거부함. 변경 목록 확인 후 y
npx supabase functions deploy get-portone-payment-config delete-account admin-set-member-status
npx supabase secrets set PORTONE_STORE_ID=... PORTONE_CHANNEL_KEY=<테스트 채널 키>   # 필요한 것만
```

- `seed.sql`(테스트 계정, 비밀번호 공개)은 원격에 **올리지 않습니다**(`--include-seed` 쓰지 말 것).
- 첫 최고 관리자는 사이트에서 가입 후 [supabase/README.md](../supabase/README.md) '첫 최고 관리자 만들기' SQL 로 지정.

대시보드 → **Authentication**:

- **URL Configuration**
  - Site URL: Vercel 브랜치 주소(아래 2-3), 예 `https://<project>-git-feat-errand-pivot-<team>.vercel.app`
  - Redirect URLs: 위 주소 + `/**`, `http://localhost:5500/**`
- **Providers → Email**: 테스트 편의를 위해 Confirm email 을 꺼도 됩니다. 켜 두면 기본 메일 발송 한도가 작습니다.
- **Providers → Kakao**(쓸 때만): 개발용 카카오 앱을 따로 만들고, Redirect URI 를 `https://<DEV_REF>.supabase.co/auth/v1/callback` 로 등록.

## 2. Vercel Preview (브랜치 전용 환경 변수)

### 2-1. Git 연결 확인

저장소를 `withbridgecare/withbridge-website` 로 옮겼으므로, 기존 Vercel 프로젝트가 **이 저장소에 연결돼 있는지** 먼저 확인합니다
(Project → Settings → Git → Connected Git Repository). 2026-12-05 기준 이 저장소에는 Vercel 배포 기록이 없습니다.

- 연결돼 있지 않다면 **Connect** 로 이 저장소를 연결합니다.
- Production Branch 는 지금 운영 중인 브랜치 그대로 둡니다. `feat/errand-pivot` 으로 바꾸지 마세요.

### 2-2. 환경 변수 — Preview + 브랜치 지정

Project → Settings → **Environment Variables** → Add.

- **Environment**: `Preview` 만 체크합니다.
- **Branch** 칸에 `feat/errand-pivot` 을 입력합니다. 이 브랜치에서만 쓰이고, 같은 이름의 일반 Preview 값보다 우선합니다.

| 이름 | 값 |
|---|---|
| `SUPABASE_URL` | `https://<DEV_REF>.supabase.co` |
| `SUPABASE_ANON_KEY` | 개발 프로젝트 anon key |
| `WB_ENV_NAME` | `development` |
| `SITE_URL` | Vercel 브랜치 주소(2-3) |
| `KAKAO_MAP_APP_KEY` | (선택) 개발용 카카오 앱 JS 키 |

⚠ **브랜치 변수를 넣기 전에 만들어진 Preview 는 일반 Preview 변수(아마 운영 Supabase)로 빌드됩니다.**
변수를 넣은 뒤 Deployments → 해당 브랜치 최신 배포 → **Redeploy** 하고, 첫 빌드 전에는 그 주소를 쓰지 마세요.

같은 Preview 변수를 CLI 로 넣는 방법(Vercel CLI 로그인 필요):

```bash
npx vercel link                                   # 기존 프로젝트 선택
npx vercel env add SUPABASE_URL preview feat/errand-pivot
npx vercel env add SUPABASE_ANON_KEY preview feat/errand-pivot
npx vercel env add WB_ENV_NAME preview feat/errand-pivot
```

### 2-3. 테스트 주소

- 브랜치에 push 할 때마다 Vercel 이 새로 배포합니다.
- 브랜치 고정 주소는 `https://<project>-git-feat-errand-pivot-<team>.vercel.app` 형태입니다. 배포 상세 화면의 Domains 에서 확인하세요.
- 기존 도메인에는 연결하지 않습니다. 별도 서브도메인(예: `dev.`)이 필요하면 DNS 작업이므로 따로 결정합니다.
- Preview 주소는 Vercel 이 자동으로 검색엔진 색인 제외(`X-Robots-Tag: noindex`)합니다.
- 외부 공개를 막으려면 Settings → **Deployment Protection** → Vercel Authentication 을 켜 둡니다(Preview 기본값).

## 3. 점검

- [ ] 브랜치 주소 첫 화면 바닥글에 중개자 고지문이 보임
- [ ] 회원가입 → 개발 Supabase Authentication → Users 에 생김(운영 프로젝트에는 없어야 함)
- [ ] `/location` 에서 동 검색 결과가 나옴(행정구역 데이터가 개발 DB 에 올라갔다는 뜻)
- [ ] `/admin`: 최고 관리자 지정 후 운영 설정 표시

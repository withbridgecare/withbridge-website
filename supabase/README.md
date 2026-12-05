# Supabase — 동네 심부름 DB

이 폴더가 DB 의 **유일한 정답**입니다. 테이블·RLS·RPC·설정값은 모두 `migrations/` 의 SQL 로만 바꿉니다
(대시보드 SQL Editor 에서 손으로 고치지 않습니다). 옛 돌봄 서비스의 `sql/` 폴더는 이어받지 않았습니다.

> ⚠ **운영 프로젝트(`layvjisfeivkzowopkco`)에 이 마이그레이션을 적용하지 마세요.**
> 옛 돌봄 서비스 테이블과 섞입니다. 개발은 아래 ① 로컬 또는 ② 별도 개발 프로젝트에서만 합니다.
> 운영 반영 방법(새 운영 프로젝트를 만들지, 기존 프로젝트를 정리할지)은 출시 단계(단계 8)에서 따로 정합니다.

| 경로 | 내용 |
|---|---|
| `migrations/20261205090000_foundation_profiles_admin.sql` | 회원(`profiles`)·역할 보호·관리자 로그·공지 |
| `migrations/20261205090100_regions.sql` | 전국 행정구역 테이블과 조회 RPC(`region_children`, `region_search`, `region_at_point`) |
| `migrations/20261205090200_regions_data.sql` | 행정구역 데이터(자동 생성, 약 5MB — 직접 고치지 말 것) |
| `migrations/20261205090300_profile_location.sql` | 내 동네·위치(동의 필수)·검색 반경 |
| `migrations/20261205090400_platform_settings.sql` | 운영 설정(수수료율·최소 수수료·안전결제 스위치 등)과 수수료 계산 |
| `seed.sql` | **로컬 전용** 테스트 계정·공지 (원격에는 올라가지 않음) |
| `tests/database/*.test.sql` | pgTAP 테스트 (`npm run db:test`) |
| `functions/` | Edge Functions (`_shared/payout.ts` = 안전결제 정산 연동 경계) |

## ① 로컬에서 실행

필요한 것: Docker, Node 22.

```bash
npm install
npx supabase start          # 처음엔 이미지 내려받느라 몇 분 걸립니다
```

`start` 가 끝나면 출력되는 API URL / anon key 를 `.env.local` 에 넣습니다.

```bash
# .env.local
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=<출력된 anon key>
```

```bash
npm run dev                 # http://localhost:5500
```

로컬 테스트 계정(비밀번호 모두 `password123`, `seed.sql`):

| 이메일 | 역할 |
|---|---|
| `super@local.test` | 최고 관리자 |
| `admin@local.test` | 관리자 — `/admin` 운영 설정 |
| `user@local.test` | 일반 회원(내 동네: 인천 남동구 구월1동) |

자주 쓰는 명령:

```bash
npx supabase db reset       # DB 를 비우고 migrations + seed.sql 을 처음부터 다시 적용
npm run db:test             # pgTAP 테스트
npm run db:types            # lib/types/database.ts 다시 만들기 (스키마 바꾼 뒤 꼭 실행·커밋)
npx supabase migration new <이름>   # 새 마이그레이션 파일
npx supabase stop
```

> 사내망/프록시 때문에 기본 이미지 저장소(ECR)에 못 붙는 환경에서는
> `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start` 처럼 Docker Hub 를 쓰게 하면 됩니다.

## ② 원격 개발 프로젝트 만들기

> Vercel Preview 와 묶은 전체 절차·CLI 명령은 [docs/PREVIEW_ENV.md](../docs/PREVIEW_ENV.md). 원격 반영은 `db push` 대신 `npm run db:push:dev`(운영 ref 에 연결돼 있으면 거부)를 쓰세요.

1. Supabase 대시보드에서 **새 프로젝트**를 만듭니다(예: `withbridge-errand-dev`, 리전 Seoul).
2. 연결하고 마이그레이션을 올립니다. `link` 할 때 **project-ref 가 운영(`layvjisfeivkzowopkco`)이 아닌지** 반드시 확인하세요.

   ```bash
   npx supabase login
   npx supabase link --project-ref <개발 project-ref>
   npx supabase db push --dry-run     # 적용될 파일 목록 확인
   npx supabase db push
   ```

3. Edge Functions 와 비밀값:

   ```bash
   npx supabase functions deploy get-portone-payment-config delete-account admin-set-member-status
   npx supabase secrets set PORTONE_STORE_ID=... PORTONE_CHANNEL_KEY=...   # .env.example 참고
   ```

4. Auth 설정(대시보드 → Authentication): Site URL 을 개발 사이트 주소로, 카카오 로그인을 쓸 경우 개발용 카카오 앱 키로.
5. Vercel Preview 환경 변수(`SUPABASE_URL`, `SUPABASE_ANON_KEY`)를 이 개발 프로젝트 값으로 설정합니다. Production 값은 건드리지 않습니다.

### 첫 최고 관리자 만들기

원격 프로젝트에는 `seed.sql` 이 들어가지 않으므로, 사이트에서 가입한 뒤 SQL Editor 에서 **한 번만** 실행합니다.
(역할 변경은 보호 트리거가 막고 있어서, 서버 컨텍스트에서 플래그를 켜야 바뀝니다.)

```sql
begin;
set local app.allow_role_change = 'on';
update public.profiles set role = 'super_admin'
 where id = (select id from auth.users where email = '<가입한 이메일>');
commit;
```

그 다음부터 관리자 지정·해제는 `/super-admin` 화면에서 합니다(모두 `admin_logs` 에 기록).

## 행정구역 데이터 갱신

행정동은 해마다 통폐합·신설됩니다(2026년 데이터에 인천 제물포구·영종구·검단구·서해구, 전남광주통합특별시 반영).
새 버전이 나오면 `scripts/regions/build-regions-migration.sh` 상단 안내대로 GeoJSON 을 받아 **새 타임스탬프의 마이그레이션**으로
생성합니다. 기존 코드는 지우지 않고 `is_active=false` 로 남기므로, 이미 그 동을 고른 회원 데이터가 깨지지 않습니다.

데이터 출처 표기(바닥글에 이미 들어가 있음, `lib/legal.ts`):
통계청 통계지리정보서비스(SGIS) 행정동 경계(공공누리 제1유형), vuski/admdongkor(CC BY 4.0) 가공.

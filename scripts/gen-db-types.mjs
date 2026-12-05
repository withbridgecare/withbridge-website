// 로컬 Supabase 스택(npx supabase start)의 스키마로 lib/types/database.ts 와
// 미리보기용 카탈로그 사본(lib/api/fixtures/errand-catalog.json)을 다시 만듭니다.
//   npm run db:types
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const HEADER = `/**
 * Supabase DB 타입 — 자동 생성 파일입니다. 직접 고치지 마세요.
 *
 * 마이그레이션(supabase/migrations)을 바꾼 뒤 로컬 스택에서 다시 생성하세요:
 *   npx supabase start && npm run db:types
 */
`;

const out = 'lib/types/database.ts';
const types = execFileSync('npx', ['supabase', 'gen', 'types', 'typescript', '--local'], { encoding: 'utf8' });
writeFileSync(out, HEADER + types);
execFileSync('npx', ['--no-install', 'prettier', '--write', '--single-quote', '--print-width', '120', out], { stdio: 'inherit' });

// 로컬 미리보기 모드(Supabase 연결 정보 없음)에서 요청서를 그려 볼 카탈로그 사본.
// 마이그레이션의 errand_categories / errand_items 와 어긋나지 않도록 DB 에서 그대로 받아 씁니다(CI 가 차이를 검사).
const status = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' }));
const res = await fetch(`${status.API_URL}/rest/v1/rpc/list_errand_catalog`, {
  method: 'POST',
  headers: { apikey: status.ANON_KEY, authorization: `Bearer ${status.ANON_KEY}`, 'content-type': 'application/json' },
  body: '{}',
});
if (!res.ok) throw new Error(`list_errand_catalog 실패: ${res.status} ${await res.text()}`);
const fixture = 'lib/api/fixtures/errand-catalog.json';
writeFileSync(fixture, JSON.stringify(await res.json(), null, 2) + '\n');
execFileSync('npx', ['--no-install', 'prettier', '--write', '--print-width', '120', fixture], { stdio: 'inherit' });

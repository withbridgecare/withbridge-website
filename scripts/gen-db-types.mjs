// 로컬 Supabase 스택(npx supabase start)의 스키마로 lib/types/database.ts 를 다시 만듭니다.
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

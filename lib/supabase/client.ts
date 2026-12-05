import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/types/database';

/**
 * 브라우저용 Supabase 클라이언트 (페이지당 1개).
 *
 * 로그인 정보는 supabase-js 기본값대로 localStorage('sb-<프로젝트>-auth-token')에 저장합니다.
 * 아직 Next.js 로 옮기지 않은 레거시 HTML 페이지(CDN supabase-js)도 같은 키를 쓰므로,
 * 새 페이지와 옛 페이지를 오가도 로그인이 유지됩니다. (NEXTJS_MIGRATION_PLAN.md 4장)
 * 쿠키 저장(@supabase/ssr)으로의 전환은 레거시가 모두 사라진 뒤에 합니다.
 *
 * 로컬 미리보기 모드: SUPABASE_URL / SUPABASE_ANON_KEY 가 없으면 화면이 죽지 않도록
 * 어디에도 접속하지 않는 클라이언트를 돌려줍니다. 모든 요청은 곧바로 OFFLINE 오류(400 — 503 은 supabase-js 가 GET 을 재시도해 화면이 오래 멈춤)로 끝나고,
 * 로그인·데이터 기능은 꺼집니다. (배포 운영 빌드는 next.config.ts 에서 값이 없으면 빌드를 멈춥니다.)
 */
let browserClient: SupabaseClient<Database> | null = null;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

/** Supabase 연결 정보가 있는지. 없으면 로컬 미리보기 모드입니다. */
export function isSupabaseConfigured(): boolean {
  return !!SUPABASE_URL && !!SUPABASE_ANON_KEY;
}

export const OFFLINE_MESSAGE = 'Supabase 연결 정보가 없어 로컬 미리보기 모드로 열렸어요. 로그인·저장 기능은 꺼져 있어요.';

const offlineFetch: typeof fetch = async () =>
  new Response(JSON.stringify({ code: 'OFFLINE', message: 'OFFLINE: ' + OFFLINE_MESSAGE, error: 'offline', error_description: OFFLINE_MESSAGE }), {
    status: 400,
    headers: { 'content-type': 'application/json' },
  });

export function getSupabase(): SupabaseClient<Database> {
  if (browserClient) return browserClient;
  if (isSupabaseConfigured()) {
    browserClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY);
  } else {
    if (typeof window !== 'undefined') console.warn('[supabase] ' + OFFLINE_MESSAGE + ' (.env.local 에 SUPABASE_URL / SUPABASE_ANON_KEY 를 넣으면 켜져요)');
    browserClient = createClient<Database>('http://offline.invalid', 'offline', {
      global: { fetch: offlineFetch },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 0 } },
    });
  }
  return browserClient;
}

export type WBSupabaseClient = SupabaseClient<Database>;

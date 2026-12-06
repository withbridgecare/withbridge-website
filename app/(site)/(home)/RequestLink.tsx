'use client';

/**
 * 로그인이 필요한 화면(요청서·주변 심부름·내 동네)으로 가는 링크.
 *  - Supabase 연결됨: 비로그인이면 기존처럼 로그인 안내 모달을 먼저 띄움(goIfLoggedIn)
 *  - 로컬 미리보기 모드: 그냥 이동 → 요청서 화면을 미리보기로 그려 볼 수 있음
 * 이동은 사이트 규칙대로 전체 새로 고침(<a>)입니다.
 */
import { useAuth } from '@/components/site/AuthProvider';
import { isSupabaseConfigured } from '@/lib/supabase/client';

export function RequestLink({ href, onClick, ...props }: React.ComponentProps<'a'> & { href: string }) {
  const { goIfLoggedIn } = useAuth();
  return (
    <a
      {...props}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (isSupabaseConfigured()) goIfLoggedIn(e, href);
      }}
    />
  );
}

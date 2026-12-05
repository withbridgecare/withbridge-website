import { MEDIATION_DISCLAIMER } from '@/lib/legal';

/**
 * 통신판매중개자 면책 고지. 푸터·심부름 요청 화면·결제 화면 하단에 같은 문구로 넣습니다.
 *  - variant 'dark': 어두운 배경(푸터)
 *  - variant 'light': 밝은 배경(본문 하단)
 */
export function MediationDisclaimer({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const dark = variant === 'dark';
  return (
    <p
      className="wb-mediation-disclaimer"
      style={{
        margin: 0,
        padding: dark ? 0 : '12px 14px',
        borderRadius: dark ? 0 : 10,
        backgroundColor: dark ? 'transparent' : '#F5F6F7',
        color: dark ? '#a1a1aa' : '#6B7280',
        fontSize: 13,
        lineHeight: 1.6,
        wordBreak: 'keep-all',
      }}
    >
      {MEDIATION_DISCLAIMER}
    </p>
  );
}

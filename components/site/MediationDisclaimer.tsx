import { MEDIATION_DISCLAIMER } from '@/lib/legal';

/**
 * 통신판매중개자 면책 고지. 푸터·심부름 요청 화면·결제 화면 하단에 같은 문구로 넣습니다.
 *  - variant 'plain': 배경 없이(밝은 회색 푸터)
 *  - variant 'light': 밝은 배경(본문 하단)
 */
export function MediationDisclaimer({ variant = 'light' }: { variant?: 'light' | 'plain' }) {
  const plain = variant === 'plain';
  return (
    <p
      className="wb-mediation-disclaimer"
      style={{
        margin: 0,
        padding: plain ? 0 : '12px 14px',
        borderRadius: plain ? 0 : 10,
        backgroundColor: plain ? 'transparent' : '#F5F6F7',
        color: '#6B7280',
        fontSize: plain ? 12 : 13,
        lineHeight: 1.6,
        wordBreak: 'keep-all',
      }}
    >
      {MEDIATION_DISCLAIMER}
    </p>
  );
}

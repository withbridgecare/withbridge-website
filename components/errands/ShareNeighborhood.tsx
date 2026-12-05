'use client';

/**
 * 빈 동네 공유 — 주변에 심부름·이웃이 적을 때 동네 소개 링크를 퍼뜨리도록 돕습니다.
 * 휴대폰 공유창(Web Share API)이 있으면 쓰고, 없으면 링크를 복사합니다. 카카오톡 공유는 나중에(앱 키 필요).
 */
import { useState } from 'react';
import { neighborhoodPath } from '@/lib/config';

export function ShareNeighborhood({ regionCode, regionName }: { regionCode: string; regionName: string }) {
  const [msg, setMsg] = useState('');

  const share = async () => {
    const url = window.location.origin + neighborhoodPath(regionCode);
    const text = `${regionName} 이웃끼리 분리수거·픽업·짐 옮기기 같은 작은 심부름을 주고받아요. 우리 동네에 함께해요!`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: `${regionName} 동네 심부름`, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setMsg('링크를 복사했어요. 동네 단톡방이나 이웃에게 붙여 넣어 주세요.');
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return; // 공유창을 닫음
      setMsg(`이 주소를 복사해 공유해 주세요: ${url}`);
    }
  };

  return (
    <div className="er-share">
      <button type="button" className="er-btn er-btn-primary" onClick={share}>
        우리 동네에 알리기
      </button>
      {msg && (
        <p className="er-note" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}

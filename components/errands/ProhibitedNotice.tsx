import { PROHIBITED_ERRAND_ITEMS } from '@/lib/legal';

/** 요청할 수 없는 심부름 안내 (문구: lib/legal.ts) */
export function ProhibitedNotice() {
  return (
    <div className="er-prohibited">
      <strong>이런 심부름은 요청할 수 없어요</strong>
      <ul>
        {PROHIBITED_ERRAND_ITEMS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

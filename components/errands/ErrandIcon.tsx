/**
 * 심부름 종류 아이콘 — DB(errand_categories.icon)의 이름을 받아 작은 SVG 로 그립니다.
 * 아이콘 라이브러리를 들이지 않으려고 쓰는 몇 개만 직접 둡니다. 모르는 이름이면 원을 그립니다.
 */
const PATHS: Record<string, string[]> = {
  recycle: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'],
  'shopping-bag': ['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
  package: [
    'M16.5 9.4 7.5 4.2',
    'M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z',
    'M3.3 7 12 12l8.7-5',
    'M12 22V12',
  ],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M12 7v5l3 2'],
  pencil: ['M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z', 'M15 5l4 4'],
  circle: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z'],
};

export function ErrandIcon({ name, size = 22 }: { name: string; size?: number }) {
  const paths = PATHS[name] ?? PATHS.circle;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

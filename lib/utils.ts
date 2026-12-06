/**
 * shadcn/ui 공통 유틸 — Tailwind 클래스 합치기(뒤에 온 클래스가 앞의 같은 속성을 덮어씀).
 * Tailwind 3 프로젝트라 tailwind-merge 는 2.x 를 씁니다(3.x 는 Tailwind 4 전용).
 */
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

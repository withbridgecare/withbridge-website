#!/usr/bin/env bash
# 연결(link)된 원격 Supabase 프로젝트에 마이그레이션을 올립니다 — 운영 프로젝트면 거부합니다.
#   npm run db:push:dev            (먼저 변경 목록을 보여 주고 확인을 받습니다)
#   npm run db:push:dev -- --yes   (확인 없이)
set -euo pipefail
cd "$(dirname "$0")/.."

PROD_REFS=("layvjisfeivkzowopkco")   # 운영 Supabase project-ref — 여기에 이 브랜치 마이그레이션을 올리면 안 됨
REF_FILE="supabase/.temp/project-ref"

if [[ ! -s "$REF_FILE" ]]; then
  echo "연결된 프로젝트가 없습니다. 먼저: npx supabase link --project-ref <개발 project-ref>" >&2
  exit 1
fi
REF="$(tr -d '[:space:]' < "$REF_FILE")"
for p in "${PROD_REFS[@]}"; do
  if [[ "$REF" == "$p" ]]; then
    echo "중단: 운영 프로젝트($REF)에 연결돼 있습니다. 개발 프로젝트로 다시 link 하세요." >&2
    exit 1
  fi
done

echo "대상 프로젝트: $REF"
npx supabase db push --dry-run
if [[ "${1:-}" != "--yes" ]]; then
  read -r -p "위 마이그레이션을 $REF 에 적용할까요? (y/N) " ans
  [[ "$ans" == "y" || "$ans" == "Y" ]] || { echo "취소했습니다."; exit 0; }
fi
npx supabase db push

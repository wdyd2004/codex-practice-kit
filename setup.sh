#!/usr/bin/env bash
# 실습 작업 공간을 만든다: ./setup.sh [만들 위치, 기본 ~/ev-workspace]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="${1:-$HOME/ev-workspace}"

need_major=22; need_minor=18
v=$(node -p 'process.versions.node' 2>/dev/null || echo 0.0.0)
maj=${v%%.*}; rest=${v#*.}; min=${rest%%.*}
if [ "$maj" -lt $need_major ] || { [ "$maj" -eq $need_major ] && [ "$min" -lt $need_minor ]; }; then
  echo "Node.js 22.18 이상이 필요합니다 (지금 $v). https://nodejs.org 에서 LTS를 설치해 주세요."; exit 1
fi
if [ -e "$DEST" ]; then echo "$DEST 가 이미 있습니다. 지우거나 다른 위치를 지정해 주세요."; exit 1; fi

cp -R "$HERE/workspace-template" "$DEST"
(cd "$DEST/api" && npm run --silent seed)
for r in api web worker; do
  (cd "$DEST/$r" && git init -q -b main && git add -A && git -c user.name=ev-practice -c user.email=practice@example.com commit -q -m "초기 코드")
done
# 실습 전용 Codex 프로필 (codex -p ev-practice 로 실행할 때만 적용, 평소 설정은 그대로)
CH="${CODEX_HOME:-$HOME/.codex}"; mkdir -p "$CH"
cp "$HERE/codex-profile/ev-practice.config.toml" "$CH/ev-practice.config.toml"
echo
echo "완료: $DEST"
echo "  API 서버:  cd $DEST/api && npm start     (http://localhost:4000)"
echo "  웹 화면:   cd $DEST/web && npm start     (http://localhost:3000)"
echo "  Codex:     cd $DEST && codex -p ev-practice"

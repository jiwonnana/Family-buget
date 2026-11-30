#!/usr/bin/env bash
# 사용법: ./deploy.sh jiwonnana/Family-buget
# index.html 등을 push하고 GitHub Pages를 켠 뒤 URL을 검증합니다.
set -u
REPO="${1:-jiwonnana/Family-buget}"
OWNER="${REPO%%/*}"
NAME="${REPO##*/}"
cd "$(dirname "$0")" || exit 1
GITID=(-c user.name="송지원" -c user.email="jiwonnana@users.noreply.github.com")

if ! gh api "/repos/$REPO" >/dev/null 2>&1; then
  echo "ERR: 저장소 $REPO 가 없습니다. GitHub에서 먼저 만들어 주세요."
  exit 2
fi

git remote remove origin 2>/dev/null
git remote add origin "https://github.com/$REPO.git"

if git fetch -q origin main 2>/dev/null && git rev-parse --verify -q origin/main >/dev/null; then
  git reset -q --soft origin/main
fi
git add -A
git "${GITID[@]}" commit -q -m "우리집 가계부: 부부 실시간 공유 가계부" || true

# Pages 소스가 gh-pages 브랜치로 잡혀 있을 수 있어 두 브랜치를 함께 올린다.
git branch -f gh-pages HEAD
if ! git push -u origin main 2>&1 | tail -3 || ! git push -f origin gh-pages 2>&1 | tail -2; then
  echo "ERR_PUSH: push 실패 (Pickle GitHub 연결이 이 저장소를 포함하는지 확인 필요)"
  exit 3
fi

pages_out=$(gh api -X POST "/repos/$REPO/pages" \
  -f "source[branch]=main" -f "source[path]=/" 2>&1) && pages_ok=1 || pages_ok=0
if [ "$pages_ok" != "1" ]; then
  case "$pages_out" in
    *"already enabled"*|*"409"*) pages_ok=1 ;;
    *) pages_out=$(gh api -X PUT "/repos/$REPO/pages" \
         -f "source[branch]=main" -f "source[path]=/" 2>&1) && pages_ok=1 || pages_ok=0 ;;
  esac
fi
[ "$pages_ok" = "1" ] || echo "WARN_PAGES: Pages 자동 활성화 실패 → 저장소 Settings > Pages 에서 branch main / (root) 로 켜기: $pages_out"

URL="https://${OWNER}.github.io/${NAME}/"
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$URL")
  echo "try $i: $code $URL"
  if [ "$code" = "200" ]; then
    echo "OK: $URL"
    exit 0
  fi
  sleep 5
done
echo "TIMEOUT: 페이지가 아직 200이 아닙니다. $URL"
echo "build: $(gh api "/repos/$REPO/pages/builds/latest" --jq '.status + " / " + (.error.message // "-")' 2>&1)"
exit 4

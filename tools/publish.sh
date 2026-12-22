#!/usr/bin/env bash
# 公開するページを site/ に作る。安定版は、stable ブランチの sha に書かれたコミットから作り直す
# (まだ一度も昇格させていなければ、安定版も試作版と同じ中身になる)
set -euo pipefail
npm ci --ignore-scripts
node tools/build.js
stable=dist/index.html
code=0; git ls-remote --exit-code origin refs/heads/stable >/dev/null || code=$?
[ $code -eq 0 ] || [ $code -eq 2 ] || { echo '安定版の場所を確かめられないので、公開をやめます' >&2; exit 1; }     # 2: まだない
if [ $code -eq 0 ]; then
  git fetch --quiet --depth 1 origin refs/heads/stable
  sha=$(git show FETCH_HEAD:sha)
  git fetch --quiet --depth 1 origin "$sha"
  git worktree add --quiet --detach .stable "$sha"
  (cd .stable && npm ci --ignore-scripts && node tools/build.js)
  stable=.stable/dist/index.html
fi
node tools/site.js "$stable" dist/index.html "$(TZ=Asia/Tokyo git log -1 --date=format-local:%m/%d --format='%cd %h')"

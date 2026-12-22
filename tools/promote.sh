#!/usr/bin/env bash
# 安定版にするコミットを、stable ブランチの sha というファイルに書く。過去の昇格は履歴に残る
#   bash tools/promote.sh [コミット]
set -euo pipefail
sha=$(git rev-parse --verify "${1:-HEAD}^{commit}")
git merge-base --is-ancestor "$sha" HEAD || { echo "mainにないコミットは昇格できません: $sha" >&2; exit 1; }
if [ -n "${GH_TOKEN:-}" ]; then
  ok=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/main.yml/runs?head_sha=$sha&status=success&per_page=1" --jq .total_count)
  [ "$ok" -gt 0 ] || { echo "このコミットは、テストと公開に成功した記録がありません: $sha" >&2; exit 1; }
fi
parent=()
code=0; git ls-remote --exit-code origin refs/heads/stable >/dev/null || code=$?
[ $code -eq 0 ] || [ $code -eq 2 ] || { echo '安定版の場所を確かめられないので、やめます' >&2; exit 1; }     # 2: まだない
if [ $code -eq 0 ]; then
  git fetch --quiet origin refs/heads/stable
  parent=(-p "$(git rev-parse FETCH_HEAD)")
fi
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
tree=$(printf '100644 blob %s\tsha\n' "$(echo "$sha" | git hash-object -w --stdin)" | git mktree)
commit=$(git commit-tree "$tree" ${parent[@]+"${parent[@]}"} -m "安定版: $(git log -1 --format='%h %s' "$sha")")
git push --quiet origin "$commit:refs/heads/stable"
echo "安定版にしました: $sha"

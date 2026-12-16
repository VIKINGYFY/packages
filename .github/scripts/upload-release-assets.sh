#!/usr/bin/env bash

set -euo pipefail

: "${GITHUB_REPOSITORY:?}"
: "${RELEASE_TAG:?}"
: "${RELEASE_ID:?}"
(( $# > 0 )) || { echo '没有待上传的发布文件。' >&2; exit 1; }

declare -A expected=()
for file in "$@"; do
	checksum="$(sha256sum -- "$file")"
	expected["${file##*/}"]="sha256:${checksum%% *}"
done

# GitHub 可能已完成部分上传，甚至只丢失了最后一次响应。
# 每轮从远端重新核对，避免 --clobber 删除已成功上传的文件。
assets_url="repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID/assets?per_page=100"
max_attempts=4
for (( attempt=0; attempt<=max_attempts; attempt++ )); do
	if (( attempt )); then sleep "$((1 << attempt))"; fi
	if ! assets="$(gh api --paginate "$assets_url" \
		--jq '.[] | [.name, .state, .digest] | @tsv')"; then
		continue
	fi

	declare -A uploaded=() existing=()
	while IFS=$'\t' read -r name state digest; do
		[[ -n "$name" ]] || continue
		existing["$name"]=1
		[[ "$state" == uploaded ]] || continue
		uploaded["$name"]="$digest"
	done <<< "$assets"

	pending=()
	for file in "$@"; do
		name="${file##*/}"
		[[ "${uploaded[$name]:-}" != "${expected[$name]}" ]] || continue
		if [[ "$name" == *.zip && -v "uploaded[$name]" ]]; then
			printf '同名整合包校验不一致，保留已有文件：%s\n' "$name" >&2
			exit 1
		fi
		pending+=("$file")
	done
	if (( ${#pending[@]} == 0 )); then
		printf '已验证 %d 个发布文件的 SHA256。\n' "$#"
		exit 0
	fi

	# 最后一轮仅确认上次操作的结果。
	(( attempt < max_attempts )) || break
	for file in "${pending[@]}"; do
		name="${file##*/}"
		flags=()
		if [[ -v "existing[$name]" ]]; then flags+=(--clobber); fi
		printf '上传 %s（第 %d 轮）\n' "$name" "$((attempt + 1))"
		if ! gh release upload "$RELEASE_TAG" "$file" --repo "$GITHUB_REPOSITORY" "${flags[@]}"; then
			printf '上传未确认，稍后重新核对：%s\n' "${file##*/}" >&2
			break
		fi
	done
done

printf '未能验证全部发布文件：%s\n' "$RELEASE_TAG" >&2
exit 1

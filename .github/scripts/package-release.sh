#!/usr/bin/env bash
# Shared metadata for ImmortalWrt APK and Armbian DEB releases.
# Both publishers source ci-common.sh first.

release_init() {
	local system="$1" format="$2" platform="$3"
	: "${GITHUB_REPOSITORY:?}" "${SOURCE_SHA:?}"
	ci_require_commit_sha "$SOURCE_SHA" || return 1
	RELEASE_TITLE="$system $format 软件包（$platform）"
	export RELEASE_TAG="${format,,}-packages-${platform,,}"
	ARCHIVE_PREFIX="${system,,}-$RELEASE_TAG"
	export RELEASE_ENDPOINT="repos/$GITHUB_REPOSITORY/releases"
}

release_archive_name() {
	local today revision=1 file
	today="$(TZ=Asia/Shanghai date +%Y%m%d)"
	while IFS= read -r file; do
		if [[ "$file" =~ ^$ARCHIVE_PREFIX-$today-r([1-9][0-9]*)\.zip$ ]] &&
			(( BASH_REMATCH[1] >= revision )); then
			revision=$((BASH_REMATCH[1] + 1))
		fi
	done
	printf '%s-%s-r%d.zip\n' "$ARCHIVE_PREFIX" "$today" "$revision"
}

release_notes() {
	local architecture="$1" target="$2" packages="$3" archive="$4"
	printf '%s\n\n' "$RELEASE_TITLE"
	printf -- '- 构建目标：%s\n' "$target"
	printf -- '- 软件包架构：%s\n' "$architecture"
	printf -- '- 固定标签：%s\n' "$RELEASE_TAG"
	printf -- '- 本次编译：%s\n' "$packages"
	printf -- '- 源提交：%s\n' "$SOURCE_SHA"
	printf -- '- 最新整合包：%s\n\n' "$archive"
	printf '每个软件包仅保留最新版本。ZIP 包含全部最新软件包和 SHA256SUMS 校验清单。\n'
}

release_summary() {
	local archive="$1"
	printf '已发布 %s · %s\n' "$RELEASE_TITLE" "$archive"
	if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
		printf '### [%s](https://github.com/%s/releases/tag/%s)\n\n最新整合包 %s\n' \
			"$RELEASE_TITLE" "$GITHUB_REPOSITORY" "$RELEASE_TAG" "$archive" >> "$GITHUB_STEP_SUMMARY"
	fi
}

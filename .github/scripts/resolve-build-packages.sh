#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ci-common.sh
source "$SCRIPT_DIR/ci-common.sh"

EVENT_NAME="${1:-${GITHUB_EVENT_NAME:-workflow_dispatch}}"
BEFORE_SHA="${2:-}"
REQUESTED_PACKAGES="${3:-}"
SOURCE_SHA="${4:-${SOURCE_SHA:-${GITHUB_SHA:-}}}"

PACKAGE_FORMAT="${5:-all}"
case "$PACKAGE_FORMAT" in
	all|apk|deb) ;;
	*) printf '不支持的软件包格式 %s\n' "$PACKAGE_FORMAT" >&2; exit 2 ;;
esac

case "$EVENT_NAME" in
	push|workflow_dispatch) ;;
	*)
		printf '不支持的编译触发事件：%s\n' "$EVENT_NAME" >&2
		exit 2
		;;
esac

ci_require_commit_sha "$SOURCE_SHA"
git -C "$CI_REPO_ROOT" cat-file -e "$SOURCE_SHA^{commit}"

temp_dir="$(mktemp -d)"
trap 'rm -rf -- "$temp_dir"' EXIT
ci_discover_packages > "$temp_dir/packages"
mapfile -t all_packages < "$temp_dir/packages"
selected_packages=()

select_all() {
	selected_packages=("${all_packages[@]}")
}

# 自动更新显式传入本次变更包；只有手动运行且留空时才编译全部。
if [[ -n "$REQUESTED_PACKAGES" ]]; then
	IFS=',' read -ra requested <<< "$REQUESTED_PACKAGES"
	for package in "${requested[@]}"; do
		package="${package//[[:space:]]/}"
		[[ -n "$package" ]] || continue
		if ! printf '%s\n' "${all_packages[@]}" | grep -Fqx "$package"; then
			printf '未知软件包目录：%s\n' "$package" >&2
			exit 1
		fi
		selected_packages+=("$package")
	done
elif [[ "$EVENT_NAME" == workflow_dispatch ]]; then
	select_all
else
	if [[ -z "$BEFORE_SHA" ]] || [[ "$BEFORE_SHA" =~ ^0+$ ]]; then
		select_all
	else
		ci_require_commit_sha "$BEFORE_SHA"
		if ! git -C "$CI_REPO_ROOT" cat-file -e "$BEFORE_SHA^{commit}" 2>/dev/null; then
			printf '推送前的提交不可用，编译全部软件包。\n' >&2
			select_all
		else
			git -C "$CI_REPO_ROOT" diff --name-only "$BEFORE_SHA" "$SOURCE_SHA" > "$temp_dir/changed-files"
			removed_package=false
			git -C "$CI_REPO_ROOT" ls-tree -r --name-only "$BEFORE_SHA" |
				awk -F / 'NF == 2 && $2 == "Makefile" && $1 !~ /^\./ { print $1 }' |
				sort -u > "$temp_dir/old-packages"
			mapfile -t old_packages < "$temp_dir/old-packages"
			for package in "${old_packages[@]}"; do
				if ! printf '%s\n' "${all_packages[@]}" | grep -Fqx "$package"; then
					removed_package=true
					break
				fi
			done

			if [[ "$removed_package" == true ]]; then
				select_all
			else
				sed -E '/^(axonhub|magpie)\/armbian\//d' "$temp_dir/changed-files" |
					ci_packages_from_paths > "$temp_dir/changed-packages"
				mapfile -t selected_packages < "$temp_dir/changed-packages"
			fi
		fi
	fi
fi

# Keep APK and DEB selections independent. A change to a shared helper
# can affect a DEB even when its gateway Makefile did not change.
printf '%s\n' "${selected_packages[@]}" | sed '/^$/d' | sort -u > "$temp_dir/selected-packages"
mapfile -t apk_packages < "$temp_dir/selected-packages"
deb_packages=()
for package in axonhub magpie; do
	[[ -f "$CI_REPO_ROOT/$package/armbian/$package.service" ]] || continue
	if ! grep -Fxq "$package" "$temp_dir/selected-packages"; then
		[[ -f "$temp_dir/changed-files" ]] || continue
		grep -Eq -e "^$package/armbian/" \
			-e '^armbian/(build\.sh|prerm|postrm)$' \
			-e '^\.github/scripts/build-deb-packages\.sh$' \
			-e '^luci-app-axonhub/root/usr/libexec/axonhub-random-port$' \
			-e "^luci-app-$package/root/usr/libexec/$package-(find-storage|storage)$" \
			"$temp_dir/changed-files" || continue
	fi
	deb_packages+=("$package")
done

case "$PACKAGE_FORMAT" in
	apk) deb_packages=() ;;
	deb)
		if [[ -n "$REQUESTED_PACKAGES" && ${#apk_packages[@]} -ne ${#deb_packages[@]} ]]; then
			echo 'Armbian DEB 仅支持 axonhub 和 magpie。' >&2
			exit 1
		fi
		apk_packages=()
		;;
esac

# Both reusable workflows receive the source SHA and a JSON package list.
apk_json="$(jq -cn --args '$ARGS.positional' "${apk_packages[@]}")"
deb_json="$(jq -cn --args '$ARGS.positional' "${deb_packages[@]}")"
{
	printf 'source_sha=%s\n' "$SOURCE_SHA"
	printf 'apk_packages=%s\n' "$apk_json"
	printf 'deb_packages=%s\n' "$deb_json"
} >> "${GITHUB_OUTPUT:-/dev/stdout}"

if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
	apk_display="$(ci_format_csv "$(ci_join_csv "${apk_packages[@]}")")"
	deb_display="$(ci_format_csv "$(ci_join_csv "${deb_packages[@]}")")"
	{
		printf '### 本次编译\n\n'
		printf '| 平台 | 格式 | 架构 | 软件包 |\n| --- | --- | --- | --- |\n'
		printf '| ImmortalWrt | APK | ARM64、AMD64 | %s |\n' "${apk_display:-无}"
		printf '| Armbian | DEB | ARM64 | %s |\n' "${deb_display:-无}"
	} >> "$GITHUB_STEP_SUMMARY"
fi

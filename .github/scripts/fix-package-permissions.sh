#!/usr/bin/env bash

set -euo pipefail
shopt -s nullglob

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ci-common.sh
source "$SCRIPT_DIR/ci-common.sh"
REPO_ROOT="$CI_REPO_ROOT"

cd "$REPO_ROOT"

if (( $# > 0 )); then
	PACKAGE_DIRS=("$@")
else
	temp_file="$(mktemp)"
	trap 'rm -f -- "$temp_file"' EXIT
	ci_discover_packages > "$temp_file"
	mapfile -t PACKAGE_DIRS < "$temp_file"
fi

for package_dir in "${PACKAGE_DIRS[@]}"; do
	package_dir="${package_dir%/}"
	[[ -f "$package_dir/Makefile" ]] || {
		echo "Package Makefile not found: $package_dir/Makefile" >&2
		exit 1
	}

	executable_dirs=(
		"$package_dir/root/bin"
		"$package_dir/root/sbin"
		"$package_dir/root/usr/bin"
		"$package_dir/root/usr/sbin"
		"$package_dir/root/usr/libexec"
		"$package_dir/root/etc/hotplug.d"
		"$package_dir/root/etc/init.d"
		"$package_dir/root/etc/uci-defaults"
		"$package_dir/root/etc/"*/scripts
	)

	for directory in "${executable_dirs[@]}"; do
		[[ -d "$directory" ]] || continue
		find "$directory" -type d -exec chmod 0755 {} +
		find "$directory" -type f ! -perm /111 -print0 |
			while IFS= read -r -d '' file; do
				# scripts 目录也存放供 import 加载的 UCode 模块，仅入口脚本需要执行权限。
				if [[ "$file" == "$package_dir"/root/etc/*/scripts/*.uc ]]; then
					prefix="$(head -c 2 -- "$file")"
					[[ "$prefix" == '#!' ]] || continue
				fi
				printf '%s\n' "$file"
				chmod 0755 -- "$file"
			done
	done
done

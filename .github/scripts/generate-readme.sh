#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ci-common.sh
source "$SCRIPT_DIR/ci-common.sh"

cd "$CI_REPO_ROOT"
output="${1:-README.md}"
temp_file="$(mktemp)"
trap 'rm -f -- "$temp_file"' EXIT

repo_url="$(git remote get-url origin 2>/dev/null || true)"
repo_url="${repo_url%.git}"

source_override() {
	local package_dir="$1"
	local metadata="$CI_REPO_ROOT/.github/package-sources.tsv"

	[[ -f "$metadata" ]] || return 0
	awk -F '\t' -v package="$package_dir" '$1 == package { print $2; exit }' \
		"$metadata"
}

normalize_source_url() {
	local url="$1"

	url="${url%%\?*}"
	if [[ "$url" =~ ^https://codeload\.github\.com/([^/]+)/([^/]+)/ ]]; then
		printf 'https://github.com/%s/%s\n' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}"
	elif [[ "$url" =~ ^https://github\.com/([^/]+)/([^/]+) ]]; then
		printf 'https://github.com/%s/%s\n' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]%.git}"
	else
		printf '%s\n' "$url"
	fi
}

package_source_url() {
	local package_dir="$1"
	local makefile="$CI_REPO_ROOT/$package_dir/Makefile"
	local override source_url package_url go_pkg sibling dependency dependencies

	override="$(source_override "$package_dir")"
	[[ -z "$override" ]] || {
		printf '%s\n' "$override"
		return
	}

	if [[ "$package_dir" == luci-app-* ]]; then
		sibling="${package_dir#luci-app-}"
		if [[ -f "$CI_REPO_ROOT/$sibling/Makefile" ]]; then
			package_source_url "$sibling"
			return
		fi
		dependencies="$(awk '{
			while (match($0, /\+[A-Za-z0-9._+-]+/)) {
				print substr($0, RSTART + 1, RLENGTH - 1)
				$0 = substr($0, RSTART + RLENGTH)
			}
		}' "$makefile" | sort -u)" || return 1
		while IFS= read -r dependency; do
			[[ -n "$dependency" ]] || continue
			if [[ -f "$CI_REPO_ROOT/$dependency/Makefile" ]]; then
				package_source_url "$dependency"
				return
			fi
		done <<< "$dependencies"
	fi

	source_url="$(sed -n 's/^PKG_SOURCE_URL:=//p' "$makefile" | head -n1)"
	if [[ "$source_url" == http* ]]; then
		source_url="$(normalize_source_url "$source_url")"
		if [[ -n "$source_url" && "$source_url" != "$repo_url" ]]; then
			printf '%s\n' "$source_url"
			return
		fi
	fi

	package_url="$(sed -n 's/^[[:space:]]*URL:=//p' "$makefile" | head -n1)"
	if [[ "$package_url" == http* ]]; then
		printf '%s\n' "${package_url%/}"
		return
	fi

	go_pkg="$(ci_make_value "$package_dir" GO_PKG)"
	if [[ "$go_pkg" == github.com/*/* ]]; then
		printf 'https://%s\n' "$go_pkg"
		return
	fi

	printf '%s\n' "$repo_url"
}

source_label() {
	local url="$1"
	local label

	if [[ "$url" =~ ^https?://github\.com/([^/]+)/([^/]+) ]]; then
		label="${BASH_REMATCH[1]}/${BASH_REMATCH[2]}"
	else
		label="${url#*://}"
		label="${label%%/*}"
	fi
	printf '[%s](%s)' "$label" "$url"
}

plugin_description() {
	local package_dir="$1"

	case "$package_dir" in
		luci-app-axonhub)
			printf 'axonhub 核心的 LuCI 管理界面与 OpenWrt 集成。\n'
			;;
		luci-app-magpie)
			printf 'Magpie AI 网关的 LuCI 管理界面与 OpenWrt 集成。\n'
			;;
		luci-app-gecoosac)
			printf 'gecoosac 核心的 LuCI 管理界面与 OpenWrt 集成。\n'
			;;
		luci-app-homeproxy)
			printf 'sing-box 核心的 LuCI 管理界面与 OpenWrt 集成。\n'
			;;
		luci-app-wolultra)
			printf 'wol 功能的 LuCI 管理界面与 OpenWrt 集成。\n'
			;;
		luci-app-upnp)
			printf 'UPnP IGD、PCP/NAT-PMP 端口映射管理与状态查看。\n'
			;;
		*)
			printf '%s 的 LuCI 管理界面与 OpenWrt 集成。\n' \
				"${package_dir#luci-app-}"
			;;
	esac
}

ci_discover_packages > "$temp_file"
mapfile -t package_dirs < "$temp_file"

{
	echo '# 高质量<免费>交流群'
	echo
	echo '[IPQ技术讨论群](https://qm.qq.com/q/v7nMhzB4oU)'
	echo
	echo '# 高质量<付费>中转站'
	echo
	echo '[Krill-Code](https://www.krill-code.com/register?invite=959NHQCZGT)'
	echo
	echo '# imm-packages · AI Edition'
	echo
	cat <<-'MARKDOWN'
	本仓库维护 OpenWrt / ImmortalWrt 插件和核心软件包，同时为 Armbian Resolute 提供 AxonHub 和 Magpie。软件包按个人使用需求适配，并借助 AI 完成维护、审计和自动化。

	## 软件包下载

	| 软件包 | 构建目标 | 软件包架构 |
	| --- | --- | --- |
	| [ImmortalWrt APK 软件包（ARM64）](https://github.com/VIKINGYFY/packages/releases/tag/apk-packages-arm64) | ImmortalWrt SDK `qualcommax/ipq60xx` | `aarch64_cortex-a53` |
	| [ImmortalWrt APK 软件包（AMD64）](https://github.com/VIKINGYFY/packages/releases/tag/apk-packages-amd64) | ImmortalWrt SDK `x86/64` | `x86_64` |
	| [Armbian DEB 软件包（ARM64）](https://github.com/VIKINGYFY/packages/releases/tag/deb-packages-arm64) | Armbian Resolute | `arm64` |

	每个发布页仅保留各软件包的最新版本和一份最新 ZIP 整合包。ZIP 内含 `SHA256SUMS`。Armbian 用户可参阅[安装与 SSH 管理](armbian/README.md)。

	## 插件简介

	| 插件 | 版本 | 简介 | 源码来源 |
	| --- | --- | --- | --- |
	MARKDOWN
	for package_dir in "${package_dirs[@]}"; do
		name="$(ci_package_name "$package_dir")"
		[[ "$name" == luci-app-* ]] || continue
		version="$(ci_package_version "$package_dir")"
		description="$(plugin_description "$package_dir")"
		source_url="$(package_source_url "$package_dir")"
		printf "| \`%s\` | \`%s\` | %s | %s |\n" \
			"$name" "$version" "$description" "$(source_label "$source_url")"
	done
	echo
	echo '## 核心与依赖来源'
	echo
	echo '| 软件包 | 版本 | 源码来源 |'
	echo '| --- | --- | --- |'
	for package_dir in "${package_dirs[@]}"; do
		name="$(ci_package_name "$package_dir")"
		[[ "$name" != luci-app-* ]] || continue
		version="$(ci_package_version "$package_dir")"
		source_url="$(package_source_url "$package_dir")"
		package_names_output="$(ci_package_names "$package_dir")" || exit 1
		while IFS= read -r name; do
			printf "| \`%s\` | \`%s\` | %s |\n" \
				"$name" "$version" "$(source_label "$source_url")"
		done <<< "$package_names_output"
	done
	echo
	cat <<-'MARKDOWN'
	## 自动维护与手动编译

	[每日维护](.github/workflows/Daily-Maintenance-Queue.yml)汇总本轮成功更新的软件包，使用最后一次成功提交统一编译。没有软件包更新时跳过编译。手动运行每日维护时可关闭 `build_packages`，只更新源码。

	- [每日清理 CI 缓存与运行记录](.github/workflows/Cleanup-CI-History.yml) 按保留规则删除过期缓存、超出份数的缓存和旧运行记录。
	- [每周清空 CI 构建缓存](.github/workflows/Cache-Clean.yml) 清空本仓库全部 Actions 缓存，保留运行记录。

	在 GitHub Actions 选择「统一编译并发布软件包」，可以指定格式 `format`、软件包目录 `packages` 和源提交 `source_sha`。多个目录用逗号分隔，留空编译所选格式的全部软件包。

	| 格式 | 编译范围 | 工作流 |
	| --- | --- | --- |
	| `all` | 按软件包支持的格式分别编译 APK 和 DEB | [Build-Packages.yml](.github/workflows/Build-Packages.yml) |
	| `apk` | ImmortalWrt ARM64、AMD64，按各目录的 Makefile 发现软件包 | [Build-APK-Packages.yml](.github/workflows/Build-APK-Packages.yml) |
	| `deb` | Armbian ARM64，支持 `axonhub` 和 `magpie` | [Build-DEB-Packages.yml](.github/workflows/Build-DEB-Packages.yml) |

	使用 `all` 编译 `axonhub,magpie` 会生成两个平台的安装包。仅需 Armbian 版本时选择 `deb`。软件包版本、LuCI 插件列表和下载入口由[生成脚本](.github/scripts/generate-readme.sh)维护。

	MARKDOWN
	echo '## License'
	echo
	echo '本仓库自有的 CI、脚本、文档及未另行声明的原创内容采用 [MIT License](LICENSE)。各插件、核心程序和预置第三方资源继续遵循其目录或上游项目声明的许可证。'
} > "$temp_file"

mv -f -- "$temp_file" "$output"
trap - EXIT

#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob
export LC_ALL=C

: "${GITHUB_REPOSITORY:?}" "${SOURCE_SHA:?}"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ci-common.sh
source "$script_dir/ci-common.sh"
ci_require_commit_sha "$SOURCE_SHA"
input="$(realpath "${1:?Missing DEB directory}")"
export RELEASE_TAG=deb-packages-arm64
title='Armbian DEB 软件包（ARM64）'
endpoint="repos/$GITHUB_REPOSITORY/releases"
prefix=armbian-deb-packages-arm64
today="$(TZ=Asia/Shanghai date +%Y%m%d)"
revision=1
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
cd "$work"

verify_deb() {
	local file="$1" package="$2"
	sha256sum "$file" | cmp - "$file.sha256"
	[[ "$(dpkg-deb -f "$file" Package)" == "$package" ]]
	[[ "$(dpkg-deb -f "$file" Architecture)" == arm64 ]]
	[[ "$file" == "${package}_$(dpkg-deb -f "$file" Version)_arm64.deb" ]]
}

# Check this run's artifacts before changing any release assets.
deb_pattern='^(axonhub|magpie)_([0-9]{8}-r[1-9][0-9]*)_arm64\.deb$'
declare -A selected=() latest=() digest=()
built=()
for path in "$input"/*.deb; do
	file="${path##*/}"
	[[ "$file" =~ $deb_pattern ]] || { echo "无效的文件名 $file" >&2; exit 1; }
	package="${BASH_REMATCH[1]}"
	[[ ! -v "selected[$package]" ]] || { echo "重复的软件包 $package" >&2; exit 1; }
	cp "$path" "$path.sha256" .
	verify_deb "$file" "$package"
	selected[$package]="$file"
	built+=("$package")
done
(( ${#built[@]} )) || { echo '没有可发布的 DEB。' >&2; exit 1; }

# Snapshot the existing assets. Nothing outside this snapshot is pruned.
: > assets.tsv
if release_id="$(gh api "$endpoint/tags/$RELEASE_TAG" --jq '.id' 2>lookup.err)"; then
	gh api --paginate "$endpoint/$release_id/assets?per_page=100" \
		--jq '.[] | [.id, .name, .state, .digest] | @tsv' > assets.tsv
else
	grep -q 'HTTP 404' lookup.err || { cat lookup.err >&2; exit 1; }
	release_id=''
fi

while IFS=$'\t' read -r id file state hash; do
	if [[ "$file" =~ ^$prefix-$today-r([1-9][0-9]*)\.zip$ ]]; then
		if (( BASH_REMATCH[1] >= revision )); then revision=$((BASH_REMATCH[1] + 1)); fi
	fi
	[[ "$state" == uploaded && "$file" =~ $deb_pattern ]] || continue
	package="${BASH_REMATCH[1]}"
	version="${BASH_REMATCH[2]}"
	digest[$file]="$hash"
	if [[ ! -v "latest[$package]" ]] || dpkg --compare-versions "$version" gt "${latest[$package]}"; then
		latest[$package]="$version"
	fi
done < assets.tsv

# Keep the other gateway on partial updates. Never roll back a newer release.
assets=()
for package in axonhub magpie; do
	if [[ -v "selected[$package]" ]]; then
		file="${selected[$package]}"
		if [[ -v "latest[$package]" ]] &&
			dpkg --compare-versions "$(dpkg-deb -f "$file" Version)" lt "${latest[$package]}"; then
			echo "拒绝回退 $package，已发布 ${latest[$package]}。" >&2
			exit 1
		fi
	else
		[[ -v "latest[$package]" ]] || { echo "缺少 $package，请先选择 all 构建两个包。" >&2; exit 1; }
		file="${package}_${latest[$package]}_arm64.deb"
		gh release download "$RELEASE_TAG" --repo "$GITHUB_REPOSITORY" --pattern "$file" --dir .
		sha256sum "$file" > "$file.sha256"
		[[ "sha256:$(cut -d' ' -f1 "$file.sha256")" == "${digest[$file]}" ]]
		verify_deb "$file" "$package"
		selected[$package]="$file"
	fi
	assets+=("$file" "$file.sha256")
done

archive="$prefix-$today-r$revision.zip"
sha256sum -- *.deb > SHA256SUMS
zip -9 -q "$archive" -- *.deb SHA256SUMS
unzip -tq "$archive"

if [[ -z "$release_id" ]]; then
	gh release create "$RELEASE_TAG" --repo "$GITHUB_REPOSITORY" --target "$SOURCE_SHA" \
		--latest=false --title "$title" --notes '正在上传并校验软件包。'
	release_id="$(gh api "$endpoint/tags/$RELEASE_TAG" --jq '.id')"
fi
export RELEASE_ID="$release_id"
"$script_dir/upload-release-assets.sh" "${assets[@]}" "$archive"

{
	echo 'Armbian DEB 软件包固定发布。'
	echo
	echo '平台：ARM64'
	echo '架构：arm64'
	echo '系统：Armbian Resolute'
	echo "固定标签：$RELEASE_TAG"
	echo "本次编译：$(ci_format_csv "$(ci_join_csv "${built[@]}")")"
	echo "源提交：$SOURCE_SHA"
	echo "最新整合包：$archive"
	echo
	echo '每个网关仅保留最新 DEB 和对应的 SHA256 文件。'
	echo 'ZIP 包含 AxonHub、Magpie 和 SHA256SUMS 校验清单。'
	echo
	echo "[安装与 SSH 管理](https://github.com/$GITHUB_REPOSITORY/blob/main/armbian/README.md)"
} > notes.md
gh release edit "$RELEASE_TAG" --repo "$GITHUB_REPOSITORY" --title "$title" --notes-file notes.md --prerelease=false

# Only remove superseded files after both packages, checksums and ZIP are verified.
while IFS=$'\t' read -r id file _; do
	deb="${file%.sha256}"
	if [[ "$deb" =~ $deb_pattern ]]; then
		[[ "${selected[${BASH_REMATCH[1]}]}" != "$deb" ]] || continue
	elif [[ ! "$file" =~ ^$prefix-[0-9]{8}-r[1-9][0-9]*\.zip$ ]]; then
		continue
	fi
	gh api --method DELETE "$endpoint/assets/$id"
done < assets.tsv
echo "已发布 $archive"

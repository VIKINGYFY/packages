#!/usr/bin/env bash

set -euo pipefail

: "${PLATFORM_NAME:?}" "${ARCHITECTURE:?}" "${SDK_TARGET:?}" "${PACKAGES_DISPLAY:?}"
case "$PLATFORM_NAME" in ARM64|AMD64) ;; *) exit 2 ;; esac
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=ci-common.sh
source "$script_dir/ci-common.sh"
# shellcheck source=package-release.sh
source "$script_dir/package-release.sh"
release_init ImmortalWrt APK "$PLATFORM_NAME"

input="$(realpath "${1:?Missing APK directory}")"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/bundle"

assets=()
while IFS=$'\t' read -r file _; do
	[[ "$file" == *.apk && "$file" != */* && -f "$input/$file" ]]
	assets+=("$input/$file")
done < "$input/APK-MANIFEST.tsv"
(( ${#assets[@]} > 0 ))

if ! release_id="$(gh api "$RELEASE_ENDPOINT/tags/$RELEASE_TAG" --jq '.id' 2>"$work/lookup.err")"; then
	grep -q 'HTTP 404' "$work/lookup.err" || { cat "$work/lookup.err" >&2; exit 1; }
	gh release create "$RELEASE_TAG" --repo "$GITHUB_REPOSITORY" --target "$SOURCE_SHA" \
		--title "$RELEASE_TITLE" --notes '正在上传并校验软件包。'
	release_id="$(gh api "$RELEASE_ENDPOINT/tags/$RELEASE_TAG" --jq '.id')"
fi
export RELEASE_ID="$release_id"
gh api --paginate "$RELEASE_ENDPOINT/$RELEASE_ID/assets?per_page=100" \
	--jq '.[] | [.id, .name] | @tsv' > "$work/assets.tsv"
archive="$(cut -f2 "$work/assets.tsv" | release_archive_name)"

"$script_dir/upload-release-assets.sh" "${assets[@]}"
"$script_dir/prune-apk-release.sh" "$RELEASE_TAG" 1 "$work/latest.tsv"
while IFS=$'\t' read -r _ file _; do
	gh release download "$RELEASE_TAG" --repo "$GITHUB_REPOSITORY" \
		--pattern "$file" --dir "$work/bundle"
done < "$work/latest.tsv"

(
	cd "$work/bundle"
	sha256sum -- *.apk > SHA256SUMS
	zip -9 -q "$work/$archive" -- *.apk SHA256SUMS
)
"$script_dir/upload-release-assets.sh" "$work/$archive"
release_notes "$ARCHITECTURE" "ImmortalWrt SDK $SDK_TARGET" "$PACKAGES_DISPLAY" "$archive" > "$work/notes.md"
gh release edit "$RELEASE_TAG" --repo "$GITHUB_REPOSITORY" --title "$RELEASE_TITLE" \
	--notes-file "$work/notes.md" --prerelease=false

while IFS=$'\t' read -r id file; do
	[[ "$file" == "$ARCHIVE_PREFIX-"*.zip && "$file" != "$archive" ]] || continue
	gh api --method DELETE "$RELEASE_ENDPOINT/assets/$id"
done < "$work/assets.tsv"
release_summary "$archive"

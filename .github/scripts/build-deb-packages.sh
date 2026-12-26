#!/usr/bin/env bash
# Build one Armbian gateway from the same pinned source and patches as its APK.
set -euo pipefail
shopt -s nullglob
export LC_ALL=C
umask 022

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
common="$repo/armbian"
name="${1:-}"
case "$name" in
	axonhub) title=AxonHub ;;
	magpie) title=Magpie ;;
	*) echo 'Usage: build-deb-packages.sh {axonhub|magpie} OUTPUT_DIR [SOURCE_ARCHIVE]' >&2; exit 2 ;;
esac
pkg="$repo/$name"
here="$pkg/armbian"
output="$(realpath -m "${2:?Missing output directory}")"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
src="$work/src"
root="$work/deb"
bin="$root/usr/libexec/$name"
doc="$root/usr/share/doc/$name"
mkdir -p "$src" "$output" "$root/DEBIAN" "$bin" "$doc"

make_value() {
	sed -n "s/^$1:=//p" "$pkg/Makefile"
}
version="$(make_value PKG_VERSION)-r$(make_value PKG_RELEASE)"
commit="$(make_value PKG_SOURCE_VERSION)"
hash="$(make_value PKG_HASH)"
url="$(make_value PKG_SOURCE_URL)"
url="${url%/tar.gz/*}"
[[ "$version" =~ ^[0-9]{8}-r[0-9]+$ && "$commit" =~ ^[0-9a-f]{40}$ && "$hash" =~ ^[0-9a-f]{64}$ ]]
[[ "$url" =~ ^https://codeload\.github\.com/[^/]+/$name$ ]]
archive="${3:-$work/$name.tar.gz}"
if [[ -z "${3:-}" ]]; then
	curl -fsSL --retry 3 "$url/tar.gz/$commit" -o "$archive"
fi
printf '%s  %s\n' "$hash" "$archive" | sha256sum -c -
tar -xzf "$archive" --strip-components=1 -C "$src"
for patch_file in "$pkg"/patches/*.patch; do
	patch -d "$src" -p1 --batch --forward --fuzz=0 < "$patch_file"
done

build_frontend() (
	cd "$src/frontend"
	manager="$(node -p 'require("./package.json").packageManager')"
	[[ "$manager" =~ ^pnpm@[0-9]+\.[0-9]+\.[0-9]+$ ]]
	if ! command -v pnpm >/dev/null || [[ "pnpm@$(pnpm --version)" != "$manager" ]]; then
		npm install --prefix "$work/tools" --no-fund --no-audit --ignore-scripts "$manager"
		export PATH="$work/tools/node_modules/.bin:$PATH"
	fi
	export CI=true HUSKY=0
	pnpm install --frozen-lockfile --prefer-offline
	pnpm run build
	test -s dist/index.html
	cp -a dist/. "$src/internal/server/static/dist/"
)

cd "$src"
install -m644 LICENSE "$doc/copyright"
printf 'https://github.com/%s/commit/%s\n' "${url#https://codeload.github.com/}" "$commit" > "$doc/source"
case "$name" in
	axonhub)
		build_frontend
		module="$(make_value GO_PKG)"
		target=./cmd/axonhub
		tags="$(make_value GO_PKG_TAGS)"
		flags="-X $module/internal/build.Version=$version -X $module/internal/build.Commit=$commit"
		install -m644 NOTICE "$doc/"
		install -m644 llm/LICENSE "$doc/LICENSE-llm"
		install -m644 llm/bedrock/NOTICE "$doc/NOTICE-bedrock"
		storage=axonhub-find-storage
		;;
	magpie)
		test -s internal/gui/assets/app.js
		target=.
		tags=nogui,grpcnotrace
		flags="-X main.version=$version"
		install -m644 THIRD_PARTY_NOTICES "$doc/"
		storage=magpie-storage
		;;
esac

CGO_ENABLED=0 GOOS=linux GOARCH=arm64 GOARM64=v8.0 go build \
	-mod=readonly -trimpath -buildvcs=false -tags "$tags" \
	-ldflags "-s -w $flags" -o "$bin/$name" "$target"
readelf -h "$bin/$name" | grep -E 'Machine: +AArch64'
if readelf -l "$bin/$name" | grep 'INTERP'; then
	echo 'Expected a static ARM64 executable' >&2
	exit 1
fi

install -d "$root/usr/lib/systemd/system"
install -m644 "$here"/*.service "$here"/*.timer "$root/usr/lib/systemd/system/"
install -Dm644 "$here/$name.default" "$root/usr/share/$name/$name.default"
if [[ "$name" == magpie ]]; then printf '%s\n' "$version" > "$root/usr/share/magpie/version"; fi
install -Dm755 "$here/$name" "$root/usr/bin/$name"
install -m755 "$here/run" "$bin/"
install -m755 "$repo/luci-app-$name/root/usr/libexec/$storage" "$bin/find-storage"
install -m755 "$repo/luci-app-axonhub/root/usr/libexec/axonhub-random-port" "$bin/random-port"
install -m755 "$here/postinst" "$root/DEBIAN/"
for script in prerm postrm; do
	sed "s/@PACKAGE@/$name/g" "$common/$script" > "$root/DEBIAN/$script"
	chmod 755 "$root/DEBIAN/$script"
done
cat > "$root/DEBIAN/control" <<CONTROL
Package: $name
Version: $version
Architecture: arm64
Section: net
Priority: optional
Maintainer: VIKINGYFY <viking.yfy@qq.com>
Depends: ca-certificates, tzdata, systemd, init-system-helpers, adduser, iproute2, util-linux, curl
Installed-Size: $(du -sk "$root/usr" | cut -f1)
Homepage: https://github.com/${url#https://codeload.github.com/}
Description: $title AI gateway for Armbian Resolute
 Includes the web console and a systemd service with local storage.
CONTROL

cd "$output"
deb="${name}_${version}_arm64.deb"
dpkg-deb --root-owner-group -Zxz -z3 --build "$root" "$deb"
[[ "$(dpkg-deb -f "$deb" Version)" == "$version" ]]
[[ "$(dpkg-deb -f "$deb" Architecture)" == arm64 ]]
sha256sum "$deb" > "$deb.sha256"
sha256sum -c "$deb.sha256"

include $(TOPDIR)/rules.mk

PKG_NAME:=axonhub
PKG_VERSION:=20261217
PKG_RELEASE:=1
PKG_SOURCE_VERSION:=f2a04f0ae9fce3f8cef76f270c28ecffa2d6fd80

PKG_SOURCE:=$(PKG_NAME)-$(PKG_SOURCE_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/looplj/axonhub/tar.gz/$(PKG_SOURCE_VERSION)?
PKG_HASH:=0a90280c4402ec56a5781996e20814f81427c1263e2902ccbf942ff38ac60c12
PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_SOURCE_VERSION)

PKG_LICENSE:=Apache-2.0 AND LGPL-3.0-only
PKG_LICENSE_FILES:=LICENSE
PKG_MAINTAINER:=VIKINGYFY

PKG_BUILD_DEPENDS:=golang/host node/host node-pnpm/host
PKG_BUILD_PARALLEL:=1
PKG_BUILD_FLAGS:=no-mips16

GO_PKG:=github.com/looplj/axonhub
GO_PKG_BUILD_PKG:=$(GO_PKG)/cmd/axonhub
GO_PKG_LDFLAGS_X:= \
	$(GO_PKG)/internal/build.Version=$(PKG_VERSION)-r$(PKG_RELEASE) \
	$(GO_PKG)/internal/build.Commit=$(PKG_SOURCE_VERSION)
GO_PKG_TAGS:=nomsgpack

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/$(PKG_NAME)
  SECTION:=net
  CATEGORY:=Network
  SUBMENU:=Web Servers/Proxies
  TITLE:=AxonHub AI gateway ($(PKG_VERSION))
  URL:=https://github.com/looplj/axonhub
  DEPENDS:=@(aarch64||x86_64||loongarch64) +ca-bundle +zoneinfo-core +zoneinfo-asia
endef

define Package/$(PKG_NAME)/description
  AxonHub is an all-in-one AI gateway with an embedded management interface,
  API format translation, request tracing and provider load balancing.
endef

define Build/Compile
	( \
		set -e; \
		export PNPM_HOME="$(PKG_BUILD_DIR)/.pnpm-home"; \
		cd "$(PKG_BUILD_DIR)/frontend"; \
		pnpm install --frozen-lockfile; \
		pnpm run build; \
		cd "$(PKG_BUILD_DIR)"; \
		rm -rf internal/server/static/dist; \
		mkdir -p internal/server/static/dist; \
		cp -a frontend/dist/. internal/server/static/dist/; \
	)
	$(call GoPackage/Build/Compile)
endef

define Package/$(PKG_NAME)/install
	$(call GoPackage/Package/Install/Bin,$(1))
endef

$(eval $(call BuildPackage,$(PKG_NAME)))

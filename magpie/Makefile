include $(TOPDIR)/rules.mk

PKG_NAME:=magpie
PKG_VERSION:=20261224
PKG_RELEASE:=1
PKG_SOURCE_VERSION:=256b7a8769cf7fba64fe33085f606fc6c040b497

PKG_SOURCE:=$(PKG_NAME)-$(PKG_SOURCE_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/yetone/magpie/tar.gz/$(PKG_SOURCE_VERSION)?
PKG_HASH:=317de8bb8f1494e1b9f94b9b914e2fefc07d8f36e83701066cc765492075ce38
PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_SOURCE_VERSION)

PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE THIRD_PARTY_NOTICES
PKG_MAINTAINER:=VIKINGYFY
PKG_BUILD_DEPENDS:=golang/host
PKG_BUILD_PARALLEL:=1
PKG_BUILD_FLAGS:=no-mips16

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/golang/golang-package.mk

define Package/magpie
  SECTION:=net
  CATEGORY:=Network
  SUBMENU:=Web Servers/Proxies
  TITLE:=Magpie AI gateway ($(PKG_VERSION))
  URL:=https://github.com/yetone/magpie
  DEPENDS:=@(aarch64||x86_64) +ca-bundle +zoneinfo-core +zoneinfo-asia
  USERID:=magpie:magpie
endef

define Package/magpie/description
  AI gateway with an embedded web interface, provider routing, subscription
  management and streaming protocol translation.
endef

# Build in the source tree to keep embedded assets and local module replacements.
# A non-release version leaves binary upgrades to the OpenWrt package manager.
define Build/Compile
	cd $(PKG_BUILD_DIR) && $(GO_PKG_VARS) CGO_ENABLED=0 \
		go build $(GO_MOD_ARGS) -mod=readonly -buildvcs=false -trimpath \
		-tags nogui,grpcnotrace \
		-ldflags "-s -w -X main.version=$(PKG_VERSION)-r$(PKG_RELEASE)" \
		-o magpie .
endef

define Package/magpie/install
	$(INSTALL_DIR) $(1)/usr/bin $(1)/usr/share/licenses/magpie
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/magpie $(1)/usr/bin/
	$(INSTALL_DIR) $(1)/usr/share/magpie
	printf '%s\n' "$(PKG_VERSION)-r$(PKG_RELEASE)" > $(1)/usr/share/magpie/version
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/LICENSE $(PKG_BUILD_DIR)/THIRD_PARTY_NOTICES $(1)/usr/share/licenses/magpie/
endef

$(eval $(call BuildPackage,magpie))

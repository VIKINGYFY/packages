include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-magpie
PKG_VERSION:=20261224
PKG_RELEASE:=5
PKG_PO_VERSION:=$(PKG_VERSION)-r$(PKG_RELEASE)

LUCI_TITLE:=LuCI support for Magpie
LUCI_DEPENDS:=+luci-base +magpie
LUCI_PKGARCH:=all

define Package/$(PKG_NAME)/conffiles
/etc/config/magpie
endef

include $(TOPDIR)/feeds/luci/luci.mk

#
# Copyright 2025-2026 Rafał Wabik - IceG - From eko.one.pl forum
#
# MIT License.
#

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-diskmanager
PKG_VERSION:=20261201
PKG_RELEASE:=40
PKG_PO_VERSION:=$(PKG_VERSION)-r$(PKG_RELEASE)
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE
LUCI_TITLE:=Disk Manager
LUCI_MAINTAINER:=Rafał Wabik <4Rafal@gmail.com>
LUCI_URL:=https://github.com/4IceG/luci-app-mini-diskmanager
LUCI_DESCRIPTION:=Interface for managing disk partitions and filesystems in OpenWrt.
LUCI_DEPENDS:=+luci-base +block-mount +blkid +flock +jshn +lsblk +parted +partx-utils +sfdisk +wipefs
LUCI_PKGARCH:=all

# LuCI versions module URLs by firmware, so version view assets with the package.
define Build/Prepare/luci-app-diskmanager
	$(SED) 's/"path": "\(diskmanager\|diskmanager-settings\)"/"path": "\1-$(PKG_PO_VERSION)"/' \
		$(PKG_BUILD_DIR)/root/usr/share/luci/menu.d/luci-app-diskmanager.json
	cd $(PKG_BUILD_DIR)/htdocs/luci-static/resources && \
		$(SED) 's/diskmanager-overview\.css/diskmanager-overview-$(PKG_PO_VERSION).css/' view/diskmanager.js && \
		$(SED) 's/diskmanager-settings\.css/diskmanager-settings-$(PKG_PO_VERSION).css/' view/diskmanager-settings.js && \
		$(SED) 's/diskmanager\.\(smart\|partitions\) as/diskmanager.\1-$(PKG_PO_VERSION) as/' view/diskmanager.js && \
		mv diskmanager/smart.js diskmanager/smart-$(PKG_PO_VERSION).js && \
		mv diskmanager/partitions.js diskmanager/partitions-$(PKG_PO_VERSION).js && \
		mv view/diskmanager.js view/diskmanager-$(PKG_PO_VERSION).js && \
		mv view/diskmanager-settings.js view/diskmanager-settings-$(PKG_PO_VERSION).js && \
		mv diskmanager-overview.css diskmanager-overview-$(PKG_PO_VERSION).css && \
		mv diskmanager-settings.css diskmanager-settings-$(PKG_PO_VERSION).css
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature

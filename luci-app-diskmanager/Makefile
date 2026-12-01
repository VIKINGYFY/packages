#
# Copyright 2025-2026 Rafał Wabik - IceG - From eko.one.pl forum
#
# MIT License.
#

include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-diskmanager
PKG_VERSION:=20261201
PKG_RELEASE:=8
PKG_PO_VERSION:=$(PKG_VERSION)-r$(PKG_RELEASE)
PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=LICENSE
LUCI_TITLE:=Disk Manager
LUCI_MAINTAINER:=Rafał Wabik <4Rafal@gmail.com>
LUCI_URL:=https://github.com/4IceG/luci-app-mini-diskmanager
LUCI_DESCRIPTION:=Interface for managing disk partitions and filesystems in OpenWrt.
LUCI_DEPENDS:=+luci-base +block-mount +blkid +flock +jshn +lsblk +parted +wipefs
LUCI_PKGARCH:=all

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature

# 高质量<免费>交流群

[IPQ技术讨论群](https://qm.qq.com/q/v7nMhzB4oU)

# 高质量<付费>中转站

[Krill-Code](https://www.krill-code.com/register?invite=959NHQCZGT)

# imm-packages · AI Edition

这是一个个人自用的 OpenWrt/ImmortalWrt 插件分享仓库。插件以实际使用需求为导向，并借助 AI 完成维护、适配、审计和自动化，因此统一标记为 **AI Edition**。

## 软件包下载

- [ARM64 软件包](https://github.com/VIKINGYFY/packages/releases/tag/apk-packages-arm64)
- [AMD64 软件包](https://github.com/VIKINGYFY/packages/releases/tag/apk-packages-amd64)
- [AxonHub · Armbian Resolute ARM64（DEB）](https://github.com/VIKINGYFY/packages/releases/tag/axonhub-armbian-resolute-arm64)
- [Magpie · Armbian Resolute ARM64（DEB）](https://github.com/VIKINGYFY/packages/releases/tag/magpie-armbian-resolute-arm64)
- [Armbian 安装与 SSH 管理](armbian/README.md)

## 插件简介

| 插件 | 版本 | 简介 | 源码来源 |
| --- | --- | --- | --- |
| `luci-app-axonhub` | `20261225-r1` | axonhub 核心的 LuCI 管理界面与 OpenWrt 集成。 | [looplj/axonhub](https://github.com/looplj/axonhub) |
| `luci-app-diskmanager` | `20261203-r1` | diskmanager 的 LuCI 管理界面与 OpenWrt 集成。 | [4IceG/luci-app-mini-diskmanager](https://github.com/4IceG/luci-app-mini-diskmanager) |
| `luci-app-gecoosac` | `20261016-r1` | gecoosac 核心的 LuCI 管理界面与 OpenWrt 集成。 | [www.cnrouter.com](http://www.cnrouter.com) |
| `luci-app-homeproxy` | `20261216-r4` | sing-box 核心的 LuCI 管理界面与 OpenWrt 集成。 | [VIKINGYFY/packages](https://github.com/VIKINGYFY/packages) |
| `luci-app-magpie` | `20261225-r1` | Magpie AI 网关的 LuCI 管理界面与 OpenWrt 集成。 | [yetone/magpie](https://github.com/yetone/magpie) |
| `luci-app-upnp` | `20261121-r7` | UPnP IGD、PCP/NAT-PMP 端口映射管理与状态查看。 | [immortalwrt/luci](https://github.com/immortalwrt/luci/tree/master/applications/luci-app-upnp) |
| `luci-app-wolultra` | `20261016-r1` | wol 功能的 LuCI 管理界面与 OpenWrt 集成。 | [VIKINGYFY/packages](https://github.com/VIKINGYFY/packages) |

## 核心与依赖来源

| 软件包 | 版本 | 源码来源 |
| --- | --- | --- |
| `axonhub` | `20261226-r1` | [looplj/axonhub](https://github.com/looplj/axonhub) |
| `gecoosac` | `2.2.20251015-r1` | [www.cnrouter.com](http://www.cnrouter.com) |
| `magpie` | `20261226-r1` | [yetone/magpie](https://github.com/yetone/magpie) |
| `miniupnpd-nftables` | `20261223-r2` | [miniupnp/miniupnp](https://github.com/miniupnp/miniupnp) |
| `miniupnpd-iptables` | `20261223-r2` | [miniupnp/miniupnp](https://github.com/miniupnp/miniupnp) |
| `sing-box` | `1.15.0_beta6-r1` | [SagerNet/sing-box](https://github.com/SagerNet/sing-box) |

## 自动维护

CI 每日逐项检查上游并分别提交更新；仅在本次新提交涉及软件包时，才触发一次统一编译和发布。无更新时不触发编译，也不将已有提交计为本次更新。

支持手动运行更新检查并选择是否编译，也可独立手动编译指定提交和软件包。

每周一 01:30（UTC+8）独立清空全部 CI 缓存，计划在每日 02:00 维护前执行，避免旧缓存长期累积。

软件包目录通过 Makefile 自动发现；新增或删除软件包后，构建范围和发布资产清理会自动调整，LuCI 插件列表也会自动更新。

APK 发布按 ARM64 和 AMD64 分开维护；每个包名仅保留最新版本，并提供包含各软件包最新版的整合包。

## License

本仓库自有的 CI、脚本、文档及未另行声明的原创内容采用 [MIT License](LICENSE)。各插件、核心程序和预置第三方资源继续遵循其目录或上游项目声明的许可证。

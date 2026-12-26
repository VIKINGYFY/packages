# 高质量<免费>交流群

[IPQ技术讨论群](https://qm.qq.com/q/v7nMhzB4oU)

# 高质量<付费>中转站

[Krill-Code](https://www.krill-code.com/register?invite=959NHQCZGT)

# imm-packages · AI Edition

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
| `magpie` | `20261227-r1` | [yetone/magpie](https://github.com/yetone/magpie) |
| `miniupnpd-nftables` | `20261223-r2` | [miniupnp/miniupnp](https://github.com/miniupnp/miniupnp) |
| `miniupnpd-iptables` | `20261223-r2` | [miniupnp/miniupnp](https://github.com/miniupnp/miniupnp) |
| `sing-box` | `1.15.0_beta6-r1` | [SagerNet/sing-box](https://github.com/SagerNet/sing-box) |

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

## License

本仓库自有的 CI、脚本、文档及未另行声明的原创内容采用 [MIT License](LICENSE)。各插件、核心程序和预置第三方资源继续遵循其目录或上游项目声明的许可证。

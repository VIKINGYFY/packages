# Armbian DEB 软件包（ARM64）

适用于使用 systemd 的 64 位 Armbian Resolute。AxonHub 和 Magpie 可以单独安装，也可以在同一台设备上运行。每个网关使用独立的系统用户和数据目录。

## 安装和登录

在 [Armbian DEB 软件包（ARM64）](https://github.com/VIKINGYFY/packages/releases/tag/deb-packages-arm64) 下载所需的 `.deb` 和同名 `.deb.sha256` 文件。把文件放到板子上的空目录，进入该目录后执行对应的一组命令。

也可以下载最新 ZIP 整合包。解压后先运行 `sha256sum -c SHA256SUMS` 校验两个安装包，再执行下方所需的安装和启动命令。

```sh
sha256sum -c axonhub_*_arm64.deb.sha256
sudo apt install ./axonhub_*_arm64.deb
sudo axonhub enable
```

```sh
sha256sum -c magpie_*_arm64.deb.sha256
sudo apt install ./magpie_*_arm64.deb
sudo magpie enable
```

新安装的服务默认关闭。`enable` 会立即启动并设置开机自启。只想本次运行时执行 `sudo axonhub` 或 `sudo magpie`。命令在后台启动服务，输出访问地址和配置路径后返回 SSH 提示符。

- **AxonHub** 在浏览器打开输出的登录地址，首次使用时创建管理员。请在可信局域网完成初始化。管理界面和 API 使用同一个端口。
- **Magpie** 使用两个不同的端口。运行 `sudo magpie key` 查看 Web 密钥，粘贴到登录页。它只用于管理页面。调用网关 API 时使用在管理页面创建的网关密钥。Web 密钥保存在 `/run/magpie/web.key`，服务 restart 时保留，关机或单独停止服务后下次启动会重新生成。

## SSH 管理

| 操作 | AxonHub | Magpie |
| --- | --- | --- |
| 查看版本、运行状态、开机自启、地址和路径 | `sudo axonhub status` | `sudo magpie status` |
| 修改配置 | `sudoedit /etc/default/axonhub` | `sudoedit /etc/default/magpie` |
| 重启使配置生效 | `sudo axonhub restart` | `sudo magpie restart` |
| 停止服务 | `sudo axonhub stop` | `sudo magpie stop` |
| 取消开机自启，保持当前运行状态 | `sudo axonhub disable` | `sudo magpie disable` |

运行状态和开机自启分别显示。在彩色终端中，「运行中」和「开启」显示为绿色，「已停止」和「关闭」显示为红色。输出到文件或管道时使用纯文本。设置 `NO_COLOR=1` 也可关闭颜色。

首次安装会选择空闲端口并保存，升级时保留本机配置。启动时根据默认路由选择主 IPv4 地址。多网卡设备可把 `AXONHUB_SERVER_HOST` 或 `MAGPIE_SERVER_HOST` 从 `auto` 改为指定的局域网 IPv4。DHCP 地址变动后重启服务即可重新识别。默认使用 HTTP，请勿直接映射到公网。

两者默认使用 `GOMAXPROCS=4` 和 `GOMEMLIMIT=512MiB`。数据优先存放在符合各自 OpenWrt 规则的持久化挂载卷。没有合适的外置卷时使用 `/var/lib/axonhub` 或 `/var/lib/magpie`。外置卷未挂载时服务拒绝启动，避免误建空数据库。卸载保留数据目录。

AxonHub 默认使用 SQLite WAL，连接池上限 10，空闲上限 5。初始化时使用数据目录下的 `payloads` 保存请求内容。每小时检查历史清理，默认保留 1 天。应用日志写入数据目录下的 `axonhub.log`，每天 03:00 清理。Magpie 默认不转发包含登录链接的服务输出。两个管理命令均不跟随日志。

## 本地编译

在仓库根目录使用 Bash、curl、GNU tar、patch、Go、binutils 和 dpkg-deb 构建。AxonHub 还需要 Node.js 26 和 npm，构建脚本会在临时目录安装源码指定的 pnpm 版本。命令的第三个参数可传入已下载的源码归档。无论源码来自本地还是下载，构建前都会检查 Makefile 中的 SHA256。

```sh
armbian/build.sh axonhub /tmp/gateway-debs
armbian/build.sh magpie /tmp/gateway-debs
```

## 自动维护与手动编译

每日维护发现网关更新时，由[统一编译工作流](../.github/workflows/Build-Packages.yml)调用 [Armbian DEB 工作流](../.github/workflows/Build-DEB-Packages.yml)。两个网关可并行编译，全部选中任务成功后统一发布一次。

手动编译时，在 GitHub Actions 选择「统一编译并发布软件包」，格式选 `deb`。软件包目录填写 `axonhub` 或 `magpie`，留空编译两个网关。指定源提交时填写完整 SHA。使用 `all` 会同时编译对应的 ImmortalWrt APK。

固定标签为 `deb-packages-arm64`。每个网关仅保留最新 DEB 和对应的 SHA256 文件，另保留一份最新整合包 `armbian-deb-packages-arm64-YYYYMMDD-rN.zip`。只更新一个网关时，整合包沿用另一个网关已发布的最新版本。整合包按上海日期独立编号，同日递增。

# Disk Manager

从 LuCI「系统 → 磁盘管理器」查看磁盘布局、分区、挂载点和 S.M.A.R.T. 信息。「配置」页列出可选的存储驱动和文件系统工具，并可查看最近一次操作日志。

- GPT 和 MBR 数据盘支持创建、删除、扩容及清除分区表。清除分区表只移除磁盘签名。
- 插件按设备上的格式化程序提供 Ext2、Ext3、Ext4、F2FS、Btrfs、FAT16、FAT32、NTFS、exFAT 和 Swap 选项。挂载需要相应的文件系统驱动。扩容支持 Ext2/Ext3/Ext4 和 Btrfs。
- 插件提供临时挂载，支持 `/mnt`、`/media`、`/srv` 和 `/opt` 下的目录。开机挂载和 extroot 通过 LuCI 的「挂载点」页面配置。
- 内置 eMMC 的分区表及系统分区受保护。GPT 分区名为 `storage` 的数据分区可挂载、卸载和格式化。

基于 4IceG 的 Mini Disk Manager，采用 MIT 许可证。[上游源码 4b2b733](https://github.com/4IceG/luci-app-mini-diskmanager/tree/4b2b7332896063ef888f34da2187c3cc6f366037)

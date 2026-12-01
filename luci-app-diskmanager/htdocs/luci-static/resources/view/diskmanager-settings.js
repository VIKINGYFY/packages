'use strict';
'require view';
'require rpc';
'require ui';

// Copyright 2025-2026 Rafał Wabik (IceG)
// SPDX-License-Identifier: MIT

const object = 'diskmanager';
const packages = rpc.declare({ object, method: 'packages', reject: true });
const operationLog = rpc.declare({ object, method: 'operation_log', reject: true });
const clearLog = rpc.declare({ object, method: 'clear_log', reject: true });

async function readLog() {
	const result = await operationLog();
	if (result.error)
		throw new Error(result.error);
	return result.log ?? '';
}

const groups = [
	[_('USB Drivers'), ['kmod-usb-core', 'kmod-usb-storage', 'kmod-usb-storage-uas', 'kmod-usb-storage-extras', 'kmod-usb2', 'kmod-usb3']],
	[_('NVMe Drivers'), ['kmod-nvme', 'libnvme']],
	[_('ATA/SATA Drivers'), ['kmod-ata-core', 'kmod-ata-ahci', 'kmod-scsi-core']],
	[_('S.M.A.R.T. Tools'), ['smartmontools', 'smartmontools-drivedb', 'nvme-cli']],
	[_('Linux file systems'), ['kmod-fs-ext4', 'e2fsprogs', 'resize2fs', 'tune2fs', 'kmod-fs-f2fs', 'mkf2fs', 'f2fsck', 'kmod-fs-btrfs', 'btrfs-progs', 'swap-utils']],
	[_('Windows file systems'), ['kmod-fs-vfat', 'kmod-nls-cp437', 'kmod-nls-iso8859-1', 'dosfstools', 'kmod-fs-ntfs3', 'ntfs-3g', 'ntfs-3g-utils', 'kmod-fs-exfat', 'exfat-mkfs', 'exfat-fsck']]
];

return view.extend({
	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	async load() {
		const [data, log] = await Promise.all([packages(), readLog()]);
		if (data.error)
			throw new Error(data.error);
		return [data, log];
	},

	render([data, latest]) {
		const installed = new Set(data.installed.trim().split(/\s+/));
		const log = E('textarea', {
			class: 'cbi-input-textarea mdm-log', id: 'mdm-log', readonly: true, rows: 12,
			'aria-label': _('Disk Manager Log')
		}, latest);
		const refresh = async () => {
			try {
				log.value = await readLog();
			}
			catch (error) {
				ui.addNotification(null, E('p', {}, error.message), 'error');
			}
		};
		const manager = data.manager === 'opkg' ? 'opkg' : 'package-manager';
		const buttons = [
			E('button', { class: 'btn', click: ui.createHandlerFn(this, refresh) }, _('Refresh')),
			E('button', {
				class: 'btn',
				click: () => {
					const url = URL.createObjectURL(new Blob([log.value], { type: 'text/plain' }));
					E('a', { href: url, download: 'diskmanager.log' }).click();
					window.setTimeout(() => URL.revokeObjectURL(url), 1000);
				}
			}, _('Download'))
		];
		if (L.hasViewPermission()) {
			buttons.push(E('button', {
				class: 'btn cbi-button-negative',
				click: ui.createHandlerFn(this, async () => {
					try {
						const result = await clearLog();
						if (!result.success)
							throw new Error(result.error);
						await refresh();
					}
					catch (error) {
						ui.addNotification(null, E('p', {}, error.message), 'error');
					}
				})
			}, _('Clear')));
		}
		return E([
			E('link', { rel: 'stylesheet', href: L.resource('diskmanager.css') }),
			E('link', { rel: 'stylesheet', href: L.resource('diskmanager-settings.css') }),
			E('section', { class: 'cbi-section mdm-settings', 'aria-labelledby': 'mdm-settings-title' }, [
				E('h2', { id: 'mdm-settings-title' }, _('Configuration')),
				E('h3', {}, _('Packages & Drivers')),
				E('div', { class: 'mdm-settings-groups' }, groups.map(([label, names]) => E('details', {}, [
					E('summary', {}, label),
					E('ul', {}, names.map((name) => E('li', {}, [
						E('span', {}, name + ' · '),
						installed.has(name) ? E('span', { class: 'mdm-package-installed' }, _('Installed')) : E('a', {
							href: L.url('admin/system/' + manager) + '?query=' + encodeURIComponent(name),
							target: '_blank', rel: 'noopener'
						}, _('Install…'))
					])))
				]))),
				E('h3', {}, _('Disk Manager Log')), log,
				E('div', { class: 'right mdm-actions' }, buttons)
			])
		]);
	}
});

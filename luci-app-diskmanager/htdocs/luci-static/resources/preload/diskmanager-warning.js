'use strict';
'require baseclass';
'require poll';
'require rpc';
'require session';
'require ui';

// SPDX-License-Identifier: MIT

const readWarnings = rpc.declare({ object: 'diskmanager', method: 'partition_warnings', reject: true });
const moduleName = 'preload.diskmanager-warning';

return baseclass.extend({
	__init__() {
		// The overview also loads this module for sessions that cached the preload list.
		const preloads = session.getLocalData('preload');
		if (Array.isArray(preloads) && !preloads.includes(moduleName))
			session.setLocalData('preload', [...preloads, moduleName]);
		poll.add(() => this.update(), 10);
		this.update();
	},

	async update() {
		let state;
		try {
			state = await readWarnings();
		}
		catch (error) {
			// The current LuCI user may have no access to Disk Manager.
			return;
		}
		const signature = JSON.stringify(state.warnings);
		if (signature === this.signature)
			return;
		this.signature = signature;
		this.banner?.remove();
		if (!state.warnings?.length)
			return;
		const items = state.warnings.map(({ device, kind }) => E('p', {}, kind === 'reboot' ?
			_('%s: Partition changes will take effect after reboot. Verify the new partition table before rebooting. An incorrect layout can brick the device.').format(device) :
			_('%s: A protected partition was formatted on this disk. Formatting takes effect immediately. Verify the changes before rebooting.').format(device)));
		this.banner = ui.addNotification(_('Disk Manager Warning'), E('div', { role: 'alert' }, items), 'warning');
		this.banner.id = 'diskmanager-global-warning';
	}
});

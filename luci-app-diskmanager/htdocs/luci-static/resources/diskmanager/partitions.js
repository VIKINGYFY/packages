'use strict';
'require baseclass';

// SPDX-License-Identifier: MIT

const MiB = 2 ** 20;

function sector(value) {
	return Number(String(value).replace(/s$/, ''));
}

function layout(geometry, disk, states, usableLbas, pending) {
	const label = geometry?.label;
	const sectorSize = geometry?.['logical-sector-size'] ?? 512;
	const prefix = /\d$/.test(disk.name) ? disk.name + 'p' : disk.name;
	const entries = geometry?.partitions ?? [];
	const extended = entries.find((entry) => entry.type === 'extended');
	const devices = new Map((disk.children ?? []).filter((entry) => entry.type === 'part')
		.map((entry) => [Number(entry.partn), entry]));
	const rows = [];
	for (const entry of entries) {
		let start = sector(entry.start);
		let end = sector(entry.end);
		if (entry.type === 'free' && usableLbas) {
			start = Math.max(start, usableLbas.first);
			end = Math.min(end, usableLbas.last);
			if (start > end)
				continue;
		}
		const bytes = (end - start + 1) * sectorSize;
		const inside = Boolean(extended && entry !== extended && start >= sector(extended.start) && end <= sector(extended.end));
		if (entry.type === 'free') {
			const alignment = MiB / sectorSize;
			let aligned = Math.ceil(start / alignment) * alignment;
			if (inside && aligned === start)
				aligned += alignment;
			const available = aligned <= end ? (end - aligned + 1) * sectorSize : 0;
			rows.push({ free: true, inside, start, end, bytes, available, state: {} });
			continue;
		}
		const number = Number(entry.number);
		const current = devices.get(number);
		const state = states?.[current?.name] ?? {};
		const device = pending && !state.identity ? null : current;
		devices.delete(number);
		const row = { number, kind: entry.type, name: entry.name, inside, start, end, bytes, device, state };
		if (pending && !device) {
			row.pendingPath = '/dev/' + prefix + number;
			row.state = label === 'gpt' ? {
				protected: state.protected, system: state.system, running_root: state.running_root
			} : {};
		}
		rows.push(row);
	}
	if (!pending) {
		for (const [number, device] of devices)
			rows.push({ number, device, bytes: device.size, state: states?.[device.name] ?? {} });
	}
	return { rows, sectorSize, label, extended: Boolean(extended) };
}

function path(row) {
	return '/dev/' + row.device.name;
}

function mountpoints(row) {
	return row?.device?.mountpoints?.filter((target) => typeof target === 'string' && target.startsWith('/')) ?? [];
}

function key(seq, row) {
	if (!seq || !row.device || !row.state.identity)
		return null;
	return seq + ':' + row.device.name + ':' + row.state.identity;
}

function system(row) {
	return Boolean(row.state.system || row.device?.ro);
}

function filesystem(row) {
	return row?.device?.fstype || '';
}

function protectedPartition(row) {
	return row.state.protected || row.state.running_root;
}

function selectable(row) {
	return row.free || (row.device && row.state.identity && !row.device.ro && (!system(row) || row.state.running_root));
}

function resizeMaximum(row, layout) {
	const next = layout.rows.find((entry) => entry.free && entry.inside === row.inside && entry.start === row.end + 1);
	return next ? (next.end - row.start + 1) * layout.sectorSize : row.bytes;
}

function mergeBlock(rows, layout) {
	const first = rows[0];
	if (!['primary', 'logical'].includes(first.kind) || rows.some((row) => row.kind !== first.kind))
		return _('Select primary partitions or logical partitions from the same extended partition.');
	if (rows.some((row, index) => index !== 0 && row.start <= rows[index - 1].end))
		return _('The selected partitions overlap.');
	const last = rows[rows.length - 1];
	if (layout.rows.some((row) => !row.free && row.start > first.end && row.start < last.start && !rows.includes(row)))
		return _('An unselected partition is between the selected partitions.');
	if (rows.slice(1).some(system))
		return _('The running rootfs must be the first partition in a merge.');
	return null;
}

function plan(data, diskLayout, selection, unlocked, supported, readOnly) {
	const selected = [...selection].sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
	const single = selected.length === 1 ? selected[0] : null;
	const multiple = selected.length > 1;
	const rows = selected.filter((row) => row.device);
	const permissions = !data ? _('No disk selected.') : readOnly ? _('This session has read-only access.') : null;
	const diskBlock = permissions || (!data.table ? _('The partition table could not be verified.') :
		!data.disk_writable && _('The disk is read-only or in use as a whole device.'));
	const tableBlock = diskBlock || (!data.partitions_editable && (diskLayout.label === 'msdos' ?
		_('Unmount all partitions before editing an MBR disk.') : _('The partition table is not editable.')));
	const isLocked = (row) => protectedPartition(row) && !unlocked.has(key(data?.seq, row));
	const lockable = rows.filter((row) => protectedPartition(row) && selectable(row) && key(data?.seq, row));
	const locked = lockable.filter(isLocked);
	const access = rows.length === 0 ? _('Select one or more partitions.') :
		rows.some((row) => !selectable(row)) ? _('A selected partition is used by the system or is read-only.') :
		rows.some((row) => !key(data?.seq, row)) ? _('Refresh the disk to verify the selected partitions.') :
		rows.some(isLocked) ? _('Unlock the selected protected partitions first.') : null;
	const busy = rows.some((row) => !row.state.running_root && (row.state.busy || mountpoints(row).length)) ?
		_('A selected partition is mounted or in use.') : null;
	const rootOnly = rows.some((row) => row.state.running_root) && _('The running rootfs can only be expanded.');
	const pending = data?.pending_reboot && _('Reboot to activate the new partition table before accessing this disk.');
	const editBlock = tableBlock || access || busy;
	const formatBlock = diskBlock || access || rootOnly || pending || busy;
	const onlyOne = !single?.device && _('Select one partition.');
	const noContainer = rows.some((row) => row.kind === 'extended') ?
		_('An extended partition cannot hold a filesystem.') : null;
	const childOmitted = !editBlock && rows.some((row) => row.kind === 'extended') &&
		diskLayout.rows.some((row) => row.kind === 'logical' && !rows.includes(row));
	const primaryFull = single?.free && !single.inside && diskLayout.label === 'msdos' &&
		diskLayout.rows.filter((row) => row.kind === 'primary' || row.kind === 'extended').length >= 4;

	const blocked = {
		create: permissions || pending || (!single?.free ? _('Select one unallocated region.') :
			!data.create_allowed ? _('The partition table does not allow creating a partition here.') :
			primaryFull ? _('All four MBR primary partition slots are in use.') :
			!data.blank && !single.available && _('The aligned free region is too small.')),
		delete: editBlock || rootOnly || (childOmitted && _('Select all logical partitions inside the extended partition to delete it.')),
		format: formatBlock || noContainer || (!supported.filesystems.length && _('No filesystem formatting tools are installed.')),
		resize: onlyOne || editBlock || noContainer || (rootOnly && resizeMaximum(single, diskLayout) <= single.bytes &&
			_('The running rootfs needs adjacent unallocated space or an adjacent partition to merge.')),
		merge: !multiple ? _('Select at least two partitions to merge.') : editBlock || mergeBlock(rows, diskLayout),
		unlock: diskBlock || (!lockable.length && _('Select a protected partition to unlock or lock.')),
		mount: onlyOne || formatBlock || noContainer ||
			(!filesystem(single) || filesystem(single) === 'swap' ? _('This partition has no mountable filesystem.') : null),
		unmount: onlyOne || permissions || access || rootOnly || (!mountpoints(single).length && _('This partition is not mounted.')),
		wipe: permissions || pending || (!data.wipe_allowed && _('The disk is blank, protected or in use.'))
	};
	let notice = null;
	if (multiple && blocked.merge)
		notice = _('Merge unavailable. %s').format(blocked.merge);
	else if (single)
		notice = single.free ? blocked.create : permissions || access || busy;
	return { selected, single, lockable, locked, blocked, merge: !blocked.merge ? rows : [], notice };
}

return baseclass.extend({ layout, path, mountpoints, key, system, filesystem, protectedPartition, selectable, resizeMaximum, plan });

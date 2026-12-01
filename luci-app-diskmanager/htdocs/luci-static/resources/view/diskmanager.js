'use strict';
'require view';
'require rpc';
'require ui';
'require diskmanager.smart as smart';

// Copyright 2025-2026 Rafał Wabik (IceG)
// SPDX-License-Identifier: MIT

const object = 'diskmanager';
const listDisks = rpc.declare({ object, method: 'list_disks', reject: true });
const diskInfo = rpc.declare({ object, method: 'disk_info', params: ['device'], reject: true });
const capabilities = rpc.declare({ object, method: 'capabilities', reject: true });
const checkOperation = rpc.declare({ object, method: 'check_operation', params: ['id'], reject: true });

function operation(method, fields) {
	const params = ['device', 'seq', ...fields];
	const call = rpc.declare({ object, method, params, reject: true });
	return (request) => call(...params.map((name) => request[name] ?? ''));
}

const formatFields = ['fstype', 'label', 'reserved_space', 'reserved_unit'];
const createPartition = operation('create_partition', ['type', 'start', 'end', 'size', 'layout', ...formatFields]);
const formatPartition = operation('format_partition', ['identity', ...formatFields]);
const deletePartition = operation('delete_partition', ['identity']);
const resizePartition = operation('resize_partition', ['identity', 'new_size']);
const mountPartition = operation('mount_partition', ['identity', 'target', 'options']);
const unmountPartition = operation('unmount_partition', ['identity', 'target']);
const wipeDisk = operation('wipe_disk', []);

const units = { MiB: 2 ** 20, GiB: 2 ** 30, TiB: 2 ** 40 };
const fsNames = {
	ext2: 'Ext2', ext3: 'Ext3', ext4: 'Ext4', f2fs: 'F2FS', btrfs: 'Btrfs',
	vfat: 'FAT32', fat16: 'FAT16', ntfs: 'NTFS', exfat: 'exFAT', swap: 'Swap'
};
const colors = {
	ext2: '#5d8d50', ext3: '#5d8d50', ext4: '#5d8d50', vfat: '#b17435',
	ntfs: '#487bc1', exfat: '#b17435', f2fs: '#8459b7', btrfs: '#995e39', swap: '#a95f73'
};

function humanSize(bytes) {
	if (bytes == null)
		return '–';
	if (bytes === 0)
		return '0 B';
	for (const unit of ['TiB', 'GiB', 'MiB']) {
		if (bytes >= units[unit])
			return '%s %s'.format((bytes / units[unit]).toFixed(2), unit);
	}
	return bytes >= 1024 ? '%s KiB'.format((bytes / 1024).toFixed(1)) : '%s B'.format(bytes);
}

function select(values, attrs = {}) {
	return E('select', Object.assign({ class: 'cbi-input-select' }, attrs), values.map(
		([value, label]) => E('option', { value }, label)
	));
}

function input(id, attrs = {}) {
	return E('input', Object.assign({ id, type: 'text', class: 'cbi-input-text' }, attrs));
}

function field(label, node) {
	return E('div', { class: 'cbi-value mdm-field' }, [
		E('label', { class: 'cbi-value-title', for: node.id }, label),
		E('div', { class: 'cbi-value-field' }, [node])
	]);
}

function confirm(title, body, action, handler, destructive = false) {
	ui.showModal(title, [
		...body,
		E('div', { class: 'right mdm-actions' }, [
			E('button', { class: 'btn', click: ui.hideModal }, _('Cancel')),
			E('button', {
				class: 'btn ' + (destructive ? 'cbi-button-negative' : 'cbi-button-positive'),
				click: ui.createHandlerFn(null, () => {
					try {
						handler();
						ui.hideModal();
					}
					catch (error) {
						ui.addNotification(null, E('p', {}, error.message), 'error');
					}
				})
			}, action)
		])
	]);
}

function filesystemFields(supported, allowUnformatted) {
	const options = supported.filesystems.map((fs) => [fs, fsNames[fs]]);
	if (allowUnformatted)
		options.unshift(['', _('Unformatted')]);
	const fs = select(options, { id: 'mdm-fstype' });
	const label = input('mdm-label', { placeholder: _('Optional') });
	const reserve = input('mdm-reserve', { type: 'number', min: 0, step: 1, value: '5' });
	const unit = select(supported.reserve_blocks ? [['%', '%'], ['MB', 'MiB'], ['GB', 'GiB'], ['TB', 'TiB']] : [['%', '%']]);
	const reserveField = field(_('Reserved space'), reserve);
	unit.setAttribute('aria-label', _('Unit'));
	reserve.parentNode.append(unit);
	const labelField = field(_('Volume label'), label);
	function update() {
		labelField.hidden = !fs.value;
		reserveField.hidden = !/^ext[234]$/.test(fs.value);
	}
	fs.addEventListener('change', update);
	update();
	return {
		fields: [field(_('File system'), fs), labelField, reserveField],
		update,
		values: () => ({
			fstype: fs.value,
			label: fs.value ? label.value : '',
			reserved_space: reserveField.hidden ? '' : reserve.value,
			reserved_unit: reserveField.hidden || reserve.value === '' ? '' : unit.value
		})
	};
}

function sizeField(maximum) {
	const value = input('mdm-size', {
		type: 'number', min: 0, step: 'any', placeholder: _('Use maximum')
	});
	const unit = select(Object.keys(units).map((key) => [key, key]), { 'aria-label': _('Unit') });
	const node = field(_('Size'), value);
	value.parentNode.append(unit);
	return {
		field: node,
		bytes: () => {
			const size = Math.floor(Number(value.value) * units[unit.value]);
			if (value.value === '' && !value.validity.badInput)
				return '';
			if (!Number.isSafeInteger(size) || size <= 0 || (maximum && size > maximum))
				throw new Error(_('Invalid partition size.'));
			return String(size);
		}
	};
}

function partitionLayout(data, disk) {
	const geometry = data ?? {};
	const sector = geometry['logical-sector-size'] ?? 512;
	const raw = geometry.partitions ?? [];
	const extended = raw.find((part) => part.type === 'extended');
	const rows = [];
	for (const part of raw) {
		const start = parseInt(part.start);
		const end = parseInt(part.end);
		const bytes = (end - start + 1) * sector;
		const inside = Boolean(extended && part !== extended && start >= parseInt(extended.start) && end <= parseInt(extended.end));
		if (part.type === 'free') {
			const alignment = units.MiB / sector;
			let first = Math.ceil(start / alignment) * alignment;
			if (inside && first === start)
				first += alignment;
			if (first <= end)
				rows.push({ free: true, inside, start, end, bytes, available: (end - first + 1) * sector });
			continue;
		}
		rows.push({ number: part.number, kind: part.type, name: part.name, flags: part.flags ?? [], inside, start, end, bytes });
	}

	// Use partition numbers for the join. lsblk reports real device nodes and
	// authoritative mountpoints, while Parted also reports extended/free rows.
	for (const part of disk.children ?? []) {
		if (part.type !== 'part')
			continue;
		const row = rows.find((entry) => entry.number === part.partn);
		if (row)
			row.device = part;
		else
			rows.push({ number: part.partn, device: part, bytes: part.size });
	}
	return { rows, sector, label: geometry.label, extended: Boolean(extended) };
}

return view.extend({
	handleSaveApply: null,
	handleSave: null,
	handleReset: null,

	load() {
		return Promise.all([listDisks(), capabilities()]);
	},

	render([data, supported]) {
		this.supported = supported;
		this.running = false;
		this.loading = false;
		this.readOnly = !L.hasViewPermission();
		this.buttons = {};
		this.status = E('p', { role: 'status', 'aria-live': 'polite' });
		this.contents = E('div', { id: 'mdm-disk-info' });
		this.selector = select([], {
			id: 'mdm-disk',
			'aria-label': _('Disk'),
			change: () => this.refreshDisk()
		});
		const toolbar = E('div', { class: 'mdm-actions' }, [
			E('label', { for: 'mdm-disk' }, _('Disk')),
			this.selector,
			this.button('refresh', _('Refresh'), this.refreshDisks),
			this.button('smart', _('S.M.A.R.T. Status'), () => smart.show(this.selector.value))
		]);
		const actions = E('div', { class: 'mdm-actions' }, [
			this.button('mount', _('Mount'), this.showMount),
			this.button('unmount', _('Unmount'), this.showUnmount),
			this.button('create', _('Create'), this.showCreate),
			this.button('resize', _('Expand'), this.showResize),
			this.button('delete', _('Delete'), this.showDelete, 'negative'),
			this.button('format', _('Format'), this.showFormat, 'negative'),
			this.button('wipe', _('Wipe'), this.showWipe, 'negative')
		]);
		this.setDisks(data);
		this.refreshDisk();
		return E([
			E('link', { rel: 'stylesheet', href: L.resource('diskmanager.css') }),
			E('h2', {}, _('Disk Manager')),
			toolbar, actions, this.status, this.contents
		]);
	},

	button(id, label, handler, style = 'action') {
		const node = E('button', {
			id: 'mdm-' + id, class: 'btn cbi-button-' + style, disabled: true,
			click: () => handler.call(this)
		}, label);
		this.buttons[id] = node;
		return node;
	},

	setDisks(data) {
		const previous = this.selector.value || localStorage.getItem('luci-app-diskmanager-selectedDisk');
		const disks = JSON.parse(data.inventory).blockdevices;
		const options = disks.map((disk) => {
			const model = [disk.vendor, disk.model].filter(Boolean).join(' ').trim();
			return E('option', { value: disk.name },
				['/dev/' + disk.name, humanSize(disk.size), model].filter(Boolean).join(' · '));
		});
		this.selector.replaceChildren(...options);
		if (disks.some((disk) => disk.name === previous))
			this.selector.value = previous;
	},

	async refreshDisks() {
		this.loading = true;
		this.updateButtons();
		try {
			const [data, supported] = await Promise.all([listDisks(), capabilities()]);
			this.supported = supported;
			this.setDisks(data);
			await this.refreshDisk();
		}
		catch (error) {
			this.loading = false;
			this.updateButtons();
			ui.addNotification(null, E('p', {}, error.message), 'error');
		}
	},

	async refreshDisk() {
		this.loading = true;
		this.selected = null;
		this.data = null;
		this.layout = null;
		this.contents.replaceChildren();
		this.updateButtons();
		const device = this.selector.value;
		try {
			if (!device) {
				this.contents.append(E('p', {}, _('No supported disks found.')));
				return;
			}
			localStorage.setItem('luci-app-diskmanager-selectedDisk', device);
			this.contents.append(E('p', { class: 'spinning' }, _('Loading disk information...')));
			const data = await diskInfo('/dev/' + device);
			if (data.error)
				throw new Error(data.error);
			const disk = JSON.parse(data.inventory).blockdevices[0];
			this.data = data;
			this.layout = partitionLayout(data.table && JSON.parse(data.table).disk, disk);
			if (data.blank)
				this.layout.rows.push({ free: true, bytes: disk.size });
			this.renderDisk(disk);
		}
		catch (error) {
			this.contents.replaceChildren(E('p', { class: 'alert-message warning' }, error.message));
		}
		finally {
			this.loading = false;
			this.updateButtons();
		}
	},

	renderDisk(disk) {
		const rows = this.layout.rows;
		const bar = E('div', { class: 'mdm-layout', role: 'group', 'aria-label': _('Partition Layout') });
		const tbody = E('tbody');
		const choose = (row) => {
			this.selected = row;
			for (const entry of rows)
				entry.radio.checked = entry === row;
			this.updateButtons();
		};

		for (const row of rows) {
			const device = row.device;
			const name = row.free ? _('Unallocated space') :
				(device ? '/dev/' + device.name : _('Partition %d').format(row.number));
			const flags = device ? this.data.partitions[device.name] ?? {} : {};
			const fstype = this.fsType(row);
			const type = row.free ? _('Unallocated') :
				(row.kind === 'extended' ? _('Extended') : (fsNames[fstype] || fstype || (row.kind === 'logical' ? _('Logical') : _('Primary'))));
			const protectedPart = Boolean(flags.protected || device?.ro);
			row.radio = E('input', {
				type: 'radio', name: 'mdm-partition', value: device?.name || (row.free ? 'free-' + row.start : row.number),
				'aria-label': name,
				change: () => choose(row)
			});
			row.radio.disabled = protectedPart;
			const title = [name, humanSize(row.bytes), protectedPart ? _('Protected') : null].filter(Boolean).join(' · ');
			if (!row.inside) {
				const button = E('button', {
					type: 'button', class: 'mdm-segment', title, 'aria-label': title,
					style: 'flex-grow:' + (row.bytes || 1) + ';background-color:' + (colors[fstype] || 'var(--mdm-segment)'),
					click: () => choose(row)
				});
				button.disabled = protectedPart;
				bar.append(button);
			}
			const label = E('label', { class: 'mdm-device', title }, [
				row.radio,
				E('span', {}, (row.inside ? '↳ ' : '') + name)
			]);
			tbody.append(E('tr', { class: 'tr', 'data-device': device?.name }, [
				E('td', { class: 'td' }, [label]),
				E('td', { class: 'td' }, type),
				E('td', { class: 'td' }, this.mountpoints(row).join(', ') || '–'),
				E('td', { class: 'td' }, device?.label || device?.partlabel || row.name || '–'),
				E('td', { class: 'td mdm-size' }, humanSize(device?.size ?? row.bytes)),
				E('td', { class: 'td mdm-size' }, humanSize(device?.fsused)),
				E('td', { class: 'td mdm-size' }, humanSize(device?.fsavail)),
				E('td', { class: 'td' }, [
					...(row.flags ?? []), ...(protectedPart ? [_('Protected')] : [])
				].join(', ') || '–')
			]));
		}
		if (!rows.length)
			tbody.append(E('tr', { class: 'tr placeholder' },
				[E('td', { class: 'td', colspan: 8 }, _('No partitions found.'))]));

		const headers = [_('Partition'), _('File system'), _('Mount point'), _('Label'), _('Size'), _('Used'), _('Free'), _('Flags')];
		const table = E('table', { class: 'mdm-partitions' }, [
			E('thead', {}, [E('tr', { class: 'tr table-titles' }, headers.map(
				(label, index) => E('th', { class: 'th' + (index >= 4 && index <= 6 ? ' mdm-size' : ''), scope: 'col' }, label)
			))]),
			tbody
		]);
		const children = [];
		if (bar.childElementCount)
			children.push(E('h3', {}, _('Partition Layout')), bar);
		if (disk.fstype)
			children.push(E('p', {}, _('File system') + ' · ' + (fsNames[disk.fstype] || disk.fstype)));
		children.push(E('h3', {}, _('Partitions')), E('div', { class: 'mdm-table-scroll', tabindex: 0, 'aria-label': _('Partitions') }, [table]));
		this.contents.replaceChildren(...children);
	},

	mountpoints(row) {
		return row?.device?.mountpoints?.filter((path) => path?.startsWith('/')) ?? [];
	},

	fsType(row) {
		return row?.device?.fstype || '';
	},

	maxResize(row) {
		const fs = this.fsType(row);
		if (!(this.supported.resize_ext && /^ext[234]$/.test(fs)) && !(this.supported.resize_btrfs && fs === 'btrfs'))
			return 0;
		if (row.end == null)
			return 0;
		const next = this.layout.rows.find((entry) => entry.free && entry.inside === row.inside && entry.start === row.end + 1);
		return next ? (next.end - row.start + 1) * this.layout.sector : row.bytes;
	},

	updateButtons() {
		const row = this.selected;
		const available = !this.running && !this.loading;
		const disk = available && this.data;
		const writable = disk && !this.readOnly;
		const device = row?.device;
		const flags = device ? this.data.partitions[device.name] ?? {} : {};
		const allowed = writable && device && !flags.protected;
		const mounted = this.mountpoints(row).length > 0;
		const inactive = allowed && !device.ro && !flags.busy;
		const table = writable && this.data.table_writable && ['gpt', 'msdos'].includes(this.layout.label);
		this.selector.disabled = !available;
		this.buttons.refresh.disabled = !available;
		this.buttons.smart.disabled = !disk;
		this.buttons.mount.disabled = !(allowed && !flags.busy && row.kind !== 'extended' && this.fsType(row) && this.fsType(row) !== 'swap');
		this.buttons.unmount.disabled = !(allowed && mounted);
		this.buttons.create.disabled = !(row?.free && (table || (writable && this.data.blank)));
		this.buttons.delete.disabled = !(table && inactive);
		this.buttons.format.disabled = !(inactive && row.kind !== 'extended' && this.supported.filesystems.length);
		this.buttons.resize.disabled = !(table && inactive && this.maxResize(row));
		this.buttons.wipe.disabled = !(writable && this.data.table_writable && !this.data.blank);
	},

	request(partition) {
		return {
			device: '/dev/' + (partition?.name ?? this.selector.value),
			seq: this.data.seq,
			identity: partition ? this.data.partitions[partition.name]?.identity : ''
		};
	},

	async run(call, request, progress, success) {
		if (this.running)
			return;
		this.running = true;
		this.status.classList.add('spinning');
		this.status.textContent = progress;
		this.updateButtons();
		try {
			const job = await call(request);
			if (!job.success || !job.id)
				throw new Error(job.error || _('Could not start the disk operation.'));
			let state;
			do {
				await new Promise((resolve) => window.setTimeout(resolve, 700));
				state = await checkOperation(job.id);
			} while (state.running);
			if (state.exitcode !== 0)
				throw new Error(state.error || state.log || _('Disk operation failed.'));
			ui.addTimeLimitedNotification(null, E('p', {}, success), 5000, 'info');
		}
		catch (error) {
			ui.addNotification(null, E('pre', { class: 'mdm-log' }, error.message), 'error');
		}
		finally {
			this.running = false;
			this.status.classList.remove('spinning');
			this.status.textContent = '';
			await this.refreshDisk();
		}
	},

	showCreate() {
		const selected = this.selected;
		const blank = this.data.blank;
		const initial = this.layout.label;
		const layout = select([['gpt', 'GPT'], ['msdos', 'MBR']], { id: 'mdm-layout' });
		const type = select([], { id: 'mdm-kind' });
		const size = sizeField(selected.available);
		const fs = filesystemFields(this.supported, true);
		const updateType = () => {
			const inside = selected.inside;
			const options = inside ? [['logical', _('Logical')]] : [['primary', _('Primary')]];
			if (!inside && !this.layout.extended && (blank ? layout.value : initial) === 'msdos')
				options.push(['extended', _('Extended')]);
			type.replaceChildren(...options.map(([value, label]) => E('option', { value }, label)));
			type.dispatchEvent(new Event('change'));
		};
		type.addEventListener('change', () => {
			for (const field of fs.fields) {
				if (type.value === 'extended')
					field.hidden = true;
				else
					field.hidden = false;
			}
			if (type.value !== 'extended')
				fs.update();
		});
		layout.addEventListener('change', updateType);
		updateType();
		const request = this.request();
		const fields = blank ? [field(_('Partition table'), layout)] : [];
		fields.push(field(_('Partition type'), type), size.field, ...fs.fields);
		confirm(_('Create Partition'), fields, _('Create'), () => {
			const filesystem = type.value === 'extended' ? {} : fs.values();
			this.run(createPartition, Object.assign(request, filesystem, {
				type: type.value, start: String(selected.start ?? ''), end: String(selected.end ?? ''),
				size: size.bytes(), layout: blank ? layout.value : initial
			}), _('Creating partition...'), _('Partition created successfully'));
		});
	},

	showFormat() {
		const request = this.request(this.selected.device);
		const fs = filesystemFields(this.supported, false);
		confirm(_('Format Partition'), [
			E('p', { class: 'alert-message warning' }, _('This will erase all data on %s.').format(request.device)),
			...fs.fields
		], _('Format'), () => {
			this.run(formatPartition, Object.assign(request, fs.values()), _('Formatting partition...'), _('Partition formatted successfully'));
		}, true);
	},

	showDelete() {
		const request = this.request(this.selected.device);
		confirm(_('Delete Partition'), [
			E('p', { class: 'alert-message warning' }, _('Remove the partition entry for %s?').format(request.device))
		], _('Delete'), () => {
			this.run(deletePartition, request, _('Deleting partition...'), _('Partition deleted successfully'));
		}, true);
	},

	showResize() {
		const row = this.selected;
		const request = this.request(row.device);
		const max = this.maxResize(row);
		const size = sizeField(max);
		confirm(_('Expand Partition'), [
			E('p', {}, _('%s · Current %s · Maximum %s').format(request.device, humanSize(row.bytes), humanSize(max))),
			size.field
		], _('Expand'), () => {
			const bytes = size.bytes() || String(max);
			if (Number(bytes) < row.bytes)
				throw new Error(_('The new size must be at least the current size.'));
			this.run(resizePartition, Object.assign(request, { new_size: bytes }), _('Expanding partition...'), _('Partition expanded successfully'));
		});
	},

	showMount() {
		const partition = this.selected.device;
		const request = this.request(partition);
		const target = input('mdm-target', { value: '/mnt/' + partition.name, required: true });
		const options = input('mdm-options', { value: 'defaults' });
		confirm(_('Mount'), [E('p', {}, request.device), field(_('Mount point'), target), field(_('Mount options'), options)], _('Mount'), () => {
			this.run(mountPartition, Object.assign(request, {
				target: target.value.trim(), options: options.value.trim()
			}), _('Mounting...'), _('Mounted to %s').format(target.value.trim()));
		});
	},

	showUnmount() {
		const row = this.selected;
		const request = this.request(row.device);
		const targets = this.mountpoints(row);
		if (targets.length === 1)
			return this.run(unmountPartition, Object.assign(request, { target: targets[0] }), _('Unmounting...'), _('Unmounted %s').format(targets[0]));
		const target = select(targets.map((path) => [path, path]), { id: 'mdm-target' });
		confirm(_('Unmount'), [field(_('Mount point'), target)], _('Unmount'), () => {
			this.run(unmountPartition, Object.assign(request, { target: target.value }), _('Unmounting...'), _('Unmounted %s').format(target.value));
		});
	},

	showWipe() {
		const request = this.request();
		const name = input('mdm-wipe-name', { autocomplete: 'off' });
		confirm(_('Wipe Disk'), [
			E('p', { class: 'alert-message warning' }, _('Remove the partition table and filesystem signatures from %s?').format(request.device)),
			field(_('Type the device path to confirm'), name)
		], _('Wipe'), () => {
			if (name.value !== request.device)
				throw new Error(_('The device path does not match.'));
			this.run(wipeDisk, request, _('Wiping disk...'), _('Disk wiped successfully'));
		}, true);
	}
});

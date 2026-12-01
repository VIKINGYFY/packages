'use strict';
'require view';
'require rpc';
'require ui';
'require diskmanager.smart as smart';
'require diskmanager.partitions as partitions';
'require preload.diskmanager-warning as warnings';

// Copyright 2025-2026 Rafał Wabik (IceG)
// SPDX-License-Identifier: MIT

const object = 'diskmanager';
const listDisks = rpc.declare({ object, method: 'list_disks', reject: true });
const diskInfo = rpc.declare({ object, method: 'disk_info', params: ['device'], reject: true });
const readPartitionTable = rpc.declare({ object, method: 'partition_table', params: ['device', 'seq', 'snapshot'], reject: true });
const capabilities = rpc.declare({ object, method: 'capabilities', reject: true });
const checkOperation = rpc.declare({ object, method: 'check_operation', params: ['id'], reject: true });

function operation(method, fields) {
	const params = ['device', 'seq', ...fields];
	const call = rpc.declare({ object, method, params, reject: true });
	return (request) => call(...params.map((name) => request[name] ?? ''));
}

const formatFields = ['fstype', 'label', 'reserved_space', 'reserved_unit'];
const createPartition = operation('create_partition', ['type', 'start', 'end', 'size', 'layout', ...formatFields]);
const partitionFields = ['identity', 'unlock'];
const selectionFields = [...partitionFields, 'peers'];
const formatPartition = operation('format_partition', [...selectionFields, ...formatFields]);
const deletePartition = operation('delete_partition', selectionFields);
const resizePartition = operation('resize_partition', [...partitionFields, 'new_size']);
const mergePartitions = operation('merge_partitions', selectionFields);
const mountPartition = operation('mount_partition', [...partitionFields, 'target', 'options']);
const unmountPartition = operation('unmount_partition', [...partitionFields, 'target']);
const wipeDisk = operation('wipe_disk', []);

const units = { MiB: 2 ** 20, GiB: 2 ** 30, TiB: 2 ** 40 };
const fsNames = {
	ext2: 'Ext2', ext3: 'Ext3', ext4: 'Ext4', f2fs: 'F2FS', btrfs: 'Btrfs',
	vfat: 'FAT32', fat16: 'FAT16', ntfs: 'NTFS', exfat: 'exFAT', swap: 'Swap'
};
function humanSize(bytes, precision = 2) {
	if (bytes == null)
		return '-';
	for (const unit of ['TiB', 'GiB', 'MiB']) {
		if (bytes >= units[unit])
			return '%s %s'.format(Number((bytes / units[unit]).toFixed(precision)), unit);
	}
	return bytes >= 1024 ? '%s KiB'.format(Number((bytes / 1024).toFixed(1))) : '%s B'.format(bytes);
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

function targetList(rows) {
	return E('ul', { class: 'mdm-log' }, rows.map((row) => E('li', {}, partitions.path(row))));
}

function confirm(title, body, action, handler, destructive = false) {
	const message = E('p', { class: 'alert-message warning', role: 'alert', hidden: true });
	ui.showModal(title, [
		...body, message,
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
						message.textContent = error.message;
						message.hidden = false;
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
		values: () => {
			const volume = fs.value ? label.value : '';
			const length = new TextEncoder().encode(volume).length;
			if (/^ext[234]$/.test(fs.value) && length > 16)
				throw new Error(_('Ext volume labels are limited to 16 bytes.'));
			if (/^(vfat|fat16)$/.test(fs.value) && length > 11)
				throw new Error(_('FAT volume labels are limited to 11 bytes.'));
			const reserved = reserveField.hidden ? '' : reserve.value;
			if (!reserveField.hidden && (!reserve.validity.valid || (unit.value === '%' && Number(reserved) > 50)))
				throw new Error(unit.value === '%' ? _('Use a reserved percentage from 0 to 50.') : _('Invalid reserved space.'));
			return { fstype: fs.value, label: volume, reserved_space: reserved, reserved_unit: reserved === '' ? '' : unit.value };
		}
	};
}

function sizeField(maximum, sectorSize) {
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
			if (!Number.isSafeInteger(size) || size < sectorSize || size > maximum)
				throw new Error(_('Invalid partition size.'));
			return String(size);
		}
	};
}

function controls(label, children) {
	return E('div', {}, [E('label', {}, label + ':'), E('span', { class: 'control-group' }, children)]);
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
		this.unlocked = new Set();
		this.running = false;
		this.loading = false;
		this.readOnly = !L.hasViewPermission();
		this.selection = new Set();
		this.buttons = {};
		this.status = E('p', { role: 'status', hidden: true });
		this.selectionStatus = E('span', { role: 'status' });
		this.selectionInfo = E('p', { class: 'selection-info', hidden: true }, [
			this.selectionStatus,
			E('button', { type: 'button', class: 'btn', click: () => {
				this.selection.clear();
				this.updateButtons();
			} }, _('Clear selection'))
		]);
		this.contents = E('div', { id: 'mdm-disk-info' });
		this.selector = select([], {
			id: 'mdm-disk',
			'aria-label': _('Disk'),
			change: () => {
				this.selection.clear();
				this.unlocked.clear();
				this.refreshDisk();
			}
		});
		const toolbar = E('div', { class: 'controls' }, [
			controls(_('Disk'), [
				this.selector, this.button('refresh', _('Refresh'), this.refreshDisks, ''),
				this.button('download-table', _('Download Partition Table'), () => this.downloadTable('')),
				this.button('download-before', _('Download Previous Table'), () => this.downloadTable('before')),
				this.button('wipe', _('Wipe Disk'), this.showWipe, 'action important')
			]),
			controls(_('Mounting actions'), [
				this.button('mount', _('Mount'), this.showMount, ''),
				this.button('unmount', _('Unmount'), this.showUnmount, 'negative')
			]),
			controls(_('S.M.A.R.T. Status'), [this.button('smart', _('Show'), () => smart.show(this.selector.value))]),
			controls(_('Actions on partitions'), [
				this.button('create', _('Create'), this.showCreate, 'positive'),
				this.button('resize', _('Resize'), this.showResize),
				this.button('delete', _('Delete'), this.showDelete, 'negative'),
				this.button('format', _('Format'), this.showFormat, 'negative important'),
				this.button('unlock', _('Unlock'), this.showUnlock),
				this.button('merge', _('Merge'), this.showMerge)
			])
		]);
		this.setDisks(data);
		this.refreshDisk();
		return E([
			E('link', { rel: 'stylesheet', href: L.resource('diskmanager.css') }),
			E('link', { rel: 'stylesheet', href: L.resource('diskmanager-overview.css') }),
			E('h2', { class: 'fade-in' }, _('Disk Manager')),
			E('div', { class: 'cbi-section fade-in mdm-overview' }, [
				E('div', { class: 'cbi-section-descr' }, _('Select a disk to view its partitions')),
				toolbar, this.status, this.selectionInfo, this.contents
			])
		]);
	},

	button(id, label, handler, style = 'action') {
		const node = E('button', {
			id: 'mdm-' + id, type: 'button', class: style ? 'btn cbi-button-' + style : 'btn', disabled: true,
			click: () => { if (!node.disabled) handler.call(this, this.plan); }
		}, label);
		this.buttons[id] = node;
		return node;
	},

	setDisks(data) {
		if (data.error)
			throw new Error(data.error);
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
		if (this.running)
			return;
		const seq = this.data?.seq;
		const selection = new Set([...this.selection].map((row) => partitions.key(seq, row)).filter(Boolean));
		this.loading = true;
		this.selection.clear();
		this.expanded = null;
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
			const disk = this.disk = JSON.parse(data.inventory).blockdevices[0];
			const geometry = data.table ? JSON.parse(data.table).disk : null;
			const layout = partitions.layout(geometry, disk, data.partitions, data.usable_lbas, data.pending_reboot);
			if (data.blank)
				layout.rows = [{ free: true, bytes: disk.size, available: disk.size, state: {} }];
			const identities = new Set();
			for (const row of layout.rows) {
				const key = partitions.key(data.seq, row);
				if (!key)
					continue;
				identities.add(key);
				if (selection.has(key) && partitions.selectable(row))
					this.selection.add(row);
			}
			this.unlocked = new Set([...this.unlocked].filter((key) => identities.has(key)));
			this.data = data;
			this.layout = layout;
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
		const headers = [
			_('Path'), _('Label', 'Disk Manager partition table'), _('Mount Point'), _('Volume label'),
			_('Size'), _('Used', 'Disk Manager partition table'), _('Available')
		];
		const rows = this.layout.rows;
		const sizeOf = (row) => this.data.pending_reboot ? row.bytes : row.device?.size ?? row.bytes;
		const showExtended = !rows.some((row) => row.inside);
		const segments = rows.filter((row) => showExtended || row.kind !== 'extended');
		if (!segments.includes(this.expanded)) {
			const partitions = segments.filter((row) => !row.free);
			this.expanded = (partitions.length ? partitions : segments).reduce(
				(largest, row) => !largest || sizeOf(row) > sizeOf(largest) ? row : largest, null);
		}
		const categoryNames = {
			protected: _('Protected'), filesystem: _('File system'), unallocated: _('Unallocated'),
			other: _('Other partitions'), system: _('System or read-only'), swap: _('Swap')
		};
		const bar = E('div', { class: 'partition-bar', role: 'group', 'aria-label': _('Partition Layout') });
		const detail = E('div', { id: 'mdm-partition-detail', class: 'partition-detail', role: 'status' });
		const categories = new Set();
		const tbody = E('tbody');
		const expand = (row) => {
			if (!row?.segment)
				return;
			this.expanded?.segment?.setAttribute('aria-expanded', 'false');
			this.expanded = row;
			row.segment.setAttribute('aria-expanded', 'true');
			detail.dataset.category = row.segment.dataset.category;
			detail.replaceChildren(...row.detail);
		};
		const choose = (row, checked) => {
			if (checked) {
				if (row.free || [...this.selection].some((entry) => entry.free))
					this.selection.clear();
				this.selection.add(row);
				expand(row);
			}
			else {
				this.selection.delete(row);
			}
			this.updateButtons();
		};

		for (const row of rows) {
			const device = row.device;
			const name = row.free ? _('Unallocated space') :
				(row.pendingPath || (device ? partitions.path(row) : _('Partition %d').format(row.number)));
			const fstype = partitions.filesystem(row);
			const partLabel = device?.partlabel || row.name;
			const labelText = partLabel && fstype ? '%s(%s)'.format(partLabel, fstype) : (partLabel || fstype || '-');
			const protectedRow = partitions.protectedPartition(row);
			const locked = protectedRow && !this.unlocked.has(partitions.key(this.data.seq, row));
			let category = 'other';
			if (partitions.system(row))
				category = 'system';
			else if (locked)
				category = 'protected';
			else if (row.free)
				category = 'unallocated';
			else if (fstype === 'swap')
				category = 'swap';
			else if (fstype && row.kind !== 'extended')
				category = 'filesystem';
			const size = humanSize(sizeOf(row));
			const details = [name, labelText !== '-' && labelText, size, categoryNames[category]];
			if (protectedRow && !locked)
				details.push(_('Unlocked'));
			const title = details.filter(Boolean).join(' · ');
			row.checkbox = E('input', {
				type: 'checkbox', name: 'partition_select',
				value: device?.name || (row.free ? 'free-' + row.start : row.number),
				'aria-label': name, change: () => choose(row, row.checkbox.checked)
			});
			if (row.pendingPath)
				row.checkbox.title = _('The new partition table takes effect after reboot.');

			if (segments.includes(row)) {
				const caption = [E('strong', {}, labelText === '-' ? name : labelText)];
				if (labelText !== '-')
					caption.push(E('small', {}, name));
				row.detail = [E('div', { class: 'partition-detail-label' }, caption), E('span', { class: 'partition-detail-size' }, size)];
				row.segment = E('button', {
					type: 'button', class: 'partition-segment', 'data-category': category, 'data-device': device?.name,
					title, 'aria-label': title, 'aria-expanded': 'false', 'aria-controls': detail.id,
					style: '--partition-weight:' + Math.sqrt(Math.max(1, sizeOf(row) || 0)),
					click: () => {
						if (row.free && !row.checkbox.disabled)
							choose(row, true);
						else
							expand(row);
					}
				});
				bar.append(row.segment);
				categories.add(category);
			}
			const pathCell = E('label', { class: 'partition-choice', title }, [
				row.checkbox, E('span', {}, (row.inside ? '↳ ' : '') + name)
			]);
			const partitionLabel = E('span', { class: 'partition-label', 'data-category': category, title: categoryNames[category] }, [labelText]);
			if (locked)
				partitionLabel.append('\u00a0', E('span', { class: 'partition-lock', 'aria-hidden': 'true' }));
			const cells = [
				[pathCell], [partitionLabel],
				partitions.mountpoints(row).join(', ') || '-',
				device?.label || '-',
				humanSize(sizeOf(row), 1), humanSize(device?.fsused), humanSize(device?.fsavail)
			];
			tbody.append(E('tr', { 'data-device': device?.name }, cells.map((content) => E('td', {}, content))));
		}
		if (!rows.length)
			tbody.append(E('tr', {}, [E('td', { colspan: headers.length }, _('No partitions found.'))]));

		const table = E('table', { class: 'partition-table' }, [
			E('thead', {}, [E('tr', {}, headers.map((label) => E('th', { scope: 'col' }, label)))]),
			tbody
		]);

		const mounted = [disk, ...(disk.children ?? [])].some((device) => device.mountpoints?.some(Boolean));
		const status = E('p', { class: 'mount-status' }, [
			_('Mount Status') + ': ',
			E('span', { class: mounted ? 'mounted' : '' }, mounted ? _('Mounted') : _('Not mounted'))
		]);
		const children = [status];
		if (bar.childElementCount) {
			expand(this.expanded);
			const legend = E('ul', { class: 'partition-legend' }, Object.entries(categoryNames)
				.filter(([category]) => categories.has(category))
				.map(([category, label]) => E('li', { 'data-category': category }, label)));
			children.push(E('div', { class: 'partition-layout-section' }, [
				E('div', { class: 'ifacebox' }, [
					E('div', { class: 'ifacebox-head port-label' }, _('Partition Layout')),
					E('div', { class: 'ifacebox-body' }, [bar, detail, legend])
				])
			]));
		}
		if (disk.fstype)
			children.push(E('p', {}, _('File system') + ' · ' + (fsNames[disk.fstype] || disk.fstype)));
		children.push(E('h3', { id: 'mdm-partitions-heading' }, _('Partitions')), E('div', {
			class: 'partition-table-container', role: 'region', 'aria-labelledby': 'mdm-partitions-heading', tabindex: 0
		}, [table]));
		const scroll = this.contents.querySelector('.partition-bar')?.scrollLeft ?? 0;
		this.contents.replaceChildren(...children);
		bar.scrollLeft = scroll;
	},

	updateButtons() {
		const available = !this.running && !this.loading;
		const plan = this.plan = partitions.plan(this.data, this.layout, this.selection, this.unlocked, this.supported, this.readOnly);
		this.selector.disabled = !available;
		this.buttons.refresh.disabled = !available;
		this.buttons.smart.disabled = !(available && this.data);
		this.buttons['download-table'].disabled = !(available && this.data?.seq && this.data.table && !this.data.blank);
		this.buttons['download-before'].hidden = !this.data?.pending_reboot;
		this.buttons['download-before'].disabled = !available;
		for (const [action, reason] of Object.entries(plan.blocked)) {
			const button = this.buttons[action];
			button.disabled = !available || Boolean(reason);
			button.title = available && reason ? reason : '';
		}
		this.buttons.unlock.textContent = plan.lockable.length && !plan.locked.length ? _('Lock') : _('Unlock');
		for (const row of this.layout?.rows ?? []) {
			row.checkbox.checked = this.selection.has(row);
			row.checkbox.disabled = !available || !partitions.selectable(row);
		}
		this.selectionInfo.hidden = !available || !plan.selected.length;
		this.selectionStatus.textContent = [
			plan.single?.free ? _('Unallocated space selected.') : _('Selected partitions: %d').format(plan.selected.length),
			plan.notice
		].filter(Boolean).join(' ');
	},

	request(row) {
		const device = row ? partitions.path(row) : '/dev/' + this.selector.value;
		return {
			device,
			seq: this.data.seq,
			identity: row?.state.identity,
			unlock: row && this.unlocked.has(partitions.key(this.data.seq, row)) ? device : ''
		};
	},

	selectionRequest([first, ...rest]) {
		return Object.assign(this.request(first), {
			peers: rest.map((row) => {
				const { device, identity, unlock } = this.request(row);
				return { device, identity, unlock };
			})
		});
	},

	async downloadTable(snapshot) {
		try {
			const { device, seq } = this.request();
			const result = await readPartitionTable(device, seq, snapshot);
			if (!result.base64 && !result.dump)
				throw new Error(result.error || _('Unable to read the partition table.'));
			const file = result.base64 ?
				new Blob([Uint8Array.from(atob(result.base64), (byte) => byte.charCodeAt(0))], { type: 'application/octet-stream' }) :
				new Blob([result.dump, '\n'], { type: 'text/plain' });
			const url = URL.createObjectURL(file);
			E('a', { href: url, download: result.filename }).click();
			window.setTimeout(() => URL.revokeObjectURL(url), 1000);
		}
		catch (error) {
			ui.addNotification(null, E('p', {}, error.message), 'error');
		}
	},

	async run(call, request, progress, success) {
		if (this.running)
			return;
		this.running = true;
		this.status.hidden = false;
		this.status.classList.add('spinning');
		this.status.textContent = progress;
		this.updateButtons();
		try {
			const job = await call(request);
			if (!job.success || !job.id)
				throw new Error(job.error || _('Could not start the disk operation.'));
			let failures = 0;
			for (;;) {
				await new Promise((resolve) => window.setTimeout(resolve, 700));
				let state;
				try {
					state = await checkOperation(job.id);
				}
				catch (error) {
					if (++failures === 5)
						throw new Error(_('Unable to check disk operation %s. Check the operation log before retrying.').format(job.id));
					continue;
				}
				failures = 0;
				if (state.running)
					continue;
				if (state.exitcode !== 0)
					throw new Error(state.error || state.log || _('Disk operation failed.'));
				break;
			}
			ui.addTimeLimitedNotification(null, E('p', {}, success), 5000, 'info');
		}
		catch (error) {
			ui.addNotification(null, E('pre', { class: 'mdm-log' }, error.message), 'error');
		}
		finally {
			this.running = false;
			this.status.classList.remove('spinning');
			this.status.textContent = '';
			this.status.hidden = true;
			await Promise.all([this.refreshDisk(), warnings.update()]);
		}
	},

	showCreate({ single: selected }) {
		const blank = this.data.blank;
		const initial = this.layout.label;
		const layout = select([['gpt', 'GPT'], ['msdos', 'MBR']], { id: 'mdm-layout' });
		const type = select([], { id: 'mdm-kind' });
		const size = sizeField(selected.available, this.layout.sectorSize);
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
			for (const field of fs.fields)
				field.hidden = type.value === 'extended';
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

	showFormat({ selected }) {
		const request = this.selectionRequest(selected);
		const fs = filesystemFields(this.supported, false);
		confirm(_('Format Partition'), [
			E('p', { class: 'alert-message warning' }, _('Formatting erases all data on the following partitions.')),
			targetList(selected),
			...fs.fields
		], _('Format'), () => {
			this.run(formatPartition, Object.assign(request, fs.values()), _('Formatting partition...'), _('Partition formatted successfully'));
		}, true);
	},

	showDelete({ selected }) {
		const request = this.selectionRequest(selected);
		confirm(_('Delete Partition'), [
			E('p', { class: 'alert-message warning' }, _('Remove the following partition entries?')),
			E('p', {}, _('The new partition table takes effect after reboot.')),
			targetList(selected)
		], _('Delete'), () => {
			this.run(deletePartition, request, _('Deleting partition...'), _('Partition deleted successfully'));
		}, true);
	},

	showResize({ single: row }) {
		const request = this.request(row);
		const max = partitions.resizeMaximum(row, this.layout);
		const size = sizeField(max, this.layout.sectorSize);
		confirm(_('Resize Partition'), [
			E('p', {}, _('%s · Current %s · Maximum %s').format(request.device, humanSize(row.bytes), humanSize(max))),
			E('p', { class: 'alert-message warning' }, row.state.running_root ?
				_('Only the end of the running rootfs will move. The new size takes effect after reboot. Check the layout and firmware before flashing.') :
				_('Only the partition table will change. The new size takes effect after reboot. Shrinking the partition can truncate existing data.')),
			size.field
		], _('Resize'), () => {
			const bytes = size.bytes() || String(max);
			if (row.state.running_root && Number(bytes) < row.bytes)
				throw new Error(_('The running rootfs can only be expanded.'));
			this.run(resizePartition, Object.assign(request, { new_size: bytes }), _('Resizing partition...'), _('Partition resized successfully'));
		});
	},

	showUnlock({ lockable, locked, single }) {
		if (!locked.length) {
			for (const row of lockable)
				this.unlocked.delete(partitions.key(this.data.seq, row));
			this.renderDisk(this.disk);
			this.updateButtons();
			return;
		}
		const keys = locked.map((row) => partitions.key(this.data.seq, row));
		const verify = single ? input('mdm-unlock-name', { autocomplete: 'off' }) : null;
		const body = [
			E('p', { class: 'alert-message warning' }, _('Unlock these partitions for this page. Editing firmware partitions can prevent the device from booting.')),
			targetList(locked)
		];
		if (verify)
			body.push(field(_('Type the device path to confirm'), verify));
		confirm(verify ? _('Unlock Partition') : _('Unlock Selected Partitions'), body, _('Unlock'), () => {
			if (verify && verify.value !== partitions.path(single))
				throw new Error(_('The device path does not match.'));
			for (const key of keys)
				this.unlocked.add(key);
			this.renderDisk(this.disk);
			this.updateButtons();
		}, true);
	},

	showMerge({ merge }) {
		const request = this.selectionRequest(merge);
		const last = partitions.path(merge[merge.length - 1]);
		const verify = input('mdm-merge-name', { autocomplete: 'off' });
		confirm(_('Merge Partitions'), [
			E('p', { class: 'alert-message warning' }, _('Keep %s and remove the following partitions and their data.').format(request.device)),
			E('p', {}, _('Only the partition table will change. The new size takes effect after reboot.')),
			targetList(merge.slice(1)),
			field(_('Type %s to confirm').format(last), verify)
		], _('Merge'), () => {
			if (verify.value !== last)
				throw new Error(_('The device path does not match.'));
			this.run(mergePartitions, request, _('Merging partitions...'), _('Partitions merged successfully'));
		}, true);
	},

	showMount({ single: row }) {
		const request = this.request(row);
		const target = input('mdm-target', { value: '/mnt/' + row.device.name, required: true });
		const options = input('mdm-options', { value: 'defaults' });
		confirm(_('Mount'), [E('p', {}, request.device), field(_('Mount point'), target), field(_('Mount options'), options)], _('Mount'), () => {
			if (!target.value.trim())
				throw new Error(_('Enter a mount point.'));
			this.run(mountPartition, Object.assign(request, {
				target: target.value.trim(), options: options.value.trim()
			}), _('Mounting...'), _('Mounted to %s').format(target.value.trim()));
		});
	},

	showUnmount({ single: row }) {
		const request = this.request(row);
		const targets = partitions.mountpoints(row);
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

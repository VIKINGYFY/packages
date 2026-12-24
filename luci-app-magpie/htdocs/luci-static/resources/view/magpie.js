'use strict';
'require dom';
'require form';
'require poll';
'require rpc';
'require uci';
'require ui';
'require view';

var getInfo = rpc.declare({ object: 'luci.magpie', method: 'info' });
var getStatus = rpc.declare({ object: 'luci.magpie', method: 'status' });
var getKey = rpc.declare({ object: 'luci.magpie', method: 'webkey' });
var getLogs = rpc.declare({ object: 'luci.magpie', method: 'logs' });
var action = rpc.declare({ object: 'luci.magpie', method: 'action', params: [ 'action' ] });

function formatBytes(bytes) {
	bytes = Number(bytes || 0);

	if (bytes >= 1024 * 1024 * 1024)
		return '%.1f GiB'.format(bytes / 1024 / 1024 / 1024);
	if (bytes >= 1024 * 1024)
		return '%.1f MiB'.format(bytes / 1024 / 1024);

	return '%.1f KiB'.format(bytes / 1024);
}

function showText(title, text, isLog) {
	var textarea = E('textarea', {
		'class': 'cbi-input-textarea',
		'readonly': 'readonly',
		'rows': 2,
		'spellcheck': 'false',
		'style': 'width:100%'
	}, [ text ]);

	if (isLog) {
		textarea.wrap = 'off';
		textarea.style.cssText = 'display:block;width:100%;height:60vh;box-sizing:border-box;resize:none;overflow:auto;white-space:pre;font-family:monospace';
	}

	ui.showModal(title, [
		textarea,
		E('div', { 'class': 'right' }, [
			E('button', { 'class': 'btn', 'click': ui.hideModal }, [ _('Close') ])
		])
	]);
	textarea.focus();
}

function button(label, style, callback) {
	return E('button', {
		'type': 'button', 'class': 'btn cbi-button' + (style ? ' cbi-button-' + style : ''),
		'click': function(ev) {
			var target = ev.currentTarget;
			target.disabled = true;
			Promise.resolve().then(callback).catch(function(err) {
				ui.addNotification(null, E('p', {}, [ err.message || String(err) ]), 'error');
			}).finally(function() { target.disabled = false; });
		}
	}, [ label ]);
}

function renderStatus(node, status, readonly) {
	var enabled = uci.get('magpie', 'main', 'enabled') === '1';
	var details = [], controls = [];
	function service(label, style, op) {
		return button(label, style, function() {
			return action(op).then(function(result) {
				if (!result.success)
					throw new Error(_('Service action failed. Check the system log.'));
				return new Promise(function(resolve) { window.setTimeout(resolve, 1200); });
			}).then(getStatus).then(function(next) {
				renderStatus(node, next, readonly);
			});
		});
	}

	if (status.running) {
		if (status.pid)
			details.push(_('PID %s').format(status.pid));
		if (status.cpu)
			details.push(_('CPU %s').format(status.cpu));
		if (status.memory)
			details.push(_('MEM %s').format(status.memory));

		if (status.web) {
			controls.push(button(_('Open Magpie'), 'action', function() {
				window.open('http://' + status.web + '/', '_blank', 'noopener,noreferrer');
			}));
			if (!readonly)
				controls.push(button(_('Show Web key'), 'action', function() {
					return getKey().then(function(result) {
						showText(_('Web administration key'), result.key || _('Key unavailable'));
					});
				}));
		}
		if (!readonly)
			controls.push(service(_('Restart'), 'reload', 'restart'));
	}
	else if (!readonly && status.exists && enabled)
		controls.push(service(_('Start'), 'apply', 'start'));

	if (!readonly)
		controls.push(button(_('View Log'), null, function() {
			return getLogs().then(function(result) {
				showText(_('Magpie Log'), result.log || _('No Magpie log entries were found.'), true);
			});
		}));

	dom.content(node, [
		E('div', { 'style': 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:32px' }, [
			E('strong', { 'style': 'color:' + (status.running ? '#2d8a34' : '#c33') },
				[ status.running ? _('Running') : _('Not running') ]),
			details.length ? E('span', {}, [ '(' + details.join(', ') + ')' ]) : '',
			!status.running && status.exists && !enabled ? E('span', {}, [ _('Enable the service and save the configuration to start it.') ]) : ''
		]),
		E('div', { 'style': 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, controls)
	]);
}

return view.extend({
	load: function() {
		return Promise.all([ getInfo(), getStatus(), uci.load('magpie') ]);
	},

	render: function(data) {
		var info = data[0], status = data[1], box = E('div', { 'class': 'cbi-section' });
		var m = new form.Map('magpie', _('Magpie'),
			_('Native Magpie service and management interface. — AI Edition') + ' ' +
			_('Installed version: %s').format(info.version || '—'));
		var s = m.section(form.TypedSection);
		s.anonymous = true;
		s.render = function() { return box; };

		s = m.section(form.NamedSection, 'main', 'magpie', _('Service Settings'));
		s.anonymous = true;
		s.tab('general', _('General'));
		s.tab('resources', _('Resources'));
		s.tab('advanced', _('Advanced'));

		var o = s.taboption('general', form.Flag, 'enabled', _('Enable'));
		o.rmempty = false;

		function port(name, label) {
			var field = s.taboption('general', form.Value, name, label,
				_('A free port is selected randomly on first installation. The saved value remains unchanged after restarts.'));
			field.datatype = 'range(1024,65535)';
			field.rmempty = false;
			return field;
		}

		var gatewayPort = port('port', _('Gateway port'));
		o = port('web_port', _('Web port'));
		o.validate = function(section, value) {
			return Number(value) !== Number(gatewayPort.formvalue(section))
				|| _('The gateway and Web ports must differ.');
		};

		o = s.taboption('general', form.ListValue, 'data_dir', _('Database and settings directory'),
			_('Changing this path starts a separate instance unless the existing database is moved while Magpie is stopped.'));
		o.rmempty = false;
		var current = uci.get('magpie', 'main', 'data_dir');
		info.mounts.forEach(function(mount) {
			var path = mount.path;
			o.value(path, mount.total ? _('%s (%s total, %s free, %s)').format(
				path, formatBytes(mount.total), formatBytes(mount.free), mount.type) : path);
		});
		if (current && !info.mounts.some(function(mount) { return mount.path === current; }))
			o.value(current, _('%s (unavailable)').format(current));

		o = s.taboption('general', form.Button, '_refresh_storage', _('Refresh storage locations'));
		o.inputtitle = _('Refresh');
		o.inputstyle = 'reload';
		o.onclick = function() {
			window.location.reload();
		};

		o = s.taboption('resources', form.ListValue, 'memory_limit', _('Go memory limit'),
			_('A soft runtime limit that leaves memory available for routing and other services.'));
		o.value('256MiB', '256 MiB');
		o.value('384MiB', '384 MiB');
		o.value('512MiB', '512 MiB');
		o.value('768MiB', '768 MiB');
		o.value('1GiB', '1 GiB');
		o.default = '512MiB';
		o.rmempty = false;

		o = s.taboption('resources', form.ListValue, 'gomaxprocs', _('CPU threads'));
		o.value('1');
		o.value('2');
		o.value('3');
		o.value('4');
		o.default = '4';
		o.rmempty = false;

		o = s.taboption('advanced', form.Flag, 'log_to_syslog', _('Write logs to system log'),
			_('Disabled by default because Magpie can produce a large volume of logs.'));
		o.default = '0';
		o.rmempty = false;

		return m.render().then(function(page) {
			renderStatus(box, status, m.readonly);
			poll.add(function() {
				return getStatus().then(function(next) { renderStatus(box, next, m.readonly); });
			}, 5);
			return page;
		});
	}
});

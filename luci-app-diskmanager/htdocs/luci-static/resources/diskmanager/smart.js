'use strict';
'require baseclass';
'require rpc';
'require ui';

// Copyright 2025-2026 Rafał Wabik (IceG)
// SPDX-License-Identifier: MIT

const readSmart = rpc.declare({
	object: 'diskmanager', method: 'smart', params: ['device'], reject: true
});

const attributes = {
	'Raw_Read_Error_Rate': _('Raw Read Error Rate'),
	'Throughput_Performance': _('Throughput Performance'),
	'Spin_Up_Time': _('Spin Up Time'),
	'Start_Stop_Count': _('Start Stop Count'),
	'Reallocated_Sector_Ct': _('Reallocated Sector Count'),
	'Seek_Error_Rate': _('Seek Error Rate'),
	'Seek_Time_Performance': _('Seek Time Performance'),
	'Power_On_Hours': _('Power On Hours'),
	'Spin_Retry_Count': _('Spin Retry Count'),
	'Calibration_Retry_Count': _('Calibration Retry Count'),
	'Power_Cycle_Count': _('Power Cycle Count'),
	'Read_Soft_Error_Rate': _('Read Soft Error Rate'),
	'Airflow_Temperature_Cel': _('Airflow Temperature'),
	'Temperature_Celsius': _('Temperature Celsius'),
	'Hardware_ECC_Recovered': _('Hardware ECC Recovered'),
	'Current_Pending_Sector': _('Current Pending Sector'),
	'Offline_Uncorrectable': _('Offline Uncorrectable'),
	'UDMA_CRC_Error_Count': _('UDMA CRC Error Count'),
	'Multi_Zone_Error_Rate': _('Multi Zone Error Rate'),
	'Wear_Leveling_Count': _('Wear Leveling Count'),
	'Used_Rsvd_Blk_Cnt_Tot': _('Used Reserved Block Count Total'),
	'Used_Rsvd_Blk_Cnt_Chip': _('Used Reserved Block Count Chip'),
	'Unused_Rsvd_Blk_Cnt_Tot': _('Unused Reserved Block Count Total'),
	'Program_Fail_Cnt_Total': _('Program Fail Count Total'),
	'Erase_Fail_Count_Total': _('Erase Fail Count Total'),
	'Runtime_Bad_Block': _('Runtime Bad Block'),
	'Uncorrectable_Error_Cnt': _('Uncorrectable Error Count'),
	'Temperature_Exceed_Cnt': _('Temperature Exceed Count'),
	'Erase_Fail_Count': _('Erase Fail Count'),
	'Reported_Uncorrect': _('Reported Uncorrectable Errors'),
	'High_Fly_Writes': _('High Fly Writes'),
	'Airflow_Temperature': _('Airflow Temperature'),
	'G_Sense_Error_Rate': _('G-Sense Error Rate'),
	'G-Sense_Error_Rate': _('G-Sense Error Rate'),
	'Power_Off_Retract_Count': _('Power-Off Retract Count'),
	'Power-Off_Retract_Count': _('Power-Off Retract Count'),
	'Load_Cycle_Count': _('Load Cycle Count'),
	'Temperature_Case': _('Temperature Case'),
	'Reallocated_Event_Count': _('Reallocated Event Count'),
	'Transfer_Error_Rate': _('Transfer Error Rate'),
	'Free_Fall_Sensor': _('Free Fall Sensor'),
	'Total_LBAs_Written': _('Total LBAs Written'),
	'Total_LBAs_Read': _('Total LBAs Read'),
	'Read_Error_Retry_Rate': _('Read Error Retry Rate'),
	'Min_W/E_Cycle': _('Minimum W/E Cycle'),
	'Max_W/E_Cycle': _('Maximum W/E Cycle'),
	'Average_W/E_Cycle': _('Average W/E Cycle'),
	'Media_Wearout_Indicator': _('Media Wearout Indicator'),
	'Available_Reservd_Space': _('Available Reserved Space'),
	'SSD_Life_Left': _('SSD Life Left'),
	'Remaining_Lifetime_Perc': _('Remaining Lifetime Percentage'),
	'Percentage_Lifetime_Remain': _('Percentage Lifetime Remaining'),
	'Remaining_Life': _('Remaining Life'),
	'Lifetime_Writes_GiB': _('Lifetime Writes GiB'),
	'Lifetime_Reads_GiB': _('Lifetime Reads GiB'),
	'Available_Reserved_Space': _('Available Reserved Space'),
	'Program_Fail_Count': _('Program Fail Count'),
	'Unexpected_Power_Loss_Ct': _('Unexpected Power Loss Count'),
	'Thermal_Throttle_Status': _('Thermal Throttle Status'),
	'End_to_End_Error': _('End-to-End Error'),
	'End-to-End_Error': _('End-to-End Error'),
	'Workld_Host_Reads_Perc': _('Workload Host Reads Percentage'),
	'Workld_Media_Wear_Indic': _('Workload Media Wear Indicator'),
	'Timed_Workld_Media_Wear': _('Timed Workload Media Wear'),
	'Workload_Timer': _('Workload Timer'),
	'Perc_Rated_Life_Used': _('Percentage Rated Life Used'),
	'Head_Flying_Hours': _('Head Flying Hours'),
	'Read_Channel_Margin': _('Read Channel Margin'),
	'Loaded_Hours': _('Loaded Hours'),
	'Load_Unload_Retry_Count': _('Load/Unload Retry Count'),
	'Load/Unload_Retry_Count': _('Load/Unload Retry Count'),
	'GMR_Head_Amplitude': _('GMR Head Amplitude'),
	'Drive_Temperature': _('Drive Temperature'),
	'Endurance_Remaining': _('Endurance Remaining'),
	'Power_On_Hours_and_Msec': _('Power On Hours and Milliseconds'),
	'Head_Health': _('Head Health'),
	'POR_Recovery_Count': _('POR Recovery Count'),
	'Unused_Reserve_NAND_Blk': _('Unused Reserve NAND Blocks'),
	'SSD_Protect_Mode': _('SSD Protect Mode'),
	'Host_Writes_32MiB': _('Host Writes 32MiB'),
	'NAND_Writes_32MiB': _('NAND Writes 32MiB'),
	'Remaining_Life_Left': _('Remaining Life Left'),
	'Grown_Bad_Block_Count': _('Grown Bad Block Count'),
	'Soft_Read_Error_Rate': _('Soft Read Error Rate'),
	'Data_Address_Mark_Errs': _('Data Address Mark Errors'),
	'Run_Out_Cancel': _('Run Out Cancel'),
	'Soft_ECC_Correction': _('Soft ECC Correction'),
	'TA_Increase_Count': _('TA Increase Count'),
	'Shock_Count_Write_Opern': _('Shock Count Write Operation'),
	'Shock_Rate_Write_Opern': _('Shock Rate Write Operation'),
	'Flying_Height': _('Flying Height'),
	'Spin_High_Current': _('Spin High Current'),
	'Spin_Buzz': _('Spin Buzz'),
	'Offline_Seek_Performnce': _('Offline Seek Performance'),
	'Vibration_During_Write': _('Vibration During Write'),
	'Shock_During_Write': _('Shock During Write'),
	'Disk_Shift': _('Disk Shift'),
	'Load_Retry_Count': _('Load Retry Count'),
	'Load_Friction': _('Load Friction'),
	'Load_In_Time': _('Load-in Time'),
	'Torque_Amplification_Count': _('Torque Amplification Count'),
	'Write_Error_Rate': _('Write Error Rate'),
	'Critical_Warning': _('Critical Warning'),
	'Percentage_Used': _('Percentage Used'),
	'Data_Units_Read': _('Data Units Read'),
	'Data_Units_Written': _('Data Units Written'),
	'Host_Read_Commands': _('Host Read Commands'),
	'Host_Write_Commands': _('Host Write Commands'),
	'Controller_Busy_Time': _('Controller Busy Time'),
	'Power_Cycles': _('Power Cycles'),
	'Unsafe_Shutdowns': _('Unsafe Shutdowns'),
	'Media_Errors': _('Media Errors'),
	'Error_Log_Entries': _('Error Log Entries')
};

function table(headers, rows) {
	const parts = [];
	if (headers)
		parts.push(E('thead', {}, [E('tr', {}, headers.map(
			(label) => E('th', { scope: 'col' }, label)
		))]));
	parts.push(E('tbody', {}, rows.map((row) => E('tr', {},
		row.map((value) => E('td', {}, String(value ?? '–')))
	))));
	return E('div', { class: 'mdm-table-scroll' }, [E('table', { class: 'mdm-partitions' }, parts)]);
}

function deviceInfo(data, nvme, identity) {
	const status = data.smart_status?.passed;
	const temperature = data.temperature?.current ?? nvme?.temperature;
	return [
		[_('Device Model'), data.model_name ?? data.scsi_model_name ?? identity?.mn?.trim()],
		[_('Vendor'), data.vendor],
		[_('Serial Number'), data.serial_number ?? identity?.sn?.trim()],
		[_('Firmware Version'), data.firmware_version ?? identity?.fr?.trim()],
		[_('Rotation Rate'), data.rotation_rate == null ? null : data.rotation_rate || _('Solid State Device')],
		[_('Capacity'), data.user_capacity?.bytes == null ? null : '%s B'.format(data.user_capacity.bytes)],
		[_('Temperature'), temperature == null ? null : temperature + ' °C'],
		[_('Power On Hours'), data.power_on_time?.hours ?? nvme?.power_on_hours],
		[_('S.M.A.R.T. Status'), status == null ? null : (status ? _('PASSED') : _('FAILED'))]
	].filter(([, value]) => value != null);
}

function nvmeRows(log) {
	const names = {
		critical_warning: _('Critical Warning'), temperature: _('Temperature'),
		available_spare: _('Available Spare'), spare_thresh: _('Available Spare Threshold'),
		percentage_used: _('Percentage Used'), percent_used: _('Percentage Used'),
		data_units_read: _('Data Units Read'), data_units_written: _('Data Units Written'),
		host_reads: _('Host Read Commands'), host_writes: _('Host Write Commands'),
		host_read_commands: _('Host Read Commands'), host_write_commands: _('Host Write Commands'),
		power_cycles: _('Power Cycles'), power_on_hours: _('Power On Hours'),
		unsafe_shutdowns: _('Unsafe Shutdowns'), media_errors: _('Media Errors'),
		num_err_log_entries: _('Error Log Entries'), controller_busy_time: _('Controller Busy Time')
	};
	return Object.entries(log).filter(([, value]) => value != null && typeof value !== 'object')
		.map(([key, value]) => [names[key] || key.replace(/_/g, ' '), key === 'temperature' ? value + ' °C' : value]);
}

return baseclass.extend({
	show(device) {
		const content = E('div', {}, [E('p', { class: 'spinning' }, _('Loading S.M.A.R.T. data...'))]);
		ui.showModal(_('S.M.A.R.T. Status') + ' · /dev/' + device, [
			content,
			E('div', { class: 'right mdm-actions' }, [
				E('button', { class: 'btn', click: ui.hideModal }, _('Close'))
			])
		]);
		return readSmart('/dev/' + device).then((response) => {
			if (response.error)
				throw new Error(response.error);
			const data = response.result ? JSON.parse(response.result) : {};
			const fallback = response.nvme ? JSON.parse(response.nvme) : null;
			// nvme-cli JSON reports composite temperature in kelvins, smartctl in Celsius.
			if (fallback)
				fallback.temperature = fallback.temperature > 0 ? Math.round(fallback.temperature - 273.15) : null;
			const nvme = data.nvme_smart_health_information_log ?? fallback;
			const identity = response.identity ? JSON.parse(response.identity) : null;
			const info = deviceInfo(data, nvme, identity);
			const ata = data.ata_smart_attributes?.table ?? [];
			const nodes = [];
			if (info.length)
				nodes.push(table(null, info));
			if (ata.length)
				nodes.push(table([_('Id'), _('Attribute'), _('Value'), _('Worst'), _('Thresh'), _('Raw')],
					ata.map((attr) => [
						attr.id, attributes[attr.name] || String(attr.name ?? '').replace(/_/g, ' '),
						attr.value, attr.worst, attr.thresh, attr.raw?.string ?? attr.raw?.value
					])));
			if (nvme)
				nodes.push(table([_('Attribute'), _('Value')], nvmeRows(nvme)));
			if (data.scsi_error_counter_log)
				nodes.push(table([_('Attribute'), _('Value')], Object.entries(data.scsi_error_counter_log).map(
					([key, value]) => [key, value.total_uncorrected_errors]
				)));
			content.replaceChildren(...(nodes.length ? nodes : [E('p', {}, _('S.M.A.R.T. data is unavailable for this device.'))]));
		}).catch((error) => {
			content.replaceChildren(E('p', { class: 'alert-message warning' }, error.message));
		});
	}
});

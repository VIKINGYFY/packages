'use strict';

// SPDX-License-Identifier: MIT

import { open } from 'fs';

function uint32le(data, offset) {
	return ord(data, offset) + ord(data, offset + 1) * 256 +
		ord(data, offset + 2) * 65536 + ord(data, offset + 3) * 16777216;
}

const sectorSize = int(ARGV[1]);
const sectorCount = 34;
const size = sectorSize * sectorCount;
const data = open(ARGV[0], 'r')?.read(size);
if (length(data) != size || substr(data, sectorSize, 8) != 'EFI PART')
	exit(1);

// The UEFI GPT header describes the primary entry array and first usable LBA.
const firstUsable = uint32le(data, sectorSize + 40);
const firstUsableHigh = uint32le(data, sectorSize + 44);
const entryLba = uint32le(data, sectorSize + 72);
const entryLbaHigh = uint32le(data, sectorSize + 76);
const entryCount = uint32le(data, sectorSize + 80);
const entrySize = uint32le(data, sectorSize + 84);
if ((!firstUsableHigh && firstUsable < sectorCount) || entryLbaHigh || entryLba < 2 ||
    entryLba >= sectorCount || !entryCount || entrySize < 128 ||
    entryCount > (sectorCount - entryLba) * sectorSize / entrySize)
	exit(2);

if (ARGV[2])
	printf('%J\n', { filename: ARGV[2], base64: b64enc(data) });
else
	print(data);

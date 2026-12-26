import layout from '../data/save_layout.json';
import {
	decodeMon, writeMon, recalcStats, validateMon, type Mon, createNewMon, BOX_MON_SIZE, PARTY_MON_SIZE, MONS_PER_BOX, NUM_BOXES
} from './pokemon';
import { decodeName, encodeNameField, defaultSpeciesNameField, BOX_NAME_LENGTH, NAME_LENGTH, MON_NAME_LENGTH, TERMINATOR, type Lang } from './codec';

export const SAVE_SIZE = 0x8000;
export const PRIMARY_BASE = 0x2000;
export const BACKUP_BASE = 0x1200;
export const CHECK_VALUE_1 = 0x63; // 99
export const CHECK_VALUE_2 = 0x7f; // 127
export const GAME_DATA_LEN = 0xb76;
export const BOX_SIZE = 0x450;
export const ACTIVE_BOX_OFFSET = 0x2d0c;
export const CHECKSUM_OFFSET = 0xd09;
export const CHECK1_OFFSET = 0x8;
export const CHECK2_OFFSET = 0xd0b;
export const NUM_EVENT_FLAGS = 2000;
export const EVENT_FLAG_BYTES = Math.ceil(NUM_EVENT_FLAGS / 8);
export const NUM_SPECIES = 253;
export const POKEDEX_BYTES = Math.ceil(NUM_SPECIES / 8);
export const NUM_TMHM = 55;
export const POCKET_MAX = { items: 40, balls: 18, key: 25, berries: 10, medicine: 25, pc: 40 } as const;

const L = layout as Record<string, number>;
void BOX_MON_SIZE; void PARTY_MON_SIZE; void MONS_PER_BOX; void NUM_BOXES;

export type BagEntry = { item: number; qty: number };

export type BoxData = {
	name: string;
	mons: Mon[]; // compact list? use array length MONS_PER_BOX with nulls? we model nulls explicitly in type below
};

export type StoredBox = { name: string; mons: Array<Mon | null> };

export type SaveState = {
	language: Lang;
	player: {
		name: string; playerId: number; secretId: number;
		momsName: string; rivalName: string; redsName: string; greensName: string;
		money: number; momsMoney: number; momSavingMoney: number; coins: number;
		johtoBadges: number; kantoBadges: number; statusFlags: number; statusFlags2: number;
		gameTimeHours: number; gameTimeMinutes: number; gameTimeSeconds: number; gameTimeFrames: number; curDay: number;
		pokegearFlags: number; dailyFlags1: number; dailyFlags2: number;
		optionsRaw: number; optionsFlags: number; textboxFrame: number; textboxFlags: number;
		curBox: number; boxNames: string[];
		items: BagEntry[]; keyItems: number[]; balls: BagEntry[]; berries: BagEntry[]; medicine: BagEntry[]; pcItems: BagEntry[];
		tmhm: number[];
	};
	party: Mon[];
	boxes: StoredBox[];
	pokedexCaught: Uint8Array;
	pokedexSeen: Uint8Array;
	unownDex: Uint8Array;
	unlockedUnowns: number;
	eventFlags: Uint8Array;
};

export type SlotInfo = {
	base: number;
	checkValues: boolean;
	checksumOK: boolean;
	storedChecksum: number;
	calcChecksum: number;
	valid: boolean;
};

export type SaveContainer = {
	bytes: Uint8Array; // full original file bytes
	data: Uint8Array; // first 32768 bytes
	footer: Uint8Array; // bytes after 32768 (may be empty or 48-byte RTC)
	format: 'sav' | 'srm';
	primary: SlotInfo;
	backup: SlotInfo;
	activeSlot: 'primary' | 'backup';
};

export class SaveError extends Error {}

function u16be(b: Uint8Array, o: number): number { return (b[o] << 8) | b[o + 1]; }
function u24be(b: Uint8Array, o: number): number { return (b[o] << 16) | (b[o + 1] << 8) | b[o + 2]; }
function setU16be(b: Uint8Array, o: number, v: number): void { const x = Math.max(0, Math.min(65535, Math.floor(v))); b[o] = x >> 8; b[o + 1] = x & 0xff; }
function setU24be(b: Uint8Array, o: number, v: number): void { const x = Math.max(0, Math.min(0xffffff, Math.floor(v))); b[o] = x >> 16; b[o + 1] = (x >> 8) & 0xff; b[o + 2] = x & 0xff; }
function sumChecksum(data: Uint8Array, offset: number, length: number): number {
	let sum = 0;
	for (let i = 0; i < length; i++) sum = (sum + data[offset + i]) & 0xffff;
	return sum;
}

export function readSlotInfo(data: Uint8Array, base: number): SlotInfo {
	const checkValues = data[base + CHECK1_OFFSET] === CHECK_VALUE_1 && data[base + CHECK2_OFFSET] === CHECK_VALUE_2;
	const calcChecksum = sumChecksum(data, base + 9, GAME_DATA_LEN);
	const storedChecksum = data[base + CHECKSUM_OFFSET] | (data[base + CHECKSUM_OFFSET + 1] << 8);
	const checksumOK = calcChecksum === storedChecksum;
	return { base, checkValues, checksumOK, storedChecksum, calcChecksum, valid: checkValues && checksumOK };
}

export function inspectSave(bytes: Uint8Array, filename = ''): SaveContainer {
	if (bytes.length < SAVE_SIZE) throw new SaveError(`存档太小：${bytes.length} 字节（需要至少 32768 字节）`);
	const data = bytes.slice(0, SAVE_SIZE);
	const footer = bytes.slice(SAVE_SIZE);
	const primary = readSlotInfo(data, PRIMARY_BASE);
	const backup = readSlotInfo(data, BACKUP_BASE);
	if (!primary.valid && !backup.valid) {
		throw new SaveError('未找到有效 Gen2 存档槽：主槽和备份槽的 CheckValue 或校验和都无效。请确认是 .sav/.srm 电池存档，且未使用即时存档。');
	}
	const activeSlot: 'primary' | 'backup' = primary.valid ? 'primary' : 'backup';
	const lower = filename.toLowerCase();
	const format: 'sav' | 'srm' = lower.endsWith('.srm') ? 'srm' : 'sav';
	return { bytes, data: data.slice(), footer, format, primary, backup, activeSlot };
}

export function readSaveState(container: SaveContainer, lang: Lang): SaveState {
	const data = container.data;
	const slotBase = container.activeSlot === 'primary' ? PRIMARY_BASE : BACKUP_BASE;
	const gd = slotBase + 9;
	const rd = (field: string): number => gd + (L[field] ?? 0);
	const readBytes = (field: string, len: number): Uint8Array => data.slice(rd(field), rd(field) + len);
	const readName = (field: string, len: number): string => {
		const raw = readBytes(field, len);
		const t = decodeName(raw, lang);
		return t || '—';
	};
	const readBag = (numField: string, dataField: string, max: number): BagEntry[] => {
		const cntOff = rd(numField);
		const count = Math.min(max, data[rd(numField)]);
		const out: BagEntry[] = [];
		for (let i = 0; i < count; i++) {
			const p = rd(dataField) + i * 2;
			out.push({ item: data[p], qty: data[p + 1] });
		}
		return out;
	};
	const readKeyItems = (): number[] => {
		const count = Math.min(POCKET_MAX.key, data[rd('wNumKeyItems')]);
		const out: number[] = [];
		for (let i = 0; i < count; i++) out.push(data[rd('wKeyItems') + i]);
		return out;
	};
	const readTMHM = (): number[] => {
		const out: number[] = [];
		for (let i = 0; i < NUM_TMHM; i++) out.push(data[rd('wTMsHMs') + i] ?? 0);
		return out;
	};
	const rawBoxNamesOffset = rd('wBoxNames');
	const boxNames: string[] = [];
	for (let i = 0; i < NUM_BOXES; i++) {
		boxNames.push(decodeName(data.subarray(rawBoxNamesOffset + i * BOX_NAME_LENGTH, rawBoxNamesOffset + (i + 1) * BOX_NAME_LENGTH), lang) || (lang === 'zh' ? `盒子${i + 1}` : `BOX ${i + 1}`));
	}
	// party
	const partyCount = Math.min(6, data[rd('wPartyCount')]);
	const party: Mon[] = [];
	for (let i = 0; i < partyCount; i++) {
		const monOff = rd('wPartyMons') + i * PARTY_MON_SIZE;
		const otOff = rd('wPartyMonOT') + i * NAME_LENGTH;
		const nickOff = rd('wPartyMonNicknames') + i * MON_NAME_LENGTH;
		const ot = data.slice(otOff, otOff + NAME_LENGTH);
		const nick = data.slice(nickOff, nickOff + MON_NAME_LENGTH);
		const m = decodeMon(data, monOff, true, nick, ot, lang);
		recalcStats(m);
		party.push(m);
	}
	// boxes from stored banks
	const boxes: StoredBox[] = [];
	for (let b = 0; b < NUM_BOXES; b++) {
		const boxBase = b < 7 ? 0x4000 + b * BOX_SIZE : 0x6000 + (b - 7) * BOX_SIZE;
		const count = Math.min(MONS_PER_BOX, data[boxBase]);
		const mons: Array<Mon | null> = [];
		for (let i = 0; i < MONS_PER_BOX; i++) {
			if (i < count && data[boxBase + 1 + i] !== 0xff) {
				const species = data[boxBase + 1 + i];
				if (species === 0) { mons.push(null); continue; }
				const monOff = boxBase + 0x16 + i * BOX_MON_SIZE;
				const otOff = boxBase + 0x296 + i * NAME_LENGTH;
				const nickOff = boxBase + 0x372 + i * MON_NAME_LENGTH;
				const m = decodeMon(data, monOff, false, data.slice(nickOff, nickOff + MON_NAME_LENGTH), data.slice(otOff, otOff + NAME_LENGTH), lang);
				mons.push(m);
			} else mons.push(null);
		}
		boxes.push({ name: boxNames[b], mons });
	}
	const poke = readBytes('wPlayerData', L.wPlayerDataEnd - L.wPlayerData);
	const player: SaveState['player'] = {
		name: decodeName(data.subarray(rd('wPlayerName'), rd('wPlayerName') + NAME_LENGTH), lang),
		playerId: u16be(data, rd('wPlayerID')),
		secretId: u16be(data, rd('wSecretID')),
		momsName: readName('wMomsName', NAME_LENGTH),
		rivalName: readName('wRivalName', NAME_LENGTH),
		redsName: readName('wRedsName', NAME_LENGTH),
		greensName: readName('wGreensName', NAME_LENGTH),
		money: u24be(data, rd('wMoney')),
		momsMoney: u24be(data, rd('wMomsMoney')),
		momSavingMoney: data[rd('wMomSavingMoney')],
		coins: u16be(data, rd('wCoins')),
		johtoBadges: data[rd('wJohtoBadges')],
		kantoBadges: data[rd('wKantoBadges')],
		statusFlags: data[rd('wStatusFlags')],
		statusFlags2: data[rd('wStatusFlags2')],
		gameTimeHours: u16be(data, rd('wGameTimeHours')),
		gameTimeMinutes: data[rd('wGameTimeMinutes')],
		gameTimeSeconds: data[rd('wGameTimeSeconds')],
		gameTimeFrames: data[rd('wGameTimeFrames')],
		curDay: data[rd('wCurDay')],
		pokegearFlags: data[rd('wPokegearFlags')],
		dailyFlags1: data[rd('wDailyFlags1')],
		dailyFlags2: data[rd('wDailyFlags2')],
		optionsRaw: data[slotBase],
		optionsFlags: data[slotBase + 5] ?? 0,
		textboxFrame: data[slotBase + 2] ?? 0,
		textboxFlags: data[slotBase + 3] ?? 0,
		curBox: data[rd('wCurBox')] % NUM_BOXES,
		boxNames,
		items: readBag('wNumItems', 'wItems', POCKET_MAX.items),
		keyItems: readKeyItems(),
		balls: readBag('wNumBalls', 'wBalls', POCKET_MAX.balls),
		berries: readBag('wNumBerries', 'wBerries', POCKET_MAX.berries),
		medicine: readBag('wNumMedicine', 'wMedicine', POCKET_MAX.medicine),
		pcItems: [],
		tmhm: readTMHM()
	};
	// wPCItems stores its count in the first byte, followed by 40 item/qty pairs.
	{
		const count = Math.min(POCKET_MAX.pc, data[rd('wPCItems')]);
		player.pcItems = [];
		for (let i = 0; i < count; i++) {
			const p = rd('wPCItems') + 1 + i * 2;
			const item = data[p];
			if (item === 0) break;
			player.pcItems.push({ item, qty: data[p + 1] });
		}
	}
	void poke;
	const state: SaveState = {
		language: lang, player, party, boxes,
		pokedexCaught: readBytes('wPokedexCaught', POKEDEX_BYTES),
		pokedexSeen: readBytes('wPokedexSeen', POKEDEX_BYTES),
		unownDex: readBytes('wUnownDex', 26),
		unlockedUnowns: data[rd('wUnlockedUnowns')],
		eventFlags: readBytes('wEventFlags', EVENT_FLAG_BYTES)
	};
	return state;
}

export function getBit(buf: Uint8Array, index: number): boolean { return ((buf[index >> 3] ?? 0) & (1 << (index & 7))) !== 0; }
export function setBit(buf: Uint8Array, index: number, on: boolean): void {
	const byte = index >> 3; if (byte >= buf.length) return;
	if (on) buf[byte] |= (1 << (index & 7)); else buf[byte] &= ~(1 << (index & 7));
}
export function countBits(buf: Uint8Array, max?: number): number {
	let n = 0; const limit = max ?? buf.length * 8;
	for (let i = 0; i < limit; i++) if (getBit(buf, i)) n++;
	return n;
}

export function collectErrors(state: SaveState): { errors: string[]; warnings: string[] } {
	const errors: string[] = []; const warnings: string[] = [];
	const p = state.player;
	const fields: Array<[string, string, number]> = [
		['玩家名', p.name, NAME_LENGTH], ['妈妈名', p.momsName, NAME_LENGTH], ['劲敌名', p.rivalName, NAME_LENGTH],
		['Red名', p.redsName, NAME_LENGTH], ['Green名', p.greensName, NAME_LENGTH]
	];
	for (const [label, text, len] of fields) {
		const r = encodeNameField(text, state.language, len);
		if (r.error) errors.push(`${label}：${r.error}`);
	}
	if (p.money > 999999) errors.push('金钱不能超过 999999');
	if (p.coins > 65535) errors.push('游戏币不能超过 65535');
	if (p.pcItems.length > POCKET_MAX.pc) errors.push('PC 道具超过上限');
	for (const [label, bag, max] of [['道具', p.items, POCKET_MAX.items], ['精灵球', p.balls, POCKET_MAX.balls], ['树果', p.berries, POCKET_MAX.berries], ['药品', p.medicine, POCKET_MAX.medicine]] as const) {
		if (bag.length > max) errors.push(`${label}超过 ${max} 格上限`);
		for (const e of bag) if (!e.item || e.item > 256) errors.push(`${label}中存在无效道具 #${e.item}`);
	}
	if (p.keyItems.length > POCKET_MAX.key) errors.push(`重要物品超过 ${POCKET_MAX.key} 格上限`);
	for (const id of p.keyItems) if (!id || id > 256) errors.push(`重要物品中存在无效道具 #${id}`);
	if (p.tmhm.length > NUM_TMHM) errors.push('TM/HM 数量超过上限');
	if (state.party.length > 6) errors.push('队伍超过 6 只');
	state.party.forEach((m, i) => { for (const e of validateMon(m, state.language)) errors.push(`队伍第 ${i + 1} 只：${e}`); });
	state.boxes.forEach((box, bi) => {
		const count = box.mons.filter(Boolean).length;
		if (count > MONS_PER_BOX) errors.push(`盒子 ${bi + 1} 超过 ${MONS_PER_BOX} 格`);
		box.mons.forEach((m, i) => { if (m) for (const e of validateMon(m, state.language)) errors.push(`盒子 ${bi + 1} 第 ${i + 1} 格：${e}`); });
	});
	if (state.pokedexCaught.length !== POKEDEX_BYTES || state.pokedexSeen.length !== POKEDEX_BYTES) errors.push('图鉴数据长度异常');
	if (state.eventFlags.length !== EVENT_FLAG_BYTES) errors.push('事件 Flags 数据长度异常');
	for (let i = 0; i < NUM_BOXES; i++) {
		const r = encodeNameField(p.boxNames[i] ?? '', state.language, BOX_NAME_LENGTH);
		if (r.error) errors.push(`盒子 ${i + 1} 名称：${r.error}`);
	}
	if (errors.length === 0 && state.party.length === 0) warnings.push('队伍为空（游戏内可能无法正常开始战斗）');
	return { errors, warnings };
}

function encodeFieldChecked(text: string, lang: Lang, len: number, fallback: Uint8Array): Uint8Array {
	const r = encodeNameField(text, lang, len);
	return r.error ? fallback : r.field;
}

export type ExportResult = { bytes: Uint8Array; warnings: string[]; errors: string[] };

export function buildSaveFile(container: SaveContainer, state: SaveState): ExportResult {
	const { errors, warnings } = collectErrors(state);
	if (errors.length) return { bytes: container.bytes.slice(), warnings, errors };
	const data = container.data.slice();
	const lang = state.language;
	const p = state.player;
	const applySlot = (slotBase: number) => {
		const gd = slotBase + 9;
		const off = (field: string) => gd + (L[field] ?? 0);
		// options
		data[slotBase] = p.optionsRaw & 0xff;
		data[slotBase + 2] = p.textboxFrame & 0xff;
		data[slotBase + 3] = p.textboxFlags & 0xff;
		// names and player fields
		const writeName = (field: string, text: string, len: number) => {
			const old = data.slice(off(field), off(field) + len);
			data.set(encodeFieldChecked(text, lang, len, old), off(field));
		};
		writeName('wPlayerName', p.name, NAME_LENGTH);
		writeName('wMomsName', p.momsName, NAME_LENGTH);
		writeName('wRivalName', p.rivalName, NAME_LENGTH);
		writeName('wRedsName', p.redsName, NAME_LENGTH);
		writeName('wGreensName', p.greensName, NAME_LENGTH);
		setU16be(data, off('wPlayerID'), p.playerId);
		setU16be(data, off('wSecretID'), p.secretId);
		setU24be(data, off('wMoney'), p.money);
		setU24be(data, off('wMomsMoney'), p.momsMoney);
		data[off('wMomSavingMoney')] = p.momSavingMoney & 0xff;
		setU16be(data, off('wCoins'), p.coins);
		data[off('wJohtoBadges')] = p.johtoBadges & 0xff;
		data[off('wKantoBadges')] = p.kantoBadges & 0xff;
		data[off('wStatusFlags')] = p.statusFlags & 0xff;
		data[off('wStatusFlags2')] = p.statusFlags2 & 0xff;
		setU16be(data, off('wGameTimeHours'), p.gameTimeHours);
		data[off('wGameTimeMinutes')] = p.gameTimeMinutes & 0xff;
		data[off('wGameTimeSeconds')] = p.gameTimeSeconds & 0xff;
		data[off('wGameTimeFrames')] = p.gameTimeFrames & 0xff;
		data[off('wCurDay')] = p.curDay & 0xff;
		data[off('wPokegearFlags')] = p.pokegearFlags & 0xff;
		data[off('wDailyFlags1')] = p.dailyFlags1 & 0xff;
		data[off('wDailyFlags2')] = p.dailyFlags2 & 0xff;
		data[off('wCurBox')] = p.curBox % NUM_BOXES;
		// box names
		for (let i = 0; i < NUM_BOXES; i++) {
			const old = data.slice(off('wBoxNames') + i * BOX_NAME_LENGTH, off('wBoxNames') + (i + 1) * BOX_NAME_LENGTH);
			const fallback = encodeNameField(lang === 'zh' ? `盒子${i + 1}` : `BOX ${i + 1}`, lang, BOX_NAME_LENGTH).field;
			data.set(encodeFieldChecked(p.boxNames[i] ?? '', lang, BOX_NAME_LENGTH, old[0] === TERMINATOR ? fallback : old), off('wBoxNames') + i * BOX_NAME_LENGTH);
		}
		// pockets
		const writePairs = (numField: string, dataField: string, entries: BagEntry[], max: number) => {
			const count = Math.min(max, entries.length);
			data[off(numField)] = count;
			for (let i = 0; i < max; i++) {
				const pos = off(dataField) + i * 2;
				const e = entries[i];
				data[pos] = e ? e.item & 0xff : 0;
				data[pos + 1] = e ? e.qty & 0xff : 0;
			}
		};
		writePairs('wNumItems', 'wItems', p.items, POCKET_MAX.items);
		data[off('wNumKeyItems')] = Math.min(POCKET_MAX.key, p.keyItems.length);
		for (let i = 0; i < POCKET_MAX.key; i++) data[off('wKeyItems') + i] = p.keyItems[i] ?? 0;
		writePairs('wNumBalls', 'wBalls', p.balls, POCKET_MAX.balls);
		writePairs('wNumBerries', 'wBerries', p.berries, POCKET_MAX.berries);
		writePairs('wNumMedicine', 'wMedicine', p.medicine, POCKET_MAX.medicine);
		// wPCItems: count byte followed by 40 item/qty pairs.
		const pcCount = Math.min(POCKET_MAX.pc, p.pcItems.length);
		data[off('wPCItems')] = pcCount;
		for (let i = 0; i < POCKET_MAX.pc; i++) {
			const pos = off('wPCItems') + 1 + i * 2;
			const e = p.pcItems[i];
			data[pos] = e ? e.item & 0xff : 0;
			data[pos + 1] = e ? e.qty & 0xff : 0;
		}
		for (let i = 0; i < NUM_TMHM; i++) data[off('wTMsHMs') + i] = Math.max(0, Math.min(255, p.tmhm[i] ?? 0));
		// event flags / pokedex
		data.set(state.eventFlags.slice(0, EVENT_FLAG_BYTES), off('wEventFlags'));
		data.set(state.pokedexCaught.slice(0, POKEDEX_BYTES), off('wPokedexCaught'));
		data.set(state.pokedexSeen.slice(0, POKEDEX_BYTES), off('wPokedexSeen'));
		data.set(state.unownDex.slice(0, 26), off('wUnownDex'));
		data[off('wUnlockedUnowns')] = state.unlockedUnowns & 0xff;
		// party
		const partyCount = Math.min(6, state.party.length);
		data[off('wPartyCount')] = partyCount;
		for (let i = 0; i < 6; i++) {
			data[off('wPartySpecies') + i] = i < partyCount ? state.party[i].species & 0xff : (i === partyCount ? 0xff : 0);
			const monOff = off('wPartyMons') + i * PARTY_MON_SIZE;
			if (i < partyCount) {
				const m = state.party[i];
				const nick = encodeFieldChecked(m.nickname, lang, MON_NAME_LENGTH, m.nicknameField);
				const ot = encodeFieldChecked(m.otName, lang, NAME_LENGTH, m.otField);
				writeMon(data, monOff, m);
				data.set(nick, off('wPartyMonNicknames') + i * MON_NAME_LENGTH);
				data.set(ot, off('wPartyMonOT') + i * NAME_LENGTH);
			} else {
				data.fill(0, monOff, monOff + PARTY_MON_SIZE);
				data.fill(TERMINATOR, off('wPartyMonNicknames') + i * MON_NAME_LENGTH, off('wPartyMonNicknames') + (i + 1) * MON_NAME_LENGTH);
				data.fill(TERMINATOR, off('wPartyMonOT') + i * NAME_LENGTH, off('wPartyMonOT') + (i + 1) * NAME_LENGTH);
			}
		}
		data[off('wPartySpecies') + 6] = partyCount < 6 ? 0xff : 0;
	};
	applySlot(PRIMARY_BASE);
	applySlot(BACKUP_BASE);
	// boxes stored in banks 2/3; sync active box from current box
	const writeBox = (boxBase: number, box: StoredBox) => {
		// Gen2 boxes are stored compactly from slot 0; skip empty holes.
		const mons = box.mons.slice(0, MONS_PER_BOX).filter((m): m is Mon => !!m);
		const count = mons.length;
		data[boxBase] = count;
		for (let i = 0; i < 21; i++) {
			data[boxBase + 1 + i] = i < count ? (mons[i]?.species ?? 0) : 0xff;
		}
		for (let i = 0; i < MONS_PER_BOX; i++) {
			const m = mons[i] ?? null;
			const monOff = boxBase + 0x16 + i * BOX_MON_SIZE;
			const otOff = boxBase + 0x296 + i * NAME_LENGTH;
			const nickOff = boxBase + 0x372 + i * MON_NAME_LENGTH;
			if (m) {
				writeMon(data, monOff, m);
				data.set(encodeFieldChecked(m.nickname, lang, MON_NAME_LENGTH, m.nicknameField), nickOff);
				data.set(encodeFieldChecked(m.otName, lang, NAME_LENGTH, m.otField), otOff);
			} else {
				data.fill(0, monOff, monOff + BOX_MON_SIZE);
				data.fill(TERMINATOR, otOff, otOff + NAME_LENGTH);
				data.fill(TERMINATOR, nickOff, nickOff + MON_NAME_LENGTH);
			}
		}
		for (let i = 0; i < 2; i++) data[boxBase + 0x44e + i] = 0;
	};
	const boxes: StoredBox[] = state.boxes.map((b) => ({ name: b.name, mons: b.mons.slice(0, MONS_PER_BOX) }));
	for (let b = 0; b < NUM_BOXES; b++) {
		const base = b < 7 ? 0x4000 + b * BOX_SIZE : 0x6000 + (b - 7) * BOX_SIZE;
		writeBox(base, boxes[b]);
	}
	// active box mirror
	const cur = p.curBox % NUM_BOXES;
	const temp = new Uint8Array(BOX_SIZE);
	temp.set(data.slice(cur < 7 ? 0x4000 + cur * BOX_SIZE : 0x6000 + (cur - 7) * BOX_SIZE, cur < 7 ? 0x4000 + (cur + 1) * BOX_SIZE : 0x6000 + (cur - 7 + 1) * BOX_SIZE));
	data.set(temp, ACTIVE_BOX_OFFSET);
	// validate & checksum both slots
	for (const base of [PRIMARY_BASE, BACKUP_BASE]) {
		data[base + CHECK1_OFFSET] = CHECK_VALUE_1;
		data[base + CHECK2_OFFSET] = CHECK_VALUE_2;
		const sum = sumChecksum(data, base + 9, GAME_DATA_LEN);
		data[base + CHECKSUM_OFFSET] = sum & 0xff;
		data[base + CHECKSUM_OFFSET + 1] = (sum >> 8) & 0xff;
	}
	const out = new Uint8Array(container.bytes.length);
	out.set(data, 0);
	if (container.footer.length) out.set(container.footer, SAVE_SIZE);
	return { bytes: out, warnings, errors: [] };
}

export function defaultBoxName(index: number, lang: Lang): string { return lang === 'zh' ? `盒子${index + 1}` : `BOX ${index + 1}`; }
export function makeEmptyBox(index: number, lang: Lang): StoredBox {
	return { name: defaultBoxName(index, lang), mons: Array.from({ length: MONS_PER_BOX }, () => null) };
}
export function ensureBoxSlots(box: StoredBox): void {
	while (box.mons.length < MONS_PER_BOX) box.mons.push(null);
}
export function createMonForState(species: number, level: number, lang: Lang, party: boolean): Mon {
	return createNewMon(species, level, lang, party);
}
export function currentBox(state: SaveState): StoredBox { return state.boxes[state.player.curBox % NUM_BOXES]; }

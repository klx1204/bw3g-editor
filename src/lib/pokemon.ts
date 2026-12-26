import { speciesById, moveById, movesById, type SpeciesData } from './data';
import movesJson from '../data/moves.json';
import { decodeName, encodeNameField, defaultSpeciesNameField, type Lang, MON_NAME_LENGTH, NAME_LENGTH } from './codec';

export const BOX_MON_SIZE = 32;
export const PARTY_MON_SIZE = 48;
export const MONS_PER_BOX = 20;
export const NUM_BOXES = 14;

export const MON = {
	species: 0, item: 1, moves: 2, id: 6, exp: 8, statExp: 11, dvs: 21, pp: 23,
	happiness: 27, pokerus: 28, caught: 29, level: 31,
	status: 32, unused: 33, hp: 34, maxHp: 36, attack: 38, defense: 40, speed: 42, spAtk: 44, spDef: 46
} as const;

export type Mon = {
	species: number;
	item: number;
	moves: number[];
	pp: number[]; // packed byte: low 6 bits PP, high 2 bits PP Ups count
	id: number;
	exp: number;
	statExp: number[]; // [hp, atk, def, spd, spc], each 0..65535
	dvAtk: number;
	dvDef: number;
	dvSpd: number;
	dvSpc: number;
	happiness: number;
	pokerus: number;
	caughtTime: number;
	caughtLevel: number;
	caughtGender: number;
	caughtLocation: number;
	level: number;
	status: number;
	unused: number;
	hp: number;
	maxHp: number;
	attack: number;
	defense: number;
	speed: number;
	spAtk: number;
	spDef: number;
	isParty: boolean;
	nickname: string;
	otName: string;
	nicknameField: Uint8Array;
	otField: Uint8Array;
};

export type StoreMon = Mon & {
	errors: string[];
};

export function getBigEndian(buf: Uint8Array, off: number, size: number): number {
	let v = 0;
	for (let i = 0; i < size; i++) v = (v << 8) | buf[off + i];
	return v >>> 0;
}
export function setBigEndian(buf: Uint8Array, off: number, size: number, value: number): void {
	let v = Math.max(0, Math.floor(value));
	for (let i = size - 1; i >= 0; i--) { buf[off + i] = v & 0xff; v = Math.floor(v / 256); }
}
function getU16BE(buf: Uint8Array, off: number): number { return (buf[off] << 8) | buf[off + 1]; }
function setU16BE(buf: Uint8Array, off: number, value: number): void {
	const v = Math.max(0, Math.min(65535, Math.floor(value)));
	buf[off] = (v >> 8) & 0xff; buf[off + 1] = v & 0xff;
}
function getU24BE(buf: Uint8Array, off: number): number { return (buf[off] << 16) | (buf[off + 1] << 8) | buf[off + 2]; }
function setU24BE(buf: Uint8Array, off: number, value: number): void {
	const v = Math.max(0, Math.min(0xffffff, Math.floor(value)));
	buf[off] = (v >> 16) & 0xff; buf[off + 1] = (v >> 8) & 0xff; buf[off + 2] = v & 0xff;
}

export function decodeMon(buf: Uint8Array, off: number, isParty: boolean, nicknameField: Uint8Array, otField: Uint8Array, lang: Lang): Mon {
	const atkDef = buf[off + MON.dvs];
	const spdSpc = buf[off + MON.dvs + 1];
	const caught = buf[off + MON.caught];
	const caughtGenderLoc = buf[off + MON.caught + 1];
	const m: Mon = {
		species: buf[off + MON.species],
		item: buf[off + MON.item],
		moves: [buf[off + MON.moves], buf[off + MON.moves + 1], buf[off + MON.moves + 2], buf[off + MON.moves + 3]],
		pp: [buf[off + MON.pp], buf[off + MON.pp + 1], buf[off + MON.pp + 2], buf[off + MON.pp + 3]],
		id: getU16BE(buf, off + MON.id),
		exp: getU24BE(buf, off + MON.exp),
		statExp: [
			getU16BE(buf, off + MON.statExp), getU16BE(buf, off + MON.statExp + 2),
			getU16BE(buf, off + MON.statExp + 4), getU16BE(buf, off + MON.statExp + 6),
			getU16BE(buf, off + MON.statExp + 8)
		],
		dvAtk: atkDef >> 4, dvDef: atkDef & 0xf,
		dvSpd: spdSpc >> 4, dvSpc: spdSpc & 0xf,
		happiness: buf[off + MON.happiness],
		pokerus: buf[off + MON.pokerus],
		caughtTime: (caught >> 6) & 3,
		caughtLevel: caught & 0x3f,
		caughtGender: (caughtGenderLoc >> 7) & 1,
		caughtLocation: caughtGenderLoc & 0x7f,
		level: buf[off + MON.level],
		status: isParty ? buf[off + MON.status] : 0,
		unused: isParty ? buf[off + MON.unused] : 0,
		hp: isParty ? getU16BE(buf, off + MON.hp) : 0,
		maxHp: isParty ? getU16BE(buf, off + MON.maxHp) : 0,
		attack: isParty ? getU16BE(buf, off + MON.attack) : 0,
		defense: isParty ? getU16BE(buf, off + MON.defense) : 0,
		speed: isParty ? getU16BE(buf, off + MON.speed) : 0,
		spAtk: isParty ? getU16BE(buf, off + MON.spAtk) : 0,
		spDef: isParty ? getU16BE(buf, off + MON.spDef) : 0,
		isParty,
		nickname: decodeName(nicknameField, lang),
		otName: decodeName(otField, lang),
		nicknameField: Uint8Array.from(nicknameField),
		otField: Uint8Array.from(otField)
	};
	if (!isParty) {
		// box mons have no stored stats; compute display stats from species/level/DVs/Stat Exp
		recalcStats(m);
		m.hp = m.maxHp;
	}
	return m;
}

export function writeMon(buf: Uint8Array, off: number, m: Mon): void {
	const old = Uint8Array.from(buf.slice(off, off + (m.isParty ? PARTY_MON_SIZE : BOX_MON_SIZE)));
	buf[off + MON.species] = m.species & 0xff;
	buf[off + MON.item] = m.item & 0xff;
	for (let i = 0; i < 4; i++) buf[off + MON.moves + i] = m.moves[i] & 0xff;
	setU16BE(buf, off + MON.id, m.id);
	setU24BE(buf, off + MON.exp, m.exp);
	for (let i = 0; i < 5; i++) setU16BE(buf, off + MON.statExp + i * 2, m.statExp[i]);
	buf[off + MON.dvs] = ((m.dvAtk & 0xf) << 4) | (m.dvDef & 0xf);
	buf[off + MON.dvs + 1] = ((m.dvSpd & 0xf) << 4) | (m.dvSpc & 0xf);
	for (let i = 0; i < 4; i++) buf[off + MON.pp + i] = m.pp[i] & 0xff;
	buf[off + MON.happiness] = m.happiness & 0xff;
	buf[off + MON.pokerus] = m.pokerus & 0xff;
	buf[off + MON.caught] = (((m.caughtTime & 3) << 6) | (m.caughtLevel & 0x3f)) & 0xff;
	buf[off + MON.caught + 1] = (((m.caughtGender & 1) << 7) | (m.caughtLocation & 0x7f)) & 0xff;
	buf[off + MON.level] = m.level & 0xff;
	if (m.isParty) {
		buf[off + MON.status] = m.status & 0xff;
		buf[off + MON.unused] = m.unused & 0xff;
		setU16BE(buf, off + MON.hp, m.hp);
		setU16BE(buf, off + MON.maxHp, m.maxHp);
		setU16BE(buf, off + MON.attack, m.attack);
		setU16BE(buf, off + MON.defense, m.defense);
		setU16BE(buf, off + MON.speed, m.speed);
		setU16BE(buf, off + MON.spAtk, m.spAtk);
		setU16BE(buf, off + MON.spDef, m.spDef);
	}
}

export function speciesStats(id: number): SpeciesData | undefined { return speciesById.get(id); }

export function hpDv(m: Pick<Mon, 'dvAtk' | 'dvDef' | 'dvSpd' | 'dvSpc'>): number {
	return ((m.dvAtk & 1) << 3) | ((m.dvDef & 1) << 2) | ((m.dvSpd & 1) << 1) | (m.dvSpc & 1);
}

export function statExpBonus(se: number): number {
	return Math.min(63, Math.floor(Math.sqrt(Math.max(0, se)) / 4));
}

export function recalcStats(m: Mon): void {
	const sp = speciesById.get(m.species);
	if (!sp) return;
	const [bHp, bAtk, bDef, bSpd, bSat, bSdf] = sp.stats;
	const lv = Math.max(1, Math.min(100, m.level));
	const calc = (base: number, dv: number, se: number, hp: boolean) => {
		let v = Math.floor(((base + dv) * 2 + statExpBonus(se)) * lv / 100);
		v += hp ? lv + 10 : 5;
		return Math.max(1, Math.min(999, v));
	};
	const hdv = hpDv(m);
	const oldMax = m.maxHp || 0;
	m.maxHp = calc(bHp, hdv, m.statExp[0], true);
	// preserve damage ratio like a normal party edit; for new mons oldMax=0 => full heal
	if (oldMax > 0 && m.isParty) {
		const ratio = oldMax > 0 ? m.hp / oldMax : 1;
		m.hp = Math.min(m.maxHp, Math.round(m.maxHp * Math.max(0, Math.min(1, ratio))));
		if (m.hp <= 0 && m.hp !== 0) m.hp = 1;
	} else if (m.isParty) {
		m.hp = m.maxHp;
	}
	m.attack = calc(bAtk, m.dvAtk, m.statExp[1], false);
	m.defense = calc(bDef, m.dvDef, m.statExp[2], false);
	m.speed = calc(bSpd, m.dvSpd, m.statExp[3], false);
	m.spAtk = calc(bSat, m.dvSpc, m.statExp[4], false);
	m.spDef = calc(bSdf, m.dvSpc, m.statExp[4], false);
}

export function isShinyAttackDv(dvAtk: number): boolean {
	return (dvAtk & 0x2) !== 0; // 2, 3, 6, 7, 10, 11, 14, 15
}

export function isShiny(m: Pick<Mon, 'dvAtk' | 'dvDef' | 'dvSpd' | 'dvSpc'>): boolean {
	return m.dvDef === 10 && m.dvSpd === 10 && m.dvSpc === 10 && isShinyAttackDv(m.dvAtk);
}

/**
 * Toggle Gen 2 shininess through the DV bytes (there is no separate shiny flag).
 * Shiny: Def/Spd/Spc DV = 10 and Atk DV bit 1 set (2,3,6,7,10,11,14,15).
 * Clearing shiny lowers Def DV from 10 to 9 so the DV pattern is no longer shiny.
 */
export function setShiny(m: Mon, shiny: boolean): void {
	if (shiny) {
		m.dvDef = 10; m.dvSpd = 10; m.dvSpc = 10;
		if (!isShinyAttackDv(m.dvAtk)) m.dvAtk |= 0x2;
	} else if (isShiny(m)) {
		m.dvDef = 9;
	}
	recalcStats(m);
}

export function monGender(m: Pick<Mon, 'dvAtk' | 'dvSpd' | 'species'>): 'male' | 'female' | 'unknown' {
	const sp = speciesById.get(m.species);
	if (!sp) return 'unknown';
	const r = sp.genderRatio;
	if (r === 'GENDER_UNKNOWN') return 'unknown';
	if (r === 'GENDER_F0') return 'male';
	if (r === 'GENDER_F100') return 'female';
	const threshold: Record<string, number> = { GENDER_F12_5: 0x1f, GENDER_F25: 0x3f, GENDER_F50: 0x7f, GENDER_F75: 0xbf, GENDER_F100: 0xfe };
	const t = threshold[r];
	if (t === undefined) return 'unknown';
	const b = (m.dvAtk << 4) | m.dvSpd;
	return b <= t ? 'female' : 'male';
}

export function growthExp(rate: string, level: number): number {
	const n = Math.max(1, Math.min(100, level));
	switch (rate) {
		case 'GROWTH_SLIGHTLY_FAST': return Math.floor(3 * n ** 3 / 4 + 10 * n ** 2 - 30);
		case 'GROWTH_SLIGHTLY_SLOW': return Math.floor(3 * n ** 3 / 4 + 20 * n ** 2 - 70);
		case 'GROWTH_MEDIUM_SLOW': return Math.max(0, Math.floor(6 * n ** 3 / 5 - 15 * n ** 2 + 100 * n - 140));
		case 'GROWTH_FAST': return Math.floor(4 * n ** 3 / 5);
		case 'GROWTH_SLOW': return Math.floor(5 * n ** 3 / 4);
		default: return n ** 3;
	}
}

export function levelExpRange(speciesId: number, level: number): { min: number; next: number } {
	const sp = speciesById.get(speciesId);
	const rate = sp?.growthRate ?? 'GROWTH_MEDIUM_FAST';
	return { min: growthExp(rate, level), next: level >= 100 ? growthExp(rate, 100) : growthExp(rate, level + 1) };
}

export function ppMax(mon: Mon, moveIndex: number): number {
	const moveId = mon.moves[moveIndex];
	const mv = moveById(moveId);
	if (!mv) return 0;
	const ups = (mon.pp[moveIndex] >> 6) & 3;
	return Math.floor(mv.pp * (100 + ups * 20) / 100);
}
export function ppRemaining(mon: Mon, moveIndex: number): number { return mon.pp[moveIndex] & 0x3f; }
export function setPP(mon: Mon, moveIndex: number, remaining: number, ups: number): void {
	mon.pp[moveIndex] = ((Math.max(0, Math.min(3, ups)) << 6) | Math.max(0, Math.min(63, remaining))) & 0xff;
}

/** Gen2 DV / Stat Exp shortcuts. 6V = all four DVs 15; 5V+0Atk = Atk 0, others 15. */
export function applyDvPreset(m: Mon, preset: '6v' | '5v0atk' | 'zero'): void {
	if (preset === '6v') { m.dvAtk = 15; m.dvDef = 15; m.dvSpd = 15; m.dvSpc = 15; }
	else if (preset === '5v0atk') { m.dvAtk = 0; m.dvDef = 15; m.dvSpd = 15; m.dvSpc = 15; }
	else { m.dvAtk = 0; m.dvDef = 0; m.dvSpd = 0; m.dvSpc = 0; }
	recalcStats(m);
}

/** Gen2 Stat Exp shortcuts. Gen2 has 65535 max per stat and one shared Special stat. */
export function applyStatExpPreset(m: Mon, preset: 'physical' | 'special' | 'max' | 'zero'): void {
	if (preset === 'physical') { m.statExp = [0, 65535, 0, 65535, 0]; }
	else if (preset === 'special') { m.statExp = [0, 0, 0, 65535, 65535]; }
	else if (preset === 'max') { m.statExp = [65535, 65535, 65535, 65535, 65535]; }
	else { m.statExp = [0, 0, 0, 0, 0]; }
	recalcStats(m);
}

export function defaultMovesFor(speciesId: number, level: number): number[] {
	const sp = speciesById.get(speciesId);
	const out: number[] = [];
	if (sp) {
		for (const entry of sp.learnset) {
			if (entry.level <= level && entry.move) {
				const mv = movesById.get(0); // no-op to keep imports simple
				void mv;
				const id = moveIdByKey(entry.move);
				if (id && !out.includes(id)) out.push(id);
			}
		}
	}
	let arr = out.slice(-4);
	if (arr.length === 0) {
		// fallback: first four moves from data
		arr = [1, 2, 3, 4].filter((id) => movesById.has(id));
	}
	while (arr.length < 4) arr.push(0);
	return arr;
}

const keyToMoveId = new Map<string, number>((movesJson as Array<{ id: number; key: string }>).map((m) => [m.key, m.id]));
export function moveIdByKey(key: string): number | undefined { return keyToMoveId.get(key); }

export function createNewMon(species: number, level: number, lang: Lang, isParty: boolean, asBox = false): Mon {
	const lv = Math.max(1, Math.min(100, Math.floor(level)));
	const sp = speciesById.get(species);
	const moves = defaultMovesFor(species, lv);
	const nick = defaultSpeciesNameField(species, lang, MON_NAME_LENGTH);
	const ot = encodeNameField(lang === 'zh' ? '训练家' : 'TRAINER', lang, NAME_LENGTH);
	const dvBytes = new Uint8Array([0x00, 0x00]);
	const m: Mon = {
		species, item: 0, moves,
		pp: [0, 0, 0, 0],
		id: 0,
		exp: growthExp(sp?.growthRate ?? 'GROWTH_MEDIUM_FAST', lv),
		statExp: [0, 0, 0, 0, 0],
		dvAtk: 0, dvDef: 0, dvSpd: 0, dvSpc: 0,
		happiness: 70, pokerus: 0, caughtTime: 0,
		caughtLevel: lv, caughtGender: 0, caughtLocation: 0,
		level: lv, status: 0, unused: 0,
		hp: 0, maxHp: 0, attack: 0, defense: 0, speed: 0, spAtk: 0, spDef: 0,
		isParty, nickname: nick.text, otName: lang === 'zh' ? '训练家' : 'TRAINER',
		nicknameField: nick.field, otField: ot.field
	};
	void dvBytes; void asBox;
	for (let i = 0; i < 4; i++) {
		const mv = moveById(m.moves[i]);
		setPP(m, i, mv?.pp ?? 0, 0);
	}
	recalcStats(m);
	m.hp = m.maxHp;
	return m;
}

export function cloneMon(m: Mon): Mon {
	return {
		...m,
		moves: [...m.moves], pp: [...m.pp], statExp: [...m.statExp],
		nicknameField: Uint8Array.from(m.nicknameField), otField: Uint8Array.from(m.otField)
	};
}

export function validateMon(m: Mon, lang: Lang): string[] {
	const errs: string[] = [];
	if (!speciesById.has(m.species)) errs.push(`无效物种 #${m.species}`);
	if (m.level < 1 || m.level > 100) errs.push('等级必须在 1–100 之间');
	if (m.item !== 0 && m.item > 256) errs.push(`无效持有物 #${m.item}`);
	for (let i = 0; i < 4; i++) {
		if (m.moves[i] !== 0 && !movesById.has(m.moves[i])) errs.push(`招式 ${i + 1} 无效`);
		if ((m.pp[i] & 0x3f) > ((m.moves[i] === 0) ? 63 : 63)) errs.push(`PP ${i + 1} 超出范围`);
		if (((m.pp[i] >> 6) & 3) > 3) errs.push(`PP Up ${i + 1} 超出范围`);
	}
	if ([m.dvAtk, m.dvDef, m.dvSpd, m.dvSpc].some((v) => v < 0 || v > 15)) errs.push('DV 必须在 0–15 之间');
	if (m.statExp.some((v) => v < 0 || v > 65535)) errs.push('Stat Exp 必须在 0–65535 之间');
	if (m.happiness < 0 || m.happiness > 255) errs.push('亲密度必须在 0–255 之间');
	if (m.pokerus < 0 || m.pokerus > 255) errs.push('宝可病毒值必须在 0–255 之间');
	if (m.caughtLevel < 0 || m.caughtLevel > 63) errs.push('捕获等级超出范围');
	if (m.isParty && (m.hp < 0 || m.hp > m.maxHp)) errs.push('当前 HP 超出范围');
	const nickCheck = encodeNameField(m.nickname, lang, MON_NAME_LENGTH);
	if (nickCheck.error) errs.push(nickCheck.error);
	const otCheck = encodeNameField(m.otName, lang, NAME_LENGTH);
	if (otCheck.error) errs.push(otCheck.error);
	return errs;
}

export function syncFieldsFromNames(m: Mon, lang: Lang): { nickError?: string; otError?: string } {
	const n = encodeNameField(m.nickname, lang, MON_NAME_LENGTH);
	if (!n.error) m.nicknameField = n.field;
	const o = encodeNameField(m.otName, lang, NAME_LENGTH);
	if (!o.error) m.otField = o.field;
	return { nickError: n.error, otError: o.error };
}

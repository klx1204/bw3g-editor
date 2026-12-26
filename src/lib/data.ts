import speciesJson from '../data/species.json';
import movesJson from '../data/moves.json';
import itemsJson from '../data/items.json';
import tmhmJson from '../data/tmhm.json';
import flagsJson from '../data/flags.json';
import type { Lang } from './codec';

export type SpeciesData = {
	id: number; key: string; name_en: string; name_zh: string;
	types: string[]; types_zh: string[]; stats: number[]; catchRate: number; baseExp: number;
	genderRatio: string; growthRate: string; tmhm: string[];
	learnset: Array<{ level: number; move: string }>;
	eggMoves: string[]; evolvesFrom: string[]; evolutionMove: string | null;
};
export type MoveData = {
	id: number; key: string; name_en: string; name_zh: string; type: string; type_zh: string;
	category: string; power: number; accuracy: number; pp: number; effect: string; chance: number;
};
export type ItemData = {
	id: number; key: string; name_en: string; name_zh: string; price: number; pocket: string;
};
export type FlagData = { key: string; comment: string };

export const speciesList = speciesJson as SpeciesData[];
export const movesList = movesJson as MoveData[];
export const itemsList = itemsJson as ItemData[];
export const tmhmData = tmhmJson as { moves: string[]; names: string[]; bagCount: number };
export const eventFlags = (flagsJson as { event: FlagData[]; engine: FlagData[] }).event;
export const engineFlags = (flagsJson as { event: FlagData[]; engine: FlagData[] }).engine;

export const speciesById = new Map(speciesList.map((s) => [s.id, s]));
export const speciesByKey = new Map(speciesList.map((s) => [s.key, s]));
export const movesById = new Map(movesList.map((m) => [m.id, m]));
export const movesByKey = new Map(movesList.map((m) => [m.key, m]));
export const itemsById = new Map(itemsList.map((i) => [i.id, i]));
export const eventFlagIndex = new Map(eventFlags.map((f, i) => [f.key, i]));
export const engineFlagIndex = new Map(engineFlags.map((f, i) => [f.key, i]));
export const tmhmMoveKeys = tmhmData.moves;
export const tmhmIndexByKey = new Map(tmhmMoveKeys.map((k, i) => [k, i]));
export const tmhmNames = tmhmData.names;

export function speciesName(id: number, lang: Lang): string {
	if (!id) return '—';
	const s = speciesById.get(id);
	if (!s) return `#${id}`;
	return lang === 'zh' ? s.name_zh || s.name_en : s.name_en;
}
export function speciesLabel(id: number, lang: Lang, showBoth = false): string {
	const s = speciesById.get(id);
	if (!s) return `#${id}`;
	if (showBoth && lang === 'zh') return `${s.name_zh} / ${s.name_en}`;
	return lang === 'zh' ? s.name_zh || s.name_en : s.name_en;
}
export function moveName(id: number, lang: Lang): string {
	if (!id) return '—';
	const m = movesById.get(id);
	if (!m) return `#${id}`;
	return lang === 'zh' ? m.name_zh || m.name_en : m.name_en;
}
export function moveByKey(key: string): MoveData | undefined {
	return movesByKey.get(key);
}
export function itemName(id: number, lang: Lang): string {
	if (!id) return '—';
	const it = itemsById.get(id);
	if (!it) return `#${id}`;
	return lang === 'zh' ? it.name_zh || it.name_en : it.name_en;
}
export function itemById(id: number): ItemData | undefined { return itemsById.get(id); }
export function moveById(id: number): MoveData | undefined { return movesById.get(id); }

export function typeName(type: string, lang: Lang): string {
	const m = movesList.find((x) => x.type === type);
	if (m) return lang === 'zh' ? m.type_zh : type[0] + type.slice(1).toLowerCase();
	const map: Record<string, string> = {
		NORMAL: '一般', FIGHTING: '格斗', FLYING: '飞行', POISON: '毒', GROUND: '地面', ROCK: '岩石', BUG: '虫',
		GHOST: '幽灵', STEEL: '钢', FIRE: '火', WATER: '水', GRASS: '草', ELECTRIC: '电', PSYCHIC: '超能力',
		ICE: '冰', DRAGON: '龙', DARK: '恶', FAIRY: '妖精', CURSE_TYPE: '未知', MYSTERY: '???'
	};
	return lang === 'zh' ? map[type] ?? type : type[0] + type.slice(1).toLowerCase();
}

export const NATURE_STUBS = null; // BW3G is Gen 2: no natures/abilities; kept explicit for UI labels.
export const GENERATION_NOTE = 'Gen 2 系统：使用 DVs（0–15）与 Stat Exp（0–65535），没有性格/特性。';

export const TMHM_LABELS = tmhmNames;

export function isTMHMInBag(index: number): boolean { return index < tmhmData.bagCount; }

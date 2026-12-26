import { speciesById, speciesName, moveById, moveName, tmhmMoveKeys, tmhmNames, tmhmIndexByKey, tmhmData, type SpeciesData } from './data';
import type { Mon } from './pokemon';
import type { Lang } from './codec';
import type { PickerOption, PickerTag, PickerTagTone } from './ui-types';

export type MoveCategory = 'level' | 'preevo-level' | 'evolution' | 'tm' | 'hm' | 'tutor' | 'egg';

export type MoveSource = {
	category: MoveCategory;
	label: string;
	requirementMet: boolean;
	level?: number;
	speciesId?: number;
	tmNumber?: string;
};

export type MoveLegality = {
	moveId: number;
	legal: boolean;
	familyLegal: boolean;
	sources: MoveSource[];
	summary: string;
	reason?: string;
	levelRequired?: number;
};

function catName(cat: MoveCategory, uiLang: Lang): string {
	const zh: Record<MoveCategory, string> = { level: '升级招式', 'preevo-level': '升级招式·前形态', evolution: '进化招式', tm: 'TM', hm: 'HM', tutor: '教学招式', egg: '蛋招式' };
	const en: Record<MoveCategory, string> = { level: 'Level-up', 'preevo-level': 'Pre-evo level-up', evolution: 'Evolution move', tm: 'TM', hm: 'HM', tutor: 'Tutor move', egg: 'Egg move' };
	return uiLang === 'zh' ? zh[cat] : en[cat];
}

export function moveCategoryTag(category: string, uiLang: Lang): PickerTag {
	if (category === 'PHYSICAL') return { text: uiLang === 'zh' ? '物理' : 'Physical', tone: 'phys' };
	if (category === 'SPECIAL') return { text: uiLang === 'zh' ? '特殊' : 'Special', tone: 'special' };
	return { text: uiLang === 'zh' ? '变化' : 'Status', tone: 'status' };
}

function sourceTone(source: MoveSource): PickerTagTone {
	if (!source.requirementMet) return 'warn';
	switch (source.category) {
		case 'level': case 'preevo-level': return 'level';
		case 'evolution': return 'evo';
		case 'tm': return 'tm';
		case 'hm': return 'hm';
		case 'tutor': return 'tutor';
		case 'egg': return 'egg';
	}
}

/** Evolution family ancestors + self (self first, then pre-evolutions recursively). */
export function getFamily(speciesId: number): SpeciesData[] {
	const out: SpeciesData[] = [];
	const seen = new Set<number>();
	const visit = (id: number) => {
		if (seen.has(id)) return;
		const sp = speciesById.get(id);
		if (!sp) return;
		seen.add(id);
		out.push(sp);
		for (const key of sp.evolvesFrom ?? []) {
			const pre = speciesByKey.get(key);
			if (pre) visit(pre.id);
		}
	};
	visit(speciesId);
	return out;
}
import { speciesByKey } from './data';
function keyToId(key: string): number { return speciesByKey.get(key)?.id ?? 0; }

export function getMoveLegality(mon: Mon, moveId: number, gameLang: Lang, uiLang: Lang): MoveLegality {
	if (!moveId || !moveById(moveId)) {
		return { moveId, legal: !moveId, familyLegal: !moveId, sources: [], summary: '', reason: moveId ? '无效招式 ID' : undefined };
	}
	const mv = moveById(moveId)!;
	const key = mv.key;
	const family = getFamily(mon.species);
	const sources: MoveSource[] = [];

	// 1) Level-up moves of self and pre-evolutions (any level is family-legal; requirementMet checks current level).
	for (const sp of family) {
		let minLevel: number | undefined;
		for (const e of sp.learnset) if (e.move === key && (minLevel === undefined || e.level < minLevel)) minLevel = e.level;
		if (minLevel !== undefined) {
			const cat: MoveCategory = sp.id === mon.species ? 'level' : 'preevo-level';
			const met = mon.level >= minLevel;
			const prefix = sp.id === mon.species
				? (uiLang === 'zh' ? '升级招式' : 'Level-up')
				: (uiLang === 'zh' ? `升级招式（前形态：${speciesName(sp.id, gameLang)}）` : `Level-up (pre-evo ${speciesName(sp.id, gameLang)})`);
			sources.push({ category: cat, label: `${prefix} Lv.${minLevel}`, requirementMet: met, level: minLevel, speciesId: sp.id });
		}
	}
	// 2) Evolution move of current species.
	if (family[0]?.evolutionMove === key) {
		sources.push({ category: 'evolution', label: uiLang === 'zh' ? '进化招式' : 'Evolution move', requirementMet: true });
	}
	// 3) TM / HM / Move Tutor compatibility of self and pre-evolutions.
	for (const sp of family) {
		if (!(sp.tmhm ?? []).includes(key)) continue;
		const idx = tmhmIndexByKey.get(key);
		if (idx === undefined) continue;
		const number = tmhmNames[idx] ?? '';
		let cat: MoveCategory;
		let base: string;
		if (idx < 50) { cat = 'tm'; base = number; }
		else if (idx < tmhmData.bagCount) { cat = 'hm'; base = number; }
		else { cat = 'tutor'; base = uiLang === 'zh' ? `教学招式 ${number}` : `Tutor ${number}`; }
		const who = sp.id === mon.species ? '' : (uiLang === 'zh' ? `（前形态：${speciesName(sp.id, gameLang)}）` : ` (pre-evo ${speciesName(sp.id, gameLang)})`);
		sources.push({ category: cat, label: `${base}${who}`, requirementMet: true, speciesId: sp.id, tmNumber: number });
	}
	// 4) Egg moves from self/pre-evolutions' family egg move lists.
	for (const sp of family) {
		if (!(sp.eggMoves ?? []).includes(key)) continue;
		const who = speciesName(sp.id, gameLang);
		sources.push({ category: 'egg', label: uiLang === 'zh' ? `蛋招式（${who}）` : `Egg move (${who})`, requirementMet: true, speciesId: sp.id });
	}

	const familyLegal = sources.length > 0;
	// de-duplicate identical labels while keeping priority order
	const seenLabel = new Set<string>();
	const unique = sources.filter((s) => { if (seenLabel.has(s.label)) return false; seenLabel.add(s.label); return true; });
	const met = unique.filter((s) => s.requirementMet);
	const legal = met.length > 0;
	const levelReq = !legal && unique.length > 0 ? Math.min(...unique.map((s) => s.level ?? 0)) : undefined;
	let reason: string | undefined;
	if (!familyLegal) reason = uiLang === 'zh' ? '不在该物种/进化家族的合法招式列表中' : 'Not in this species/evolution family legal move list';
	else if (!legal) reason = uiLang === 'zh' ? `升级招式需要 Lv.${levelReq}（当前 Lv.${mon.level}）` : `Level-up move requires Lv.${levelReq} (currently Lv.${mon.level})`;
	const summary = (met.length ? met : unique).map((s) => s.label).join(' / ');
	return { moveId, legal, familyLegal, sources: unique, summary, reason, levelRequired: levelReq };
}

export function getMonMoveLegality(mon: Mon, gameLang: Lang, uiLang: Lang): MoveLegality[] {
	return mon.moves.map((id) => getMoveLegality(mon, id, gameLang, uiLang));
}

export function getLegalMoveOptions(mon: Mon, gameLang: Lang, uiLang: Lang): PickerOption[] {
	// Collect all moves reachable by this evolution family. Only family-legal moves are
	// offered (plus any currently equipped illegal move so it can be diagnosed/replaced).
	const byId = new Map<number, { sub: string; group: string; order: number; tags: PickerTag[] }>();
	for (let id = 1; id <= 255; id++) {
		const info = getMoveLegality(mon, id, gameLang, uiLang);
		if (!info.familyLegal) continue;
		const mv = moveById(id)!;
		const met = info.sources.filter((s) => s.requirementMet);
		const focus = met.length ? met : info.sources;
		const levelSrc = focus
			.filter((s) => s.category === 'level' || s.category === 'preevo-level')
			.sort((a, b) => (a.level ?? 0) - (b.level ?? 0))[0];
		const tmIndex = (key: string) => tmhmIndexByKey.get(key) ?? 0;
		let group: string;
		let order: number;
		if (levelSrc) {
			group = catName('level', uiLang);
			order = 100000 + (levelSrc.level ?? 0) * 1000 + id;
		} else if (focus.some((s) => s.category === 'evolution')) {
			group = catName('evolution', uiLang);
			order = 200000 + id;
		} else {
			const tm = focus.find((s) => s.category === 'tm');
			const hm = focus.find((s) => s.category === 'hm');
			const tutor = focus.find((s) => s.category === 'tutor');
			const egg = focus.find((s) => s.category === 'egg');
			const key = mv.key;
			if (tm) { group = catName('tm', uiLang); order = 300000 + tmIndex(key) * 1000 + id; }
			else if (hm) { group = catName('hm', uiLang); order = 400000 + tmIndex(key) * 1000 + id; }
			else if (tutor) { group = catName('tutor', uiLang); order = 500000 + tmIndex(key) * 1000 + id; }
			else if (egg) { group = catName('egg', uiLang); order = 600000 + id; }
			else { group = uiLang === 'zh' ? '其他' : 'Other'; order = 800000 + id; }
		}
		// Category (Physical / Special / Status) plus each legal source, e.g.
		// "升级招式 Lv.7", "TM35", "教学招式 MT05", "蛋招式（暖暖猪）".
		// Unmet level-up sources are shown with a warning tone instead of repeating "需 Lv.X".
		const tags: PickerTag[] = [moveCategoryTag(mv.category, uiLang)];
		for (const source of info.sources) tags.push({ text: source.label, tone: sourceTone(source) });
		const sub = `${moveCategoryTag(mv.category, uiLang).text} · ${info.sources.map((s) => s.label).join(' / ')}`;
		byId.set(id, { sub, group, order, tags });
	}
	// Always keep current illegal moves visible/selectable for diagnosis.
	for (const id of mon.moves) {
		if (!id || byId.has(id)) continue;
		const info = getMoveLegality(mon, id, gameLang, uiLang);
		if (!info.familyLegal) {
			const mv = moveById(id);
			byId.set(id, {
				sub: uiLang === 'zh' ? `不合法：${info.reason}` : `Illegal: ${info.reason}`,
				group: uiLang === 'zh' ? '当前招式·不合法' : 'Current · illegal', order: 900000 + id,
				tags: [moveCategoryTag(mv?.category ?? '', uiLang), { text: uiLang === 'zh' ? '不合法' : 'Illegal', tone: 'error' }]
			});
		}
	}
	const sorted = [...byId.entries()].sort((a, b) => a[1].order - b[1].order);
	const out: PickerOption[] = [{ id: 0, label: uiLang === 'zh' ? '（无）' : '(None)', sub: uiLang === 'zh' ? '清空此招式栏' : 'Clear this move slot', group: uiLang === 'zh' ? '空' : 'Empty' }];
	for (const [id, o] of sorted) {
		out.push({ id, label: `${moveName(id, 'zh')} / ${moveName(id, 'en')}`, sub: o.sub, group: o.group, tags: o.tags });
	}
	return out;
}

export function duplicateMoveWarnings(mon: Mon, gameLang: Lang, uiLang: Lang): string[] {
	const out: string[] = [];
	const seen = new Map<number, number>();
	mon.moves.forEach((id, i) => {
		if (!id) return;
		if (seen.has(id)) out.push(uiLang === 'zh' ? `招式 ${moveName(id, gameLang)} 重复出现在第 ${seen.get(id)! + 1} 和第 ${i + 1} 栏` : `Duplicate move ${moveName(id, gameLang)} in slots ${seen.get(id)! + 1} and ${i + 1}`);
		else seen.set(id, i);
	});
	return out;
}

export function moveLegalityWarnings(mon: Mon, gameLang: Lang, uiLang: Lang): string[] {
	const out: string[] = [];
	const infos = getMonMoveLegality(mon, gameLang, uiLang);
	infos.forEach((info, i) => {
		if (!info.moveId) return;
		if (!info.legal) {
			const nm = moveName(info.moveId, gameLang);
			if (info.familyLegal && info.levelRequired !== undefined) {
				out.push(uiLang === 'zh'
					? `招式 ${i + 1}「${nm}」等级不足：需要 Lv.${info.levelRequired}（当前 Lv.${mon.level}）`
					: `Move ${i + 1} "${nm}" level too low: requires Lv.${info.levelRequired} (currently Lv.${mon.level})`);
			} else {
				out.push(uiLang === 'zh' ? `招式 ${i + 1}「${nm}」不合法：${info.reason}` : `Move ${i + 1} "${nm}" is illegal: ${info.reason}`);
			}
		}
	});
	out.push(...duplicateMoveWarnings(mon, gameLang, uiLang));
	return out;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createNewMon, setPP, ppMax } from '../src/lib/pokemon';
import { getMoveLegality, getLegalMoveOptions, getFamily, duplicateMoveWarnings, moveLegalityWarnings } from '../src/lib/moves';
import { speciesByKey, movesByKey } from '../src/lib/data';
import { inspectSave, readSaveState, buildSaveFile } from '../src/lib/save';

const mid = (key: string) => movesByKey.get(key)!.id;
const SAVE_PATH = process.env.BW3G_SAVE || '/Users/klx1204/Downloads/Pokemon/bw3/work/save_backup/orig.srm';
const HAS_SAVE = fs.existsSync(SAVE_PATH);

test('Tepig lv5 move legality: level-up, TM, HM, tutor, egg and illegal family', () => {
	const t = createNewMon(4, 5, 'zh', true);
	const tackle = getMoveLegality(t, mid('TACKLE'), 'zh', 'zh');
	assert.equal(tackle.legal, true);
	assert.equal(tackle.sources[0].category, 'level');
	assert.equal(tackle.sources[0].level, 1);
	assert.match(tackle.summary, /Lv\.1/);

	const ember = getMoveLegality(t, mid('EMBER'), 'zh', 'zh');
	assert.equal(ember.familyLegal, true);
	assert.equal(ember.legal, false);
	assert.equal(ember.levelRequired, 7);
	assert.equal(ember.sources[0].category, 'level');
	assert.match(ember.reason ?? '', /Lv\.7/);

	const flamethrower = getMoveLegality(t, mid('FLAMETHROWER'), 'zh', 'zh');
	assert.equal(flamethrower.legal, true);
	assert.ok(flamethrower.sources.some((s) => s.category === 'tm' && s.tmNumber === 'TM35'));

	const strength = getMoveLegality(t, mid('STRENGTH'), 'zh', 'zh');
	assert.equal(strength.legal, true);
	assert.ok(strength.sources.some((s) => s.category === 'hm' && s.tmNumber === 'HM04'));

	const firePunch = getMoveLegality(t, mid('FIRE_PUNCH'), 'zh', 'zh');
	assert.equal(firePunch.legal, true);
	assert.ok(firePunch.sources.some((s) => s.category === 'tutor' && s.label.includes('MT05')));

	const bodySlam = getMoveLegality(t, mid('BODY_SLAM'), 'zh', 'zh');
	assert.equal(bodySlam.legal, true);
	assert.equal(bodySlam.sources[0].category, 'egg');
	assert.match(bodySlam.sources[0].label, /蛋招式/);

	const surf = getMoveLegality(t, mid('SURF'), 'zh', 'zh');
	assert.equal(surf.familyLegal, false);
	assert.equal(surf.legal, false);
	assert.equal(surf.sources.length, 0);

	const flareBlitz = getMoveLegality(t, mid('FLARE_BLITZ'), 'zh', 'zh');
	assert.equal(flareBlitz.familyLegal, true);
	assert.equal(flareBlitz.legal, false);
	assert.equal(flareBlitz.levelRequired, 39);
});

test('pre-evolution moves are family-legal and labelled with the pre-evolution', () => {
	const pignite = createNewMon(5, 20, 'zh', true);
	const family = getFamily(5).map((s) => s.key);
	assert.deepEqual(family, ['PIGNITE', 'TEPIG']);
	const ember = getMoveLegality(pignite, mid('EMBER'), 'zh', 'zh');
	assert.equal(ember.legal, true);
	assert.ok(ember.sources.some((s) => s.category === 'preevo-level' && s.speciesId === 4));
	assert.match(ember.summary, /前形态：暖暖猪/);
	// A move only Snivy's family learns must not be offered to Pignite's family.
	const vineWhip = getMoveLegality(pignite, mid('VINE_WHIP'), 'zh', 'zh');
	assert.equal(vineWhip.familyLegal, false);
});

test('branch evolutions do not share each other\'s exclusive level-up moves', () => {
	const vaporeon = createNewMon(177, 50, 'zh', true);
	const flareon = speciesByKey.get('FLAREON')!;
	const evee = speciesByKey.get('EEVEE')!;
	const eeveeKnown = new Set(evee.learnset.map((e) => e.move));
	const flareExclusive = flareon.learnset.map((e) => e.move).find((k) => !eeveeKnown.has(k));
	assert.ok(flareExclusive, 'expected Flareon to have an exclusive level-up move');
	const info = getMoveLegality(vaporeon, mid(flareExclusive!), 'zh', 'zh');
	assert.equal(info.familyLegal, false);
	assert.deepEqual(getFamily(177).map((s) => s.key), ['VAPOREON', 'EEVEE']);
});

test('legal move picker only offers family-legal moves with category and Lv/TM labels', () => {
	const t = createNewMon(4, 5, 'zh', true);
	const opts = getLegalMoveOptions(t, 'zh', 'zh');
	assert.equal(opts[0].id, 0);
	const ids = new Set(opts.map((o) => o.id));
	assert.ok(ids.has(mid('TACKLE')) && ids.has(mid('EMBER')) && ids.has(mid('FLAMETHROWER')) && ids.has(mid('BODY_SLAM')));
	assert.ok(!ids.has(mid('SURF')) && !ids.has(mid('VINE_WHIP')));
	const ember = opts.find((o) => o.id === mid('EMBER'))!;
	// Category + source are structured tags; the unmet level is only shown once (Lv.7),
	// never repeated as a redundant "需 Lv.7" label.
	assert.ok(ember.tags?.some((t) => t.text === '特殊' && t.tone === 'special'));
	assert.ok(ember.tags?.some((t) => t.text === '升级招式 Lv.7' && t.tone === 'warn'));
	assert.ok(!JSON.stringify(opts).includes('需 Lv'));
	const flamethrower = opts.find((o) => o.id === mid('FLAMETHROWER'))!;
	assert.ok(flamethrower.tags?.some((t) => t.text === '特殊'));
	assert.ok(flamethrower.tags?.some((t) => t.text === 'TM35' && t.tone === 'tm'));
	assert.ok(flamethrower.tags?.some((t) => t.text === '升级招式 Lv.33' && t.tone === 'warn'));
	const bodySlam = opts.find((o) => o.id === mid('BODY_SLAM'))!;
	assert.ok(bodySlam.tags?.some((t) => t.text === '物理' && t.tone === 'phys'));
	assert.ok(bodySlam.tags?.some((t) => /蛋招式/.test(t.text) && t.tone === 'egg'));
	const tailWhip = opts.find((o) => o.id === mid('TAIL_WHIP'))!;
	assert.ok(tailWhip.tags?.some((t) => t.text === '变化' && t.tone === 'status'));
	const firePunch = opts.find((o) => o.id === mid('FIRE_PUNCH'))!;
	assert.ok(firePunch.tags?.some((t) => t.text === '物理'));
	assert.ok(firePunch.tags?.some((t) => t.text.includes('教学招式 MT05') && t.tone === 'tutor'));
	const strength = opts.find((o) => o.id === mid('STRENGTH'))!;
	assert.ok(strength.tags?.some((t) => t.text === 'HM04' && t.tone === 'hm'));
	// First entries are level-up moves sorted by level, then TMs in TM-number order.
	assert.match(opts[1].sub ?? '', /升级招式 Lv\.1/);
	const tmIdx = (key: string) => opts.findIndex((o) => o.id === mid(key));
	assert.ok(tmIdx('WILD_CHARGE') < tmIdx('FLAMETHROWER') && tmIdx('FLAMETHROWER') < tmIdx('FIRE_PUNCH'));
	assert.match(firePunch.sub ?? '', /教学招式 MT05/);
});

test('changing species changes the offered family move pool', () => {
	const snivy = createNewMon(1, 10, 'zh', true);
	const ids = new Set(getLegalMoveOptions(snivy, 'zh', 'zh').map((o) => o.id));
	assert.ok(ids.has(mid('VINE_WHIP')));
	assert.ok(!ids.has(mid('EMBER')));
	const legality = getMoveLegality(snivy, mid('VINE_WHIP'), 'zh', 'zh');
	assert.equal(legality.legal, true);
});

test('current illegal and duplicate moves produce warnings while staying selectable', () => {
	const t = createNewMon(4, 5, 'zh', true);
	t.moves = [mid('TACKLE'), mid('TACKLE'), mid('SURF'), mid('EMBER')];
	const opts = getLegalMoveOptions(t, 'zh', 'zh');
	const surf = opts.find((o) => o.id === mid('SURF'))!;
	assert.ok(surf, 'illegal current move stays visible for replacement');
	assert.match(surf.sub ?? '', /不合法/);
	assert.ok(surf.tags?.some((t) => t.text === '不合法' && t.tone === 'error'));
	const warnings = moveLegalityWarnings(t, 'zh', 'zh');
	assert.ok(warnings.some((w) => w.includes('重复')));
	assert.ok(warnings.some((w) => w.includes('冲浪') && w.includes('不在')));
	assert.ok(warnings.some((w) => w.includes('火花') && w.includes('等级不足') && w.includes('Lv.7')));
	assert.equal(duplicateMoveWarnings(t, 'zh', 'zh').length, 1);
	const en = moveLegalityWarnings(t, 'en', 'en');
	assert.ok(en.some((w) => w.includes('SURF') && w.includes('Not in this species')));
	assert.ok(en.some((w) => w.includes('EMBER') && w.includes('level too low') && w.includes('Lv.7')));
});


test('edited legal moves and PP survive save export and reparse', { skip: !HAS_SAVE }, () => {
	const raw = new Uint8Array(fs.readFileSync(SAVE_PATH));
	const c = inspectSave(raw, 'orig.srm');
	const s = readSaveState(c, 'zh');
	const mon = s.party[0];
	mon.moves = [mid('FLAMETHROWER'), mid('BODY_SLAM'), mid('FIRE_PUNCH'), mid('STRENGTH')];
	for (let i = 0; i < 4; i++) setPP(mon, i, ppMax(mon, i), 0);
	const expectedPP = [...mon.pp];
	const result = buildSaveFile(c, s);
	assert.deepEqual(result.errors, []);
	const s2 = readSaveState(inspectSave(result.bytes, 'moves.sav'), 'zh');
	const mon2 = s2.party[0];
	assert.deepEqual(mon2.moves, mon.moves);
	assert.deepEqual(mon2.pp, expectedPP);
	for (const id of mon2.moves) {
		const info = getMoveLegality(mon2, id, 'zh', 'zh');
		assert.equal(info.legal, true);
		assert.equal(info.familyLegal, true);
	}
});

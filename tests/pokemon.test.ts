import test from 'node:test';
import assert from 'node:assert/strict';
import {
	createNewMon, isShiny, isShinyAttackDv, setShiny, applyStatExpPreset, statExpBonus, validateMon, type Mon
} from '../src/lib/pokemon';

const SHINY_ATK_DVS = [2, 3, 6, 7, 10, 11, 14, 15];

test('Gen2 isShinyAttackDv matches the eight shiny Attack DVs', () => {
	for (let dv = 0; dv <= 15; dv++) assert.equal(isShinyAttackDv(dv), SHINY_ATK_DVS.includes(dv), `Atk DV ${dv}`);
});

test('make shiny sets Def/Spd/Spc DV 10 and a qualifying Atk DV, remove shiny clears it', () => {
	const mon: Mon = createNewMon(4, 5, 'zh', true);
	assert.equal(isShiny(mon), false);
	setShiny(mon, true);
	assert.equal(isShiny(mon), true);
	assert.deepEqual([mon.dvDef, mon.dvSpd, mon.dvSpc], [10, 10, 10]);
	assert.equal(SHINY_ATK_DVS.includes(mon.dvAtk), true);
	assert.deepEqual(validateMon(mon, 'zh'), []);

	// Existing qualifying Atk DV is preserved; other values keep their low/high bits where possible.
	const keep: Mon = createNewMon(5, 20, 'zh', true);
	keep.dvAtk = 15; keep.dvDef = 2; keep.dvSpd = 4; keep.dvSpc = 6;
	setShiny(keep, true);
	assert.equal(keep.dvAtk, 15);
	assert.equal(isShiny(keep), true);
	const adjust: Mon = createNewMon(5, 20, 'zh', true);
	adjust.dvAtk = 0;
	setShiny(adjust, true);
	assert.equal(adjust.dvAtk, 2);

	// Clearing shiny breaks the DV pattern and keeps the other two 10 DVs.
	setShiny(keep, false);
	assert.equal(isShiny(keep), false);
	assert.equal(keep.dvDef, 9);
	assert.deepEqual([keep.dvSpd, keep.dvSpc], [10, 10]);
	setShiny(keep, true);
	assert.equal(isShiny(keep), true);
	assert.deepEqual([keep.dvAtk, keep.dvDef, keep.dvSpd, keep.dvSpc], [15, 10, 10, 10]);
});

test('shiny toggle recalculates battle stats', () => {
	const mon: Mon = createNewMon(4, 20, 'zh', true);
	const before = { hp: mon.maxHp, atk: mon.attack, def: mon.defense, spd: mon.speed };
	setShiny(mon, true);
	assert.ok(mon.attack >= before.atk);
	assert.notEqual(mon.defense, before.def);
	assert.ok(mon.maxHp >= before.hp);
	assert.ok(mon.hp <= mon.maxHp);
});

test('Gen2 Stat Exp is 16-bit: max 65535 (not 65536), all five stats may be maxed at once', () => {
	const mon: Mon = createNewMon(4, 20, 'zh', true);
	mon.statExp = [65535, 65535, 65535, 65535, 65535];
	assert.deepEqual(validateMon(mon, 'zh'), []);
	assert.equal(statExpBonus(65535), 63);
	// The input helper clamps anything above 65535; 65536 is not a legal field value.
	assert.equal(statExpBonus(65536), 63);
	applyStatExpPreset(mon, 'max');
	assert.deepEqual(mon.statExp, [65535, 65535, 65535, 65535, 65535]);
	applyStatExpPreset(mon, 'physical');
	assert.deepEqual(mon.statExp, [0, 65535, 0, 65535, 0]);
	applyStatExpPreset(mon, 'special');
	assert.deepEqual(mon.statExp, [0, 0, 0, 65535, 65535]);
	applyStatExpPreset(mon, 'zero');
	assert.deepEqual(mon.statExp, [0, 0, 0, 0, 0]);
	mon.statExp[0] = 65536;
	assert.ok(validateMon(mon, 'zh').some((e) => e.includes('Stat Exp')));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inspectSave, readSaveState, buildSaveFile, collectErrors, getBit, setBit, PRIMARY_BASE, BACKUP_BASE } from '../src/lib/save';
import { decodeName, encodeNameField, defaultSpeciesNameField, type Lang } from '../src/lib/codec';
import { detectRom } from '../src/lib/rom';
import { createNewMon, applyDvPreset, applyStatExpPreset, recalcStats, hpDv, isShiny } from '../src/lib/pokemon';

const ROOT = '/Users/klx1204/Downloads/Pokemon';
const SAVE_PATH = process.env.BW3G_SAVE || `${ROOT}/bw3/work/save_backup/orig.srm`;
const HAS_SAVE = fs.existsSync(SAVE_PATH);

test('parse original Chinese save and validate', { skip: !HAS_SAVE }, () => {
	const bytes = new Uint8Array(fs.readFileSync(SAVE_PATH));
	const c = inspectSave(bytes, 'orig.srm');
	assert.equal(c.activeSlot, 'primary');
	assert.equal(c.primary.valid, true);
	assert.equal(c.backup.valid, true);
	const s = readSaveState(c, 'zh');
	assert.equal(s.player.name, '蕾文');
	assert.equal(s.player.playerId, 60382);
	assert.equal(s.player.money, 3000);
	assert.equal(s.player.coins, 0);
	assert.equal(s.party.length, 1);
	const tepig = s.party[0];
	assert.equal(tepig.species, 4);
	assert.equal(tepig.nickname, '暖暖猪');
	assert.equal(tepig.level, 5);
	assert.equal(tepig.exp, 149);
	assert.deepEqual([tepig.hp, tepig.maxHp, tepig.attack, tepig.defense, tepig.speed, tepig.spAtk, tepig.spDef], [16, 22, 11, 9, 9, 10, 10]);
	assert.deepEqual([tepig.dvAtk, tepig.dvDef, tepig.dvSpd, tepig.dvSpc], [1, 3, 3, 8]);
	assert.equal(hpDv(tepig), 14);
	assert.equal(s.boxes.length, 14);
	assert.equal(s.player.items[0].item, 30);
	assert.deepEqual(collectErrors(s), { errors: [], warnings: [] });
});

test('unmodified export re-parses identically', { skip: !HAS_SAVE }, () => {
	const bytes = new Uint8Array(fs.readFileSync(SAVE_PATH));
	const c = inspectSave(bytes, 'orig.srm');
	const s = readSaveState(c, 'zh');
	const r = buildSaveFile(c, s);
	assert.deepEqual(r.errors, []);
	const c2 = inspectSave(r.bytes, 'orig_EDITED.sav');
	assert.equal(c2.primary.valid, true);
	assert.equal(c2.backup.valid, true);
	const s2 = readSaveState(c2, 'zh');
	assert.equal(s2.player.name, s.player.name);
	assert.equal(s2.player.money, s.player.money);
	assert.deepEqual(s2.party.map((m) => [m.species, m.nickname, m.level, m.exp, m.maxHp, m.attack]), s.party.map((m) => [m.species, m.nickname, m.level, m.exp, m.maxHp, m.attack]));
	assert.equal(s2.eventFlags.length, s.eventFlags.length);
});

test('edit core fields, shortcuts, boxes and save back', { skip: !HAS_SAVE }, () => {
	const bytes = new Uint8Array(fs.readFileSync(SAVE_PATH));
	const c = inspectSave(bytes, 'orig.srm');
	const s = readSaveState(c, 'zh');
	s.player.money = 654321;
	s.player.coins = 1234;
	s.player.name = '小智';
	s.party[0].nickname = '烈焰猪';
	applyDvPreset(s.party[0], '6v');
	applyStatExpPreset(s.party[0], 'physical');
	assert.deepEqual(s.party[0].statExp, [0, 65535, 0, 65535, 0]);
	s.party[0].level = 50;
	s.party[0].exp = 125000;
	recalcStats(s.party[0]);
	// add a new party mon and a box mon
	s.party.push(createNewMon(7, 10, 'zh', true));
	const box = s.boxes[0];
	box.mons[0] = createNewMon(4, 5, 'zh', false);
	box.name = '测试盒';
	s.player.boxNames[0] = '测试盒';
	// item add and flag toggle
	s.player.items.push({ item: 1, qty: 2 });
	const buf = Uint8Array.from(s.eventFlags);
	setBit(buf, 123, true);
	s.eventFlags = buf;
	const entry = Uint8Array.from(s.pokedexCaught);
	setBit(entry, 3, true);
	s.pokedexCaught = entry;
	const r = buildSaveFile(c, s);
	assert.deepEqual(r.errors, []);
	const c2 = inspectSave(r.bytes, 'edited.sav');
	assert.equal(c2.primary.valid, true);
	assert.equal(c2.backup.valid, true);
	const s2 = readSaveState(c2, 'zh');
	assert.equal(s2.player.money, 654321);
	assert.equal(s2.player.coins, 1234);
	assert.equal(s2.player.name, '小智');
	assert.equal(s2.party.length, 2);
	assert.equal(s2.party[0].nickname, '烈焰猪');
	assert.equal(s2.party[0].level, 50);
	assert.deepEqual([s2.party[0].dvAtk, s2.party[0].dvDef, s2.party[0].dvSpd, s2.party[0].dvSpc], [15, 15, 15, 15]);
	assert.deepEqual(s2.party[0].statExp, [0, 65535, 0, 65535, 0]);
	assert.equal(s2.party[1].species, 7);
	assert.equal(s2.party[1].nickname, '水水獭');
	assert.equal(s2.boxes[0].name, '测试盒');
	assert.equal(s2.boxes[0].mons[0]?.species, 4);
	assert.equal(s2.player.items.some((e) => e.item === 1 && e.qty === 2), true);
	assert.equal(getBit(s2.eventFlags, 123), true);
	assert.equal(getBit(s2.pokedexCaught, 3), true);
});

test('preserve mGBA 48-byte footer on .sav', { skip: !HAS_SAVE }, () => {
	const raw = new Uint8Array(fs.readFileSync(SAVE_PATH));
	const bytes = new Uint8Array(raw.length + 48);
	bytes.set(raw); for (let i = raw.length; i < bytes.length; i++) bytes[i] = (i * 7) & 0xff;
	const c = inspectSave(bytes, 'bw3genesis.sav');
	assert.equal(c.footer.length, 48);
	const s = readSaveState(c, 'zh');
	s.player.money = 777;
	const r = buildSaveFile(c, s);
	assert.equal(r.bytes.length, 32816);
	assert.equal(r.bytes.length, c.bytes.length);
	for (let i = 32768; i < 32816; i++) assert.equal(r.bytes[i], bytes[i]);
});

test('Chinese and English name codecs', () => {
	for (const lang of ['zh', 'en'] as Lang[]) {
		const text = lang === 'zh' ? '暖暖猪' : 'TEPIG';
		const r = encodeNameField(text, lang, 11);
		assert.equal(r.error, undefined);
		assert.equal(decodeName(r.field, lang), text);
	}
	const zh = defaultSpeciesNameField(4, 'zh');
	assert.equal(zh.text, '暖暖猪');
	assert.equal(decodeName(zh.field, 'zh'), '暖暖猪');
	const en = defaultSpeciesNameField(4, 'en');
	assert.equal(en.text, 'TEPIG');
	assert.equal(decodeName(en.field, 'en'), 'TEPIG');
	const tooLong = encodeNameField('一二三四五六', 'zh', 11);
	assert.ok(tooLong.error);
});


test('English name fields and English save roundtrip', { skip: !HAS_SAVE }, () => {
	const raw = new Uint8Array(fs.readFileSync(SAVE_PATH));
	const c = inspectSave(raw, 'orig.srm');
	const s = readSaveState(c, 'zh');
	s.language = 'en';
	s.player.name = 'GOLD';
	s.player.momsName = 'MOM';
	s.player.rivalName = 'SILVER';
	s.player.redsName = 'RED';
	s.player.greensName = 'GREEN';
	for (let i = 0; i < s.boxes.length; i++) s.player.boxNames[i] = `BOX ${i + 1}`;
	for (let i = 0; i < s.party.length; i++) {
		s.party[i].nickname = 'TEPIG';
		s.party[i].otName = 'GOLD';
	}
	const r = buildSaveFile(c, s);
	assert.deepEqual(r.errors, []);
	const s2 = readSaveState(inspectSave(r.bytes, 'en.sav'), 'en');
	assert.equal(s2.language, 'en');
	assert.equal(s2.player.name, 'GOLD');
	assert.equal(s2.party[0].nickname, 'TEPIG');
	assert.equal(s2.party[0].otName, 'GOLD');
	assert.equal(s2.boxes[1].name, 'BOX 2');
});

test('detect Chinese and English ROM patterns', async () => {
	const mk = (patternHex: string) => {
		const b = new Uint8Array(0x200000);
		const title = 'PM_CRYSTAL';
		for (let i = 0; i < title.length; i++) b[0x134 + i] = title.charCodeAt(i);
		const pat = Uint8Array.from(patternHex.match(/../g)!.map((x) => parseInt(x, 16)));
		b.set(pat, 0x20000);
		return b;
	};
	const zh = await detectRom(mk('88cc88cc88d8505050508ab088cc88d850505050'));
	assert.equal(zh.language, 'zh');
	assert.equal(zh.confidence, 'pattern');
	const en = await detectRom(mk('b2ada8b5b8b2a4b1b5a8ada4b2a4b1afa4b1a8ae'));
	assert.equal(en.language, 'en');
	assert.equal(en.confidence, 'pattern');
	assert.equal(en.supported, true);
});

<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import { txt } from '../lib/i18n';
	import {
		recalcStats, hpDv, isShiny, setShiny, monGender, ppMax, ppRemaining, setPP, applyDvPreset, applyStatExpPreset,
		growthExp, validateMon, type Mon
	} from '../lib/pokemon';
	import { speciesList, speciesName, speciesLabel, movesList, moveName, itemsList, itemName, itemById, moveById } from '../lib/data';
	import { defaultSpeciesNameField, encodeNameField, MON_NAME_LENGTH, NAME_LENGTH, type Lang } from '../lib/codec';
	import { getLegalMoveOptions, moveLegalityWarnings } from '../lib/moves';
	import Picker from './Picker.svelte';
	import type { PickerOption } from '../lib/ui-types';

	let { mon, isParty = true }: { mon: Mon; isParty?: boolean } = $props();
	let lang = $derived(editor.uiLang);
	let gameLang = $derived<Lang>(editor.saveState?.language ?? 'zh');
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	let errors = $derived(validateMon(mon, gameLang));
	let shiny = $derived(isShiny(mon));
	let gender = $derived(monGender(mon));
	let species = $derived(speciesList.find((s) => s.id === mon.species));
	let hpDvValue = $derived(hpDv(mon));

	const speciesOptions: PickerOption[] = speciesList.map((s) => ({ id: s.id, label: `${s.name_zh} / ${s.name_en}`, sub: `#${s.id}`, group: `${s.types_zh.join('/')} ${s.types.join('/')}` }));
	const itemOptions: PickerOption[] = [{ id: 0, label: t('（无）', '(None)') }, ...itemsList.filter((i) => i.id <= 256 && i.name_en !== '?????').map((i) => ({ id: i.id, label: `${i.name_zh} / ${i.name_en}`, sub: `#${i.id} · ${i.pocket}`, group: i.pocket }))];
	// Only moves reachable by this Pokémon's evolution family are offered; each option
	// carries category (Physical/Special/Status) and source tags (Lv / TM / HM / tutor / egg).
	let moveOptions = $derived<PickerOption[]>(getLegalMoveOptions(mon, gameLang, lang));
	let legalMoveCount = $derived(Math.max(0, moveOptions.length - 1));
	let moveWarnings = $derived(moveLegalityWarnings(mon, gameLang, lang));
	function toggleShiny() { editor.mutate(() => setShiny(mon, !isShiny(mon))); }

	function changeSpecies(id: number) {
		editor.mutate(() => {
			mon.species = id;
			const sp = speciesList.find((s) => s.id === id);
			if (sp) {
				const lv = Math.max(1, Math.min(100, mon.level));
				// keep moves but recalc stats and make sure nickname is present
				recalcStats(mon);
			}
		});
	}
	function restoreNickname() {
		editor.mutate(() => {
			const r = defaultSpeciesNameField(mon.species, gameLang, MON_NAME_LENGTH);
			if (!r.error) { mon.nickname = r.text; mon.nicknameField = r.field; }
		});
	}
	function setNickname(v: string) {
		editor.mutate(() => {
			mon.nickname = v;
			const r = encodeNameField(v, gameLang, MON_NAME_LENGTH);
			if (!r.error) mon.nicknameField = r.field;
		});
	}
	function setOtName(v: string) {
		editor.mutate(() => {
			mon.otName = v;
			const r = encodeNameField(v, gameLang, NAME_LENGTH);
			if (!r.error) mon.otField = r.field;
		});
	}
	function setDv(key: 'dvAtk' | 'dvDef' | 'dvSpd' | 'dvSpc', v: number, el?: HTMLInputElement) {
		const next = Math.max(0, Math.min(15, Math.floor(v || 0)));
		editor.mutate(() => { mon[key] = next; recalcStats(mon); });
		if (el) el.value = String(next);
	}
	function setStatExp(i: number, v: number, el?: HTMLInputElement) {
		const next = Math.max(0, Math.min(65535, Math.floor(v || 0)));
		editor.mutate(() => { mon.statExp[i] = next; recalcStats(mon); });
		if (el) el.value = String(next);
	}
	function setLevel(v: number) {
		editor.mutate(() => {
			const lv = Math.max(1, Math.min(100, Math.floor(v || 1)));
			mon.level = lv;
			const rate = species?.growthRate ?? 'GROWTH_MEDIUM_FAST';
			mon.exp = growthExp(rate, lv);
			recalcStats(mon);
		});
	}
	function onMoveChange(idx: number, moveId: number) {
		editor.mutate(() => {
			mon.moves[idx] = moveId;
			const mv = moveById(moveId);
			const ups = (mon.pp[idx] >> 6) & 3;
			setPP(mon, idx, mv?.pp ?? 0, ups);
		});
	}
	function setPp(idx: number, remaining: number, ups: number) {
		editor.mutate(() => {
			const max = ppMax({ ...mon, pp: mon.pp.map((p, i) => i === idx ? ((ups << 6) | remaining) : p) }, idx);
			setPP(mon, idx, Math.max(0, Math.min(max, Math.floor(remaining || 0))), ups);
		});
	}
	function dvPreset(preset: '6v' | '5v0atk' | 'zero') { editor.mutate(() => applyDvPreset(mon, preset)); }
	function statPreset(preset: 'physical' | 'special' | 'max' | 'zero') { editor.mutate(() => applyStatExpPreset(mon, preset)); }
</script>

<div class="mon-editor">
	<div class="mon-head">
		<div class="mon-title">
			<div class="species-name">{speciesName(mon.species, gameLang)} <span class="muted">Lv.{mon.level}</span></div>
			<div class="badges-row">
				{#if shiny}<span class="badge shiny">{t('闪光', 'Shiny')}</span>{/if}
				<span class="badge">{gender === 'male' ? t('雄性', 'Male') : gender === 'female' ? t('雌性', 'Female') : t('无性别', 'Genderless')}</span>
				<span class="badge">{species?.types_zh.join(' / ') ?? '—'} · {species?.types.join(' / ') ?? '—'}</span>
				<span class="badge muted">HP DV {hpDvValue}</span>
			</div>
		</div>
		<div class="quick-actions">
			<button type="button" class="btn small {shiny ? 'shiny-on' : ''}" onclick={toggleShiny} title={t('Gen2 闪光由 DVs 决定：防御/速度/特殊 DV = 10，攻击 DV 满足条件', 'Gen 2 shininess is set through DVs: Def/Spd/Spc = 10 and a qualifying Atk DV')}>{shiny ? t('取消闪光', 'Remove shiny') : t('设为闪光', 'Make shiny')}</button>
			<button type="button" class="btn small" onclick={restoreNickname}>{t('恢复默认名', 'Default name')}</button>
			{#if errors.length}<span class="badge error">{errors[0]}</span>{/if}
		</div>
	</div>

	<div class="form-grid two">
		<label class="field"><span>{t('物种', 'Species')}</span>
			<Picker options={speciesOptions} value={mon.species} title={t('选择物种', 'Choose species')} onselect={changeSpecies} />
		</label>
		<label class="field"><span>{t('昵称', 'Nickname')} <em class="muted">（{gameLang === 'zh' ? '中文双字节' : 'English charmap'}）</em></span>
			<input type="text" value={mon.nickname} oninput={(e) => setNickname((e.currentTarget as HTMLInputElement).value)} />
		</label>
		<label class="field"><span>{t('持有物', 'Held item')}</span>
			<Picker options={itemOptions} value={mon.item} title={t('选择持有物', 'Choose held item')} onselect={(id) => editor.mutate(() => (mon.item = id))} />
		</label>
		<div class="field split">
			<label><span>{t('等级', 'Level')}</span><input type="number" min="1" max="100" value={mon.level} onchange={(e) => setLevel(+(e.currentTarget as HTMLInputElement).value)} /></label>
			<label><span>{t('经验值', 'Exp')}</span><input type="number" min="0" max="16777215" value={mon.exp} onchange={(e) => editor.mutate(() => (mon.exp = Math.max(0, Math.min(16777215, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0))))) } /></label>
		</div>
		<label class="field"><span>{t('初训家名', 'OT name')}</span>
			<input type="text" value={mon.otName} oninput={(e) => setOtName((e.currentTarget as HTMLInputElement).value)} />
		</label>
		<label class="field"><span>{t('初训家 ID', 'OT ID')}</span>
			<input type="number" min="0" max="65535" value={mon.id} onchange={(e) => editor.mutate(() => (mon.id = Math.max(0, Math.min(65535, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} />
		</label>
	</div>

	{#if isParty}
		<section class="subcard">
			<h4>{t('能力值 / 当前状态', 'Stats / Current status')} <button type="button" class="btn tiny" onclick={() => editor.mutate(() => recalcStats(mon))}>{t('重算能力值', 'Recalculate')}</button></h4>
			<div class="stats-grid">
				<div><span>HP</span><strong>{mon.hp} / {mon.maxHp}</strong></div>
				<div><span>{t('攻击', 'Attack')}</span><strong>{mon.attack}</strong></div>
				<div><span>{t('防御', 'Defense')}</span><strong>{mon.defense}</strong></div>
				<div><span>{t('速度', 'Speed')}</span><strong>{mon.speed}</strong></div>
				<div><span>{t('特攻', 'Sp. Atk')}</span><strong>{mon.spAtk}</strong></div>
				<div><span>{t('特防', 'Sp. Def')}</span><strong>{mon.spDef}</strong></div>
			</div>
			<div class="form-grid four">
				<label class="field"><span>{t('当前 HP', 'Current HP')}</span><input type="number" min="0" max={mon.maxHp} value={mon.hp} onchange={(e) => editor.mutate(() => (mon.hp = Math.max(0, Math.min(mon.maxHp, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
				<label class="field"><span>{t('状态异常', 'Status')}</span><input type="number" min="0" max="255" value={mon.status} onchange={(e) => editor.mutate(() => (mon.status = Math.max(0, Math.min(255, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
				<label class="field"><span>{t('亲密度', 'Happiness')}</span><input type="number" min="0" max="255" value={mon.happiness} onchange={(e) => editor.mutate(() => (mon.happiness = Math.max(0, Math.min(255, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
				<label class="field"><span>{t('宝可病毒', 'Pokerus')}</span><input type="number" min="0" max="255" value={mon.pokerus} onchange={(e) => editor.mutate(() => (mon.pokerus = Math.max(0, Math.min(255, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
			</div>
		</section>
	{:else}
		<div class="form-grid four">
			<label class="field"><span>{t('亲密度', 'Happiness')}</span><input type="number" min="0" max="255" value={mon.happiness} onchange={(e) => editor.mutate(() => (mon.happiness = Math.max(0, Math.min(255, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
			<label class="field"><span>{t('宝可病毒', 'Pokerus')}</span><input type="number" min="0" max="255" value={mon.pokerus} onchange={(e) => editor.mutate(() => (mon.pokerus = Math.max(0, Math.min(255, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
			<div class="field"><span>{t('计算能力值', 'Calculated stats')}</span><div class="stat-inline">{mon.maxHp} HP · {mon.attack} / {mon.defense} / {mon.speed} / {mon.spAtk} / {mon.spDef}</div></div>
		</div>
	{/if}

	<section class="subcard">
		<h4>{t('招式与 PP', 'Moves & PP')} {#if moveWarnings.length}<span class="badge error">{t(`招式提示 ${moveWarnings.length} 条`, `${moveWarnings.length} move warning(s)`)}</span>{/if}</h4>
		{#if moveWarnings.length}
			<ul class="move-warnings">{#each moveWarnings as w}<li>{w}</li>{/each}</ul>
		{/if}
		<p class="hint">{t(`仅列出该宝可梦进化家族的合法招式，并标注物理 / 特殊 / 变化与来源（升级招式 Lv.X、进化招式、TM/HM、教学 MT、蛋招式）；当前可选 ${legalMoveCount} 个。未达等级的升级招式以警告色标出。`, `Only moves reachable by this Pokémon's evolution family are offered, tagged with Physical / Special / Status and source (level-up Lv.X, evolution, TM/HM, tutor MT, egg); ${legalMoveCount} selectable. Level-up moves above the current level use a warning tone.`)}</p>
		<div class="moves-grid">
			{#each [0, 1, 2, 3] as i}
				{@const rem = ppRemaining(mon, i)}
				{@const max = ppMax(mon, i)}
				<div class="move-slot">
					<div class="move-row">
						<div class="move-pick"><Picker options={moveOptions} value={mon.moves[i]} title={t(`招式 ${i + 1}`, `Move ${i + 1}`)} onselect={(id) => onMoveChange(i, id)} /></div>
						<label class="pp-field"><span>PP</span><input type="number" min="0" max={Math.max(0, max)} value={rem} onchange={(e) => setPp(i, +(e.currentTarget as HTMLInputElement).value, (mon.pp[i] >> 6) & 3)} /></label>
						<label class="pp-field"><span>PP Up</span><input type="number" min="0" max="3" value={(mon.pp[i] >> 6) & 3} onchange={(e) => setPp(i, rem, +(e.currentTarget as HTMLInputElement).value)} /></label>
						<span class="muted pp-max">/ {max}</span>
					</div>
				</div>
			{/each}
		</div>
	</section>

	<section class="subcard">
		<h4>{t('DVs（个体值 0–15）', 'DVs (0–15)')}</h4>
		<div class="quick-row">
			<button type="button" class="btn small" onclick={() => dvPreset('6v')}>{t('6V（满 DV）', '6V (max DVs)')}</button>
			<button type="button" class="btn small" onclick={() => dvPreset('5v0atk')}>{t('5V + 0 攻击', '5V + 0 Attack')}</button>
			<button type="button" class="btn small" onclick={() => dvPreset('zero')}>{t('清零 DV', 'Clear DVs')}</button>
			<span class="muted">{t('HP DV 由其余 DV 低位推导：', 'HP DV is derived from LSBs: ')}{hpDvValue}（0–15）</span>
		</div>
		<div class="form-grid four">
			<label class="field"><span>{t('攻击 DV', 'Attack DV')}</span><input type="number" min="0" max="15" value={mon.dvAtk} onchange={(e) => { const el = e.currentTarget as HTMLInputElement; setDv('dvAtk', +el.value, el); }} /></label>
			<label class="field"><span>{t('防御 DV', 'Defense DV')}</span><input type="number" min="0" max="15" value={mon.dvDef} onchange={(e) => { const el = e.currentTarget as HTMLInputElement; setDv('dvDef', +el.value, el); }} /></label>
			<label class="field"><span>{t('速度 DV', 'Speed DV')}</span><input type="number" min="0" max="15" value={mon.dvSpd} onchange={(e) => { const el = e.currentTarget as HTMLInputElement; setDv('dvSpd', +el.value, el); }} /></label>
			<label class="field"><span>{t('特殊 DV', 'Special DV')}</span><input type="number" min="0" max="15" value={mon.dvSpc} onchange={(e) => { const el = e.currentTarget as HTMLInputElement; setDv('dvSpc', +el.value, el); }} /></label>
		</div>
		<p class="hint">{t('Gen2 的特殊 DV 同时影响特攻与特防；HP DV 由攻/防/速/特殊 DV 的低位决定。闪光也由 DV 决定：防御、速度、特殊 DV = 10，攻击 DV ∈ {2, 3, 6, 7, 10, 11, 14, 15}；可用上方“设为闪光 / 取消闪光”一键切换。', 'Gen 2 Special DV affects both Sp. Atk and Sp. Def; HP DV is derived from LSBs. Shininess is also DV-based: Def/Spd/Spc = 10 and Atk DV in {2,3,6,7,10,11,14,15}; use the shiny button above to toggle it.')}</p>
	</section>

	<section class="subcard">
		<h4>{t('Stat Exp（0–65535）', 'Stat Exp (0–65535)')}</h4>
		<div class="quick-row">
			<button type="button" class="btn small" onclick={() => statPreset('physical')}>{t('满 Stat Exp：攻击 + 速度', 'Max Stat Exp: Atk + Speed')}</button>
			<button type="button" class="btn small" onclick={() => statPreset('special')}>{t('满 Stat Exp：特殊 + 速度', 'Max Stat Exp: Special + Speed')}</button>
			<button type="button" class="btn small" onclick={() => statPreset('max')}>{t('全部满', 'Max all')}</button>
			<button type="button" class="btn small" onclick={() => statPreset('zero')}>{t('清空', 'Clear')}</button>
		</div>
		<div class="form-grid five">
			{#each ['HP', t('攻击', 'Atk'), t('防御', 'Def'), t('速度', 'Spd'), t('特殊', 'Spc')] as label, i}
				<label class="field"><span>{label}</span><input type="number" min="0" max="65535" value={mon.statExp[i]} onchange={(e) => { const el = e.currentTarget as HTMLInputElement; setStatExp(i, +el.value, el); }} /></label>
			{/each}
		</div>
		<p class="hint">{t('Gen2 每项 Stat Exp 是 16 位无符号数，合法范围 0–65535（上限 0xFFFF，不能到 65536）；五项可以同时为 65535。界面使用 Gen2 字段名，不使用现代 252 EV 术语。', 'Each Gen 2 Stat Exp value is an unsigned 16-bit number in 0–65535 (0xFFFF, not 65536); all five can be 65535 at once. This editor uses native Gen 2 fields.')}</p>
	</section>

	<section class="subcard">
		<h4>{t('捕获数据', 'Caught data')}</h4>
		<div class="form-grid four">
			<label class="field"><span>{t('捕获等级', 'Caught level')}</span><input type="number" min="0" max="63" value={mon.caughtLevel} onchange={(e) => editor.mutate(() => (mon.caughtLevel = Math.max(0, Math.min(63, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
			<label class="field"><span>{t('捕获地点 ID', 'Caught location ID')}</span><input type="number" min="0" max="127" value={mon.caughtLocation} onchange={(e) => editor.mutate(() => (mon.caughtLocation = Math.max(0, Math.min(127, Math.floor(+(e.currentTarget as HTMLInputElement).value || 0)))))} /></label>
			<label class="field"><span>{t('捕获时间', 'Caught time')}</span><select value={mon.caughtTime} onchange={(e) => editor.mutate(() => (mon.caughtTime = +(e.currentTarget as HTMLSelectElement).value))}>{#each [0, 1, 2, 3] as v}<option value={v}>{v}</option>{/each}</select></label>
			<label class="field"><span>{t('捕获训练家性别', 'Caught gender')}</span><select value={mon.caughtGender} onchange={(e) => editor.mutate(() => (mon.caughtGender = +(e.currentTarget as HTMLSelectElement).value))}><option value="0">{t('普通/未知', 'Neutral')}</option><option value="1">{t('特殊', 'Special')}</option></select></label>
		</div>
	</section>
</div>

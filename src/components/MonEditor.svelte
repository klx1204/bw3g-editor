<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import { txt } from '../lib/i18n';
	import {
		recalcStats, hpDv, isShiny, monGender, ppMax, ppRemaining, setPP, applyDvPreset, applyStatExpPreset,
		growthExp, validateMon, type Mon
	} from '../lib/pokemon';
	import { speciesList, speciesName, speciesLabel, movesList, moveName, itemsList, itemName, itemById, moveById } from '../lib/data';
	import { defaultSpeciesNameField, encodeNameField, MON_NAME_LENGTH, NAME_LENGTH, type Lang } from '../lib/codec';
	import { getMoveLegality, getLegalMoveOptions, moveLegalityWarnings, type MoveSource, type MoveCategory } from '../lib/moves';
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
	// carries its category and Lv / TM-HM / tutor number in the sub-line.
	let moveOptions = $derived<PickerOption[]>(getLegalMoveOptions(mon, gameLang, lang));
	let moveInfos = $derived(mon.moves.map((id) => getMoveLegality(mon, id, gameLang, lang)));
	let legalMoveCount = $derived(Math.max(0, moveOptions.length - 1));
	let moveWarnings = $derived(moveLegalityWarnings(mon, gameLang, lang));
	function sourceClass(cat: MoveCategory): string {
		return cat === 'level' || cat === 'preevo-level' ? 'cat-level' : cat === 'evolution' ? 'cat-evo' : cat === 'tm' ? 'cat-tm' : cat === 'hm' ? 'cat-hm' : cat === 'tutor' ? 'cat-tutor' : 'cat-egg';
	}
	function sourceText(src: MoveSource): string {
		if (src.requirementMet) return src.label;
		return t(`${src.label}（需 Lv.${src.level}）`, `${src.label} (requires Lv.${src.level})`);
	}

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
	function setDv(key: 'dvAtk' | 'dvDef' | 'dvSpd' | 'dvSpc', v: number) {
		editor.mutate(() => { mon[key] = Math.max(0, Math.min(15, Math.floor(v || 0))); recalcStats(mon); });
	}
	function setStatExp(i: number, v: number) {
		editor.mutate(() => { mon.statExp[i] = Math.max(0, Math.min(65535, Math.floor(v || 0))); recalcStats(mon); });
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
		<p class="hint">{t(`仅列出该宝可梦进化家族的合法招式来源（升级招式、进化招式、TM、HM、教学招式、蛋招式）；当前可选 ${legalMoveCount} 个。未达到等级的升级招式会标记“需 Lv.X”。`, `Only moves reachable by this Pokémon's evolution family are offered (level-up, evolution, TM, HM, tutor, egg); ${legalMoveCount} selectable. Level-up moves above the current level are flagged with the required Lv.`)}</p>
		<div class="moves-grid">
			{#each [0, 1, 2, 3] as i}
				{@const rem = ppRemaining(mon, i)}
				{@const max = ppMax(mon, i)}
				{@const info = moveInfos[i]}
				<div class="move-slot">
					<div class="move-row">
						<div class="move-pick"><Picker options={moveOptions} value={mon.moves[i]} title={t(`招式 ${i + 1}`, `Move ${i + 1}`)} onselect={(id) => onMoveChange(i, id)} /></div>
						<label class="pp-field"><span>PP</span><input type="number" min="0" max={Math.max(0, max)} value={rem} onchange={(e) => setPp(i, +(e.currentTarget as HTMLInputElement).value, (mon.pp[i] >> 6) & 3)} /></label>
						<label class="pp-field"><span>PP Up</span><input type="number" min="0" max="3" value={(mon.pp[i] >> 6) & 3} onchange={(e) => setPp(i, rem, +(e.currentTarget as HTMLInputElement).value)} /></label>
						<span class="muted pp-max">/ {max}</span>
					</div>
					{#if info && info.moveId}
						<div class="move-meta">
							{#if !info.familyLegal}
								<span class="badge error">{t(`不合法：${info.reason}`, `Illegal: ${info.reason}`)}</span>
							{:else}
								{#each info.sources as src, si (si)}
									<span class="badge move-source {sourceClass(src.category)} {src.requirementMet ? '' : 'unmet'}" title={src.label}>{sourceText(src)}</span>
								{/each}
								{#if !info.legal}
									<span class="badge error">{t(`未满足：${info.reason}`, `Not met: ${info.reason}`)}</span>
								{/if}
							{/if}
						</div>
					{/if}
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
			<label class="field"><span>{t('攻击 DV', 'Attack DV')}</span><input type="number" min="0" max="15" value={mon.dvAtk} onchange={(e) => setDv('dvAtk', +(e.currentTarget as HTMLInputElement).value)} /></label>
			<label class="field"><span>{t('防御 DV', 'Defense DV')}</span><input type="number" min="0" max="15" value={mon.dvDef} onchange={(e) => setDv('dvDef', +(e.currentTarget as HTMLInputElement).value)} /></label>
			<label class="field"><span>{t('速度 DV', 'Speed DV')}</span><input type="number" min="0" max="15" value={mon.dvSpd} onchange={(e) => setDv('dvSpd', +(e.currentTarget as HTMLInputElement).value)} /></label>
			<label class="field"><span>{t('特殊 DV', 'Special DV')}</span><input type="number" min="0" max="15" value={mon.dvSpc} onchange={(e) => setDv('dvSpc', +(e.currentTarget as HTMLInputElement).value)} /></label>
		</div>
		<p class="hint">{t('Gen2 的特殊 DV 同时影响特攻与特防；DP 由攻/防/速/特殊 DV 的低位决定。', 'Gen 2 Special DV affects both Sp. Atk and Sp. Def; HP DV is derived from LSBs.')}</p>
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
				<label class="field"><span>{label}</span><input type="number" min="0" max="65535" value={mon.statExp[i]} onchange={(e) => setStatExp(i, +(e.currentTarget as HTMLInputElement).value)} /></label>
			{/each}
		</div>
		<p class="hint">{t('Gen2 满 Stat Exp 为 65535；界面使用 Gen2 字段名，不使用现代 252 EV 术语。', 'Gen 2 max Stat Exp is 65535; this editor uses native Gen 2 fields.')}</p>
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

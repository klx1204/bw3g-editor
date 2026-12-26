<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import MonEditor from './MonEditor.svelte';
	import { speciesName } from '../lib/data';
	import { isShiny, cloneMon, createNewMon, NUM_BOXES, MONS_PER_BOX } from '../lib/pokemon';
	import { defaultSpeciesNameField, BOX_NAME_LENGTH, encodeNameField } from '../lib/codec';

	let lang = $derived(editor.uiLang);
	let g = $derived(editor.gameLang);
	let s = $derived(editor.saveState);
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	let boxIdx = $derived(Math.min(editor.selectedBox, NUM_BOXES - 1));
	let box = $derived(s?.boxes[boxIdx]);
	let slot = $state(0);
	let mon = $derived(box?.mons[slot] ?? null);

	function setBoxName(v: string) {
		if (!s || !box) return;
		editor.mutate((st) => { st.boxes[boxIdx].name = v; st.player.boxNames[boxIdx] = v; });
	}
	function addHere(species = 1, level = 5) {
		if (!s || !box) return;
		editor.mutate((st) => {
			const b = st.boxes[boxIdx];
			let idx = b.mons.findIndex((m) => !m);
			if (idx < 0) idx = slot;
			b.mons[idx] = createNewMon(species, level, g, false);
			slot = idx;
		});
	}
	function removeHere() {
		if (!s || !box) return;
		editor.mutate((st) => { st.boxes[boxIdx].mons[slot] = null; });
	}
	function copyHere() { if (mon) editor.copyBuffer = cloneMon(mon); }
	function pasteHere() {
		if (!s || !box || !editor.copyBuffer) return;
		editor.mutate((st) => { st.boxes[boxIdx].mons[slot] = cloneMon(editor.copyBuffer!); });
	}
	function toParty() {
		if (!s || !mon) return;
		if (s.party.length >= 6) { editor.error = t('队伍已满（6 只）', 'Party is full (6).'); return; }
		editor.mutate((st) => { st.party.push(cloneMon(st.boxes[boxIdx].mons[slot]!)); st.boxes[boxIdx].mons[slot] = null; });
	}
</script>

{#if s && box}
	<div class="panel-stack">
		<section class="card compact-card">
			<div class="box-toolbar">
				<label class="inline-field"><span>{t('当前盒子', 'Box')}</span><select value={boxIdx} onchange={(e) => { editor.selectedBox = +(e.currentTarget as HTMLSelectElement).value; slot = 0; }}>{#each Array.from({ length: NUM_BOXES }, (_, i) => i) as i}<option value={i}>{t('盒子', 'Box')} {i + 1}</option>{/each}</select></label>
				<label class="inline-field grow"><span>{t('盒子名称', 'Box name')}</span><input type="text" value={box.name} maxlength={g === 'zh' ? 4 : 8} oninput={(e) => setBoxName((e.currentTarget as HTMLInputElement).value)} /></label>
				<span class="muted">{t('名称容量', 'Name bytes')} {BOX_NAME_LENGTH}（{g === 'zh' ? '最多 4 个汉字 / 8 个字符' : 'max 8 chars'}）</span>
			</div>
			<div class="box-grid">
				{#each Array.from({ length: MONS_PER_BOX }, (_, i) => i) as i}
					{@const m = box.mons[i]}
					<button type="button" class="box-slot {slot === i ? 'active' : ''} {m ? 'filled' : ''}" onclick={() => (slot = i)}>
						<span class="slot-idx">{i + 1}</span>
						{#if m}
							<span class="slot-name">{m.nickname || speciesName(m.species, g)}</span>
							<span class="slot-meta">Lv.{m.level} {isShiny(m) ? '✦' : ''}</span>
						{:else}
							<span class="slot-empty">—</span>
						{/if}
					</button>
				{/each}
			</div>
			<div class="quick-row">
				<button type="button" class="btn small" onclick={() => addHere()}>{t('新增宝可梦', '+ New Pokémon')}</button>
				{#if mon}<button type="button" class="btn small" onclick={copyHere}>{t('复制', 'Copy')}</button>{/if}
				{#if editor.copyBuffer}<button type="button" class="btn small" onclick={pasteHere}>{t('粘贴到此格', 'Paste here')}</button>{/if}
				{#if mon}<button type="button" class="btn small" onclick={toParty}>{t('移到队伍', 'Move to party')}</button><button type="button" class="btn small danger" onclick={removeHere}>{t('清除此格', 'Clear slot')}</button>{/if}
				<button type="button" class="btn small" onclick={() => { editor.mutate((st) => { st.player.curBox = boxIdx; }); editor.message = t('已将该盒子设为存档当前盒子。', 'Set as current box in save.'); }}>{t('设为当前盒子', 'Set current box')}</button>
			</div>
		</section>
		{#if mon}
			<section class="card"><MonEditor {mon} isParty={false} /></section>
		{:else}
			<section class="card empty">{t('此格为空。选择“新增宝可梦”或粘贴一只。', 'This slot is empty. Add or paste a Pokémon.')}</section>
		{/if}
	</div>
{:else}<div class="empty">{t('请先导入存档。', 'Load a save first.')}</div>{/if}

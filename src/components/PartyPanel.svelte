<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import MonEditor from './MonEditor.svelte';
	import { speciesName } from '../lib/data';
	import { isShiny, cloneMon } from '../lib/pokemon';

	let lang = $derived(editor.uiLang);
	let g = $derived(editor.gameLang);
	let s = $derived(editor.saveState);
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	let selected = $derived(Math.min(editor.selectedParty, Math.max(0, (s?.party.length ?? 1) - 1)));
	let mon = $derived(s?.party[selected]);

	function select(i: number) { editor.selectedParty = i; }
	function paste() {
		if (!s || !editor.copyBuffer || s.party.length >= 6) return;
		editor.mutate((st) => { st.party.push(cloneMon(editor.copyBuffer!)); editor.selectedParty = st.party.length - 1; });
	}
	function copySelected() { if (mon) editor.copyBuffer = cloneMon(mon); }
	function removeSelected() {
		if (!s || selected < 0) return;
		editor.mutate((st) => { st.party.splice(selected, 1); editor.selectedParty = Math.max(0, Math.min(editor.selectedParty, st.party.length - 1)); });
	}
</script>

{#if s}
	<div class="split-layout">
		<aside class="side-list">
			<div class="side-head"><strong>{t('同行宝可梦', 'Party')}（{s.party.length}/6）</strong><button class="btn small" onclick={() => { editor.addPartyMon(); }} disabled={s.party.length >= 6}>{t('新增', '+ Add')}</button></div>
			{#each s.party as m, i}
				<button type="button" class="list-card {i === selected ? 'active' : ''}" onclick={() => select(i)}>
					<span class="list-main">{speciesName(m.species, g)}</span>
					<span class="list-meta">Lv.{m.level} · {isShiny(m) ? t('闪光', 'Shiny') : ''}</span>
					<span class="list-sub">{m.nickname}</span>
				</button>
			{:else}
				<div class="empty">{t('队伍为空，点击新增。', 'Party is empty. Click + Add.')}</div>
			{/each}
			{#if s.party.length > 0}
				<div class="side-actions">
					<button class="btn small" onclick={copySelected}>{t('复制', 'Copy')}</button>
					<button class="btn small" onclick={paste} disabled={!editor.copyBuffer || s.party.length >= 6}>{t('粘贴', 'Paste')}</button>
					<button class="btn small danger" onclick={removeSelected}>{t('移除', 'Remove')}</button>
				</div>
			{/if}
		</aside>
		<main class="content-pane">
			{#if mon}
				<MonEditor {mon} isParty={true} />
			{:else}
				<div class="empty">{t('选择或新增一只宝可梦。', 'Select or add a Pokémon.')}</div>
			{/if}
		</main>
	</div>
{:else}<div class="empty">{t('请先导入存档。', 'Load a save first.')}</div>{/if}

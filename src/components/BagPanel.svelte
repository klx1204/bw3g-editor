<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import { itemsList, itemName, itemById, tmhmMoveKeys, tmhmNames, moveByKey, moveName } from '../lib/data';
	import { POCKET_MAX, type BagEntry } from '../lib/save';
	import Picker from './Picker.svelte';
	import type { PickerOption } from '../lib/ui-types';

	let lang = $derived(editor.uiLang);
	let g = $derived(editor.gameLang);
	let s = $derived(editor.saveState);
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	type PocketKey = 'items' | 'key' | 'balls' | 'berries' | 'medicine' | 'pc' | 'tmhm';
	let pocket = $state<PocketKey>('items');
	function firstItemForPocket(pk: string): number {
		const want = pk === 'pc' ? 'items' : pk;
		const it = itemsList.find((i) => i.pocket === want && i.id <= 256 && i.name_en !== '?????' && i.name_zh !== '？？？');
		return it?.id ?? 1;
	}
	let addItemIds: Record<string, number> = $state({ items: firstItemForPocket('items'), balls: firstItemForPocket('balls'), berries: firstItemForPocket('berries'), medicine: firstItemForPocket('medicine'), pc: firstItemForPocket('items'), key: 6 });
	let pockets: Array<{ key: PocketKey; label: string }> = $derived([
		{ key: 'items', label: t('道具', 'Items') }, { key: 'key', label: t('重要物品', 'Key Items') },
		{ key: 'balls', label: t('精灵球', 'Balls') }, { key: 'berries', label: t('树果', 'Berries') },
		{ key: 'medicine', label: t('药品', 'Medicine') }, { key: 'pc', label: t('PC 道具', 'PC Items') },
		{ key: 'tmhm', label: 'TM / HM' }
	]);
	let itemOptions: PickerOption[] = $derived(
		(itemsList.filter((i) => i.id <= 256 && i.name_en !== '?????' && i.name_zh !== '？？？').map((i) => ({ id: i.id, label: `${i.name_zh} / ${i.name_en}`, sub: `#${i.id}`, group: i.pocket })))
	);
	let filteredAddOptions = $derived.by(() => {
		const pocketMap: Record<string, string> = { items: 'items', balls: 'balls', berries: 'berries', medicine: 'medicine', pc: 'items' };
		const want = pocketMap[pocket];
		if (!want) return itemOptions;
		return itemOptions.filter((o) => itemById(o.id)?.pocket === want);
	});
	type PairPocket = 'items' | 'balls' | 'berries' | 'medicine' | 'pcItems';
	function pairKey(p: string): PairPocket {
		if (p === 'pc') return 'pcItems';
		if (p === 'items' || p === 'balls' || p === 'berries' || p === 'medicine') return p;
		return 'items';
	}
	let currentList = $derived.by(() => {
		if (!s) return [] as Array<BagEntry | number>;
		const p = s.player;
		if (pocket === 'key') return p.keyItems;
		if (pocket === 'tmhm') return p.tmhm;
		return p[pairKey(pocket)] as BagEntry[];
	});
	let currentMax = $derived(pocket === 'key' ? POCKET_MAX.key : pocket === 'tmhm' ? 55 : pocket === 'pc' ? POCKET_MAX.pc : pocket === 'items' ? POCKET_MAX.items : pocket === 'balls' ? POCKET_MAX.balls : pocket === 'berries' ? POCKET_MAX.berries : POCKET_MAX.medicine);

	function add() {
		if (!s) return;
		if (pocket === 'key') { editor.keyItemAdd(1); return; }
		if (pocket === 'tmhm') return;
		const id = addItemIds[pocket] ?? 1;
		if (!id) return;
		editor.bagAdd(pairKey(pocket), id, 1);
	}
	function remove(i: number) {
		if (!s) return;
		if (pocket === 'key') editor.mutate((st) => { st.player.keyItems.splice(i, 1); });
		else if (pocket === 'tmhm') editor.mutate((st) => { st.player.tmhm[i] = 0; });
		else editor.bagRemove(pairKey(pocket), i);
	}
	function setQty(i: number, q: number) {
		if (!s || pocket === 'key' || pocket === 'tmhm') return;
		editor.mutate((st) => { (st.player[pairKey(pocket)] as BagEntry[])[i].qty = Math.max(0, Math.min(255, Math.floor(q || 0))); });
	}
	function setTm(i: number, q: number) { if (!s) return; editor.mutate((st) => { st.player.tmhm[i] = Math.max(0, Math.min(255, Math.floor(q || 0))); }); }
	function setItem(i: number, id: number) {
		if (!s || pocket === 'key' || pocket === 'tmhm') return;
		editor.mutate((st) => { (st.player[pairKey(pocket)] as BagEntry[])[i].item = id; });
	}
</script>

{#if s}
	<div class="panel-stack">
		<div class="pill-tabs">
			{#each pockets as p (p.key)}<button type="button" class="pill {pocket === p.key ? 'active' : ''}" onclick={() => (pocket = p.key)}>{p.label}</button>{/each}
		</div>
		<section class="card">
			<div class="bag-head">
				<h3>{pockets.find((p) => p.key === pocket)?.label} <span class="muted">{currentList.length} / {currentMax}</span></h3>
				{#if pocket !== 'key' && pocket !== 'tmhm'}
					<div class="add-row">
						<Picker options={filteredAddOptions} value={addItemIds[pocket] ?? 1} title={t('选择要添加的道具', 'Choose item to add')} onselect={(id) => (addItemIds[pocket] = id)} />
						<button type="button" class="btn small" onclick={add} disabled={currentList.length >= currentMax}>{t('添加', 'Add')}</button>
					</div>
				{:else if pocket === 'key'}
					<div class="add-row"><Picker options={itemOptions.filter((o) => itemById(o.id)?.pocket === 'key' && !s.player.keyItems.includes(o.id))} value={addItemIds.key ?? 1} title={t('添加重要物品', 'Add key item')} onselect={(id) => (addItemIds.key = id)} /><button type="button" class="btn small" onclick={() => editor.mutate((st) => { if (st.player.keyItems.length < POCKET_MAX.key && !st.player.keyItems.includes(addItemIds.key ?? 1)) st.player.keyItems.push(addItemIds.key ?? 1); })} disabled={s.player.keyItems.length >= POCKET_MAX.key}>{t('添加', 'Add')}</button></div>
				{/if}
			</div>
			{#if pocket === 'tmhm'}
				<div class="tmhm-grid">
					{#each Array.from({ length: 55 }, (_, i) => i) as i}
						{@const mv = moveByKey(tmhmMoveKeys[i] ?? '')}
						<label class="tm-cell"><span class="tm-name">{tmhmNames[i]}</span><span class="tm-move">{mv ? moveName(mv.id, g) : tmhmMoveKeys[i]}</span><input type="number" min="0" max="255" value={s.player.tmhm[i] ?? 0} onchange={(e) => setTm(i, +(e.currentTarget as HTMLInputElement).value)} /></label>
					{/each}
				</div>
				<p class="hint">{t('TM/HM 数量直接写入 Gen2 的 wTMsHMs 数组；共 50 个 TM + 5 个 HM 可持有数量。', 'TM/HM counts map to the Gen2 wTMsHMs array (50 TMs + 5 HMs).')}</p>
			{:else}
				<div class="table-wrap">
					<table class="data-table">
						<thead><tr><th>#</th><th>{t('道具', 'Item')}</th><th>{pocket === 'key' ? '' : t('数量', 'Qty')}</th><th></th></tr></thead>
						<tbody>
							{#each currentList as entry, i}
								{@const id = typeof entry === 'number' ? entry : entry.item}
								<tr>
									<td>{i + 1}</td>
									<td>{#if pocket === 'key'}{itemName(id, g)}{:else}<Picker options={itemOptions} value={id} title={t('选择道具', 'Choose item')} onselect={(newId) => setItem(i, newId)} />{/if}</td>
									<td>{#if pocket !== 'key'}<input class="qty-input" type="number" min="0" max="255" value={(entry as BagEntry).qty} onchange={(e) => setQty(i, +(e.currentTarget as HTMLInputElement).value)} />{/if}</td>
									<td><button type="button" class="btn tiny danger" onclick={() => remove(i)}>{t('移除', 'Remove')}</button></td>
								</tr>
							{:else}
								<tr><td colspan="4" class="empty">{t('这个口袋是空的。', 'This pocket is empty.')}</td></tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>
	</div>
{:else}<div class="empty">{t('请先导入存档。', 'Load a save first.')}</div>{/if}

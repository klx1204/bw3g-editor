<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import { eventFlags, engineFlags } from '../lib/data';
	import { getBit, setBit, NUM_EVENT_FLAGS, EVENT_FLAG_BYTES } from '../lib/save';

	let lang = $derived(editor.uiLang);
	let s = $derived(editor.saveState);
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	let query = $state('');
	let page = $state(0);
	let pageSize = 80;
	let filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		const items = eventFlags.map((f, i) => ({ ...f, index: i }));
		if (!q) return items;
		return items.filter((f) => `${f.index} ${f.key} ${f.comment}`.toLowerCase().includes(q));
	});
	let pageCount = $derived(Math.max(1, Math.ceil(filtered.length / pageSize)));
	let pageItems = $derived(filtered.slice(page * pageSize, (page + 1) * pageSize));
	let setCount = $derived.by(() => { if (!s) return 0; let n = 0; for (let i = 0; i < NUM_EVENT_FLAGS; i++) if (getBit(s.eventFlags, i)) n++; return n; });
	$effect(() => { query; page = 0; });

	function toggle(index: number, value: boolean) {
		if (!s) return;
		editor.mutate((st) => {
			const buf = Uint8Array.from(st.eventFlags);
			setBit(buf, index, value);
			st.eventFlags = buf;
		});
	}
	function setAll(on: boolean) {
		if (!s) return;
		editor.mutate((st) => { st.eventFlags = new Uint8Array(EVENT_FLAG_BYTES).fill(on ? 0xff : 0); });
	}
</script>

{#if s}
	<div class="panel-stack">
		<section class="card compact-card">
			<div class="box-toolbar wrap">
				<div class="stat-chip"><span>{t('已设置事件 Flags', 'Set event flags')}</span><strong>{setCount} / {NUM_EVENT_FLAGS}</strong></div>
				<input class="search-input" type="search" bind:value={query} placeholder={t('搜索 Flag 名称 / 编号…', 'Search flag name / index…')} />
				<button class="btn small danger" onclick={() => { if (confirm(t('确定清空所有事件 Flags？', 'Clear all event flags?'))) setAll(false); }}>{t('清空全部', 'Clear all')}</button>
			</div>
			<p class="hint">{t('事件 Flags 是剧情/进度开关，随意修改可能破坏剧情流程。建议先备份存档。', 'Event flags control story progress. Editing them can break story flow; back up first.')}</p>
		</section>
		<section class="card">
			<div class="event-list">
				{#each pageItems as f (f.index)}
					<label class="event-row {getBit(s.eventFlags, f.index) ? 'on' : ''}">
						<input type="checkbox" checked={getBit(s.eventFlags, f.index)} onchange={(e) => toggle(f.index, (e.currentTarget as HTMLInputElement).checked)} />
						<span class="event-index">{f.index.toString(16).padStart(4, '0')}</span>
						<span class="event-name">{f.key}</span>
					</label>
				{:else}<div class="empty">{t('没有匹配结果', 'No matches')}</div>{/each}
			</div>
			{#if pageCount > 1}
				<div class="pagination">
					<button class="btn small" disabled={page <= 0} onclick={() => (page = Math.max(0, page - 1))}>← {t('上一页', 'Prev')}</button>
					<span>{page + 1} / {pageCount}</span>
					<button class="btn small" disabled={page >= pageCount - 1} onclick={() => (page = Math.min(pageCount - 1, page + 1))}>{t('下一页', 'Next')} →</button>
				</div>
			{/if}
		</section>
	</div>
{:else}<div class="empty">{t('请先导入存档。', 'Load a save first.')}</div>{/if}

<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import { speciesList, speciesName } from '../lib/data';
	import { getBit, setBit, NUM_SPECIES, POKEDEX_BYTES } from '../lib/save';

	let lang = $derived(editor.uiLang);
	let g = $derived(editor.gameLang);
	let s = $derived(editor.saveState);
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	let query = $state('');
	let filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return speciesList.filter((sp) => !q || `${sp.id} ${sp.name_zh} ${sp.name_en}`.toLowerCase().includes(q));
	});
	let caughtCount = $derived.by(() => { if (!s) return 0; let n = 0; for (let i = 0; i < NUM_SPECIES; i++) if (getBit(s.pokedexCaught, i)) n++; return n; });
	let seenCount = $derived.by(() => { if (!s) return 0; let n = 0; for (let i = 0; i < NUM_SPECIES; i++) if (getBit(s.pokedexSeen, i)) n++; return n; });

	function toggle(kind: 'caught' | 'seen', id: number, value: boolean) {
		if (!s) return;
		editor.mutate((st) => {
			const key = kind === 'caught' ? 'pokedexCaught' : 'pokedexSeen';
			const buf = Uint8Array.from(st[key]);
			setBit(buf, id - 1, value);
			if (kind === 'caught' && value) setBit(buf, id - 1, true);
			st[key] = buf;
			if (kind === 'caught' && value) {
				const seen = Uint8Array.from(st.pokedexSeen); setBit(seen, id - 1, true); st.pokedexSeen = seen;
			}
		});
	}
	function fill(kind: 'caught' | 'seen', on: boolean) {
		if (!s) return;
		editor.mutate((st) => {
			const key = kind === 'caught' ? 'pokedexCaught' : 'pokedexSeen';
			const buf = new Uint8Array(POKEDEX_BYTES).fill(on ? 0xff : 0);
			// clear padding bits beyond NUM_SPECIES for cleanliness
			for (let i = NUM_SPECIES; i < POKEDEX_BYTES * 8; i++) setBit(buf, i, false);
			st[key] = buf;
			if (kind === 'caught' && on) {
				const seen = new Uint8Array(POKEDEX_BYTES).fill(0xff);
				for (let i = NUM_SPECIES; i < POKEDEX_BYTES * 8; i++) setBit(seen, i, false);
				st.pokedexSeen = seen;
			}
		});
	}
</script>

{#if s}
	<div class="panel-stack">
		<section class="card compact-card">
			<div class="box-toolbar wrap">
				<div class="stat-chip"><span>{t('已捕获', 'Caught')}</span><strong>{caughtCount} / {NUM_SPECIES}</strong></div>
				<div class="stat-chip"><span>{t('已见过', 'Seen')}</span><strong>{seenCount} / {NUM_SPECIES}</strong></div>
				<input class="search-input" type="search" bind:value={query} placeholder={t('搜索物种 / 编号…', 'Search species / ID…')} />
				<button class="btn small" onclick={() => fill('caught', true)}>{t('全部捕获', 'Catch all')}</button>
				<button class="btn small" onclick={() => fill('seen', true)}>{t('全部见过', 'See all')}</button>
				<button class="btn small danger" onclick={() => { fill('caught', false); fill('seen', false); }}>{t('清空', 'Clear')}</button>
			</div>
		</section>
		<section class="card">
			<div class="dex-grid">
				{#each filtered as sp (sp.id)}
					<div class="dex-card {(getBit(s.pokedexCaught, sp.id - 1) ? 'caught' : '')} {(getBit(s.pokedexSeen, sp.id - 1) ? 'seen' : '')}">
						<div class="dex-head"><span class="dex-num">#{sp.id}</span><span class="dex-name">{speciesName(sp.id, g)}</span></div>
						<div class="dex-sub">{g === 'zh' ? sp.name_en : sp.name_zh} · {sp.types_zh.join('/')}</div>
						<div class="dex-checks">
							<label><input type="checkbox" checked={getBit(s.pokedexSeen, sp.id - 1)} onchange={(e) => toggle('seen', sp.id, (e.currentTarget as HTMLInputElement).checked)} /> {t('见过', 'Seen')}</label>
							<label><input type="checkbox" checked={getBit(s.pokedexCaught, sp.id - 1)} onchange={(e) => toggle('caught', sp.id, (e.currentTarget as HTMLInputElement).checked)} /> {t('捕获', 'Caught')}</label>
						</div>
					</div>
				{:else}<div class="empty">{t('没有匹配结果', 'No matches')}</div>{/each}
			</div>
		</section>
	</div>
{:else}<div class="empty">{t('请先导入存档。', 'Load a save first.')}</div>{/if}

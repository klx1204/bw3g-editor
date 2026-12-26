<script lang="ts">
	import { editor } from '../lib/store.svelte';
	
	import type { PickerOption } from '../lib/ui-types';
	let {
		options = [] as PickerOption[],
		value = 0,
		title = '',
		onselect = (_id: number) => {},
		placeholder = '选择',
		compact = false
	}: {
		options?: PickerOption[];
		value?: number;
		title?: string;
		onselect?: (id: number) => void;
		placeholder?: string;
		compact?: boolean;
	} = $props();

	let open = $state(false);
	let query = $state('');
	let lang = $derived(editor.uiLang);
	let selected = $derived(options.find((o) => o.id === value));
	let filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return options.slice(0, 400);
		return options.filter((o) => `${o.id} ${o.label} ${o.sub ?? ''} ${(o.tags ?? []).map((t) => t.text).join(' ')} ${o.group ?? ''}`.toLowerCase().includes(q)).slice(0, 400);
	});
	function choose(id: number) { onselect(id); open = false; query = ''; }
	function close() { open = false; query = ''; }
</script>

<button type="button" class="picker-btn {compact ? 'compact' : ''} {selected?.tags?.length ? 'has-tags' : ''}" onclick={() => (open = true)} disabled={options.length === 0}>
	{#if selected}
		<span class="picker-label">{selected.label}</span>
		{#if selected.tags?.length}
			<span class="picker-tags">
				{#each selected.tags as tag}<span class="picker-tag tone-{tag.tone ?? 'level'}">{tag.text}</span>{/each}
			</span>
		{:else if selected.sub}
			<span class="picker-sub">{selected.sub}</span>
		{/if}
	{:else}
		<span class="picker-placeholder">{placeholder}</span>
	{/if}
	<span class="picker-caret">▾</span>
</button>

{#if open}
	<div class="modal-backdrop" role="presentation" onclick={close}>
		<div class="modal" role="dialog" aria-modal="true" aria-label={title || placeholder} tabindex="-1" onclick={(e) => e.stopPropagation()}>
			<div class="modal-head">
				<strong>{title || placeholder}</strong>
				<button type="button" class="icon-btn" onclick={close} aria-label="Close">✕</button>
			</div>
			<input class="modal-search" type="search" bind:value={query} placeholder={lang === 'zh' ? '搜索名称 / 编号 / 招式来源…' : 'Search name / ID / move source…'} />
			<div class="picker-list">
				{#each filtered as opt (opt.id)}
					<button type="button" class="picker-option {opt.id === value ? 'selected' : ''} {opt.tags?.length ? 'has-tags' : ''}" onclick={() => choose(opt.id)}>
						<span class="opt-id">#{opt.id}</span>
						<span class="opt-label">{opt.label}</span>
						{#if opt.tags?.length}
							<span class="picker-tags opt-tags">
								{#each opt.tags as tag}<span class="picker-tag tone-{tag.tone ?? 'level'}">{tag.text}</span>{/each}
							</span>
						{:else if opt.sub}
							<span class="opt-sub">{opt.sub}</span>
						{/if}
					</button>
				{:else}
					<div class="empty">{lang === 'zh' ? '没有匹配结果' : 'No matches'}</div>
				{/each}
			</div>
		</div>
	</div>
{/if}

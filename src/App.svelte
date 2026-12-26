<script lang="ts">
	import { onMount } from 'svelte';
	import { editor } from './lib/store.svelte';
	import { txt } from './lib/i18n';
	import OverviewPanel from './components/OverviewPanel.svelte';
	import TrainerPanel from './components/TrainerPanel.svelte';
	import PartyPanel from './components/PartyPanel.svelte';
	import BoxesPanel from './components/BoxesPanel.svelte';
	import BagPanel from './components/BagPanel.svelte';
	import PokedexPanel from './components/PokedexPanel.svelte';
	import EventsPanel from './components/EventsPanel.svelte';

	let romInput: HTMLInputElement;
	let saveInput: HTMLInputElement;
	let lang = $derived(editor.uiLang);
	let t = (key: Parameters<typeof txt>[1]) => txt(lang, key);
	let tabs = $derived([
		{ key: 'overview', label: t('overview'), icon: '✓' },
		{ key: 'trainer', label: t('trainer'), icon: '👤' },
		{ key: 'party', label: t('party'), icon: '⚔' },
		{ key: 'boxes', label: t('boxes'), icon: '▦' },
		{ key: 'bag', label: t('bag'), icon: '◈' },
		{ key: 'pokedex', label: t('pokedex'), icon: '◉' },
		{ key: 'events', label: t('events'), icon: '⚑' }
	] as Array<{ key: typeof editor.tab; label: string; icon: string }>);
	let theme = $state<'auto' | 'light' | 'dark'>('auto');

	function detectDevice(): 'phone' | 'tablet' | 'desktop' {
		const ua = navigator.userAgent || '';
		const uaData = (navigator as any).userAgentData;
		const touch = navigator.maxTouchPoints || 0;
		if (/iPad/i.test(ua) || (navigator.platform === 'MacIntel' && touch > 1)) return 'tablet';
		if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'phone' : 'tablet';
		if (/iPhone|iPod|Windows Phone|Mobile/i.test(ua)) return 'phone';
		if (uaData?.mobile) return 'phone';
		return 'desktop';
	}
	function setDeviceAttrs() {
		const root = document.documentElement;
		const device = detectDevice();
		const portrait = window.matchMedia('(orientation: portrait)').matches;
		root.dataset.device = device;
		root.dataset.orientation = portrait ? 'portrait' : 'landscape';
	}
	function applyTheme() {
		const root = document.documentElement;
		if (theme === 'auto') delete root.dataset.theme;
		else root.dataset.theme = theme;
	}
	onMount(() => {
		setDeviceAttrs();
		applyTheme();
		const mq = window.matchMedia('(orientation: portrait)');
		const onChange = () => setDeviceAttrs();
		mq.addEventListener('change', onChange);
		window.addEventListener('resize', onChange);
		window.addEventListener('orientationchange', onChange);
		const savedTheme = localStorage.getItem('bw3g-theme');
		if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'auto') { theme = savedTheme; applyTheme(); }
		return () => { mq.removeEventListener('change', onChange); window.removeEventListener('resize', onChange); window.removeEventListener('orientationchange', onChange); };
	});
	$effect(() => { applyTheme(); localStorage.setItem('bw3g-theme', theme); });
	function cycleTheme() { theme = theme === 'auto' ? 'light' : theme === 'light' ? 'dark' : 'auto'; }

	async function onRomFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		if (f) await editor.loadRom(f);
		input.value = '';
	}
	async function onSaveFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		if (f) editor.loadSave(f);
		input.value = '';
	}
	async function onDrop(e: DragEvent) {
		e.preventDefault();
		const files = Array.from(e.dataTransfer?.files ?? []);
		for (const f of files) {
			const name = f.name.toLowerCase();
			if (name.endsWith('.gbc') || name.endsWith('.rom')) await editor.loadRom(f);
			else if (name.endsWith('.sav') || name.endsWith('.srm')) editor.loadSave(f);
		}
	}
</script>

<div class="app-shell" ondragover={(e) => e.preventDefault()} ondrop={onDrop}>
	<header class="topbar">
		<div class="brand">
			<div class="brand-mark">BW3</div>
			<div class="brand-text"><strong>{t('appName')}</strong><span>{t('subtitle')}</span></div>
		</div>
		<div class="file-actions">
			<button type="button" class="btn" onclick={() => romInput.click()}>{t('importRom')}</button>
			<button type="button" class="btn primary-soft" onclick={() => saveInput.click()}>{t('importSave')}</button>
			<input bind:this={romInput} class="sr-only" type="file" accept=".gbc,.rom,.bin" onchange={onRomFile} />
			<input bind:this={saveInput} class="sr-only" type="file" accept=".sav,.srm,.bin" onchange={onSaveFile} />
		</div>
		<div class="top-status">
			{#if editor.romInfo}
				<button type="button" class="status-chip ok" title={editor.romInfo.sha256}>{t('romLoaded')}：{editor.romInfo.language === 'zh' ? '中文' : 'English'} · {editor.romInfo.confidence}</button>
			{:else}
				<span class="status-chip muted">{t('noRom')}</span>
			{/if}
			{#if editor.saveContainer}
				<button type="button" class="status-chip ok" onclick={() => (editor.tab = 'overview')}>{t('saveLoaded')}：{editor.saveName}</button>
			{:else}
				<span class="status-chip muted">{t('noSave')}</span>
			{/if}
			{#if editor.dirty}<span class="status-chip warn">{t('modified')}</span>{/if}
		</div>
		<div class="top-controls">
			{#if !editor.romInfo}
				<label class="mini-select"><span>{t('gameLang')}</span>
					<select value={editor.gameLang} onchange={(e) => editor.setGameLang((e.currentTarget as HTMLSelectElement).value as 'zh' | 'en')}>
						<option value="zh">中文</option><option value="en">English</option>
					</select>
				</label>
			{:else if !editor.romInfo.supported}
				<label class="mini-select"><span>{t('versionUnknown')}</span>
					<select value={editor.gameLang} onchange={(e) => editor.setGameLang((e.currentTarget as HTMLSelectElement).value as 'zh' | 'en')}>
						<option value="zh">中文</option><option value="en">English</option>
					</select>
				</label>
			{/if}
			<button type="button" class="btn small" onclick={() => editor.setUiLang(lang === 'zh' ? 'en' : 'zh')}>{lang === 'zh' ? 'EN' : '中文'}</button>
			<button type="button" class="btn small" onclick={cycleTheme} title="Theme">{theme === 'auto' ? '◐' : theme === 'light' ? '☀' : '☾'}</button>
			<button type="button" class="btn small" onclick={() => editor.undo()} disabled={editor.undoCount === 0} title={t('undo')}>↶</button>
			<button type="button" class="btn small" onclick={() => editor.redo()} disabled={editor.redoCount === 0} title={t('redo')}>↷</button>
			<button type="button" class="btn primary" onclick={() => editor.exportSave()} disabled={!editor.saveState}>{t('exportSave')}</button>
		</div>
	</header>

	{#if editor.error || editor.message}
		<div class="banner {editor.error ? 'error' : 'info'}">
			<span>{editor.error || editor.message}</span>
			<button type="button" class="icon-btn" onclick={() => { editor.error = ''; editor.message = ''; }}>✕</button>
		</div>
	{/if}

	{#if !editor.saveState}
		<main class="welcome">
			<section class="welcome-card">
				<div class="welcome-icon">◈</div>
				<h1>{t('appName')}</h1>
				<p class="welcome-sub">{t('subtitle')}</p>
				<p class="drop-hint">{t('dropHint')}</p>
				<div class="welcome-actions">
					<button type="button" class="btn primary big" onclick={() => romInput.click()}>{t('importRom')}</button>
					<button type="button" class="btn big" onclick={() => saveInput.click()}>{t('importSave')}</button>
				</div>
				<div class="welcome-notes">
					<p>✓ {t('backupWarning')}</p>
					<p>✓ {t('privacy')}</p>
					<p>✓ Gen 2 系统：DVs（0–15）+ Stat Exp（0–65535），支持中文 8px 版与英文版 BW3G。</p>
					<p>✓ 导入 .sav / .srm；导出 .sav，保留 mGBA RTC footer。可按设备类型与横竖屏自动布局。</p>
				</div>
			</section>
		</main>
	{:else}
		<div class="workspace">
			<nav class="main-nav" aria-label="Sections">
				{#each tabs as tab (tab.key)}
					<button type="button" class="nav-item {editor.tab === tab.key ? 'active' : ''}" onclick={() => (editor.tab = tab.key)}>
						<span class="nav-icon">{tab.icon}</span><span class="nav-label">{tab.label}</span>
					</button>
				{/each}
			</nav>
			<main class="main-content">
				{#if editor.tab === 'overview'}<OverviewPanel />
				{:else if editor.tab === 'trainer'}<TrainerPanel />
				{:else if editor.tab === 'party'}<PartyPanel />
				{:else if editor.tab === 'boxes'}<BoxesPanel />
				{:else if editor.tab === 'bag'}<BagPanel />
				{:else if editor.tab === 'pokedex'}<PokedexPanel />
				{:else if editor.tab === 'events'}<EventsPanel />{/if}
			</main>
		</div>
	{/if}
</div>

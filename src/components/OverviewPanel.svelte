<script lang="ts">
	import { editor } from '../lib/store.svelte';
	let lang = $derived(editor.uiLang);
	let g = $derived(editor.gameLang);
	let s = $derived(editor.saveState);
	let c = $derived(editor.saveContainer);
	let info = $derived(editor.romInfo);
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	let checks = $derived(editor.validate());
	let exported = $derived(editor.dirty ? t('有未导出的修改', 'Unsaved changes') : t('尚未导出或已导出', 'No pending changes / exported'));
	let partyCount = $derived(s?.party.length ?? 0);
	let boxCount = $derived(s ? s.boxes.reduce((n, b) => n + b.mons.filter(Boolean).length, 0) : 0);
</script>

{#if s && c}
	<div class="panel-stack">
		<div class="overview-grid">
			<section class="card">
				<h3>{t('ROM 信息', 'ROM info')}</h3>
				{#if info}
					<dl class="kv"><dt>{t('文件', 'File')}</dt><dd>{editor.romName}</dd><dt>{t('识别结果', 'Detected')}</dt><dd>{info.label}</dd><dt>{t('语言', 'Language')}</dt><dd>{info.language === 'zh' ? '中文' : 'English'}</dd><dt>{t('置信度', 'Confidence')}</dt><dd>{info.confidence}</dd><dt>SHA-256</dt><dd class="mono break">{info.sha256}</dd></dl>
					{#if info.warnings.length}<p class="hint warn">{info.warnings.join(' ')}</p>{/if}
				{:else}
					<dl class="kv"><dt>{t('文件', 'File')}</dt><dd>{editor.romName || t('未导入 ROM', 'No ROM loaded')}</dd></dl>
					<p class="hint">{t('未加载 ROM 时使用手动版本语言。建议导入 ROM 以确认版本和编码。', 'No ROM loaded; manual language is used. Import a ROM to confirm version and codec.')}</p>
				{/if}
			</section>
			<section class="card">
				<h3>{t('存档信息', 'Save info')}</h3>
				<dl class="kv">
					<dt>{t('文件', 'File')}</dt><dd>{editor.saveName}（{c.bytes.length} 字节）</dd>
					<dt>{t('格式', 'Format')}</dt><dd>{c.format.toUpperCase()} → {t('导出为', 'export as')} .sav</dd>
					<dt>{t('额外数据', 'Trailing data')}</dt><dd>{c.footer.length ? `${c.footer.length} 字节（将原样保留）` : t('无', 'None')}</dd>
					<dt>{t('主存档槽', 'Primary slot')}</dt><dd>{c.primary.valid ? t('有效', 'Valid') : t('无效/损坏', 'Invalid')}（check {c.primary.checkValues ? 'OK' : 'X'} / sum {c.primary.checksumOK ? 'OK' : `X 0x${c.primary.storedChecksum.toString(16)}`}）</dd>
					<dt>{t('备份存档槽', 'Backup slot')}</dt><dd>{c.backup.valid ? t('有效', 'Valid') : t('无效/损坏', 'Invalid')}</dd>
					<dt>{t('读取自', 'Loaded from')}</dt><dd>{c.activeSlot === 'primary' ? t('主槽', 'Primary') : t('备份槽', 'Backup')}</dd>
					<dt>{t('写入策略', 'Write strategy')}</dt><dd>{t('同时更新主/备份槽并重算 CheckValue 与校验和，同步当前盒子。', 'Update both primary/backup slots, recalc check values & checksum, sync active box.')}</dd>
				</dl>
			</section>
			<section class="card">
				<h3>{t('当前数据概览', 'Current summary')}</h3>
				<div class="summary-grid">
					<div class="stat-chip"><span>{t('玩家', 'Player')}</span><strong>{s.player.name}</strong><em>ID {s.player.playerId}</em></div>
					<div class="stat-chip"><span>{t('队伍', 'Party')}</span><strong>{partyCount} / 6</strong></div>
					<div class="stat-chip"><span>{t('盒子宝可梦', 'Box Pokémon')}</span><strong>{boxCount}</strong></div>
					<div class="stat-chip"><span>{t('徽章', 'Badges')}</span><strong>{Array.from({length:8},(_,i)=>(s.player.johtoBadges>>i)&1).reduce((a,b)=>a+b,0) + Array.from({length:8},(_,i)=>(s.player.kantoBadges>>i)&1).reduce((a,b)=>a+b,0)} / 16</strong></div>
				</div>
				<p class="hint">{t('当前存档语言：', 'Save language: ')}{g === 'zh' ? '中文' : 'English'} · {exported}</p>
			</section>
		</div>
		<section class="card">
			<h3>{t('校验结果', 'Validation')}</h3>
			{#if checks.errors.length === 0 && checks.warnings.length === 0}
				<div class="ok-banner">✓ {t('没有发现校验错误，可以导出。', 'No validation errors. Ready to export.')}</div>
			{:else}
				{#if checks.errors.length}<div class="error-banner"><strong>{t('导出前需要修复以下错误：', 'Fix these errors before export:')}</strong><ul>{#each checks.errors.slice(0, 30) as e}<li>{e}</li>{/each}{#if checks.errors.length > 30}<li>… +{checks.errors.length - 30}</li>{/if}</ul></div>{/if}
				{#if checks.warnings.length}<div class="warn-banner"><ul>{#each checks.warnings as w}<li>{w}</li>{/each}</ul></div>{/if}
			{/if}
			<div class="export-row">
				<button class="btn primary" onclick={() => editor.exportSave()} disabled={checks.errors.length > 0}>{t('导出修改后的 .sav', 'Export edited .sav')}</button>
				<button class="btn" onclick={() => editor.resetChanges()}>{t('恢复导入时状态', 'Reset to imported save')}</button>
				<span class="muted">{t('导出文件名：', 'Export filename: ')}{(editor.saveName || 'bw3g').replace(/\.(sav|srm)$/i, '')}_EDITED.sav</span>
			</div>
			<p class="hint">{t('修改存档有风险，请务必先备份原文件，并在模拟器中确认读档正常。', 'Editing saves carries risk. Always keep a backup and verify in your emulator.')}</p>
		</section>
	</div>
{:else}
	<div class="empty">{t('请先导入存档。', 'Load a save first.')}</div>
{/if}

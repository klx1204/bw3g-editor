<script lang="ts">
	import { editor } from '../lib/store.svelte';
	import { NAME_LENGTH, encodeNameChars } from '../lib/codec';
	let lang = $derived(editor.uiLang);
	let s = $derived(editor.saveState);
	let g = $derived(editor.gameLang);
	let t = (zh: string, en: string) => (lang === 'zh' ? zh : en);
	let p = $derived(s?.player);
	let mode = $derived(editor.romInfo ? 'rom' : 'manual');

	function txtField(key: 'name' | 'momsName' | 'rivalName' | 'redsName' | 'greensName', v: string) {
		if (!s) return;
		editor.mutate(() => { s.player[key] = v; });
	}
	function num(key: keyof NonNullable<typeof p>, v: number, min = 0, max = 0xffffff) {
		if (!s) return;
		editor.mutate(() => { (s!.player as any)[key] = Math.max(min, Math.min(max, Math.floor(v || 0))); });
	}
	function toggleStatus(which: 'statusFlags' | 'statusFlags2' | 'pokegearFlags' | 'johtoBadges' | 'kantoBadges', bit: number) {
		if (!s) return;
		editor.mutate(() => { s!.player[which] ^= (1 << bit); });
	}
	let nameBytes = $derived(p ? encodeNameChars(p.name, g).bytes.length : 0);
</script>

{#if s && p}
	<div class="panel-stack">
		<section class="card">
			<h3>{t('训练家资料', 'Trainer profile')}</h3>
			<div class="form-grid two">
				<label class="field"><span>{t('玩家名', 'Player name')} <em class="muted">{nameBytes} / {g === 'zh' ? '最多 10 字节（5 个汉字）' : 'max 10 bytes'}</em></span>
					<input type="text" value={p.name} oninput={(e) => txtField('name', (e.currentTarget as HTMLInputElement).value)} />
				</label>
				<label class="field"><span>{t('劲敌名', 'Rival name')}</span><input type="text" value={p.rivalName} oninput={(e) => txtField('rivalName', (e.currentTarget as HTMLInputElement).value)} /></label>
				<label class="field"><span>{t('妈妈名', 'Mom name')}</span><input type="text" value={p.momsName} oninput={(e) => txtField('momsName', (e.currentTarget as HTMLInputElement).value)} /></label>
				<label class="field"><span>{t('Red 名', 'Red name')}</span><input type="text" value={p.redsName} oninput={(e) => txtField('redsName', (e.currentTarget as HTMLInputElement).value)} /></label>
				<label class="field"><span>{t('Green 名', 'Green name')}</span><input type="text" value={p.greensName} oninput={(e) => txtField('greensName', (e.currentTarget as HTMLInputElement).value)} /></label>
				<div class="field split">
					<label><span>Trainer ID</span><input type="number" min="0" max="65535" value={p.playerId} oninput={(e) => num('playerId', +(e.currentTarget as HTMLInputElement).value, 0, 65535)} /></label>
					<label><span>Secret ID</span><input type="number" min="0" max="65535" value={p.secretId} oninput={(e) => num('secretId', +(e.currentTarget as HTMLInputElement).value, 0, 65535)} /></label>
				</div>
			</div>
		</section>

		<section class="card">
			<h3>{t('金钱与游戏时间', 'Money & play time')}</h3>
			<div class="form-grid four">
				<label class="field"><span>{t('零花钱', 'Money')}（0–999999）</span><input type="number" min="0" max="999999" value={p.money} oninput={(e) => num('money', +(e.currentTarget as HTMLInputElement).value, 0, 999999)} /></label>
				<label class="field"><span>{t('妈妈存款', 'Mom money')}</span><input type="number" min="0" max="999999" value={p.momsMoney} oninput={(e) => num('momsMoney', +(e.currentTarget as HTMLInputElement).value, 0, 999999)} /></label>
				<label class="field"><span>{t('游戏币', 'Coins')}（0–65535）</span><input type="number" min="0" max="65535" value={p.coins} oninput={(e) => num('coins', +(e.currentTarget as HTMLInputElement).value, 0, 65535)} /></label>
				<label class="field"><span>{t('妈妈存钱标志', 'Mom saving flags')}</span><input type="number" min="0" max="255" value={p.momSavingMoney} oninput={(e) => num('momSavingMoney', +(e.currentTarget as HTMLInputElement).value, 0, 255)} /></label>
				<label class="field"><span>{t('小时', 'Hours')}</span><input type="number" min="0" max="65535" value={p.gameTimeHours} oninput={(e) => num('gameTimeHours', +(e.currentTarget as HTMLInputElement).value, 0, 65535)} /></label>
				<label class="field"><span>{t('分钟', 'Minutes')}</span><input type="number" min="0" max="59" value={p.gameTimeMinutes} oninput={(e) => num('gameTimeMinutes', +(e.currentTarget as HTMLInputElement).value, 0, 59)} /></label>
				<label class="field"><span>{t('秒', 'Seconds')}</span><input type="number" min="0" max="59" value={p.gameTimeSeconds} oninput={(e) => num('gameTimeSeconds', +(e.currentTarget as HTMLInputElement).value, 0, 59)} /></label>
				<label class="field"><span>{t('星期（0–6）', 'Day of week (0–6)')}</span><input type="number" min="0" max="6" value={p.curDay} oninput={(e) => num('curDay', +(e.currentTarget as HTMLInputElement).value, 0, 6)} /></label>
			</div>
		</section>

		<section class="card">
			<h3>{t('徽章', 'Badges')} <span class="muted">{t('城都 + 关都', 'Johto + Kanto')}</span></h3>
			<div class="badge-grid">
				<div><h4>Johto</h4>{#each Array.from({ length: 8 }, (_, i) => i) as i}<label class="check-pill {((p.johtoBadges >> i) & 1) ? 'on' : ''}"><input type="checkbox" checked={((p.johtoBadges >> i) & 1) === 1} onchange={() => toggleStatus('johtoBadges', i)} /><span>{t('徽章', 'Badge')} {i + 1}</span></label>{/each}</div>
				<div><h4>Kanto</h4>{#each Array.from({ length: 8 }, (_, i) => i) as i}<label class="check-pill {((p.kantoBadges >> i) & 1) ? 'on' : ''}"><input type="checkbox" checked={((p.kantoBadges >> i) & 1) === 1} onchange={() => toggleStatus('kantoBadges', i)} /><span>{t('徽章', 'Badge')} {i + 1}</span></label>{/each}</div>
			</div>
		</section>

		<section class="card">
			<h3>{t('选项与状态', 'Options & status flags')}</h3>
			<div class="form-grid three">
				<label class="field"><span>{t('文字速度', 'Text speed (0–7)')}</span><input type="number" min="0" max="7" value={p.optionsRaw & 7} onchange={(e) => { const v = +(e.currentTarget as HTMLInputElement).value || 0; editor.mutate(() => { s!.player.optionsRaw = (s!.player.optionsRaw & ~7) | (Math.max(0, Math.min(7, v))); }); }} /></label>
				<label class="field"><span>{t('文本框样式', 'Textbox frame (0–7)')}</span><input type="number" min="0" max="7" value={p.textboxFrame & 7} onchange={(e) => { const v = +(e.currentTarget as HTMLInputElement).value || 0; editor.mutate(() => { s!.player.textboxFrame = (s!.player.textboxFrame & ~7) | (Math.max(0, Math.min(7, v))); }); }} /></label>
				<label class="field"><span>{t('选项原始值', 'Options raw byte')}</span><input type="number" min="0" max="255" value={p.optionsRaw} onchange={(e) => num('optionsRaw', +(e.currentTarget as HTMLInputElement).value, 0, 255)} /></label>
			</div>
			<div class="flags-grid">
				<div><h4>StatusFlags</h4>{#each [['图鉴', 'Pokédex'], ['未知图鉴', 'Unown dex'], ['闪光', 'Flash'], ['宝可病毒', 'Pokerus'], ['火箭队信号', 'Rocket signal'], ['野生遇敌', 'Wild encounters'], ['名人堂', 'Hall of Fame'], ['捕虫大会', 'Bug contest']] as [zh, en], i}<label class="check-pill {((p.statusFlags >> i) & 1) ? 'on' : ''}"><input type="checkbox" checked={((p.statusFlags >> i) & 1) === 1} onchange={() => toggleStatus('statusFlags', i)} /><span>{t(zh, en)}</span></label>{/each}</div>
				<div><h4>StatusFlags2</h4>{#each [['火箭队', 'Rockets'], ['狩猎游戏', 'Safari'], ['捕虫计时', 'Bug timer'], ['未用', 'Unused'], ['自行车店电话', 'Bike shop'], ['甜味', 'Sweet scent'], ['到达满金', 'Goldenrod'], ['卡吉火箭队', 'Mahogany']] as [zh, en], i}<label class="check-pill {((p.statusFlags2 >> i) & 1) ? 'on' : ''}"><input type="checkbox" checked={((p.statusFlags2 >> i) & 1) === 1} onchange={() => toggleStatus('statusFlags2', i)} /><span>{t(zh, en)}</span></label>{/each}</div>
				<div><h4>PokegearFlags</h4>{#each [['地图', 'Map'], ['广播', 'Radio'], ['电话', 'Phone'], ['扩展卡', 'EXPN'], ['未用4', 'Unused 4'], ['未用5', 'Unused 5'], ['未用6', 'Unused 6'], ['已获得', 'Obtained']] as [zh, en], i}<label class="check-pill {((p.pokegearFlags >> i) & 1) ? 'on' : ''}"><input type="checkbox" checked={((p.pokegearFlags >> i) & 1) === 1} onchange={() => toggleStatus('pokegearFlags', i)} /><span>{t(zh, en)}</span></label>{/each}</div>
			</div>
			<div class="form-grid three">
				<label class="field"><span>DailyFlags1</span><input type="number" min="0" max="255" value={p.dailyFlags1} oninput={(e) => num('dailyFlags1', +(e.currentTarget as HTMLInputElement).value, 0, 255)} /></label>
				<label class="field"><span>DailyFlags2</span><input type="number" min="0" max="255" value={p.dailyFlags2} oninput={(e) => num('dailyFlags2', +(e.currentTarget as HTMLInputElement).value, 0, 255)} /></label>
			</div>
		</section>
	</div>
{:else}
	<div class="empty">{t('请先导入存档。', 'Load a save first.')}</div>
{/if}

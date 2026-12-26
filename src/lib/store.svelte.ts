import { detectRom, type RomInfo } from './rom';
import {
	inspectSave, readSaveState, buildSaveFile, collectErrors, SaveError,
	type SaveContainer, type SaveState, type StoredBox, POCKET_MAX, defaultBoxName, makeEmptyBox, NUM_TMHM, NUM_EVENT_FLAGS
} from './save';
import { createNewMon, cloneMon, recalcStats, type Mon } from './pokemon';
import { defaultSpeciesNameField, encodeNameField, type Lang, BOX_NAME_LENGTH } from './codec';
import type { BagEntry } from './save';

export function cloneState(s: SaveState): SaveState {
	const p = s.player;
	return {
		language: s.language,
		player: {
			...p,
			boxNames: [...p.boxNames],
			items: p.items.map((e) => ({ ...e })), balls: p.balls.map((e) => ({ ...e })),
			berries: p.berries.map((e) => ({ ...e })), medicine: p.medicine.map((e) => ({ ...e })),
			pcItems: p.pcItems.map((e) => ({ ...e })), keyItems: [...p.keyItems], tmhm: [...p.tmhm]
		},
		party: s.party.map((m) => cloneMon(m)),
		boxes: s.boxes.map((b) => ({ name: b.name, mons: b.mons.map((m) => (m ? cloneMon(m) : null)) })),
		pokedexCaught: Uint8Array.from(s.pokedexCaught), pokedexSeen: Uint8Array.from(s.pokedexSeen),
		unownDex: Uint8Array.from(s.unownDex), unlockedUnowns: s.unlockedUnowns,
		eventFlags: Uint8Array.from(s.eventFlags)
	};
}

function guessSaveLang(container: SaveContainer): Lang {
	const base = (container.activeSlot === 'primary' ? 0x2000 : 0x1200) + 9;
	const name = container.data.subarray(base + 2, base + 13);
	for (const b of name) {
		if (b >= 0x80 && b <= 0x9f) return 'zh';
		if (b >= 0x60 && b <= 0x6d) return 'zh';
	}
	return 'en';
}

export class EditorStore {
	romInfo = $state<RomInfo | null>(null);
	romName = $state('');
	romBytes = $state<Uint8Array | null>(null);
	saveContainer = $state<SaveContainer | null>(null);
	saveName = $state('');
	saveState = $state<SaveState | null>(null);
	uiLang = $state<Lang>('zh');
	gameLang = $state<Lang>('zh');
	tab = $state<'overview' | 'trainer' | 'party' | 'boxes' | 'bag' | 'pokedex' | 'events'>('overview');
	message = $state('');
	error = $state('');
	dirty = $state(false);
	selectedParty = $state(0);
	selectedBox = $state(0);
	copyBuffer = $state<Mon | null>(null);
	undoCount = $state(0);
	redoCount = $state(0);
	private undoStack: SaveState[] = [];
	private redoStack: SaveState[] = [];
	private cleanSnapshot = '';

	constructor() {
		if (typeof window !== 'undefined') {
			const savedUi = window.localStorage.getItem('bw3g-ui-lang');
			if (savedUi === 'en' || savedUi === 'zh') this.uiLang = savedUi;
		}
	}

	setUiLang(lang: Lang) {
		this.uiLang = lang;
		if (typeof window !== 'undefined') window.localStorage.setItem('bw3g-ui-lang', lang);
	}

	private reparseFromContainer() {
		if (!this.saveContainer) return;
		const lang: Lang = this.romInfo ? this.romInfo.language : this.gameLang;
		this.gameLang = lang;
		this.saveState = readSaveState(this.saveContainer, lang);
		this.cleanSnapshot = JSON.stringify(this.saveState, (k, v) => (v instanceof Uint8Array ? Array.from(v) : v));
		this.dirty = false;
		this.undoStack = []; this.redoStack = []; this.undoCount = 0; this.redoCount = 0;
		this.selectedParty = 0; this.selectedBox = Math.min(13, Math.max(0, this.saveState.player.curBox));
	}

	async loadRom(file: File) {
		this.error = ''; this.message = '';
		try {
			const bytes = new Uint8Array(await file.arrayBuffer());
			const info = await detectRom(bytes);
			this.romInfo = info; this.romBytes = bytes; this.romName = file.name;
			this.gameLang = info.language;
			if (this.saveContainer) this.reparseFromContainer();
			this.message = info.warnings.length ? info.warnings.join(' ') : `${info.label} · ${info.confidence}`;
		} catch (e) {
			this.error = e instanceof Error ? e.message : String(e);
		}
	}

	loadSave(file: File) {
		this.error = ''; this.message = '';
		file.arrayBuffer().then((buf) => {
			try {
				const bytes = new Uint8Array(buf);
				const container = inspectSave(bytes, file.name);
				this.saveContainer = container;
				this.saveName = file.name;
				if (!this.romInfo) this.gameLang = guessSaveLang(container);
				this.reparseFromContainer();
				this.message = `读取成功：${container.activeSlot === 'primary' ? '主存档槽' : '备份存档槽'} · ${container.bytes.length} 字节`;
			} catch (e) {
				this.error = e instanceof Error ? e.message : String(e);
			}
		}).catch((e) => { this.error = e instanceof Error ? e.message : String(e); });
	}

	setGameLang(lang: Lang) {
		if (this.saveState?.language === lang) return;
		this.gameLang = lang;
		if (this.saveContainer) this.reparseFromContainer();
	}

	snapshotString() {
		return JSON.stringify(this.saveState, (k, v) => (v instanceof Uint8Array ? Array.from(v) : v));
	}

	mutate(fn: (s: SaveState) => void, history = true) {
		if (!this.saveState) return;
		if (history) {
			this.undoStack.push(cloneState(this.saveState));
			if (this.undoStack.length > 60) this.undoStack.shift();
			this.redoStack = [];
		}
		fn(this.saveState);
		this.dirty = this.snapshotString() !== this.cleanSnapshot;
		this.undoCount = this.undoStack.length; this.redoCount = this.redoStack.length;
	}

	undo() {
		if (!this.saveState || this.undoStack.length === 0) return;
		this.redoStack.push(cloneState(this.saveState));
		this.saveState = this.undoStack.pop()!;
		this.dirty = this.snapshotString() !== this.cleanSnapshot;
		this.undoCount = this.undoStack.length; this.redoCount = this.redoStack.length;
	}
	redo() {
		if (!this.saveState || this.redoStack.length === 0) return;
		this.undoStack.push(cloneState(this.saveState));
		this.saveState = this.redoStack.pop()!;
		this.dirty = this.snapshotString() !== this.cleanSnapshot;
		this.undoCount = this.undoStack.length; this.redoCount = this.redoStack.length;
	}
	resetChanges() {
		if (!this.saveContainer) return;
		this.reparseFromContainer();
		this.message = '已恢复为导入时的存档。';
	}

	validate() {
		if (!this.saveState) return { errors: ['尚未载入存档'], warnings: [] };
		return collectErrors(this.saveState);
	}

	binaryBytes() {
		if (!this.saveContainer || !this.saveState) return null;
		return buildSaveFile(this.saveContainer, this.saveState);
	}

	exportSave() {
		this.error = '';
		const res = this.binaryBytes();
		if (!res) { this.error = '尚未载入存档'; return; }
		if (res.errors.length) { this.error = '存在校验错误，无法导出：' + res.errors[0]; return; }
		const blob = new Blob([res.bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
		const a = document.createElement('a');
		const stem = (this.saveName || 'bw3g').replace(/\.(sav|srm)$/i, '');
		a.href = URL.createObjectURL(blob);
		a.download = `${stem}_EDITED.sav`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
		this.cleanSnapshot = this.snapshotString();
		this.dirty = false;
		this.message = `已导出 ${a.download}（${res.bytes.length} 字节，保留 RTC footer）`;
	}

	// ---- helper mutations ----
	addPartyMon() {
		this.mutate((s) => {
			if (s.party.length >= 6) return;
			const m = createNewMon(1, 5, s.language, true);
			s.party.push(m); this.selectedParty = s.party.length - 1;
		});
	}
	removePartyMon(index: number) {
		this.mutate((s) => { s.party.splice(index, 1); this.selectedParty = Math.max(0, Math.min(this.selectedParty, s.party.length - 1)); });
	}
	addBoxMon(species = 1, level = 5) {
		this.mutate((s) => {
			const box = s.boxes[this.selectedBox];
			const idx = box.mons.findIndex((m) => !m);
			if (idx < 0) return;
			box.mons[idx] = createNewMon(species, level, s.language, false);
		});
	}
	restoreNickname(m: Mon, field: 'nickname' | 'otName' = 'nickname') {
		if (!this.saveState) return;
		if (field === 'nickname') {
			const r = defaultSpeciesNameField(m.species, this.saveState.language, 11);
			if (!r.error) { m.nickname = r.text; m.nicknameField = r.field; }
		}
	}

	bagAdd(kind: 'items' | 'balls' | 'berries' | 'medicine' | 'pcItems', item: number, qty = 1) {
		const maxKey = kind === 'pcItems' ? 'pc' : kind;
		this.mutate((s) => {
			const arr = s.player[kind];
			const existing = arr.find((e) => e.item === item);
			if (existing) { existing.qty = Math.min(255, existing.qty + qty); return; }
			if (arr.length < (POCKET_MAX as Record<string, number>)[maxKey]) arr.push({ item, qty: Math.min(255, qty) });
		});
	}
	bagRemove(kind: 'items' | 'balls' | 'berries' | 'medicine' | 'pcItems', index: number) {
		this.mutate((s) => { s.player[kind].splice(index, 1); });
	}
	keyItemAdd(item: number) {
		this.mutate((s) => { if (s.player.keyItems.length < POCKET_MAX.key && !s.player.keyItems.includes(item)) s.player.keyItems.push(item); });
	}
	addNewBoxMon(species: number, level: number) { this.addBoxMon(species, level); }
}

export const editor = new EditorStore();

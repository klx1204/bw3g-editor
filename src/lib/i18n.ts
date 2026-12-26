import type { Lang } from './codec';

export const uiText = {
	zh: {
		appName: 'BW3G 存档编辑器', subtitle: '黑白 3：创世 · 中英文存档修改器',
		importRom: '导入 ROM', importSave: '导入存档', dropHint: '拖入 .gbc ROM 和 .sav / .srm 存档（也可分别选择）',
		romLoaded: 'ROM 已识别', saveLoaded: '存档已读取', exportSave: '导出 .sav', reset: '重置', undo: '撤销', redo: '重做',
		noSave: '尚未导入存档', noRom: '尚未导入 ROM（可以只加载存档，手动选择版本语言）',
		trainer: '训练家', party: '队伍', boxes: '盒子', bag: '背包', pokedex: '图鉴', events: '事件', overview: '校验/导出',
		gameLang: '存档版本语言', uiLang: '界面语言', versionUnknown: '未识别版本 — 可手动选择语言',
		backupWarning: '请先备份原存档；修改后先导出新文件，再替换模拟器存档。', privacy: '所有解析都在浏览器本地完成，文件不会上传。',
		readOnly: '只读', restoreDefault: '恢复默认名', shiny: '闪光', male: '雄性', female: '雌性', genderless: '无性别',
		noChanges: '没有修改', modified: '有未导出的修改'
	},
	en: {
		appName: 'BW3G Save Editor', subtitle: 'Black & White 3: Genesis · ZH/EN save editor',
		importRom: 'Import ROM', importSave: 'Import save', dropHint: 'Drop .gbc ROM and .sav / .srm save (or choose separately)',
		romLoaded: 'ROM detected', saveLoaded: 'Save loaded', exportSave: 'Export .sav', reset: 'Reset', undo: 'Undo', redo: 'Redo',
		noSave: 'No save loaded yet', noRom: 'No ROM loaded (you can load a save only and choose language manually)',
		trainer: 'Trainer', party: 'Party', boxes: 'Boxes', bag: 'Bag', pokedex: 'Pokédex', events: 'Events', overview: 'Validate / Export',
		gameLang: 'Save version language', uiLang: 'UI language', versionUnknown: 'Unknown version — choose language manually',
		backupWarning: 'Back up your original save first; export a new file before replacing the emulator save.', privacy: 'Everything is parsed locally in your browser. Files never leave this device.',
		readOnly: 'Read only', restoreDefault: 'Restore default name', shiny: 'Shiny', male: 'Male', female: 'Female', genderless: 'Genderless',
		noChanges: 'No changes', modified: 'Unsaved changes'
	}
} as const;

export function txt(lang: Lang, key: keyof typeof uiText.zh): string {
	return (uiText[lang] as Record<string, string>)[key] ?? key;
}

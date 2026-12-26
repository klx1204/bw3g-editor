import fingerprints from '../data/rom_fingerprints.json';
import type { Lang } from './codec';

export type RomInfo = {
	language: Lang;
	label: string;
	confidence: 'exact' | 'pattern' | 'header-only';
	supported: boolean;
	title: string;
	size: number;
	sha256: string;
	warnings: string[];
};

type Fp = { zh_pattern: string; en_pattern: string; hashes: Record<string, { lang: Lang; label: string }> };
const fp = fingerprints as Fp;
const zhPattern = hexToBytes(fp.zh_pattern);
const enPattern = hexToBytes(fp.en_pattern);

function hexToBytes(h: string): Uint8Array {
	const out = new Uint8Array(h.length / 2);
	for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
	return out;
}
function indexOfBytes(hay: Uint8Array, needle: Uint8Array): number {
	if (needle.length === 0 || hay.length < needle.length) return -1;
	const first = needle[0];
	const max = hay.length - needle.length;
	outer: for (let i = 0; i <= max; i++) {
		if (hay[i] !== first) continue;
		for (let j = 1; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
		return i;
	}
	return -1;
}
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
	const copy = new Uint8Array(bytes.length);
	copy.set(bytes);
	const digest = await crypto.subtle.digest('SHA-256', copy);
	return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function readTitle(bytes: Uint8Array): string {
	let s = '';
	for (let i = 0x134; i < 0x144 && i < bytes.length; i++) {
		const b = bytes[i];
		if (b === 0 || b < 0x20 || b > 0x7e) break;
		s += String.fromCharCode(b);
	}
	return s;
}

export async function detectRom(bytes: Uint8Array): Promise<RomInfo> {
	const title = readTitle(bytes);
	const hash = await sha256Hex(bytes);
	const known = fp.hashes[hash];
	const warnings: string[] = [];
	if (known) {
		return { language: known.lang, label: known.label, confidence: 'exact', supported: true, title, size: bytes.length, sha256: hash, warnings };
	}
	// fingerprint by known species name table bytes
	const hasZh = indexOfBytes(bytes, zhPattern) >= 0;
	const hasEn = indexOfBytes(bytes, enPattern) >= 0;
	if (hasZh && !hasEn) {
		return { language: 'zh', label: 'BW3G 中文版（特征识别）', confidence: 'pattern', supported: true, title, size: bytes.length, sha256: hash, warnings };
	}
	if (hasEn && !hasZh) {
		return { language: 'en', label: 'BW3G 英文版（特征识别）', confidence: 'pattern', supported: true, title, size: bytes.length, sha256: hash, warnings };
	}
	if (hasZh && hasEn) {
		warnings.push('同时检测到中英文名称特征，默认按中文处理，可手动切换。');
		return { language: 'zh', label: 'BW3G（中英特征混合）', confidence: 'pattern', supported: true, title, size: bytes.length, sha256: hash, warnings };
	}
	if (title.includes('PM_CRYSTAL') || title.includes('CRYSTAL')) {
		warnings.push('看起来是宝可梦水晶系 ROM，但未匹配 BW3G 特征；请手动确认语言。');
		return { language: 'zh', label: '未知水晶系 ROM（请确认语言）', confidence: 'header-only', supported: false, title, size: bytes.length, sha256: hash, warnings };
	}
	warnings.push('未识别到 BW3G ROM 特征，请确认上传的不是其他游戏。');
	return { language: 'zh', label: '未知 ROM', confidence: 'header-only', supported: false, title, size: bytes.length, sha256: hash, warnings };
}

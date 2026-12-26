import codecData from '../data/codec.json';
import speciesData from '../data/species.json';

export type Lang = 'zh' | 'en';

type ZhCodec = {
	glyphs: Record<string, number>;
	common: string;
	native: Record<string, number>;
};

const zhCodec = codecData.zh as ZhCodec;
const enCharmap = codecData.en as Record<string, number>;

const zhNativeReverse = new Map<number, string>();
for (const [ch, byte] of Object.entries(zhCodec.native)) {
	if (!zhNativeReverse.has(byte)) zhNativeReverse.set(byte, ch);
}
const enReverse = new Map<number, string>();
for (const [ch, byte] of Object.entries(enCharmap)) {
	if (!enReverse.has(byte)) enReverse.set(byte, ch);
}
const zhGlyphReverse = new Map<number, string>();
for (const [ch, id] of Object.entries(zhCodec.glyphs)) zhGlyphReverse.set(id, ch);

export const NAME_LENGTH = 11;
export const MON_NAME_LENGTH = 11;
export const BOX_NAME_LENGTH = 9;
export const TERMINATOR = 0x50;

/** Decode a fixed-length Gen2 name field. Stops at 0x50. */
export function decodeName(bytes: Uint8Array | number[], lang: Lang, length?: number): string {
	const arr = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
	const limit = length ?? arr.length;
	let out = '';
	if (lang === 'en') {
		for (let i = 0; i < limit; i++) {
			const b = arr[i];
			if (b === TERMINATOR || b === 0xff || b === 0x00) break;
			if (b === 0x54) { out += '#'; continue; } // POKé glyph
			const ch = enReverse.get(b);
			out += ch ?? `⟨${b.toString(16).padStart(2, '0')}⟩`;
		}
		return out;
	}
	let i = 0;
	while (i < limit) {
		const b = arr[i];
		if (b === TERMINATOR || b === 0xff || b === 0x00) break;
		if (b >= 0x80 && b <= 0x9f) {
			const b2 = i + 1 < limit ? arr[i + 1] : 0;
			const id = ((b & 0x1f) << 7) | (b2 & 0x7f);
			out += zhGlyphReverse.get(id) ?? `〈${id}〉`;
			i += 2;
			continue;
		}
		if (b >= 0x60 && b <= 0x6d) {
			out += zhCodec.common[b - 0x60] ?? `⟨${b.toString(16)}⟩`;
			i++;
			continue;
		}
		if (b === 0x7f) { out += ' '; i++; continue; }
		const ch = zhNativeReverse.get(b);
		out += ch ?? `⟨${b.toString(16).padStart(2, '0')}⟩`;
		i++;
	}
	return out;
}

export type EncodeResult = { bytes: number[]; error?: string };

export function encodeNameChars(text: string, lang: Lang): EncodeResult {
	const out: number[] = [];
	for (const ch of text) {
		if (lang === 'zh') {
			if (ch === ' ' || ch === '\u3000') { out.push(0x7f); continue; }
			if (Object.prototype.hasOwnProperty.call(zhCodec.glyphs, ch)) {
				const id = zhCodec.glyphs[ch];
				out.push(0x80 + (id >> 7), 0x80 + (id & 0x7f));
				continue;
			}
			if (Object.prototype.hasOwnProperty.call(zhCodec.native, ch)) {
				out.push(zhCodec.native[ch]);
				continue;
			}
			return { bytes: out, error: `字库中没有「${ch}」` };
		}
		if (Object.prototype.hasOwnProperty.call(enCharmap, ch)) {
			out.push(enCharmap[ch]);
		} else if (ch === '#' && Object.prototype.hasOwnProperty.call(enCharmap, '#')) {
			out.push(enCharmap['#']);
		} else {
			return { bytes: out, error: `Character not in English charmap: ${ch}` };
		}
	}
	return { bytes: out };
}

/** Encode into a fixed field length padded with 0x50. */
export function encodeNameField(text: string, lang: Lang, fieldLength: number): EncodeResult & { field: Uint8Array } {
	const res = encodeNameChars(text, lang);
	const field = new Uint8Array(fieldLength).fill(TERMINATOR);
	if (res.error) return { ...res, field };
	if (res.bytes.length > fieldLength - 1) {
		return { bytes: res.bytes, field, error: `名称过长：需要 ${res.bytes.length + 1} 字节，最多 ${fieldLength} 字节` };
	}
	field.set(res.bytes);
	return { bytes: res.bytes, field };
}

export function defaultSpeciesName(speciesId: number, lang: Lang): string {
	const list = speciesData as Array<{ id: number; name_en: string; name_zh: string }>;
	const sp = list.find((s) => s.id === speciesId);
	if (!sp) return lang === 'zh' ? '？？？' : '?????';
	return lang === 'zh' ? sp.name_zh || sp.name_en : sp.name_en;
}

export function defaultSpeciesNameField(speciesId: number, lang: Lang, fieldLength = MON_NAME_LENGTH): EncodeResult & { field: Uint8Array; text: string } {
	const text = defaultSpeciesName(speciesId, lang);
	const res = encodeNameField(text, lang, fieldLength);
	return { ...res, text };
}

export function charLengthHint(text: string, lang: Lang): { bytes: number; valid: boolean } {
	const res = encodeNameChars(text, lang);
	return { bytes: res.bytes.length, valid: !res.error };
}

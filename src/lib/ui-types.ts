export type PickerTagTone = 'phys' | 'special' | 'status' | 'level' | 'evo' | 'tm' | 'hm' | 'tutor' | 'egg' | 'warn' | 'error';
export type PickerTag = { text: string; tone?: PickerTagTone };
export type PickerOption = { id: number; label: string; sub?: string; group?: string; tags?: PickerTag[] };

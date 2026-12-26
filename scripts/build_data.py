#!/usr/bin/env python3
"""Extract BW3G game data tables from the local BW3G and zh-8px source trees.
No ROM or personal save files are embedded in the output JSON."""
from pathlib import Path
import re, json, hashlib
ROOT = Path('/Users/klx1204/Downloads/Pokemon')
EN = ROOT / 'BW3G'
ZH = ROOT / 'bw3/work/base8'
OUT = Path(__file__).resolve().parents[1] / 'src/data'
OUT.mkdir(parents=True, exist_ok=True)

def read(p, enc='utf-8'):
    return Path(p).read_text(encoding=enc, errors='replace')

def strip_quoted(s):
    # returns text between first double quote and last @/quote
    m = re.search(r'"([^"]*)"', s)
    if not m: return ''
    return m.group(1).rstrip('@')

def parse_name_db(path, zh_path=None):
    """Parse db \"NAME@@@\" lines, optionally with zh comments `; id EN / 中文`."""
    lines = read(path).splitlines()
    en = [strip_quoted(l) for l in lines if re.match(r'\s*db\s+"', l)]
    zh = None
    if zh_path:
        zl = read(zh_path).splitlines()
        zh = []
        for l in zl:
            if not re.match(r'\s*db\s+', l): continue
            m = re.search(r';\s*(\d+)\s+([^/]+?)\s*/\s*(.+?)\s*$', l)
            if m:
                zh.append(m.group(3).strip())
            else:
                zh.append('')
    return en, zh

# ---------- constants ----------
def constants_list(path, upto=None):
    names=[]
    started=False
    for line in read(path).splitlines():
        if upto and re.search(r'\b'+re.escape(upto)+r'\b', line):
            break
        m = re.match(r'\s*const\s+([A-Z0-9_]+)', line)
        if m:
            names.append(m.group(1))
    return names

# species ids from pokemon_constants (first const_def 1 block until NUM_POKEMON)
pc = read(EN/'constants/pokemon_constants.asm')
block = pc.split('const_def 1',1)[1].split('NUM_POKEMON',1)[0]
species_keys = re.findall(r'^\s*const\s+(\w+)', block, re.M)
print('species count', len(species_keys), species_keys[-3:])

mc = read(EN/'constants/move_constants.asm')
mblock = mc.split('const_def',1)[1].split('NUM_ATTACKS',1)[0]
move_keys = re.findall(r'^\s*const\s+(\w+)', mblock, re.M)
# strip NO_MOVE (id 0)
if move_keys and move_keys[0] == 'NO_MOVE': move_keys = move_keys[1:]
print('moves count', len(move_keys), move_keys[-3:])

# item names/attrs
item_en, item_zh = parse_name_db(EN/'data/items/names.asm', ZH/'data/items/names.asm')
print('item names', len(item_en), len(item_zh))
# item attributes pockets
pocket_names = ['ITEM','KEY_ITEM','BALL','TM_HM','BERRIES','MEDICINE']
pocket_label = {
 'ITEM':'items','KEY_ITEM':'key','BALL':'balls','TM_HM':'tmhm','BERRIES':'berries','MEDICINE':'medicine'
}
attrs=[]
for line in read(EN/'data/items/attributes.asm').splitlines():
    m = re.match(r'\s*item_attribute\s+(.+)$', line)
    if not m: continue
    parts = [x.strip() for x in m.group(1).split(',')]
    if len(parts) >= 7:
        attrs.append({'price': int(re.sub(r'\D','',parts[0]) or 0), 'pocket': pocket_label.get(parts[4], 'items')})
print('item attrs', len(attrs))

items=[]
for i in range(min(len(item_en), len(attrs))):
    name = item_en[i]
    if name == '?': name = '?????'
    zh = item_zh[i] if i < len(item_zh) else ''
    if zh in ('？','？？？',''): zh = name if zh=='' else '？？？'
    items.append({'id': i+1, 'key': f'ITEM_{i+1}', 'name_en': name, 'name_zh': zh,
                  'price': attrs[i]['price'], 'pocket': attrs[i]['pocket']})
# item keys from item_constants is complex; UI uses ids/name; fine.
print('items built', len(items), items[:2], items[-2:])

# TM/HM list
tmhm_moves=[]
in_tmhm=False
for line in read(EN/'data/moves/tmhm_moves.asm').splitlines():
    if line.strip().startswith('TMHMMoves:'):
        in_tmhm=True; continue
    if in_tmhm:
        m = re.match(r'\s*db\s+(\w+)', line)
        if not m: continue
        if m.group(1) == '0': break
        tmhm_moves.append(m.group(1))
print('tmhm count', len(tmhm_moves), tmhm_moves[:2], tmhm_moves[-2:])

# ---------- moves data ----------
move_names_en, move_names_zh = parse_name_db(EN/'data/moves/names.asm', ZH/'data/moves/names.asm')
print('move names', len(move_names_en), len(move_names_zh))
move_data=[]
for line in read(EN/'data/moves/moves.asm').splitlines():
    m = re.match(r'\s*move\s+(\w+)\s*,\s*(\w+)\s*,\s*(\d+)\s*,\s*(\w+)\s*,\s*(\w+)\s*,\s*(\d+)(?:\s*percent)?\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*percent)?', line)
    if m:
        move_data.append({'key':m.group(1),'effect':m.group(2),'power':int(m.group(3)),
                          'type':m.group(4),'category':m.group(5),'accuracy':int(m.group(6)),
                          'pp':int(m.group(7)),'chance':int(m.group(8))})
print('move data', len(move_data))

# type names zh/en
type_zh = {
 'NORMAL':'一般','FIGHTING':'格斗','FLYING':'飞行','POISON':'毒','GROUND':'地面','ROCK':'岩石','BUG':'虫','GHOST':'幽灵','STEEL':'钢',
 'FIRE':'火','WATER':'水','GRASS':'草','ELECTRIC':'电','PSYCHIC':'超能力','ICE':'冰','DRAGON':'龙','DARK':'恶','FAIRY':'妖精',
 'CURSE_TYPE':'未知','MYSTERY':'???'
}
moves=[]
for i, key in enumerate(move_keys):
    d = move_data[i] if i < len(move_data) else {}
    moves.append({'id': i+1, 'key': key, 'name_en': move_names_en[i] if i<len(move_names_en) else key,
                  'name_zh': move_names_zh[i] if i<len(move_names_zh) else '',
                  'type': d.get('type','NORMAL'), 'type_zh': type_zh.get(d.get('type','NORMAL'), d.get('type','NORMAL')),
                  'category': d.get('category','STATUS'), 'power': d.get('power',0), 'accuracy': d.get('accuracy',0),
                  'pp': d.get('pp',0), 'effect': d.get('effect',''), 'chance': d.get('chance',0)})
print('moves built', len(moves), moves[0], moves[-1])

# ---------- egg moves, evolutions, evolution moves ----------
def parse_blocks(text, suffix):
    blocks={}; cur=None
    for line in text.splitlines():
        m=re.match(r'^(\w+'+suffix+r'):', line)
        if m:
            cur=m.group(1); blocks[cur]=[]; continue
        if cur is not None:
            if line and not line[0].isspace() and not line.startswith(';'):
                cur=None; continue
            blocks[cur].append(line)
    return blocks

egg_ptr_labels = re.findall(r'^\s*dw\s+(\w+EggMoves)', read(EN/'data/pokemon/egg_move_pointers.asm'), re.M)
egg_blocks = parse_blocks(read(EN/'data/pokemon/egg_moves.asm'), 'EggMoves')
def parse_egg_moves(label):
    out=[]
    for l in egg_blocks.get(label, []):
        b=l.split(';',1)[0].strip()
        if b.startswith('db '):
            val=b[3:].strip()
            if val=='-1': break
            if val: out.append(val)
    return out
print('egg pointers', len(egg_ptr_labels))

ptr_labels = re.findall(r'^\s*dw\s+(\w+EvosAttacks)', read(EN/'data/pokemon/evos_attacks_pointers.asm'), re.M)
print('learnset pointers early', len(ptr_labels))
# evolution edges from evos_attacks.asm
evo_blocks = parse_blocks(read(EN/'data/pokemon/evos_attacks.asm'), 'EvosAttacks')
species_set=set(species_keys)
pre_map={k:[] for k in species_keys}
for i, key in enumerate(species_keys):
    lab=ptr_labels[i] if i < len(ptr_labels) else ''
    for l in evo_blocks.get(lab, []):
        b=l.split(';',1)[0].strip()
        if not b.startswith('db '): continue
        body=b[3:].strip()
        if body=='0': break
        if body.startswith('EVOLVE_'):
            toks=[x.strip() for x in body.split(',')]
            tgt=toks[-1]
            if tgt in species_set and key not in pre_map[tgt]:
                pre_map[tgt].append(key)
print('evolution edges', sum(len(v) for v in pre_map.values()))

# evolution moves (first 253 entries correspond to species order)
evo_moves=[]
in_em=False
for line in read(EN/'data/pokemon/evolution_moves.asm').splitlines():
    if line.strip().startswith('EvolutionMoves:'): in_em=True; continue
    if in_em:
        m=re.match(r'\s*db\s+(\w+)', line)
        if m:
            evo_moves.append(m.group(1))
            if len(evo_moves)>=len(species_keys): break
print('evolution moves parsed', len(evo_moves), evo_moves[:5])

# ---------- species + base stats + learnsets ----------
species_names_en, species_names_zh = parse_name_db(EN/'data/pokemon/names.asm', ZH/'data/pokemon/names.asm')
base_includes = re.findall(r'INCLUDE\s+"data/pokemon/base_stats/([^"]+)\.asm"', read(EN/'data/pokemon/base_stats.asm'))
print('base stats files', len(base_includes))

def parse_base_file(path):
    s = read(path)
    lines = [l.rstrip() for l in s.splitlines()]
    d = {}
    # first line db SPECIES ; id
    m = re.match(r'\s*db\s+(\w+)', lines[0]); d['key']=m.group(1) if m else ''
    # stats: first line matching 6 ints
    for l in lines:
        m = re.match(r'\s*db\s+(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+)\s*(?:;.*)?$', l)
        if m:
            d['stats'] = [int(x) for x in m.groups()]; break
    m = re.search(r'\s*db\s+(\w+),\s*(\w+)\s*;\s*type', s); d['types'] = [m.group(1),m.group(2)] if m else []
    m = re.search(r'db\s+(\d+)\s*;\s*catch rate', s); d['catchRate'] = int(m.group(1)) if m else 0
    m = re.search(r'db\s+(\d+)\s*;\s*base exp', s); d['baseExp'] = int(m.group(1)) if m else 0
    m = re.search(r'db\s+(GENDER_\w+)\s*;\s*gender ratio', s); d['genderRatio'] = m.group(1) if m else 'GENDER_UNKNOWN'
    m = re.search(r'db\s+(GROWTH_\w+)\s*;\s*growth rate', s); d['growthRate'] = m.group(1) if m else 'GROWTH_MEDIUM_FAST'
    m = re.search(r'\btmhm\s+([^\n;]+)', s); d['tmhm'] = [x.strip() for x in m.group(1).split(',')] if m else []
    return d

# learnsets: labels from evos_attacks_pointers order
ptr_labels = re.findall(r'^\s*dw\s+(\w+EvosAttacks)', read(EN/'data/pokemon/evos_attacks_pointers.asm'), re.M)
print('learnset pointers', len(ptr_labels))
# parse blocks: labels at column 0 ending with EvosAttacks:
blocks = {}
cur = None
for line in read(EN/'data/pokemon/evos_attacks.asm').splitlines():
    m = re.match(r'^(\w+EvosAttacks):', line)
    if m:
        cur = m.group(1); blocks[cur] = []; continue
    if cur is not None:
        if line and not line.startswith((' ', '\t')) and not line.startswith(';'):
            # another top-level label
            if not line.startswith('EvoTypeSizes'):
                cur = None; continue
        blocks[cur].append(line)
def parse_learnset(label):
    lines = blocks.get(label, [])
    evos_done = False
    moves = []
    for l in lines:
        l = l.split(';',1)[0].strip()
        if not l or not l.startswith('db '): continue
        body = l[3:].strip()
        if body == '0':
            if not evos_done: evos_done = True; continue
            else: break
        if not evos_done: continue
        m = re.match(r'(\d+)\s*,\s*(\w+)', body)
        if m and m.group(2) != 'NO_MOVE':
            moves.append({'level': int(m.group(1)), 'move': m.group(2)})
    return moves

species=[]
for i, key in enumerate(species_keys):
    stem = base_includes[i] if i < len(base_includes) else ''
    bd = parse_base_file(EN/'data/pokemon/base_stats'/f'{stem}.asm') if stem else {}
    learn = parse_learnset(ptr_labels[i]) if i < len(ptr_labels) else []
    zh = species_names_zh[i] if i < len(species_names_zh) else ''
    egg = parse_egg_moves(egg_ptr_labels[i]) if i < len(egg_ptr_labels) else []
    evom = evo_moves[i] if i < len(evo_moves) else 'NO_MOVE'
    species.append({
        'id': i+1, 'key': key,
        'name_en': species_names_en[i] if i<len(species_names_en) else key,
        'name_zh': zh,
        'types': bd.get('types',[]), 'types_zh': [type_zh.get(t,t) for t in bd.get('types',[])],
        'stats': bd.get('stats',[0]*6), 'catchRate': bd.get('catchRate',0), 'baseExp': bd.get('baseExp',0),
        'genderRatio': bd.get('genderRatio','GENDER_UNKNOWN'), 'growthRate': bd.get('growthRate','GROWTH_MEDIUM_FAST'),
        'tmhm': bd.get('tmhm',[]), 'learnset': learn,
        'eggMoves': egg, 'evolvesFrom': pre_map.get(key, []),
        'evolutionMove': (evom if evom and evom != 'NO_MOVE' else None)
    })
print('species built', len(species), species[0]['name_zh'], species[0]['stats'], len(species[0]['learnset']), species[3])

# ---------- flags ----------
def parse_flags(path):
    out=[]
    for line in read(path).splitlines():
        m = re.match(r'\s*const\s+(EVENT_\w+|ENGINE_\w+)\s*(?:;\s*([0-9a-fA-F]+))?', line)
        if m:
            out.append({'key': m.group(1), 'comment': (m.group(2) or '').strip()})
    return out
event_flags = parse_flags(EN/'constants/event_flags.asm')
engine_flags = parse_flags(EN/'constants/engine_flags.asm')
print('flags', len(event_flags), len(engine_flags))

# ---------- charmap / Chinese codec ----------
def parse_charmap(path):
    mp={}
    for line in read(path).splitlines():
        m = re.match(r'\s*charmap\s+"([^"]+)",\s*\$([0-9a-fA-F]+)', line)
        if not m: continue
        char, val = m.group(1), int(m.group(2),16)
        if len(char)==1:
            mp[char]=val
    return mp

en_charmap = parse_charmap(EN/'charmap.asm')
zh_charmap = parse_charmap(ZH/'charmap.asm')
# only printable-ish native bytes >= 0xa0 for Chinese mode plus common glyph bytes
zh_native = {c:v for c,v in zh_charmap.items() if v >= 0xa0}
zh_data = json.loads((ROOT/'bw3/work/zh_glyphs.json').read_text(encoding='utf-8'))
codec = {
    'zh': {
        'glyphs': zh_data['glyphs'],
        'common': zh_data['common'],
        'native': zh_native,
    },
    'en': en_charmap,
}
print('charmaps', len(en_charmap), len(zh_charmap), len(zh_native), len(zh_data['glyphs']))

# ---------- save layout from sym ----------
sym_p = ZH/'bw3genesis.sym'
sym={}
for line in read(sym_p).splitlines():
    m = re.match(r'([0-9a-fA-F]{2}):([0-9a-fA-F]{4}) (\S+)', line)
    if m: sym[m.group(3)] = int(m.group(2),16)
fields = ['wPlayerID','wPlayerName','wMomsName','wRivalName','wRedsName','wGreensName','wGameTimeHours','wGameTimeMinutes','wGameTimeSeconds','wGameTimeFrames','wCurDay','wSecretID','wStatusFlags','wStatusFlags2','wMoney','wMomsMoney','wMomSavingMoney','wCoins','wJohtoBadges','wKantoBadges','wTMsHMs','wNumItems','wItems','wNumKeyItems','wKeyItems','wNumBalls','wBalls','wNumBerries','wBerries','wNumMedicine','wMedicine','wPCItems','wPokegearFlags','wEventFlags','wCurBox','wBoxNames','wDailyFlags1','wDailyFlags2','wPlayerDataEnd','wCurMapData','wCurMapDataEnd','wPokemonData','wPartyCount','wPartySpecies','wPartyMons','wPartyMon1','wPartyMonOT','wPartyMonNicknames','wPokedexCaught','wPokedexSeen','wUnownDex','wUnlockedUnowns','wDayCareMan','wBreedMon1Nick','wBreedMon1OT','wBreedMon1Stats','wDayCareLady','wBreedMon2Nick','wBreedMon2OT','wBreedMon2Stats','wEggNick','wEggOT','wEggMon','wRoamMon1','wRoamMon2','wRoamMon3','wPokemonDataEnd']
base = sym['wPlayerData']
layout = {f: sym[f]-base for f in fields if f in sym}
# add sram absolute checks
layout['wPlayerDataAbs']=base
layout['sGameDataOffset']=9
layout['primaryBase']=0x2000
layout['backupBase']=0x1200
layout['checksumOffset']=0xd09
layout['checkValue1Offset']=8
layout['checkValue2Offset']=0xd0b
layout['backupChecksumOffset']=0xd09
layout['backupCheckValue1Offset']=8
layout['backupCheckValue2Offset']=0xd0b
print('layout', {k:hex(v) for k,v in list(layout.items())[:8]})

# ---------- write JSON ----------
def dump(name, obj):
    (OUT/name).write_text(json.dumps(obj, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
    print('wrote', name, len(json.dumps(obj, ensure_ascii=False)))
dump('species.json', species)
dump('moves.json', moves)
dump('items.json', items)
tmhm_names=[]
for i in range(len(tmhm_moves)):
    if i < 50: tmhm_names.append(f'TM{i+1:02d}')
    elif i < 55: tmhm_names.append(f'HM{i-50+1:02d}')
    else: tmhm_names.append(f'MT{i-55+1:02d}')
dump('tmhm.json', {'moves': tmhm_moves, 'names': tmhm_names, 'bagCount': 55})
dump('flags.json', {'event': event_flags, 'engine': engine_flags})
dump('codec.json', codec)
dump('save_layout.json', layout)
print('DONE')

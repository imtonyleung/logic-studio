"""Visio (.vsdx) -> .lsd 转换器

读取 Visio 流程图，转换为 Logic Studio .lsd 文档格式（LsdDocument JSON）。

规则（基于 master 的 NameU，兼容不同文件的 master ID 差异）：
- 连线：NameU='Dynamic connector'（1-D shape，有 BeginX/EndX）
- Start/End -> roundRect（开始/结束）
- Process -> process（流程框）
- Decision -> decision（判定）
- Subprocess -> predefinedProcess（子流程）
- 无 master、fill=None、x<1.0（最左侧）-> 泳道标签（横向泳道条）
- 无 master 的"是/否/是否"小标签 -> 归属从 Decision 出发的最近连线作为 label
- 其他无 master 文本 -> data 备注节点

输出：examples/visio-import/<文件名>.lsd
"""
import sys, zipfile, json, os, math, re, hashlib
import xml.etree.ElementTree as ET

VNS = 'http://schemas.microsoft.com/office/visio/2012/main'
PNS = 'http://schemas.openxmlformats.org/package/2006/relationships'
RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
NS = {'v': VNS, 'p': PNS}
SCALE = 80  # 1 inch = 80 px

MASTER_TYPE = {
    'Start/End': 'roundRect',
    'Process': 'process',
    'Decision': 'decision',
    'Subprocess': 'predefinedProcess',
}


def decode(raw: bytes):
    try:
        return raw.decode('utf-8')
    except UnicodeDecodeError:
        return raw.decode('gbk', errors='replace')


def parse_rel_id_map(z, base):
    """解析 rels 文件：rId -> target 文件。"""
    parts = base.split('/')
    rels_path = '/'.join(parts[:-1]) + '/_rels/' + parts[-1] + '.rels'
    mapping = {}
    try:
        rels = z.read(rels_path)
    except KeyError:
        return mapping
    root = ET.fromstring(decode(rels))
    for rel in root.findall('p:Relationship', NS):
        mapping[rel.get('Id')] = rel.get('Target')
    return mapping


def build_master_map(z):
    """解析 masters.xml + rels + 各 master 文件，建立 masterID -> {name, width, height}。"""
    try:
        masters_xml = z.read('visio/masters/masters.xml')
    except KeyError:
        return {}
    root = ET.fromstring(decode(masters_xml))
    rels = parse_rel_id_map(z, 'visio/masters/masters.xml')
    master_map = {}
    for m in root.findall('v:Master', NS):
        mid = m.get('ID')
        rel = m.find('v:Rel', NS)
        rid = rel.get(RNS + 'id') if rel is not None else None
        target = rels.get(rid or '')
        cells = {}
        if target:
            tpath = 'visio/masters/' + target.replace('\\', '/').lstrip('/')
            try:
                mroot = ET.fromstring(decode(z.read(tpath)))
            except KeyError:
                mroot = None
            if mroot is not None:
                for el in mroot.iter():
                    if el.tag.endswith('Cell') and el.get('N'):
                        cells[el.get('N')] = el.get('V')
        master_map[mid] = {
            'name': m.get('NameU') or m.get('Name'),
            'width': float(cells.get('Width', 0) or 0),
            'height': float(cells.get('Height', 0) or 0),
            'objtype': cells.get('ObjType'),
        }
    return master_map


def shape_text(shape_el):
    parts = []
    for t in shape_el.iter('{%s}Text' % VNS):
        txt = ''.join(t.itertext()).strip()
        if txt:
            parts.append(txt)
    return '\n'.join(parts)


def shape_cells(shape_el):
    cells = {}
    for c in shape_el.findall('v:Cell', NS):
        cells[c.get('N')] = c.get('V')
    return cells


def has_elliptical_arc(shape_el):
    return shape_el.find('.//v:Row[@T="EllipticalArcTo"]', NS) is not None


def dist_point_seg(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    if dx == 0 and dy == 0:
        return math.hypot(px - x1, py - y1)
    t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def convert(path, out_dir):
    fname = os.path.splitext(os.path.basename(path))[0]
    with zipfile.ZipFile(path) as z:
        master_map = build_master_map(z)
        pages = sorted([n for n in z.namelist() if n.startswith('visio/pages/') and n.endswith('.xml')])
        if not pages:
            print(f"!! {fname}: 无页面"); return
        root = ET.fromstring(decode(z.read(pages[0])))

        # ── 解析所有 shape ──
        raw_shapes = []
        for s in root.findall('.//v:Shape', NS):
            sid = s.get('ID')
            cells = shape_cells(s)
            is_1d = all(k in cells for k in ('BeginX', 'BeginY', 'EndX', 'EndY'))
            raw_shapes.append({
                'el': s, 'id': sid, 'master': s.get('Master'),
                'cells': cells, 'is_1d': is_1d,
                'text': shape_text(s), 'elliptical': has_elliptical_arc(s),
                'pin_x': float(cells.get('PinX', 0) or 0),
                'pin_y': float(cells.get('PinY', 0) or 0),
                'master_name': master_map.get(s.get('Master'), {}).get('name'),
            })

        for sh in raw_shapes:
            c = sh['cells']
            if sh['is_1d']:
                sh['begin'] = (float(c['BeginX']), float(c['BeginY']))
                sh['end'] = (float(c['EndX']), float(c['EndY']))
            else:
                sh['begin'] = sh['end'] = None

        # ── Connect 拓扑 ──
        connects = []
        for c in root.findall('.//v:Connect', NS):
            connects.append({
                'from': c.get('FromSheet'), 'from_cell': c.get('FromCell'),
                'to': c.get('ToSheet'),
            })
        conn_by_edge = {}
        for c in connects:
            conn_by_edge.setdefault(c['from'], {})[c['from_cell']] = c['to']
        edge_topo = {}
        for sh in raw_shapes:
            if sh['is_1d']:
                cm = conn_by_edge.get(sh['id'], {})
                src = cm.get('BeginX')
                dst = cm.get('EndX')
                if src and dst:
                    edge_topo[sh['id']] = (src, dst)
        # src 对应节点是否为 Decision
        id_to_name = {sh['id']: sh['master_name'] for sh in raw_shapes}

        # 连线端点必须生成节点（防止悬空边）
        edge_endpoints = set()
        for src, dst in edge_topo.values():
            edge_endpoints.add(src)
            edge_endpoints.add(dst)

        # ── 分类 ──
        lanes, yesno, notes, nodes = [], [], [], []
        for sh in raw_shapes:
            if sh['is_1d']:
                continue
            text = sh['text'].strip()
            m = sh['master']
            if sh['id'] in edge_endpoints:
                # 被连线引用的 shape 一律作为节点
                nodes.append(sh)
                continue
            if m is None and sh['cells'].get('FillBkgnd') is None:
                w = float(sh['cells'].get('Width', 0) or 0)
                h = float(sh['cells'].get('Height', 0) or 0)
                x = sh['pin_x']
                if text in ('是', '否', '是否', 'YES', 'NO') and h < 0.4:
                    yesno.append(sh); continue
                if x < 1.0 and h < 0.8:
                    lanes.append(sh); continue
                notes.append(sh); continue
            if text and m is not None:
                nodes.append(sh)

        # 泳道按 Y 降序排列（上→下）
        lanes.sort(key=lambda s: -s['pin_y'])

        # ── 坐标换算（Y 翻转）──
        all_y = [sh['pin_y'] for sh in raw_shapes]
        max_y = max(all_y) if all_y else 0.0

        def to_xy(sh):
            return sh['pin_x'] * SCALE, (max_y - sh['pin_y']) * SCALE

        def size_of(sh):
            c = sh['cells']
            w = float(c.get('Width', 0) or 0)
            h = float(c.get('Height', 0) or 0)
            if not w and sh['master'] and sh['master'] in master_map:
                w = master_map[sh['master']]['width']
                h = master_map[sh['master']]['height']
            if not w or not h:
                w, h = 1.0, 0.6
            return w * SCALE, h * SCALE

        # ── 生成节点 ──
        lsd_nodes = []
        for sh in nodes:
            x, y = to_xy(sh)
            w, h = size_of(sh)
            ntype = MASTER_TYPE.get(sh['master_name'], 'rect')
            if sh['elliptical'] and ntype == 'rect':
                ntype = 'roundRect'
            lsd_nodes.append({
                'id': f"n_{sh['id']}",
                'type': ntype,
                'x': round(x - w / 2, 1),
                'y': round(y - h / 2, 1),
                'width': round(w, 1),
                'height': round(h, 1),
                'label': sh['text'],
                'style': {'fillColor': '#ffffff', 'strokeColor': '#2563eb', 'strokeWidth': 1.5,
                          'fontSize': 13, 'textWrap': True, 'textAlign': 'center'},
                'data': {'visioId': sh['id'], 'source': 'visio'},
            })

        # 泳道节点：横向浅色条
        lane_nodes = []
        max_pin_x = max([s['pin_x'] for s in raw_shapes] + [1.0])
        for sh in lanes:
            x, y = to_xy(sh)
            width = max_pin_x * SCALE + 200
            h = float(sh['cells'].get('Height', 0) or 0) * SCALE
            lane_nodes.append({
                'id': f"n_lane_{sh['id']}",
                'type': 'rect',
                'x': 0.0,
                'y': round(y - h / 2, 1),
                'width': round(width, 1),
                'height': max(h, 18),
                'label': sh['text'],
                'style': {'fillColor': '#eef2f7', 'strokeColor': '#cbd5e1', 'strokeWidth': 1,
                          'fontSize': 12, 'fontWeight': '600', 'textAlign': 'left', 'fillOpacity': 0.9},
                'data': {'visioId': sh['id'], 'kind': 'lane'},
            })

        # 备注节点
        note_nodes = []
        for sh in notes:
            x, y = to_xy(sh)
            w, h = size_of(sh)
            note_nodes.append({
                'id': f"n_note_{sh['id']}",
                'type': 'data',
                'x': round(x - w / 2, 1),
                'y': round(y - h / 2, 1),
                'width': round(w, 1),
                'height': round(h, 1),
                'label': sh['text'],
                'style': {'fillColor': '#fff7ed', 'strokeColor': '#f59e0b', 'strokeWidth': 1,
                          'fontSize': 11, 'textWrap': True, 'strokeDashArray': '4,3'},
                'data': {'visioId': sh['id'], 'kind': 'note'},
            })

        # ── 生成连线 ──
        lsd_edges = []
        for eid, (src, dst) in edge_topo.items():
            lsd_edges.append({
                'id': f"e_{eid}",
                'from': f"n_{src}",
                'to': f"n_{dst}",
                'style': {'strokeColor': '#64748b', 'strokeWidth': 1.5, 'arrowhead': 'classic'},
            })

        # ── 是/否 标签归属：仅匹配从 Decision 出发的边 ──
        edge_pos = {}
        for sh in raw_shapes:
            if sh['is_1d'] and sh['begin']:
                edge_pos[sh['id']] = (sh['begin'], sh['end'])
        candidates = []
        for sh in yesno:
            for eid, (src, dst) in edge_topo.items():
                if id_to_name.get(src) != 'Decision':
                    continue
                if eid not in edge_pos:
                    continue
                b, e = edge_pos[eid]
                d = dist_point_seg(sh['pin_x'], sh['pin_y'], b[0], b[1], e[0], e[1])
                candidates.append((d, sh['text'], eid))
        candidates.sort(key=lambda c: c[0])
        used_labels = set()
        used_edges = set()
        edge_by_eid = {f"e_{eid}": ed for eid, ed in zip(edge_topo.keys(), lsd_edges)}
        for d, text, eid in candidates:
            if d > 0.6 or eid in used_edges or text in used_labels:
                continue
            used_labels.add(text)
            used_edges.add(eid)
            ed = edge_by_eid.get(f"e_{eid}")
            if ed is not None:
                ed['label'] = text

        # ── 泳道分组 ──
        groups = []
        for i, lsh in enumerate(lanes):
            yc = lsh['pin_y']
            if i + 1 < len(lanes):
                y_lo = (lanes[i + 1]['pin_y'] + yc) / 2
            else:
                y_lo = -1e9
            if i > 0:
                y_hi = (lanes[i - 1]['pin_y'] + yc) / 2
            else:
                y_hi = 1e9
            member_ids = []
            for sh in nodes:
                if y_lo <= sh['pin_y'] <= y_hi:
                    member_ids.append(f"n_{sh['id']}")
            groups.append({
                'id': f"g_lane_{lsh['id']}",
                'name': lsh['text'],
                'nodes': member_ids,
                'style': {'fillColor': 'rgba(37, 99, 235, 0.04)', 'strokeColor': '#cbd5e1', 'strokeWidth': 1},
            })

        # ── 组装 .lsd ──
        all_nodes = lane_nodes + lsd_nodes + note_nodes
        base = re.sub(r'[^a-zA-Z0-9]', '', fname)
        doc_id = (base[:24] + hashlib.sha1(fname.encode('utf-8')).hexdigest()[:8])
        if not doc_id:
            doc_id = 'visio_doc'
        doc_id = doc_id[:32]
        page = {
            'id': 'page1',
            'name': fname,
            'nodes': all_nodes,
            'edges': lsd_edges,
            'groups': groups,
            'viewport': {'x': 0, 'y': 0, 'zoom': 0.75},
        }
        doc = {
            'schemaVersion': '1.0',
            'meta': {
                'id': doc_id,
                'name': fname,
                'createdAt': '2026-08-26T00:00:00.000Z',
                'updatedAt': '2026-08-26T00:00:00.000Z',
                'author': 'Visio 导入',
                'tags': ['示例', 'Visio 导入'],
                'icon': '📊',
            },
            'pages': [page],
            'settings': {'theme': 'light', 'snapToGrid': True},
        }
        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, fname + '.lsd')
        with open(out_path, 'w', encoding='utf-8') as f:
            json.dump(doc, f, ensure_ascii=False, indent=2)
        print(f"OK  {fname}: nodes={len(all_nodes)} (lanes={len(lane_nodes)}, notes={len(note_nodes)}) "
              f"edges={len(lsd_edges)} groups={len(groups)} -> {out_path}")


if __name__ == '__main__':
    out_dir = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'examples', 'visio-import'))
    for p in sys.argv[1:]:
        convert(p, out_dir)

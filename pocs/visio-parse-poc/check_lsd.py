"""批量检查 examples/visio-import 下所有 .lsd 的结构。"""
import json, glob, os, sys

root = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'examples', 'visio-import'))
for f in sorted(glob.glob(os.path.join(root, '*.lsd'))):
    d = json.load(open(f, encoding='utf-8'))
    p = d['pages'][0]
    types = {}
    for n in p['nodes']:
        types[n['type']] = types.get(n['type'], 0) + 1
    labels = [e.get('label', '') for e in p['edges'] if e.get('label')]
    # 检查连线端点是否存在
    node_ids = {n['id'] for n in p['nodes']}
    dangling = [e['id'] for e in p['edges'] if e['from'] not in node_ids or e['to'] not in node_ids]
    print(os.path.basename(f))
    print(f"  nodes={len(p['nodes'])} types={types}")
    print(f"  edges={len(p['edges'])} labels={labels} dangling={dangling}")

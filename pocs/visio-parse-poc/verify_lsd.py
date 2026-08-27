# -*- coding: utf-8 -*-
"""验证 examples/visio-import 下所有 .lsd：
1) 符合 lsd-schema-v1.0.json
2) 边 from/to、group nodes 引用存在的节点
3) 输出节点/边/泳道概览
"""
import json, glob, os, sys
from collections import Counter

sys.stdout.reconfigure(encoding='utf-8')

root = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
schema_path = os.path.join(root, 'schema', 'lsd-schema-v1.0.json')
lsd_dir = os.path.join(root, 'examples', 'visio-import')

with open(schema_path, encoding='utf-8') as f:
    schema = json.load(f)

import jsonschema
validator = jsonschema.Draft7Validator(schema)

fails = 0
for f in sorted(glob.glob(os.path.join(lsd_dir, '*.lsd'))):
    name = os.path.basename(f)
    doc = json.load(open(f, encoding='utf-8'))

    # 1) schema
    errs = list(validator.iter_errors(doc))
    if errs:
        fails += 1
        print(f"SCHEMA FAIL {name}: {len(errs)} errors")
        for e in errs[:5]:
            print("   ", e.message)
        continue

    # 2) 引用完整性
    problems = []
    for pg in doc['pages']:
        ids = {n['id'] for n in pg['nodes']}
        for e in pg.get('edges', []):
            if e['from'] not in ids:
                problems.append(f"edge {e['id']} from {e['from']} 缺失")
            if e['to'] not in ids:
                problems.append(f"edge {e['id']} to {e['to']} 缺失")
        for g in pg.get('groups', []):
            for nid in g.get('nodes', []):
                if nid not in ids:
                    problems.append(f"group {g['id']} node {nid} 缺失")

    # 3) 概览
    pg = doc['pages'][0]
    types = Counter(n['type'] for n in pg['nodes'])
    labels = [e.get('label', '') for e in pg['edges'] if e.get('label')]
    lanes = [g['name'] for g in pg.get('groups', [])]
    if problems:
        fails += 1
        print(f"REF FAIL {name}:")
        for p in problems:
            print("   ", p)
    else:
        status = "OK"
    print(f"{status} {name}")
    print(f"    nodes={len(pg['nodes'])} {dict(types)}")
    print(f"    edges={len(pg['edges'])} labels={labels} groups={len(pg.get('groups', []))} lanes={lanes}")

print("----")
print("FAILED" if fails else "ALL VALID")
sys.exit(1 if fails else 0)

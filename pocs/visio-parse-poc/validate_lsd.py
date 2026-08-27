# -*- coding: utf-8 -*-
"""用 lsd-schema-v1.0.json 校验 examples/visio-import 下所有 .lsd。"""
import json, glob, os, sys

root = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
schema_path = os.path.join(root, 'schema', 'lsd-schema-v1.0.json')
lsd_dir = os.path.join(root, 'examples', 'visio-import')

with open(schema_path, encoding='utf-8') as f:
    schema = json.load(f)

import jsonschema
validator = jsonschema.Draft7Validator(schema)

fails = 0
for f in sorted(glob.glob(os.path.join(lsd_dir, '*.lsd'))):
    doc = json.load(open(f, encoding='utf-8'))
    errs = list(validator.iter_errors(doc))
    if errs:
        fails += 1
        print("FAIL", os.path.basename(f), ":", len(errs), "errors")
        for e in errs[:5]:
            print("   ", e.message)
    else:
        print("OK  ", os.path.basename(f))

print("----")
print("FAILED" if fails else "ALL VALID")

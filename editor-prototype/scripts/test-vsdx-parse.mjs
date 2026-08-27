// 验证 importer 的 .vsdx 解析逻辑（用 happy-dom 提供 DOMParser）
import { unzipSync, strFromU8 } from 'fflate';
import { Window } from 'happy-dom';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vsdxPath = path.join(__dirname, '..', '..', 'examples', 'test-flowchart.vsdx');
const buf = new Uint8Array(fs.readFileSync(vsdxPath));
const files = unzipSync(buf);

const pageKey = Object.keys(files)
  .filter((k) => /^visio\/pages\/page\d+\.xml$/i.test(k))
  .sort((a, b) => pageNum(a) - pageNum(b))[0];
const xmlText = strFromU8(files[pageKey]);

const window = new Window();
const parser = new window.DOMParser();
const doc = parser.parseFromString(xmlText, 'application/xml');
const ns = 'http://schemas.microsoft.com/office/visio/2012/main';

const shapes = Array.from(doc.getElementsByTagNameNS(ns, 'Shape'));
const connects = Array.from(doc.getElementsByTagNameNS(ns, 'Connect'));
console.log('SHAPES=' + shapes.length + ' CONNECTS=' + connects.length);

const nodeMap = new Map();
const connectorMap = new Map();

for (const shape of shapes) {
  const id = shape.getAttribute('ID');
  const cells = new Map();
  for (const cell of Array.from(shape.getElementsByTagNameNS(ns, 'Cell'))) {
    const n = cell.getAttribute('N');
    if (n) cells.set(n, cell.getAttribute('V') || '');
  }
  const is1D = cells.has('BeginX') && cells.has('EndX');
  if (is1D) { connectorMap.set(id, {}); continue; }
  const label = (shape.getElementsByTagNameNS(ns, 'Text')[0]?.textContent || '').trim().replace(/\s+/g, ' ');
  nodeMap.set(id, { id, label, nameU: shape.getAttribute('NameU') });
}

console.log('NODES=' + Array.from(nodeMap.values()).map((n) => `${n.id}:${n.label}`).join(' | '));
console.log('CONNECTORS=' + Array.from(connectorMap.keys()).join(','));

for (const c of connects) {
  const fromSheet = c.getAttribute('FromSheet');
  const toSheet = c.getAttribute('ToSheet');
  const fromCell = c.getAttribute('FromCell') || '';
  const rec = connectorMap.get(fromSheet);
  if (!rec) continue;
  if (fromCell.includes('Begin')) rec.begin = toSheet;
  if (fromCell.includes('End')) rec.end = toSheet;
}

const edges = [];
for (const [connId, rec] of connectorMap) {
  if (rec.begin && rec.end) edges.push({ connId, source: rec.begin, target: rec.end });
}
console.log('EDGES=' + JSON.stringify(edges));

// 断言
const assert = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } console.log('PASS: ' + msg); };
assert(nodeMap.size === 3, '3 个 2D 节点');
assert(connectorMap.size === 2, '2 条连接线');
assert(edges.length === 2, '2 条边');
assert(edges[0].source === '1' && edges[0].target === '2', '边1: 1→2');
assert(edges[1].source === '2' && edges[1].target === '3', '边2: 2→3');
assert(nodeMap.get('1').label === '开始', '节点1 标签');
assert(nodeMap.get('2').nameU === 'Decision', '节点2 类型决策');
console.log('ALL VSDX PARSE TESTS PASSED');

function pageNum(p) { const m = p.match(/page(\d+)\.xml/i); return m ? parseInt(m[1], 10) : 0; }

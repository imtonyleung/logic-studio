/**
 * HTML 导出工具（M7-7.1.6）
 *
 * 将 LsdDocument 导出为独立可交互的 HTML 文件：
 * - 内联所有 CSS/JS，无需外部依赖
 * - 支持平移缩放、节点高亮、深链导航
 * - 可在浏览器直接打开查看
 */
import type { LsdDocument, Page, Node, Edge } from '../../../schema/lsd-schema-v1.0';

/** HTML 实体转义 */
function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface HtmlExportOptions {
  title?: string;
  width?: number;
  height?: number;
  includeControls?: boolean;
}

/** 生成完整的 HTML 文档字符串 */
export function lsdToHtml(doc: LsdDocument, options: HtmlExportOptions = {}): string {
  const {
    title = doc.meta.name || 'Logic Studio Diagram',
    width = 1200,
    height = 800,
    includeControls = true,
  } = options;

  const page = doc.pages?.[0] || { id: 'page-1', name: '页面 1', nodes: [], edges: [], type: 'flowchart' } as Page;
  const graphData = JSON.stringify({ nodes: page.nodes, edges: page.edges }).replace(/<\/script>/g, '<\\/script>');

  const controlsHtml = includeControls ? `
    <div class="controls">
      <button onclick="zoomIn()" title="放大">🔍+</button>
      <button onclick="zoomOut()" title="缩小">🔍-</button>
      <button onclick="resetView()" title="重置视图">⟲</button>
      <button onclick="toggleDarkMode()" title="切换主题">🌓</button>
    </div>` : '';

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; overflow: hidden; }
    .viewer { width: ${width}px; height: ${height}px; position: relative; background: #f8fafc; }
    .canvas { width: 100%; height: 100%; transform-origin: 0 0; }
    .node { position: absolute; min-width: 80px; padding: 8px 12px; border-radius: 6px; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 13px; }
    .node:hover { transform: scale(1.05); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
    .node-rect { background: #fff; border: 2px solid #3b82f6; color: #1e293b; }
    .node-round { background: #eff6ff; border: 2px solid #3b82f6; border-radius: 20px; }
    .node-diamond { background: #fef3c7; border: 2px solid #f59e0b; clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%); min-width: 60px; min-height: 60px; }
    .node-terminator { background: #fce7f3; border: 2px solid #ec4899; border-radius: 50%; width: 60px; height: 40px; }
    .edge { position: absolute; pointer-events: none; }
    .controls { position: absolute; top: 16px; right: 16px; display: flex; gap: 8px; z-index: 100; }
    .controls button { width: 36px; height: 36px; border: 1px solid #e2e8f0; background: white; border-radius: 6px; cursor: pointer; font-size: 16px; transition: all 0.2s; }
    .controls button:hover { background: #f1f5f9; }
    .info { position: absolute; bottom: 16px; left: 16px; color: #64748b; font-size: 12px; }
  </style>
</head>
<body>
  <div class="viewer" id="viewer">
    ${controlsHtml}
    <div class="canvas" id="canvas">
      <!-- Nodes and edges will be rendered by JavaScript -->
    </div>
    <div class="info">${escapeHtml(title)} · Logic Studio</div>
  </div>
  <script>
    const graphData = ${graphData};
    let scale = 1;
    let translateX = 0;
    let translateY = 0;
    let isDragging = false;
    let startX, startY;

    function render() {
      const canvas = document.getElementById('canvas');
      canvas.innerHTML = '';
      
      // Render edges
      graphData.edges.forEach(edge => {
        const fromNode = graphData.nodes.find(n => n.id === edge.source);
        const toNode = graphData.nodes.find(n => n.id === edge.target);
        if (fromNode && toNode) {
          const line = document.createElement('div');
          line.className = 'edge';
          const dx = toNode.position.x - fromNode.position.x;
          const dy = toNode.position.y - fromNode.position.y;
          const length = Math.sqrt(dx*dx + dy*dy);
          const angle = Math.atan2(dy, dx) * 180 / Math.PI;
          line.style.cssText = \`
            position: absolute;
            left: \${fromNode.position.x + 40}px;
            top: \${fromNode.position.y + 30}px;
            width: \${length}px;
            height: 2px;
            background: #94a3b8;
            transform-origin: 0 50%;
            transform: rotate(\${angle}deg);
          \`;
          canvas.appendChild(line);
        }
      });

      // Render nodes
      graphData.nodes.forEach(node => {
        const div = document.createElement('div');
        const shapeClass = getNodeClass(node.type);
        div.className = 'node ' + shapeClass;
        div.style.left = node.position.x + 'px';
        div.style.top = node.position.y + 'px';
        div.style.width = (node.width || 100) + 'px';
        div.style.height = (node.height || 40) + 'px';
        div.textContent = node.data?.label || node.label || '';
        canvas.appendChild(div);
      });
    }

    function getNodeClass(type) {
      const map = {
        'process': 'node-rect',
        'terminator': 'node-round',
        'decision': 'node-diamond',
        'input': 'node-rect',
        'output': 'node-rect',
      };
      return map[type] || 'node-rect';
    }

    function zoomIn() { scale *= 1.2; updateTransform(); }
    function zoomOut() { scale /= 1.2; updateTransform(); }
    function resetView() { scale = 1; translateX = 0; translateY = 0; updateTransform(); }
    function toggleDarkMode() {
      document.body.style.background = document.body.style.background === 'rgb(15, 23, 42)' ? '#f8fafc' : '#0f172a';
    }

    function updateTransform() {
      document.getElementById('canvas').style.transform = 
        \`translate(\${translateX}px, \${translateY}px) scale(\${scale})\`;
    }

    // Pan
    const viewer = document.getElementById('viewer');
    viewer.addEventListener('mousedown', e => {
      if (e.target === viewer || e.target.classList.contains('canvas')) {
        isDragging = true;
        startX = e.clientX - translateX;
        startY = e.clientY - translateY;
      }
    });
    window.addEventListener('mousemove', e => {
      if (!isDragging) return;
      translateX = e.clientX - startX;
      translateY = e.clientY - startY;
      updateTransform();
    });
    window.addEventListener('mouseup', () => isDragging = false);

    // Zoom with wheel
    viewer.addEventListener('wheel', e => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      scale *= delta;
      updateTransform();
    }, { passive: false });

    // Handle deep link
    function handleHash() {
      const hash = window.location.hash;
      if (hash.startsWith('#focus=')) {
        const nodeId = hash.slice(7);
        const node = document.querySelector(\`.node[data-id='\${nodeId}']\`);
        if (node) node.style.boxShadow = '0 0 0 3px #3b82f6';
      }
    }

    function escapeHtml(text) {
      return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    render();
    handleHash();
    window.addEventListener('hashchange', handleHash);
  </script>
</body>
</html>`;
}

/** 将 HTML 导出为 Blob 并触发下载 */
export function downloadHtml(doc: LsdDocument, options: HtmlExportOptions = {}): void {
  const filename = (options.title || doc.meta.name || 'diagram').replace(/\s+/g, '_') + '.html';
  const html = lsdToHtml(doc, options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** 将 HTML 导出为可嵌入的 iframe 源数据 URL */
export function toIframeSrc(doc: LsdDocument, options: HtmlExportOptions = {}): string {
  const html = lsdToHtml(doc, { ...options, includeControls: false });
  return 'text/html;charset=utf-8,' + encodeURIComponent(html);
}

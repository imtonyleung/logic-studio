import { describe, it, expect } from 'vitest';
import {
  parseDrawioCode,
  parseMermaidCode,
  parsePlantUmlCode,
  autoLayoutGraph,
  importFile,
} from './importer';
import { deflateSync, strToU8 } from 'fflate';

describe('importer · 导入解析器', () => {
  describe('Draw.io XML 解析', () => {
    it('正确解析标准 mxGraphModel 的节点与连线', () => {
      const xml = `
        <mxfile>
          <diagram name="Page-1" id="d1">
            <mxGraphModel dx="1000" dy="1000" grid="1" gridSize="10">
              <root>
                <mxCell id="0" />
                <mxCell id="1" parent="0" />
                <mxCell id="v1" value="开始节点" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
                  <mxGeometry x="100" y="50" width="120" height="60" as="geometry" />
                </mxCell>
                <mxCell id="v2" value="&lt;b&gt;审核判断&lt;/b&gt;" style="rhombus;whiteSpace=wrap;html=1;fillColor=#ffe6cc;strokeColor=#d79b00;" vertex="1" parent="1">
                  <mxGeometry x="100" y="180" width="100" height="100" as="geometry" />
                </mxCell>
                <mxCell id="e1" value="提交" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;" edge="1" parent="1" source="v1" target="v2">
                  <mxGeometry relative="1" as="geometry" />
                </mxCell>
              </root>
            </mxGraphModel>
          </diagram>
        </mxfile>
      `;

      const result = parseDrawioCode(xml);
      expect(result.nodes).toHaveLength(2);
      expect(result.edges).toHaveLength(1);

      const [n1, n2] = result.nodes;
      expect(n1.id).toBe('v1');
      expect(n1.data.label).toBe('开始节点');
      expect(n1.type).toBe('roundRect');
      expect(n1.position.x).toBe(100);
      expect(n1.position.y).toBe(50);
      expect(n1.data.style.fillColor).toBe('#d5e8d4');

      expect(n2.id).toBe('v2');
      expect(n2.data.label).toBe('审核判断'); // HTML 标签被清洗
      expect(n2.type).toBe('diamond');
      expect(n2.data.style.fillColor).toBe('#ffe6cc');

      const edge = result.edges[0];
      expect(edge.source).toBe('v1');
      expect(edge.target).toBe('v2');
      expect(edge.label).toBe('提交');
    });

    it('正确映射不同 Draw.io 形状', () => {
      const xml = `
        <mxGraphModel>
          <root>
            <mxCell id="0" />
            <mxCell id="1" parent="0" />
            <mxCell id="c1" value="圆" style="ellipse;" vertex="1" parent="1" />
            <mxCell id="c2" value="数据库" style="cylinder;" vertex="1" parent="1" />
            <mxCell id="c3" value="云" style="cloud;" vertex="1" parent="1" />
            <mxCell id="c4" value="角色" style="actor;" vertex="1" parent="1" />
          </root>
        </mxGraphModel>
      `;

      const result = parseDrawioCode(xml);
      const types = result.nodes.map((n) => n.type);
      expect(types).toContain('terminator');
      expect(types).toContain('database');
      expect(types).toContain('cloud');
      expect(types).toContain('actor');
    });

    it('正确解压并解析压缩型 Draw.io diagram', () => {
      const rawDiagram = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="test_node" value="压缩节点" vertex="1" parent="1"><mxGeometry x="50" y="60" width="100" height="50" as="geometry"/></mxCell></root></mxGraphModel>`;
      
      // Draw.io 压缩规范：encodeURIComponent -> deflate -> base64
      const uriEncoded = encodeURIComponent(rawDiagram);
      const deflated = deflateSync(strToU8(uriEncoded));
      let binaryStr = '';
      for (let i = 0; i < deflated.length; i++) {
        binaryStr += String.fromCharCode(deflated[i]);
      }
      const b64 = btoa(binaryStr);

      const xml = `<mxfile><diagram name="Page-1">${b64}</diagram></mxfile>`;
      const result = parseDrawioCode(xml);

      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].id).toBe('test_node');
      expect(result.nodes[0].data.label).toBe('压缩节点');
      expect(result.nodes[0].position.x).toBe(50);
      expect(result.nodes[0].position.y).toBe(60);
    });
  });

  describe('Mermaid 解析与 Dagre 自动排版', () => {
    it('解析节点与边，并执行层次化自动布局', () => {
      const mermaid = `
        flowchart TD
          A[开始] --> B{判断}
          B -->|是| C[处理]
          B -->|否| D((结束))
      `;

      const result = parseMermaidCode(mermaid);
      expect(result.nodes).toHaveLength(4);
      expect(result.edges).toHaveLength(3);

      const nodeA = result.nodes.find((n) => n.data.label === '开始');
      const nodeB = result.nodes.find((n) => n.data.label === '判断');
      const nodeC = result.nodes.find((n) => n.data.label === '处理');
      const nodeD = result.nodes.find((n) => n.data.label === '结束');

      expect(nodeA).toBeDefined();
      expect(nodeB).toBeDefined();
      expect(nodeB!.type).toBe('decision');
      expect(nodeD!.type).toBe('circle');

      // 验证 Dagre 拓扑布局生效：Top-to-Bottom 层次 Y 坐标递增
      expect(nodeA!.position.y).toBeLessThan(nodeB!.position.y);
      expect(nodeB!.position.y).toBeLessThan(nodeC!.position.y);
      expect(nodeB!.position.y).toBeLessThan(nodeD!.position.y);
    });
  });

  describe('PlantUML 解析与自动排版', () => {
    it('解析 PlantUML 并生成层次坐标', () => {
      const puml = `
        @startuml
        step1 : 准备材料
        step2 : 提交审核
        step1 --> step2 : 点击提交
        @enduml
      `;

      const result = parsePlantUmlCode(puml);
      expect(result.nodes).toHaveLength(2);
      expect(result.edges).toHaveLength(1);

      const [n1, n2] = result.nodes;
      expect(n1.data.label).toBe('准备材料');
      expect(n2.data.label).toBe('提交审核');
      expect(result.edges[0].label).toBe('点击提交');

      // Dagre 布局生效
      expect(n1.position.y).toBeLessThan(n2.position.y);
    });
  });

  describe('autoLayoutGraph 纯函数', () => {
    it('支持对任意无坐标图表进行拓扑排列', () => {
      const graph = {
        title: '测试',
        nodes: [
          { id: '1', type: 'rect' as const, position: { x: 0, y: 0 }, data: { label: 'A', style: {} } },
          { id: '2', type: 'rect' as const, position: { x: 0, y: 0 }, data: { label: 'B', style: {} } },
        ],
        edges: [
          { id: 'e1', source: '1', target: '2' },
        ],
      };

      const laidOut = autoLayoutGraph(graph, 'TB');
      expect(laidOut.nodes[0].position.y).toBeLessThan(laidOut.nodes[1].position.y);
    });
  });

  describe('importFile 文件识别与 AI 导入流程', () => {
    it('对 PDF 和文档类文件无缝调用 AI 导入并生成拓扑图元', async () => {
      const { api } = await import('../api');
      // Mock api.ai.importFile 返回合法的 LSD 数据
      const originalImportFile = api.ai.importFile;
      api.ai.importFile = async () => ({
        success: true,
        data: {
          schemaVersion: '1.0',
          meta: { id: 'doc_1', name: '承保业务流程' },
          pages: [
            {
              id: 'p1',
              name: '页面1',
              nodes: [
                { id: 'n1', label: '客户投保', type: 'terminator' },
                { id: 'n2', label: '风控初审', type: 'diamond' },
              ],
              edges: [{ id: 'e1', from: 'n1', to: 'n2', label: '提交审核' }],
            },
          ],
        },
      });

      try {
        const pdfFile = new File(['%PDF-1.4 mock content'], '承保-直保业务流程图.pdf', { type: 'application/pdf' });
        const result = await importFile(pdfFile);

        expect(result.nodes).toHaveLength(2);
        expect(result.edges).toHaveLength(1);
        expect(result.nodes[0].data.label).toBe('客户投保');
        expect(result.nodes[1].data.label).toBe('风控初审');
        expect(result.edges[0].label).toBe('提交审核');
        // Dagre 自动排版生效
        expect(result.nodes[0].position.y).toBeLessThan(result.nodes[1].position.y);
      } finally {
        api.ai.importFile = originalImportFile;
      }
    });

    it('当 AI 未配置或返回错误时抛出友好提示', async () => {
      const { api } = await import('../api');
      const originalImportFile = api.ai.importFile;
      api.ai.importFile = async () => ({
        success: false,
        error: '未配置有效 LLM 模型',
      });

      try {
        const docxFile = new File(['mock docx'], '需求说明.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        await expect(importFile(docxFile)).rejects.toThrow('未配置有效 LLM 模型');
      } finally {
        api.ai.importFile = originalImportFile;
      }
    });

    it('能识别并解析 .drawio 文件', async () => {
      const drawioXml = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="DrawioNode" vertex="1" parent="1"/></root></mxGraphModel>`;
      const drawioFile = new File([drawioXml], 'diagram.drawio', { type: 'text/xml' });
      
      const result = await importFile(drawioFile);
      expect(result.nodes).toHaveLength(1);
      expect(result.nodes[0].data.label).toBe('DrawioNode');
    });
  });
});

/**
 * lsd-code · CodeMirror 语言扩展 —— Mermaid / PlantUML 轻量高亮（M3-4）
 *
 * CodeMirror 官方无 Mermaid / PlantUML 语言包，这里用 StreamLanguage
 * 提供基础高亮：注释、关键字、字符串、连线操作符、节点 id。
 */
import { StreamLanguage, type StreamParser } from '@codemirror/language';

// ── Mermaid ──────────────────────────────────────────────────────────────────

const mermaidParser: StreamParser<unknown> = {
  name: 'mermaid',
  startState: () => ({}),
  token(stream) {
    if (stream.eatSpace()) return null;

    // 行注释 %%
    if (stream.match('%%')) {
      stream.skipToEnd();
      return 'comment';
    }
    // 双引号字符串（label）
    if (stream.match(/^"(?:[^"\\]|\\.)*"/)) {
      return 'string';
    }
    // 方向声明
    if (stream.match(/^flowchart\s+(TD|TB|BT|LR|RL)/i)) {
      return 'keyword';
    }
    if (stream.match(/^subgraph\b/i)) {
      return 'keyword';
    }
    if (stream.match(/^end\b/i)) {
      return 'keyword';
    }
    // 连线操作符
    if (stream.match(/^\.\.->|^-\.->|^==>|^--[->]?|^-->|^---/)) {
      return 'operator';
    }
    // 形状括号
    if (stream.match(/^[{}\[\]()]/)) {
      return 'bracket';
    }
    // 节点 id（字母/数字/下划线）
    if (stream.match(/^[A-Za-z0-9_]+/)) {
      return 'atom';
    }
    // 其他字符（中文 label 等）
    stream.next();
    return null;
  },
};

/** Mermaid 语言支持 */
export const mermaidLanguage = StreamLanguage.define(mermaidParser);

// ── PlantUML ─────────────────────────────────────────────────────────────────

const plantUmlParser: StreamParser<unknown> = {
  name: 'plantuml',
  startState: () => ({}),
  token(stream) {
    if (stream.eatSpace()) return null;

    // 行注释 '
    if (stream.match("'")) {
      stream.skipToEnd();
      return 'comment';
    }
    // 双引号字符串（partition 名称）
    if (stream.match(/^"(?:[^"\\]|\\.)*"/)) {
      return 'string';
    }
    // 包裹与关键字
    if (stream.match(/^@startuml\b|^@enduml\b/i)) {
      return 'keyword';
    }
    if (stream.match(/^(start|stop|end|partition)\b/i)) {
      return 'keyword';
    }
    if (stream.match(/^(if|then|else|endif|repeat|while)\b/i)) {
      return 'keyword';
    }
    // 连线操作符
    if (stream.match(/^\[[a-z#A-Z]+\]->|^-->|^->|^---|^\.\.\.>|^==>/)) {
      return 'operator';
    }
    // as 别名关键字
    if (stream.match(/^as\b/)) {
      return 'keyword';
    }
    // 花括号
    if (stream.match(/^[{}]/)) {
      return 'bracket';
    }
    // 冒号/分号
    if (stream.match(/^[;:]/)) {
      return 'operator';
    }
    // 节点 id（含中文）
    if (stream.match(/^[A-Za-z0-9_\u4e00-\u9fa5]+/)) {
      return 'atom';
    }
    // 其他
    stream.next();
    return null;
  },
};

/** PlantUML 语言支持 */
export const plantUmlLanguage = StreamLanguage.define(plantUmlParser);

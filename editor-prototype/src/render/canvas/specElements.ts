/**
 * specElements — ShapeSpec/EdgeSpec 图元 → zrender Element 构造器
 *
 * 从 CanvasStage 抽出的共享模块：画布实时渲染与离屏导出（scene-export）共用同一套
 * spec → element 物化逻辑，保证导出结果与画布所见一致。
 *
 * 注意：此处保留 `import 'zrender/lib/canvas/canvas'` 副作用注册（canvas painter），
 * 任何 import 本模块并 init zrender 的调用方都自动具备 canvas painter。
 */
import * as zrender from 'zrender';
// zrender 6 ESM 下 painter 需显式注册（all.js 注册副作用在打包时被 tree-shake，
// 否则 zrender.init() 时报 "qe[o] is not a constructor"，painter 注册表为空）
import 'zrender/lib/canvas/canvas';

/** 将 ShapeSpec 转换为 zrender 元素 */
export function createShapeFromSpec(spec: any): zrender.Element | null {
  switch (spec.kind) {
    case 'rect': {
      const rect = new zrender.Rect({
        shape: {
          x: spec.x,
          y: spec.y,
          width: spec.width,
          height: spec.height,
          r: spec.r ?? 0,
        },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? 'none',
          lineWidth: spec.lineWidth ?? 1,
          opacity: spec.opacity ?? 1,
          // B6：虚线矩形（zone 容器、用户虚线样式）
          ...(spec.dashArray ? { lineDash: spec.dashArray.split(',').map(Number) } : {}),
        },
      });
      return rect;
    }
    case 'ellipse': {
      return new zrender.Ellipse({
        shape: { cx: spec.cx, cy: spec.cy, rx: spec.rx, ry: spec.ry },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? 'none',
          lineWidth: spec.lineWidth ?? 1,
          opacity: spec.opacity ?? 1,
        },
      });
    }
    case 'polygon': {
      return new zrender.Polygon({
        shape: { points: spec.points },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? '#475569',
          lineWidth: spec.lineWidth ?? 1.5,
          opacity: spec.opacity ?? 1,
        },
      });
    }
    case 'polyline': {
      // 借鉴 archify roundedPath：如果携带平滑圆角贝塞尔路径，直接使用矢量 Path 渲染圆角走线
      if (spec.d) {
        const pathEl = zrender.path.createFromString(spec.d);
        pathEl.setStyle({
          stroke: spec.stroke ?? '#64748b',
          lineWidth: spec.lineWidth ?? 2,
          opacity: spec.opacity ?? 1,
          fill: 'none',
          ...(spec.dashArray ? { lineDash: spec.dashArray.split(',').map(Number) } : {}),
        });
        return pathEl;
      }
      return new zrender.Polyline({
        shape: { points: spec.points },
        style: {
          stroke: spec.stroke ?? '#64748b',
          lineWidth: spec.lineWidth ?? 2,
          opacity: spec.opacity ?? 1,
          ...(spec.dashArray ? { lineDash: spec.dashArray.split(',').map(Number) } : {}),
        },
      });
    }
    case 'path': {
      // 自定义形状 / C7 图标素材：从 path d 物化为 zrender path 元素（0,0 基准，平移至 x,y）
      const el = zrender.path.createFromString(spec.d ?? '');
      el.setStyle({
        fill: spec.fill ?? 'none',
        stroke: spec.stroke ?? 'none',
        lineWidth: spec.lineWidth ?? 1.5,
        opacity: spec.opacity ?? 1,
      });
      el.x = spec.x ?? 0;
      el.y = spec.y ?? 0;
      return el;
    }
    case 'subprocess': {
      // 子流程：矩形 + 内部两条竖线（预定义处理符号）
      const group = new zrender.Group();
      const { x, y, width, height, innerLines = 2 } = spec;
      const lineSpacing = width / (innerLines + 1);

      // 外框矩形
      const frame = new zrender.Rect({
        shape: { x, y, width, height, r: 0 },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? '#475569',
          lineWidth: spec.lineWidth ?? 1.5,
          opacity: spec.opacity ?? 1,
        },
      });
      group.add(frame);

      // 内部竖线
      for (let i = 1; i <= innerLines; i++) {
        const lineX = x + i * lineSpacing;
        const line = new zrender.Line({
          shape: { x1: lineX, y1: y + 4, x2: lineX, y2: y + height - 4 },
          style: {
            stroke: spec.stroke ?? '#475569',
            lineWidth: spec.lineWidth ?? 1,
            opacity: spec.opacity ?? 0.7,
          },
        });
        group.add(line);
      }
      return group;
    }
    case 'text': {
      return new zrender.Text({
        style: {
          text: spec.text,
          x: spec.x,
          y: spec.y,
          fill: spec.fill ?? '#0f172a',
          fontSize: spec.fontSize ?? 13,
          fontWeight: spec.fontWeight,
          fontFamily: spec.fontFamily,
          align: spec.align ?? 'left',
          // B6：支持 top/middle/bottom 垂直对齐（zone 顶部标签、上下标签位）
          verticalAlign:
            spec.baseline === 'top' ? 'top'
            : spec.baseline === 'bottom' ? 'bottom'
            : 'middle',
        },
      });
    }
    default:
      return null;
  }
}

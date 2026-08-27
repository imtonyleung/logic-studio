import React, { useState } from 'react';

interface Props {
  docTitle?: string;
}

/**
 * PDFExportButton — 通过 window.print() + CSS @media print 实现 PDF 导出
 *
 * 参考观澜阁方案：零依赖、零后端成本
 * 1. 临时设置 document.title 作为 PDF 文件名
 * 2. 调用 window.print() 触发浏览器打印对话框
 * 3. 用户选择"另存为 PDF"完成导出
 */
export function PDFExportButton({ docTitle }: Props) {
  const [exporting, setExporting] = useState(false);

  const handleClick = () => {
    if (exporting) return;
    setExporting(true);

    const originalTitle = document.title;
    const printTitle = docTitle
      ? `${docTitle} — Logic Studio`
      : 'Logic Studio 文档';

    document.title = printTitle;

    // 给 CSS 留出时间生效，再触发打印
    setTimeout(() => {
      window.print();
      document.title = originalTitle;
      setExporting(false);
    }, 150);
  };

  return (
    <button
      style={{
        padding: '6px 14px',
        borderRadius: 'var(--lsd-radius-sm)',
        border: '1px solid var(--lsd-border)',
        background: exporting ? 'var(--lsd-panel-solid)' : 'transparent',
        color: exporting ? 'var(--lsd-text-muted)' : 'var(--lsd-text-muted)',
        cursor: exporting ? 'not-allowed' : 'pointer',
        fontSize: 13,
        transition: 'all 0.15s ease',
      }}
      onClick={handleClick}
      disabled={exporting}
      title="导出为 PDF（调用浏览器打印对话框，可选择另存为 PDF）"
    >
      {exporting ? '处理中...' : '📄 导出 PDF'}
    </button>
  );
}

export default PDFExportButton;

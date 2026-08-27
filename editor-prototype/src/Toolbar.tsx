interface Props {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onExport: () => void;
}

export function Toolbar({ canUndo, canRedo, onUndo, onRedo, onExport }: Props) {
  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0, height: 48,
      background: 'var(--lsd-panel-solid)', borderBottom: '1px solid var(--lsd-border)',
      display: 'flex', alignItems: 'center', padding: '0 16px', gap: 8,
      zIndex: 10, fontFamily: 'var(--lsd-font-sans)',
    }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--lsd-text)', marginRight: 12 }}>
        Logic Studio <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--lsd-text-muted)' }}>Prototype</span>
      </div>
      <div style={{ width: 1, height: 20, background: 'var(--lsd-border)', margin: '0 4px' }} />

      <button onClick={onUndo} disabled={!canUndo} title="撤销 (Ctrl+Z)" style={btnStyle(canUndo)}>↩ 撤销</button>
      <button onClick={onRedo} disabled={!canRedo} title="重做 (Ctrl+Y)" style={btnStyle(canRedo)}>↪ 重做</button>

      <div style={{ width: 1, height: 20, background: 'var(--lsd-border)', margin: '0 4px' }} />

      <button onClick={onExport} title="导出 .lsd 文件" style={btnStyle(true)}>
        ↓ 导出
      </button>
    </div>
  );
}

function btnStyle(enabled: boolean): React.CSSProperties {
  return {
    padding: '5px 12px', fontSize: 12, border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)', background: enabled ? 'var(--lsd-panel-solid)' : 'var(--lsd-bg)',
    color: enabled ? 'var(--lsd-text)' : 'var(--lsd-text-muted)', cursor: enabled ? 'pointer' : 'not-allowed',
    fontFamily: 'var(--lsd-font-sans)',
  };
}

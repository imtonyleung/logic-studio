/**
 * Logic Studio - Viewer 样式
 */

export const searchPanelCSS = `
.ls-search-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 15vh;
  z-index: 1000;
  animation: ls-fade-in 0.15s ease;
}

.ls-search-panel {
  width: min(560px, 90vw);
  background: var(--lsd-panel-solid);
  border: 1px solid var(--lsd-border);
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}

.ls-search-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--lsd-border);
}

.ls-search-icon {
  font-size: 18px;
  opacity: 0.6;
}

.ls-search-input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: var(--lsd-text);
  font-size: 15px;
}

.ls-search-input::placeholder {
  color: var(--lsd-text-muted);
}

.ls-search-kbd {
  padding: 2px 6px;
  background: var(--lsd-border);
  border-radius: 4px;
  font-size: 11px;
  color: var(--lsd-text-muted);
}

.ls-search-results {
  max-height: 320px;
  overflow-y: auto;
  padding: 8px;
}

.ls-search-empty {
  padding: 20px;
  text-align: center;
  color: var(--lsd-text-muted);
  font-size: 14px;
}

.ls-search-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.1s;
}

.ls-search-item:hover,
.ls-search-item.selected {
  background: var(--lsd-border);
}

.ls-search-label {
  color: var(--lsd-text);
  font-size: 14px;
}

.ls-search-type {
  color: var(--lsd-text-muted);
  font-size: 12px;
  text-transform: uppercase;
}

.ls-search-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 16px;
  border-top: 1px solid var(--lsd-border);
  font-size: 12px;
  color: var(--lsd-text-muted);
}

.ls-search-footer kbd {
  padding: 2px 4px;
  background: var(--lsd-border);
  border-radius: 3px;
  font-family: var(--lsd-font-mono);
}

.ls-search-count {
  opacity: 0.7;
}

@keyframes ls-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes ls-slide-down {
  from { transform: translateY(-10px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}

.ls-search-panel {
  animation: ls-slide-down 0.15s ease;
}
`;

export const semanticPassportCSS = `
.ls-passport {
  background: var(--lsd-panel-solid);
  border: 1px solid var(--lsd-border);
  border-radius: 8px;
  overflow: hidden;
}

.ls-passport-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--lsd-border);
}

.ls-passport-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--lsd-text);
}

.ls-passport-close {
  background: none;
  border: none;
  color: var(--lsd-text-muted);
  cursor: pointer;
  font-size: 18px;
  padding: 0;
  line-height: 1;
}

.ls-passport-close:hover {
  color: var(--lsd-text);
}

.ls-passport-tabs {
  display: flex;
  border-bottom: 1px solid var(--lsd-border);
}

.ls-passport-tab {
  flex: 1;
  padding: 10px;
  background: none;
  border: none;
  color: var(--lsd-text-muted);
  font-size: 13px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  transition: all 0.15s;
}

.ls-passport-tab:hover {
  color: var(--lsd-text-muted);
}

.ls-passport-tab.active {
  color: var(--lsd-accent);
  border-bottom-color: var(--lsd-accent);
}

.ls-passport-content {
  padding: 16px;
  max-height: 400px;
  overflow-y: auto;
}

.ls-passport-field {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid var(--lsd-border);
}

.ls-passport-field:last-child {
  border-bottom: none;
}

.ls-passport-label {
  color: var(--lsd-text-muted);
  font-size: 13px;
}

.ls-passport-value {
  color: var(--lsd-text);
  font-size: 13px;
  font-weight: 500;
}

.ls-passport-value code {
  background: var(--lsd-border);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: var(--lsd-font-mono);
  font-size: 12px;
}

.ls-passport-badge {
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 12px;
}

.ls-passport-badge.collapsed {
  background: var(--lsd-sem-cloud-fill);
  color: var(--lsd-sem-cloud);
}

.ls-passport-badge.expanded {
  background: var(--lsd-sem-backend-fill);
  color: var(--lsd-sem-backend);
}

.ls-passport-controls {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.ls-reach-btn {
  padding: 6px 12px;
  background: var(--lsd-border);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 6px;
  color: var(--lsd-text-muted);
  font-size: 13px;
  cursor: pointer;
}

.ls-reach-btn:hover {
  background: var(--lsd-border-strong);
}

.ls-reach-btn.active {
  background: var(--lsd-accent);
  border-color: var(--lsd-accent);
  color: white;
}

.ls-reach-count {
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--lsd-text-muted);
}

.ls-reach-count strong {
  color: var(--lsd-text);
}

.ls-reach-list {
  max-height: 200px;
  overflow-y: auto;
}

.ls-reach-item {
  padding: 8px 10px;
  background: var(--lsd-border);
  border-radius: 4px;
  margin-bottom: 4px;
  cursor: pointer;
  font-size: 13px;
  color: var(--lsd-text-muted);
}

.ls-reach-item:hover {
  background: var(--lsd-border-strong);
  color: var(--lsd-text);
}

.ls-reach-item.current {
  background: var(--lsd-accent);
  color: white;
}

.ls-reach-more {
  padding: 8px;
  text-align: center;
  color: var(--lsd-text-muted);
  font-size: 12px;
}

.ls-path-inputs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
}

.ls-path-select {
  flex: 1;
  padding: 8px;
  background: var(--lsd-border);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 6px;
  color: var(--lsd-text);
  font-size: 13px;
}

.ls-path-arrow {
  color: var(--lsd-text-muted);
}

.ls-path-result {
  margin-bottom: 16px;
}

.ls-path-label {
  font-size: 12px;
  color: var(--lsd-text-muted);
  margin-bottom: 8px;
}

.ls-path-nodes {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.ls-path-node {
  padding: 4px 8px;
  background: var(--lsd-border);
  border-radius: 4px;
  font-size: 12px;
  color: var(--lsd-text);
}

.ls-path-edge {
  color: var(--lsd-accent);
  font-size: 12px;
}

.ls-all-paths {
  margin-top: 16px;
}

.ls-path-list {
  max-height: 150px;
  overflow-y: auto;
}

.ls-path-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 0;
  border-bottom: 1px solid var(--lsd-border);
  font-size: 12px;
}

.ls-path-node-sm {
  padding: 2px 6px;
  background: var(--lsd-panel-solid);
  border-radius: 3px;
  color: var(--lsd-text-muted);
}

.ls-path-arrow-sm {
  color: var(--lsd-text-muted);
}

.ls-path-len {
  margin-left: auto;
  color: var(--lsd-text-muted);
}
`;

export const viewerCSS = `
.ls-viewer {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--lsd-bg);
  color: var(--lsd-text);
}

.ls-viewer-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 20px;
  background: var(--lsd-panel-solid);
  border-bottom: 1px solid var(--lsd-border);
}

.ls-back-btn {
  padding: 6px 12px;
  background: var(--lsd-border);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 6px;
  color: var(--lsd-text-muted);
  font-size: 13px;
  cursor: pointer;
}

.ls-back-btn:hover {
  background: var(--lsd-border-strong);
  color: var(--lsd-text);
}

.ls-doc-title {
  flex: 1;
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--lsd-text);
}

.ls-viewer-actions {
  display: flex;
  gap: 8px;
}

.ls-action-btn {
  padding: 6px 12px;
  background: var(--lsd-border);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 6px;
  color: var(--lsd-text-muted);
  font-size: 13px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
}

.ls-action-btn:hover {
  background: var(--lsd-border-strong);
  color: var(--lsd-text);
}

.ls-action-btn.active {
  background: var(--lsd-accent);
  border-color: var(--lsd-accent);
  color: white;
}

.ls-viewer-main {
  flex: 1;
  display: flex;
  position: relative;
  overflow: hidden;
}

.ls-canvas-container {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.ls-shortcut-hint {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 12px;
  background: rgba(30, 41, 59, 0.9);
  border: 1px solid var(--lsd-border);
  border-radius: 20px;
  font-size: 12px;
  color: var(--lsd-text-muted);
  pointer-events: none;
}

.ls-shortcut-hint kbd {
  padding: 2px 6px;
  background: var(--lsd-border);
  border-radius: 3px;
  font-family: var(--lsd-font-mono);
  margin: 0 2px;
}

.ls-minimap {
  position: absolute;
  bottom: 20px;
  right: 20px;
  z-index: 100;
}

.ls-passport-panel {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 320px;
  max-height: calc(100% - 32px);
  overflow-y: auto;
  z-index: 200;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
}

.ls-story-panel {
  position: absolute;
  top: 0;
  right: 0;
  width: 360px;
  height: 100%;
  background: var(--lsd-panel-solid);
  border-left: 1px solid var(--lsd-border);
  display: flex;
  flex-direction: column;
  z-index: 150;
  animation: ls-slide-left 0.2s ease;
}

@keyframes ls-slide-left {
  from { transform: translateX(100%); }
  to { transform: translateX(0); }
}

.ls-story-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid var(--lsd-border);
}

.ls-story-header h3 {
  margin: 0;
  font-size: 16px;
  color: var(--lsd-text);
}

.ls-story-header button {
  background: none;
  border: none;
  color: var(--lsd-text-muted);
  cursor: pointer;
  font-size: 18px;
}

.ls-story-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.ls-chapter {
  padding: 12px;
  background: var(--lsd-border);
  border-radius: 8px;
  margin-bottom: 12px;
  cursor: pointer;
  transition: all 0.15s;
}

.ls-chapter:hover {
  background: var(--lsd-border-strong);
}

.ls-chapter.active {
  background: var(--lsd-accent);
  border: 2px solid var(--lsd-accent);
}

.ls-chapter-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--lsd-text);
  margin-bottom: 4px;
}

.ls-chapter-desc {
  font-size: 12px;
  color: var(--lsd-text-muted);
  margin-bottom: 8px;
}

.ls-chapter-nodes {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.ls-chapter-node {
  padding: 2px 6px;
  background: var(--lsd-panel-solid);
  border-radius: 4px;
  font-size: 11px;
  color: var(--lsd-text-muted);
}

.ls-story-controls {
  display: flex;
  gap: 8px;
  padding: 16px;
  border-top: 1px solid var(--lsd-border);
}

.ls-story-controls button {
  flex: 1;
  padding: 8px;
  background: var(--lsd-border);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 6px;
  color: var(--lsd-text-muted);
  font-size: 13px;
  cursor: pointer;
}

.ls-story-controls button:hover {
  background: var(--lsd-border-strong);
  color: var(--lsd-text);
}

/* ============================================
   演示故事 — B4 手动编排 UI
   ============================================ */
.ls-story-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ls-story-header .ls-story-edit-btn {
  background: var(--lsd-border);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 6px;
  font-size: 12px;
  padding: 4px 10px;
  color: var(--lsd-text-muted);
  cursor: pointer;
  white-space: nowrap;
}

.ls-story-header .ls-story-edit-btn:hover {
  background: var(--lsd-border-strong);
  color: var(--lsd-text);
}

.ls-story-header .ls-story-edit-btn.dirty {
  border-color: var(--lsd-accent);
  color: var(--lsd-accent);
}

.ls-story-header .ls-story-edit-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ls-story-tag {
  margin-left: 8px;
  padding: 1px 7px;
  border-radius: 10px;
  background: var(--lsd-accent);
  color: #fff;
  font-size: 10px;
  font-weight: 500;
  vertical-align: middle;
}

.ls-story-tag-auto {
  background: var(--lsd-border-strong);
  color: var(--lsd-text-muted);
}

.ls-story-toolbar {
  padding: 10px 12px;
  border-bottom: 1px solid var(--lsd-border);
  background: var(--lsd-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ls-story-toolbar-row {
  display: flex;
  gap: 8px;
}

.ls-story-tool-btn {
  flex: 1;
  padding: 7px 8px;
  border-radius: 6px;
  background: var(--lsd-panel-solid);
  border: 1px solid var(--lsd-border-strong);
  color: var(--lsd-text-muted);
  font-size: 12px;
  cursor: pointer;
}

.ls-story-tool-btn.primary {
  background: var(--lsd-accent);
  border-color: var(--lsd-accent);
  color: #fff;
}

.ls-story-tool-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ls-story-toolbar-hint {
  font-size: 11px;
  color: var(--lsd-text-muted);
}

.ls-story-toolbar-hint kbd {
  padding: 1px 5px;
  background: var(--lsd-border-strong);
  border-radius: 3px;
  font-family: var(--lsd-font-mono);
  font-size: 10px;
}

.ls-story-save-msg {
  padding: 6px 12px;
  background: var(--lsd-accent);
  color: #fff;
  font-size: 12px;
  border-bottom: 1px solid var(--lsd-border);
}

.ls-story-empty {
  padding: 20px 12px;
  text-align: center;
  color: var(--lsd-text-muted);
  font-size: 13px;
}

.ls-chapter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.ls-chapter-title-input {
  flex: 1;
  background: var(--lsd-panel-solid);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 4px;
  color: var(--lsd-text);
  font-size: 13px;
  font-weight: 600;
  padding: 4px 6px;
  outline: none;
  min-width: 0;
}

.ls-chapter-title-input:focus {
  border-color: var(--lsd-accent);
}

.ls-chapter-desc-input {
  width: 100%;
  box-sizing: border-box;
  background: var(--lsd-panel-solid);
  border: 1px solid var(--lsd-border-strong);
  border-radius: 4px;
  color: var(--lsd-text);
  font-size: 12px;
  padding: 4px 6px;
  margin-bottom: 8px;
  outline: none;
  resize: vertical;
  font-family: var(--lsd-font-sans);
}

.ls-chapter-desc-input:focus {
  border-color: var(--lsd-accent);
}

.ls-chapter-desc-input::placeholder,
.ls-chapter-title-input::placeholder {
  color: var(--lsd-text-muted);
}

.ls-chapter .ls-chapter-del {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 13px;
  opacity: 0.6;
  padding: 2px 4px;
  border-radius: 4px;
}

.ls-chapter .ls-chapter-del:hover {
  opacity: 1;
  background: var(--lsd-border-strong);
}

.ls-chapter-count {
  margin-top: 6px;
  font-size: 11px;
  color: var(--lsd-text-muted);
}

/* 播放时 .active 章节内部可编辑控件的可读性（active 背景为 accent） */
.ls-chapter.active .ls-chapter-title-input,
.ls-chapter.active .ls-chapter-desc-input {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.45);
  color: #fff;
}

.ls-chapter.active .ls-chapter-title-input::placeholder,
.ls-chapter.active .ls-chapter-desc-input::placeholder {
  color: rgba(255, 255, 255, 0.75);
}

/* active 章节（accent 底）上的静态文字统一白字保证可读 */
.ls-chapter.active .ls-chapter-title,
.ls-chapter.active .ls-chapter-desc,
.ls-chapter.active .ls-chapter-node,
.ls-chapter.active .ls-chapter-count {
  color: #fff;
}

.ls-chapter.active .ls-chapter-node {
  background: rgba(255, 255, 255, 0.2);
}

.ls-viewer-loading,
.ls-viewer-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  gap: 16px;
}

.ls-viewer-loading span,
.ls-viewer-empty p {
  color: var(--lsd-text-muted);
  font-size: 16px;
}

.ls-viewer-empty button {
  padding: 8px 16px;
  background: var(--lsd-accent);
  border: none;
  border-radius: 6px;
  color: white;
  font-size: 14px;
  cursor: pointer;
}

.ls-viewer-empty button:hover {
  background: var(--lsd-accent);
}

/* ============================================
   Embed 模式 — iframe 嵌入专用
   ============================================ */
[data-embed="true"] .ls-viewer {
  height: 100%;
  overflow: hidden;
}

[data-embed="true"] .ls-viewer-main {
  flex: 1;
}
`;

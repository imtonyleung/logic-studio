/**
 * Logic Studio - 搜索面板（Ctrl+K）
 * 
 * 节点查找、过滤、跳转
 */

import React, { useState, useRef, useEffect } from 'react';
import type { ViewNode } from '../bridge/to-view';

interface Props {
  nodes: ViewNode[];
  onClose: () => void;
  onSelect: (nodeId: string) => void;
}

export function SearchPanel({ nodes, onClose, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // 过滤节点
  const results = nodes.filter(node => {
    const label = (node.data?.label || node.id).toLowerCase();
    return label.includes(query.toLowerCase());
  }).slice(0, 20);

  // 聚焦输入框
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 键盘导航
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => Math.min(prev + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[selectedIndex]) {
        onSelect(results[selectedIndex].id);
        onClose();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  // 点击外部关闭
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="ls-search-backdrop"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-label="节点搜索"
    >
      <div className="ls-search-panel">
        <div className="ls-search-header">
          <span className="ls-search-icon">🔍</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="搜索节点..."
            className="ls-search-input"
            aria-autocomplete="list"
          />
          <kbd className="ls-search-kbd">ESC</kbd>
        </div>

        <ul className="ls-search-results" role="listbox">
          {results.length === 0 ? (
            <li className="ls-search-empty" role="option">
              未找到匹配节点
            </li>
          ) : (
            results.map((node, index) => (
              <li
                key={node.id}
                role="option"
                aria-selected={index === selectedIndex}
                className={`ls-search-item ${index === selectedIndex ? 'selected' : ''}`}
                onClick={() => {
                  onSelect(node.id);
                  onClose();
                }}
                onMouseEnter={() => setSelectedIndex(index)}
              >
                <span className="ls-search-label">{node.data?.label || node.id}</span>
                <span className="ls-search-type">{node.type}</span>
              </li>
            ))
          )}
        </ul>

        <div className="ls-search-footer">
          <span>
            <kbd>↑↓</kbd> 导航 <kbd>Enter</kbd> 选择 <kbd>ESC</kbd> 关闭
          </span>
          <span className="ls-search-count">{results.length} 个结果</span>
        </div>
      </div>
    </div>
  );
}

export default SearchPanel;

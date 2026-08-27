/**
 * Logic Studio - 入口文件
 */
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { initTheme } from './utils/theme'
import './index.css'
import './viewer/styles'

// 渲染前应用主题（避免闪烁）
initTheme()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

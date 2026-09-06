import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// 构建时间戳作为 SW 版本号，确保每次构建产生新缓存
// 格式：YYYYMMDDHHmmss（精确到分钟）
const BUILD_VERSION = process.env.SW_VERSION || new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)

// public/sw.js 是静态文件，不经过 Vite 模块转换，define 替换不生效；
// 需在产物写盘后手动替换占位符为真实版本号（否则 CACHE_NAME 恒为 logic-studio-dev）
function injectSwVersion(): Plugin {
  return {
    name: 'inject-sw-version',
    closeBundle() {
      const swPath = resolve(process.cwd(), 'dist/sw.js')
      try {
        const content = readFileSync(swPath, 'utf8')
        writeFileSync(swPath, content.replaceAll('__SW_VERSION__', JSON.stringify(BUILD_VERSION)))
        console.log(`[inject-sw-version] sw.js → ${BUILD_VERSION}`)
      } catch (err) {
        console.warn('[inject-sw-version] 跳过（无 dist/sw.js）:', (err as Error).message)
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), injectSwVersion()],
  define: {
    __SW_VERSION__: JSON.stringify(BUILD_VERSION),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@xyflow') || id.includes('reactflow')) return 'flow';
          if (id.includes('zrender')) return 'zrender';
          if (id.includes('@codemirror') || id.includes('codemirror')) return 'codemirror';
          if (id.includes('elkjs') || id.includes('dagre') || id.includes('@dagrejs')) return 'layout';
          if (id.includes('zustand')) return 'state';
          // react/react-dom 优先命中，需放在通用 vendor 前
          if (id.includes('react')) return 'react';
          return 'vendor';
        },
      },
    },
  },
  server: {
    port: 5173,
    open: true,
    proxy: {
      // 保留 /api/v1 版本前缀，直接代理到后端
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // WebSocket 实时推送（M6.3.1）
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})

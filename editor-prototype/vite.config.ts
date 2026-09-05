import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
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

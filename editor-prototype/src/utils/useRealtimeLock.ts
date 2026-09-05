/**
 * useRealtimeLock · 实时锁状态推送（M6.3.1）
 *
 * 通过 WebSocket 订阅文档锁状态变更，实时刷新 LockManager。
 * 降级兜底：WS 不可用时，LockManager 自身保留 10s HTTP 轮询 + 30s 心跳续期
 * （见 components/LockManager.tsx），本 hook 只负责「实时推送加速」，非唯一通道。
 */
import { useEffect, useRef, useCallback } from 'react';

interface LockChangeEvent {
  documentId: string;
  action: 'acquired' | 'released' | 'expired';
  lock: {
    userId?: string;
    username?: string;
    lockedAt?: string;
    expiresAt?: string;
    ttlSeconds?: number;
  } | null;
  at: string;
}

interface UseRealtimeLockOptions {
  documentId: string;
  token: string;
  onLockChanged?: (event: LockChangeEvent) => void;
}

const WS_BASE = (() => {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
})();

export function useRealtimeLock({ documentId, token, onLockChanged }: UseRealtimeLockOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const connect = useCallback(() => {
    if (!documentId || !token) return;
    const ws = new WebSocket(`${WS_BASE}?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => {
      // 加入文档房间
      ws.send(JSON.stringify({ event: 'join', data: { documentId } }));
    };

    ws.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data);
        if (parsed.event === 'lock.changed' && parsed.data) {
          onLockChanged?.(parsed.data as LockChangeEvent);
        }
      } catch {
        // ignore
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
      // 自动重连（5s 后）
      if (mountedRef.current) {
        reconnectTimer.current = setTimeout(connect, 5000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [documentId, token, onLockChanged]);

  useEffect(() => {
    mountedRef.current = true;
    connect();

    return () => {
      mountedRef.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.onclose = null; // 阻止自动重连
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  /** 主动切换文档房间（文档切换时调用） */
  const switchDocument = useCallback((newDocId: string) => {
    if (wsRef.current && wsRef.current.readyState === wsRef.current.OPEN) {
      wsRef.current.send(JSON.stringify({ event: 'join', data: { documentId: newDocId } }));
    }
  }, []);

  return { switchDocument };
}
import React, { useState, useEffect, useRef } from 'react';
import { api } from '../api';

interface Props {
  documentId: string;
  userId: string;
  username: string;
  onLockAcquired?: (locked: boolean, lockInfo?: any) => void;
  onLockReleased?: () => void;
}

export function LockManager({ documentId, userId, username, onLockAcquired, onLockReleased }: Props) {
  const [lockInfo, setLockInfo] = useState<any>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 加载锁状态
  const loadLockStatus = async () => {
    try {
      const status = await api.lock.getStatus(documentId);
      const locked = status.locked && status.userId !== userId;
      setIsLocked(locked);
      setLockInfo(status);
      onLockAcquired?.(locked, status);
    } catch {
      setIsLocked(false);
      setLockInfo(null);
    }
  };

  // 尝试获取锁
  const acquireLock = async () => {
    try {
      const result = await api.lock.acquire(documentId);
      if (result.acquired || !result.lock?.locked) {
        setIsLocked(false);
        setLockInfo(null);
        onLockAcquired?.(false, null);
        return true;
      } else {
        setIsLocked(true);
        setLockInfo(result.lock);
        onLockAcquired?.(true, result.lock);
        return false;
      }
    } catch (e: any) {
      if (e.message?.includes('CONFLICT')) {
        setLockError('文档正被其他用户编辑');
        return false;
      }
      setLockError('获取锁失败');
      return false;
    }
  };

  // 释放锁
  const releaseLock = async () => {
    try {
      await api.lock.release(documentId);
      setIsLocked(false);
      setLockInfo(null);
      onLockReleased?.();
    } catch {
      // ignore
    }
  };

  // 心跳续期
  const heartbeat = async () => {
    if (!isLocked) return;
    try {
      const result = await api.lock.heartbeat(documentId);
      if (result.extended) {
        setLockInfo((prev: any) => prev && prev.ttlSeconds !== undefined ? { ...prev, ttlSeconds: result.ttlSeconds } : prev);
      }
    } catch {
      setIsLocked(false);
    }
  };

  // 初始化
  useEffect(() => {
    let cancelled = false;
    
    async function init() {
      await loadLockStatus();
      if (!cancelled) {
        const success = await acquireLock();
        if (success) {
          heartbeatRef.current = setInterval(heartbeat, 30000);
        }
      }
    }
    
    init();

    pollRef.current = setInterval(async () => {
      if (!cancelled) {
        await loadLockStatus();
      }
    }, 10000);

    return () => {
      cancelled = true;
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
      if (pollRef.current) clearInterval(pollRef.current);
      releaseLock().catch(console.error);
    };
  }, [documentId, userId]);

  return { isLocked, lockInfo, lockError, acquireLock, releaseLock };
}

// ── Lock Banner 组件 ───────────────────────────────────────────────────────────
export function LockBanner({ documentId, userId, username }: Props) {
  const [lockState, setLockState] = useState<{ isLocked: boolean; lockInfo: any }>({
    isLocked: false,
    lockInfo: null,
  });
  const { isLocked, lockInfo } = lockState;
  
  if (!isLocked || !lockInfo) return null;

  return (
    <div style={styles.banner}>
      <span style={styles.icon}>🔒</span>
      <span style={styles.text}>
        <strong>{lockInfo.username || lockInfo.userId}</strong> 正在编辑此文档
        {lockInfo.ttlSeconds && (
          <span style={styles.ttl}> · 锁剩余 {Math.ceil(lockInfo.ttlSeconds)}s</span>
        )}
      </span>
      <span style={styles.warning}>只读模式</span>
    </div>
  );
}

const styles = {
  banner: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '8px 16px',
    background: 'var(--lsd-sem-security-fill)',
    border: '1px solid var(--lsd-sem-security)',
    borderBottom: '1px solid var(--lsd-border)',
    color: 'var(--lsd-sem-security)',
    fontSize: 13,
  },
  icon: { fontSize: 16 },
  text: { flex: 1 },
  ttl: { color: 'var(--lsd-text-muted)', fontSize: 12 },
  warning: {
    padding: '2px 8px',
    background: 'var(--lsd-sem-security-fill)',
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 500,
  },
};

import { useState, useEffect, useRef } from 'react';
import { api } from '../api';

interface UseLockManagerResult {
  isReadOnly: boolean;
  lockInfo: any;
  lockError: string | null;
  hasLock: boolean;
}

/**
 * useLockManager — 排他锁完整生命周期管理
 *
 * mount → checkStatus → acquire → heartbeat(30s) → unmount → release
 * refreshSignal：外部信号（如 WS 实时事件）变化时重新检查锁状态。
 */
export function useLockManager(
  documentId: string,
  userId: string,
  _username: string,
  refreshSignal = 0,
): UseLockManagerResult {
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [lockInfo, setLockInfo] = useState<any>(null);
  const [lockError, setLockError] = useState<string | null>(null);
  const [hasLock, setHasLock] = useState(false);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasLockRef = useRef(false);

  const stopHeartbeat = () => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  };

  const startHeartbeat = () => {
    stopHeartbeat();
    heartbeatRef.current = setInterval(async () => {
      try {
        const result = await api.lock.heartbeat(documentId);
        if (!result.extended) {
          hasLockRef.current = false;
          setHasLock(false);
          setIsReadOnly(true);
        }
      } catch {
        // 心跳失败（服务端异常或锁已过期）→ 降级为只读
        hasLockRef.current = false;
        setHasLock(false);
        setIsReadOnly(true);
      }
    }, 30000);
  };

  useEffect(() => {
    let cancelled = false;

    async function init() {
      // 1. 查锁状态
      try {
        const status = await api.lock.getStatus(documentId);
        if (status.locked && status.userId !== userId) {
          if (!cancelled) {
            setIsReadOnly(true);
            setLockInfo(status);
          }
          return; // 别人锁了，不再尝试 acquire
        }
      } catch {
        // 查锁失败，继续尝试 acquire
      }

      // 2. 获取锁
      try {
        const result = await api.lock.acquire(documentId);
        if (result.acquired || !result.lock?.locked) {
          if (!cancelled) {
            setHasLock(true);
            hasLockRef.current = true;
            setIsReadOnly(false);
            setLockInfo(null);
            startHeartbeat();
          }
        } else {
          if (!cancelled) {
            setIsReadOnly(true);
            setLockInfo(result.lock);
          }
        }
      } catch (e: any) {
        if (!cancelled) {
          setLockError(e.message?.includes('CONFLICT') ? '文档正被其他用户编辑' : '获取锁失败');
          setIsReadOnly(true);
        }
      }
    }

    init();

    // 兜底轮询（10s 检查一次，防止窗口期漏掉）
    const pollInterval = setInterval(async () => {
      try {
        const status = await api.lock.getStatus(documentId);
        if (!cancelled) {
          if (status.locked && status.userId !== userId) {
            hasLockRef.current = false;
            setHasLock(false);
            setIsReadOnly(true);
            setLockInfo(status);
          }
        }
      } catch {
        // ignore
      }
    }, 10000);

    return () => {
      cancelled = true;
      stopHeartbeat();
      clearInterval(pollInterval);
      if (hasLockRef.current) {
        api.lock.release(documentId).catch(() => {});
      }
    };
  }, [documentId, userId, refreshSignal]);

  return { isReadOnly, lockInfo, lockError, hasLock };
}

// ── LockBanner 组件 ──────────────────────────────────────────────────────

interface LockBannerProps {
  isReadOnly: boolean;
  lockedBy?: string;
  ttlSeconds?: number;
}

export function LockBanner({ isReadOnly, lockedBy, ttlSeconds }: LockBannerProps) {
  if (!isReadOnly || !lockedBy) return null;

  return (
    <div style={styles.banner}>
      <span style={styles.icon}>🔒</span>
      <span style={styles.text}>
        <strong>{lockedBy}</strong> 正在编辑此文档
        {ttlSeconds !== undefined && (
          <span style={styles.ttl}> · 锁剩余 {Math.ceil(ttlSeconds)}s</span>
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
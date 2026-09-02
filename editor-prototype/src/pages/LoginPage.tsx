import React, { useState } from 'react';
import { useAuth } from '../contexts/auth-context';
import { useNavigate } from 'react-router-dom';

export function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegister) {
        await register(email, username, password);
      } else {
        await login(email, password);
      }
      // 登录/注册成功后跳转首页
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <div style={styles.header}>
          <div style={styles.logo}>⬡</div>
          <h1 style={styles.title}>Logic Studio</h1>
          <div style={{ fontSize: 13, color: 'var(--lsd-text-muted)', marginTop: 4, letterSpacing: 2 }}>思图</div>
          <p style={styles.subtitle}>
            {isRegister ? '创建新账号' : '登录你的账号'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          {isRegister && (
            <div style={styles.field}>
              <label style={styles.label}>用户名</label>
              <input
                style={styles.input}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="输入用户名"
              />
            </div>
          )}
          <div style={styles.field}>
            <label style={styles.label}>邮箱</label>
            <input
              style={styles.input}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="your@email.com"
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>密码</label>
            <input
              style={styles.input}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="至少 6 位"
            />
          </div>

          {error && <p style={styles.error}>{error}</p>}

          <button type="submit" style={styles.btnPrimary} disabled={loading}>
            {loading ? '处理中...' : isRegister ? '注册' : '登录'}
          </button>
        </form>

        <p style={styles.switch}>
          {isRegister ? '已有账号？' : '还没有账号？'}
          <button
            type="button"
            style={styles.linkBtn}
            onClick={() => { setIsRegister(!isRegister); setError(''); }}
          >
            {isRegister ? '去登录' : '去注册'}
          </button>
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'var(--lsd-bg)',
    fontFamily: 'var(--lsd-font-sans)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    background: 'var(--lsd-panel-solid)',
    borderRadius: 'var(--lsd-radius-md)',
    padding: '40px 32px',
    boxShadow: '0 25px 50px rgba(0,0,0,0.5)',
    border: '1px solid var(--lsd-border)',
  },
  header: { textAlign: 'center' as const, marginBottom: 32 },
  logo: { fontSize: 48, color: 'var(--lsd-accent)', marginBottom: 8 },
  title: { fontSize: 24, fontWeight: 700, color: 'var(--lsd-text)', margin: 0 },
  subtitle: { color: 'var(--lsd-text-muted)', marginTop: 8, fontSize: 14 },
  form: { display: 'flex', flexDirection: 'column' as const, gap: 16 },
  field: { display: 'flex', flexDirection: 'column' as const, gap: 6 },
  label: { color: 'var(--lsd-text)', fontSize: 13, fontWeight: 500 },
  input: {
    padding: '10px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-bg)',
    color: 'var(--lsd-text)',
    fontSize: 14,
    outline: 'none',
  },
  error: { color: 'var(--lsd-sem-security)', fontSize: 13, margin: 0, padding: '8px 12px', background: 'var(--lsd-sem-security-fill)', borderRadius: 6 },
  btnPrimary: {
    padding: '12px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: 'none',
    background: 'var(--lsd-accent)',
    color: '#fff',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: 8,
  },
  switch: { textAlign: 'center' as const, marginTop: 20, color: 'var(--lsd-text-muted)', fontSize: 14, margin: 0 },
  linkBtn: { background: 'none', border: 'none', color: 'var(--lsd-accent)', cursor: 'pointer', fontSize: 14, padding: 0 },
};

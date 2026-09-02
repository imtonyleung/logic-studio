/**
 * PWA Install Prompt — 拦截 beforeinstallprompt，提供手动安装按钮
 */
import { useState, useEffect } from 'react'
import './InstallPrompt.css'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showInstall, setShowInstall] = useState(false)
  const [installClicked, setInstallClicked] = useState(false)

  useEffect(() => {
    // 检查用户是否之前关闭过提示
    if (localStorage.getItem('pwa-install-dismissed')) return

    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      setShowInstall(true)
    }

    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  const handleInstall = async () => {
    if (!deferredPrompt) return
    setInstallClicked(true)
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    setShowInstall(choice.outcome === 'accepted')
    setDeferredPrompt(null)
  }

  const handleDismiss = () => {
    setShowInstall(false)
    setDeferredPrompt(null)
    localStorage.setItem('pwa-install-dismissed', 'true')
  }

  if (!showInstall) return null

  return (
    <div className="install-bar">
      <div className="install-text">
        <span className="install-icon">📲</span>
        <div>
          <div className="install-title">把思图装到桌面</div>
          <div className="install-desc">离线访问 · 全屏体验 · 快速启动</div>
        </div>
      </div>
      <div className="button-group">
        {!installClicked && (
          <button className="install-btn" onClick={handleInstall}>
            ⬇ 安装
          </button>
        )}
        <button className="dismiss-btn" onClick={handleDismiss}>✕</button>
      </div>
    </div>
  )
}

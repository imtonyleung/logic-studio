# 桌面客户端自动更新策略 v1.0

> 状态：待开发
> 更新日期：2026-08-25

---

## 一、更新机制总览

```
┌─────────────────────────────────────────────────────────────┐
│                      发布流程                                │
│                                                             │
│  开发者打 tag (v1.2.0)                                      │
│       │                                                     │
│       ▼                                                     │
│  CI 构建三个平台产物（Win/Mac/Linux）                         │
│       │                                                     │
│       ▼                                                     │
│  上传至 GitHub Releases + S3 备份                            │
│       │                                                     │
│       ▼                                                     │
│  electron-updater 配置发布渠道（GitHub）                      │
│                                                             │
└─────────────────────────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────────────────────────┐
│                      用户端流程                              │
│                                                             │
│  客户端启动 → 检查更新（静默/定时）                          │
│       │                                                     │
│       ▼                                                     │
│  有新版本？                                                 │
│   ├─ 是 → 下载（后台静默）→ 安装提示 → 用户重启              │
│   └─ 否 → 正常启动                                         │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 二、自动更新配置

### 2.1 electron-builder 发布配置

```json
{
  "appId": "app.logicstudio.desktop",
  "productName": "Logic Studio",
  "directories": {
    "buildResources": "build"
  },
  "files": [
    "dist/**/*",
    "package.json"
  ],
  "publish": {
    "provider": "github",
    "owner": "logicstudio-app",
    "repo": "logicstudio-desktop",
    "releaseType": "release"
  },
  "win": {
    "target": [
      { "target": "nsis", "arch": ["x64"] }
    ],
    "icon": "build/icon.ico"
  },
  "mac": {
    "target": [
      { "target": "dmg", "arch": ["x64", "arm64"] }
    ],
    "category": "public.app-category.productivity"
  },
  "linux": {
    "target": [
      { "target": "AppImage", "arch": ["x64"] }
    ],
    "category": "Graphics"
  },
  "nsis": {
    "oneClick": false,
    "allowToChangeInstallationDirectory": true,
    "createDesktopShortcut": true,
    "runAfterFinish": true
  }
}
```

### 2.2 自动更新代码

```typescript
// src/main/update.ts
import { autoUpdater } from 'electron-updater';
import { BrowserWindow, dialog } from 'electron';

autoUpdater.autoDownload = true;      // 检测到新版本后自动下载
autoUpdater.autoInstallOnAppQuit = true; // 应用退出时自动安装

// 启动时检查更新
export function checkForUpdates(mainWindow: BrowserWindow) {
  autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update-available', info);
  });

  autoUpdater.on('update-downloaded', (info) => {
    dialog.showMessageBox({
      type: 'info',
      title: '发现新版本',
      message: `Logic Studio ${info.version} 已准备就绪`,
      detail: '重启应用以完成更新',
      buttons: ['稍后重启', '立即重启'],
    }).then(({ response }) => {
      if (response === 1) {
        autoUpdater.quitAndInstall();
      }
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('更新检查失败:', err);
  });

  autoUpdater.checkForUpdates();
}
```

---

## 三、更新检查策略

| 检查时机 | 说明 |
|---------|------|
| 应用启动时 | 首次启动检查，每 30 分钟轮询一次 |
| 用户手动检查 | 帮助菜单 → "检查更新" |
| 新版本可用时 | 桌面右上角显示更新徽章提示 |

**静默策略**：
- 小版本更新（PATCH）：后台静默下载，下次启动时静默安装
- 大版本更新（MAJOR/MINOR）：弹窗提示，用户确认后才安装

---

## 四、版本回滚策略

### 4.1 自动回滚条件

```typescript
// 如果新版本启动后 24 小时内崩溃率超过阈值，自动回滚
const CRASH_RATE_THRESHOLD = 0.05; // 5%
const ROLLBACK_WINDOW_HOURS = 24;

autoUpdater.on('update-downloaded', async (info) => {
  // 不立即安装，等待用户确认
  // 安装后通过 Sentry 监控崩溃率
  // 若超过阈值，自动回滚到上一版本
});
```

### 4.2 手动回滚

用户可通过以下方式回滚：

1. **菜单回滚**：帮助 → 回滚到上一版本
2. **命令行回滚**：`logicstudio rollback --to v1.1.0`
3. **手动安装**：从 GitHub Releases 下载历史版本安装包

### 4.3 回滚执行逻辑

```typescript
async function rollbackTo(version: string) {
  const previousVersion = await getPreviousVersionFromS3(version);
  await installFromUrl(previousVersion.downloadUrl);
  restartApp();
}
```

---

## 五、发布渠道管理

| 渠道 | 用途 | 访问方式 |
|------|------|---------|
| **stable** | 正式用户，自动更新 | 默认渠道 |
| **beta** | 测试用户，自愿加入 | 设置 → 加入 Beta 计划 |
| **dev** | 开发构建，手动下载 | 开发者下载页面 |

客户端可通过设置切换渠道：

```typescript
// 用户切换到 Beta 渠道
autoUpdater.channel = 'beta';
autoUpdater.checkForUpdates();
```

---

## 六、更新日志展示

每次更新后，用户可在"关于"页面查看更新日志：

```
┌─────────────────────────────────────────┐
│  Logic Studio v1.2.0                   │
│  发布于 2026-09-15                      │
├─────────────────────────────────────────┤
│  新增                                    │
│  - 支持 BPMN 2.0 形状库                  │
│  - AI 流程优化建议                       │
│                                         │
│  修复                                    │
│  - 修复大文档协作时内存泄漏问题           │
│  - 修复 Linux 下导出 PNG 颜色异常        │
│                                         │
│  [查看完整变更日志]                      │
└─────────────────────────────────────────┘
```

---

## 七、安全检查

| 检查项 | 方式 |
|--------|------|
| 签名验证 | macOS Gatekeeper + Windows Code Signing |
| 完整性校验 | GitHub Releases 的 SHA256 校验 |
| 渠道隔离 | beta/dev 版本不与 stable 混用 |
| 回滚保护 | 崩溃率超限自动回滚 |

---

*桌面客户端自动更新依赖 GitHub Releases 作为分发渠道，私有化部署场景需替换为内部 S3/CDN。*

@echo off
chcp 65001 >nul
echo ========================================
echo   流程图软件项目 - Git 初始化脚本
echo ========================================
echo.

REM 检查 Git 是否已安装
where git >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] Git 未安装！
    echo.
    echo 请先安装 Git:
    echo   1. 访问 https://git-scm.com/download/win 下载安装
    echo   2. 或使用 Chocolatey: choco install git -y
    echo.
    pause
    exit /b 1
)

echo [信息] 检测到 Git: %git_path%
echo.

REM 配置 Git
echo [配置] 设置用户信息...
git config --global user.name "Dtinsure"
git config --global user.email "dtinsure@example.com"

REM 初始化仓库
echo [初始化] 创建本地 Git 仓库...
git init
git symbolic-ref HEAD refs/heads/main

REM 添加文件
echo [添加] 暂存所有文件...
git add .

REM 初始提交
echo [提交] 创建初始提交 v0.1.0...
git commit -m "v0.1.0 - 初始版本：详细设计完成

- 需求文档与对比分析
- JSON Schema + TypeScript 类型定义
- PostgreSQL 数据库 DDL
- OpenAPI 3.0 API 规范
- React Flow 编辑器原型
- 技术 PoC（CRDT/布局/Visio解析）
- HTML 交互式演示

详见 CHANGELOG.md"

echo.
echo ========================================
echo   Git 仓库初始化完成！
echo ========================================
echo.
echo 当前状态:
git status --short
echo.
echo 提交历史:
git log --oneline -5
echo.
pause

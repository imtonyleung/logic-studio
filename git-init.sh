#!/bin/bash
# Git 初始化脚本 - 适用于 WSL/Git Bash

set -e

echo "========================================"
echo "  流程图软件项目 - Git 初始化脚本"
echo "========================================"
echo ""

# 检查 Git
if ! command -v git &> /dev/null; then
    echo "[错误] Git 未安装！"
    echo ""
    echo "请先安装 Git:"
    echo "  Ubuntu/Debian: sudo apt install git"
    echo "  macOS: brew install git"
    echo "  Windows: https://git-scm.com/download/win"
    echo ""
    exit 1
fi

echo "[信息] 检测到 Git: $(which git)"
echo ""

# 配置 Git
echo "[配置] 设置用户信息..."
git config --global user.name "Dtinsure"
git config --global user.email "dtinsure@example.com"

# 初始化仓库
echo "[初始化] 创建本地 Git 仓库..."
git init
git symbolic-ref HEAD refs/heads/main

# 添加文件
echo "[添加] 暂存所有文件..."
git add .

# 初始提交
echo "[提交] 创建初始提交 v0.1.0..."
git commit -m "v0.1.0 - 初始版本：详细设计完成

- 需求文档与对比分析
- JSON Schema + TypeScript 类型定义
- PostgreSQL 数据库 DDL
- OpenAPI 3.0 API 规范
- React Flow 编辑器原型
- 技术 PoC（CRDT/布局/Visio解析）
- HTML 交互式演示

详见 CHANGELOG.md"

echo ""
echo "========================================"
echo "  Git 仓库初始化完成！"
echo "========================================"
echo ""
echo "当前状态:"
git status --short
echo ""
echo "提交历史:"
git log --oneline -5

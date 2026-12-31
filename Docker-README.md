# 🚀 Zoyo-Hexo Docker 版：极致轻量且深度集成的创作系统

[![Docker v1.1.0](https://img.shields.io/badge/Release-v1.1.0-blue?style=for-the-badge&logo=docker)](https://hub.docker.com/r/zoyo94/zoyo_hexo)
[![Image Size](https://img.shields.io/badge/Size-Alpine_Lightweight-5cb85c?style=for-the-badge&logo=alpine-linux)](https://hub.docker.com/r/zoyo94/zoyo_hexo)
[![Shell](https://img.shields.io/badge/Shell-Oh_My_Zsh-ff69b4?style=for-the-badge&logo=zsh)](https://github.com/ohmyzsh/ohmyzsh)

**Zoyo-Hexo** 官方 Docker 镜像现已全面重构为 **v1.1.0 Alpine 版**。在保持极小体积的同时，通过 `Oh My Zsh` 提供了生产级别的交互式终端，旨在为 Hexo 站长提供一个“开箱即用、管理自如”的写作与运维环境。

> 当前 `latest`（2026-12-31 构建）：Node 20.20.2 · Hexo 8.1.2 · Butterfly 5.7.3 · `md-editor-rt` 6.5.6 · 多架构 `linux/amd64` + `linux/arm64`。

---

## 💎 v1.1.0 核心特性

- **🐳 极致瘦身 (Alpine-Based)**: 完美迁移至 `node:20-alpine` 基础镜像，不仅体积骤降，启动速度比 Debian 提高约 40%。
- **🏗️ 多架构支持**: `latest` 为 OCI image index（`linux/amd64` + `linux/arm64`），x86 服务器、ARM 软路由 / 树莓派 / Apple 芯片自动匹配，无需区分架构 tag。
- **⚡ 现代化终端 (Oh My Zsh)**: 容器内预装 `Zsh` + `Oh My Zsh`，并集成了：
    - **自动补全 (Auto-suggestions)**
    - **语法高亮 (Syntax-highlighting)**
    - **Hexo 专属别名**: `hxc` (clean), `hxs` (server), `pm2 list` 等一键触达。
- **📝 双编辑器架构**: 完美兼容 `md-editor-rt` (现代级 React 体验) 与 `Editor.md` (经典极简)，统一后端，数据互通。
- **🛡️ 资产级安全性**: 全路径防穿越 (Path Traversal Protection)、DiskStorage 流式上传、CORS 收敛、上传扩展名黑名单，确保服务器内存与资产双重安全。
- **🖼️ 媒体路径修复**: 编辑器写入 md 的媒体链接为站点相对路径，Hexo 渲染时由 `scripts/media-relative-path.js` 转为站点根绝对路径，导出 `.tar.gz` 后仍可整目录搬移。
- **📊 状态看板**: 后端 3001 端口提供可视化 API 交互文档与实时监控面板。

---

## ⚡ 快速开始 (Getting Started)

### 1. 🐳 一键 Docker 部署

支持 X86_64 与 ARM64 (Apple M 系列 / 树莓派 / ARM 软路由) 全架构运行：

```bash
docker run -d \
  -p 4000:4000 -p 3001:3001 \
  --name zoyo_hexo \
  --restart always \
  -v ./MD_files:/Hexo-app/blog/source/_posts \
  zoyo94/zoyo_hexo:latest
```

> 镜像已内置完整依赖（`node_modules/`）与 `pm2`、`hexo-cli`，默认命令即 `pm2-runtime ecosystem.config.js`，无需手动执行 `npm install`，也无需覆盖 `command`。

### 2. 🏗️ Docker Compose 黄金配置 (推荐)

使用 `docker-compose.yml` 可以更优雅地管理您的持久化数据和主题配置：

```yaml
services:
  zoyo_hexo:
    image: zoyo94/zoyo_hexo:latest
    container_name: hexo-site
    restart: always
    ports:
      - "4000:4000"   # Hexo 博客预览
      - "3001:3001"   # 编辑器后端看板
    stdin_open: true
    tty: true
    volumes:
      - ./my_posts:/Hexo-app/blog/source/_posts                    # 文章与媒体（持久化只需挂这个）
      - ./_config.yml:/Hexo-app/blog/_config.yml                    # Hexo 基础配置
      - ./_config.butterfly.yml:/Hexo-app/blog/_config.butterfly.yml # 主题配置
```

> ⚠️ **只挂 `_posts` 与两个配置文件**：不要把整个 `/Hexo-app/blog/source` 挂进容器（会遮住镜像内的 `md_editor/`、`md-editor-rt/`、`source/IMG` 软链、`scripts/` 等新版文件，升级后编辑器还是旧版），也不要把空目录挂到 `/Hexo-app/blog/node_modules`（会遮住镜像内依赖）。

### 3. ⬆️ 升级镜像

```bash
docker compose pull && docker compose up -d        # 或 docker pull zoyo94/zoyo_hexo:latest 后重建容器
```

> 重建后首次启动 Hexo 8 需重新渲染全站，约 30–60 秒后 4000 端口才就绪（期间访问 4000 短暂 502 属正常）；`docker logs <容器名>` 出现 `Hexo is running at http://localhost:4000/` 即完成。

---

## 📖 核心访问入口

| 模块 | 端口 | 路径 | 功能说明 |
| :--- | :--- | :--- | :--- |
| **博客首页** | `4000` | `/` | Hexo 静态页面实时预览。 |
| **RT 编辑器** | `4000` | `/md-editor-rt/` | **[最新]** 基于 React 的现代化编辑体验（`md-editor-rt@6.5.6`）。 |
| **经典编辑器**| `4000` | `/md_editor/` | 经典的 Editor.md 极简模式。 |
| **后端看板**   | `3001` | `/` | **可视化控制中心**，监控日志与 API 调试。 |

---

## 🛠️ 进阶运维 (Operations)

### 进入生产级 Zsh 终端
体验容器内顶配的 Shell 环境：
```bash
docker exec -it hexo-site zsh
```

### 常用快捷指令 (Aliases)
在容器 Zsh 终端中，您可以享受以下加速指令：
- `hxc`: 执行 `hexo clean`
- `hxg`: 执行 `hexo generate`
- `hxs`: 执行 `hexo server` (预览模式)
- `hxl`: 查看后端 `pm2` 日志

### 查看日志
```bash
docker logs -f hexo-site        # pm2 将 hexo 与后端日志输出到 stdout/stderr
```

---

## 🏗️ 维护者：构建与发版

### 构建并推送多架构镜像

`Dockerfile` 通过 `ADD Hexo-app-all.tgz /` 与 `COPY zshrc /root/.zshrc` 组装镜像，构建上下文需包含 `Dockerfile`、`zshrc`（`Hexo-app/blog/zshrc` 精简版）与打包好的 `Hexo-app-all.tgz`（已执行过 `npm ci` 的 `Hexo-app/blog`，含 `node_modules/` 与软链）：

```bash
# 1) 打包构建上下文（在 Hexo-app 的上级目录执行）
tar --exclude='Hexo-app/blog/public' --exclude='Hexo-app/blog/db.json' \
    --exclude='Hexo-app/blog/.upgrade-backup' --exclude='*.log' --exclude='.DS_Store' \
    -czf Hexo-app-all.tgz Hexo-app
cp Hexo-app/blog/zshrc ./zshrc
cp <repo>/Dockerfile ./Dockerfile

# 2) 构建并推送多架构（需要 docker-container 驱动的 buildx builder 与 QEMU，arm64 为模拟构建较慢）
docker buildx create --name multi --driver docker-container --use   # 已有 builder 可跳过
docker buildx build --platform linux/amd64,linux/arm64 \
  -f Dockerfile -t zoyo94/zoyo_hexo:latest --push .

# 3) 验证远端为多架构 index（应含 linux/amd64 与 linux/arm64）
docker buildx imagetools inspect zoyo94/zoyo_hexo:latest
```

> - `latest` 保持多架构 OCI index；如需版本别名请用不带架构后缀的 tag（如 `:20261231`），不要用 `-amd64` 后缀单独推版本号。
> - `--push` 不会保留本地镜像；本地测试用 `docker buildx build --load --platform linux/amd64 ...` 或直接 `docker build`。

### 构建前升级依赖

镜像内的依赖来自打包时的 `Hexo-app/blog/node_modules`，升级依赖后再重新构建、推送镜像：

```bash
cd Hexo-app/blog
npm run upgrade:check    # 只检查可升级项，不改文件
npm run upgrade          # 升级 hexo / butterfly / hexo-* 插件 / 后端依赖，并更新 md-editor-rt importmap 版本
```

脚本会自动验证（`npm audit`、`hexo clean + generate` 产物数量与关键页面、媒体路径探针、`md-editor-rt` 导出符号与 esm.sh 可达性），任一步失败自动回滚；备份在 `Hexo-app/blog/.upgrade-backup/<时间>/`（保留最近 5 份）。详见根目录 `README.md` 的「依赖自动升级」一节。

---

## 📅 更新日志 (Recent Updates)

<details open>
<summary><b>🚀 2026-12-31: 多架构 latest（Hexo 8 / Butterfly 5.7.3 / md-editor-rt 6.5.6）</b></summary>

- **多架构镜像**：`latest` 改为 `linux/amd64 + linux/arm64` OCI index，`docker pull` 自动匹配架构。
- **运行时与依赖**：Node 20.20.2、Hexo 8.1.2、Butterfly 5.7.3、Express 5.3.0、Multer 2.5.0、tar 8.2.3、`md-editor-rt` 6.5.6（esm.sh importmap）。
- **安全加固**：CORS 仅允许 `:4000` 来源、上传扩展名黑名单、`express.json` 10MB 限制、路径穿越校验与错误脱敏。
- **媒体路径修复**：md 保持站点相对路径，Hexo 渲染由 `scripts/media-relative-path.js` 补成根绝对路径；视频保存重写为 `<文章名>/<文件名>`；新增 `source/IMG` 与 RT `uploads` 软链。
- **自动升级**：新增 `tools/upgrade.mjs`（`npm run upgrade` / `upgrade:check`），升级依赖并自动验证、失败回滚。
- **镜像精简**：移除 `source/md_editor/node_modules`、旧日志与 `.DS_Store` 等残留。
</details>

<details open>
<summary><b>🚀 v1.1.0 (2026-04-02)</b></summary>

- **镜像重构**: 全量迁移至 Alpine 3.20 系统，实现环境极简。
- **环境集成**: 全面集成 Oh My Zsh + 插件组。
- **体验优化**: 修复 RT 版首屏黑屏，统一了 MD 文件列表的 `cache` 隐藏逻辑。
- **存储优化**: 引入 `.gitkeep` 机制确保 `public/` 结构完整。
</details>

<details>
<summary>历史版本历史 (Archive)</summary>

- **2026-02-04**: 解决 cache 缓存清理残留；ExportPDF.css 改为本地加载。
- **2025-09-17**: md-editor-rt 添加 PDF 导出及 6.2.0 版本升级。
- **2025-08-30**: 增加拖拽上传支持；引入 PM2 原生启动。
- **2024-06-17**: 取代 screen/service appjs，实现 PM2 统一管理。
- **早期版本**: 实现了编辑器深度整合、自动保存及 tgz 资源打包导出。
</details>

---

## 🏗️ 核心组件致谢 (Core Credits)

本 Docker 镜像集成了以下开源生态的卓越成果：

- **[Hexo](https://github.com/hexojs/hexo)**: 高性能静态博客引擎。
- **[Editor.md](https://github.com/pandao/editor.md)** - 开源的可嵌入 Markdown 编辑器（经典版核心）。
- **[Md-Editor-RT](https://github.com/imzbf/md-editor-rt)** - 现代化的 React Markdown 编辑器（RT 版核心）。
- **[Oh My Zsh](https://github.com/ohmyzsh/ohmyzsh)** - 为容器提供极致终端体验的框架。
- **[hexo-theme-butterfly](https://github.com/jerryc127/hexo-theme-butterfly)**: 博客主题。
---

**Designed with ❤️ by [zoyo94](https://github.com/zoyo94)**

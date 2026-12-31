# 🚀 Zoyo-Hexo：深度集成的 Markdown 编辑全能系统

[![GitHub stars](https://img.shields.io/github/stars/zoyo94/zoyo_hexo?style=flat-square&logo=github)](https://github.com/zoyo94/zoyo_hexo)
[![Docker Pulls](https://img.shields.io/docker/pulls/zoyo94/zoyo_hexo?style=flat-square&logo=docker)](https://hub.docker.com/r/zoyo94/zoyo_hexo)
[![Language](https://img.shields.io/github/languages/top/zoyo94/zoyo_hexo?style=flat-square)](https://github.com/zoyo94/zoyo_hexo)
[![Node version](https://img.shields.io/badge/Node.js-%3E%3D%2020.19.0-green?style=flat-square&logo=node.js)](https://nodejs.org)

**Zoyo-Hexo** 是一个专为 Hexo 打造的深度集成创作方案。它打破了传统 Hexo 本地编辑的碎片化体验，将强大的 Markdown 编辑器（双版本支持）与 Node.js 安全后端完美结合，为您提供类似 CMS 的丝滑写作体验。

---

## 📑 目录

- [核心特性](#-核心特性)
- [技术栈与版本要求](#-技术栈与版本要求)
- [快速部署](#-快速部署)
- [访问地址](#-访问地址)
- [双编辑器与资源路径](#-双编辑器与资源路径)
- [后端 API 一览](#-后端-api-一览)
- [配置说明](#-配置说明)
- [项目结构](#-项目结构)
- [安全说明](#-安全说明)
- [开发与维护](#-开发与维护)
- [常见问题](#-常见问题)
- [更新日志](#-更新日志)
- [致谢](#-致谢)

---

## ✨ 核心特性

- **🗂️ 深度集成**：在 Hexo 博客中直接开启编辑模式，实时保存同步，改动立现。
- **📂 智能迁移**：原子级保存机制，重命名文章时自动迁移关联图片文件夹，告别冗余垃圾文件。
- **✍️ 双编辑器**：经典 Editor.md 与 React 版 `md-editor-rt` 并存，统一后端、数据互通，支持拖拽上传、实时预览、查找替换与 PDF 导出。
- **🛡️ 后端安全加固**：路径穿越校验（403）、CORS 来源收敛、上传扩展名黑名单、请求体容量限制、生产环境错误脱敏。
- **📦 一键导出**：文章与关联资源一键打包为 `.tar.gz` 下载。
- **🚀 一键启动**：`node start.js` 同时拉起 Hexo（4000）与编辑器后端（3001）；也支持 PM2 与 Docker 部署。
- **🧹 依赖干净**：`npm audit` 0 漏洞；传递依赖通过 `overrides` 收敛；`markdown-it` 系渲染器使用仓库内 `vendor/` 本地补丁版。
- **🖥️ 后端看板**：访问 `http://localhost:3001/` 即可看到接口文档与服务器监控面板。

---

## 🧱 技术栈与版本要求

| 组件 | 版本 / 说明 |
| :--- | :--- |
| **Node.js** | `>= 20.19.0`（当前验证：v26.15.1） |
| **npm** | 随 Node 自带；`package-lock.json` 为 lockfileVersion 3，npm 11/12 可直接 `npm ci` |
| **Hexo** | `8.1.2` |
| **hexo-theme-butterfly** | `5.7.3` |
| **hexo-renderer-marked** | `7.0.1` |
| **hexo-generator-index** | `4.0.0` |
| **Express** | `5.3.0`（编辑器后端） |
| **Multer** | `2.5.0`（流式上传） |
| **tar** | `8.2.3`（gzip 打包导出） |
| **winston** | `3.19.0`（后端日志） |
| **经典编辑器** | Editor.md `v1.5.0`（`editormd.min.js`） |
| **RT 编辑器** | `md-editor-rt@6.5.6`（esm.sh importmap 加载） |

> 运行环境要求 Node.js >= 20.19.0。旧版本 Node（如 14/16/18）无法保证兼容，请先升级。

---

## ⚡ 快速部署

### 1. 🐳 Docker 部署 (推荐)

`latest` 为多架构镜像（`linux/amd64` + `linux/arm64` 的 OCI index），`docker pull` 会按当前机器架构自动选择，无需区分架构 tag：

```bash
docker run -d \
  -p 4000:4000 -p 3001:3001 \
  --name zoyo_hexo \
  --restart always \
  -v ./MD_files:/Hexo-app/blog/source/_posts \
  zoyo94/zoyo_hexo:latest
```

#### Docker Compose 配置：

```yaml
services:
    zoyo_hexo:
        stdin_open: true
        tty: true
        restart: always
        ports:
            - 4000:4000
            - 3001:3001
        container_name: hexo
        volumes:
            - ./_config.butterfly.yml:/Hexo-app/blog/_config.butterfly.yml
            - ./_config.yml:/Hexo-app/blog/_config.yml
            - ./MD_files:/Hexo-app/blog/source/_posts
        image: zoyo94/zoyo_hexo:latest
```

> 镜像基于 `node:20-alpine`（Node 20.20.2），已内置完整依赖（`node_modules/`）、`pm2` 与 `hexo-cli`，**无需手动执行 `npm install`**，默认启动命令即 `pm2-runtime ecosystem.config.js`（无需覆盖 `command`）。
>
> **只挂载 `_posts` 与两个配置文件**：不要把整个 `/Hexo-app/blog/source` 挂进容器（会遮住镜像内的 `md_editor/`、`md-editor-rt/`、`source/IMG` 软链、`scripts/` 等新版文件，升级后编辑器还是旧版），也不要把空目录挂到 `/Hexo-app/blog/node_modules`（会遮住镜像内依赖）。

#### 升级镜像：

```bash
docker compose pull && docker compose up -d        # 或 docker pull zoyo94/zoyo_hexo:latest 后重建容器
```

> 重建后首次启动 Hexo 8 需要重新渲染全站，约 30–60 秒后 4000 端口才就绪（期间访问 4000 短暂 502 属正常），`docker logs <容器名>` 出现 `Hexo is running at http://localhost:4000/` 即完成。

### 2. 💻 本地运行 (开发者模式)

从 GitHub clone 后**必须先安装依赖**（仓库不包含 `node_modules/`、`public/`、`db.json`）：

```bash
cd Hexo-app/blog
npm ci          # 或 npm install，按 package-lock.json 重建依赖
node start.js
```

- `npm ci` 会按 `package-lock.json` 重建依赖，并自动装配 `vendor/` 下的本地渲染器副本（`node_modules/@upupming/hexo-renderer-markdown-it-plus` 为指向 `vendor/` 的符号链接）。
- `node start.js` 随后一并启动 Hexo（端口 4000）与编辑器后端（端口 3001）；启动后终端展示监控面板，包含健康检查与访问地址。
- 只有 Docker 镜像不需要手动 `npm ci`。

### 3. 🧩 PM2 部署

```bash
cd Hexo-app/blog
npm ci
npm install -g pm2        # 如果尚未安装
npm start                 # 等价于 pm2 start ecosystem.config.js
```

`ecosystem.config.js` 定义了两个进程：`md-editor-backend`（3001）与 `hexo-frontend`（4000），生产环境 `NODE_ENV=production`、日志级别 `warn`。

---

## 🌐 访问地址

| 模块 | 访问地址 | 功能描述 |
| :--- | :--- | :--- |
| **博客首页** | `http://localhost:4000` | Hexo 静态内容展示。 |
| **Markdown 编辑器** | `http://localhost:4000/md_editor/` | 经典 Editor.md 编辑器，实时保存与内容生产。 |
| **RT 编辑器** | `http://localhost:4000/md-editor-rt/` | 基于 React 的现代化编辑体验。 |
| **后端看板** | `http://localhost:3001/` | 接口文档与服务器监控中心。 |

---

## ✍️ 双编辑器与资源路径

| 项目 | 经典版（`/md_editor/`） | RT 版（`/md-editor-rt/`） |
| :--- | :--- | :--- |
| 核心 | Editor.md v1.5.0（`editormd.min.js`） | `md-editor-rt@6.5.6` |
| 后端地址 | `http://<当前主机>:3001` | `http://<当前主机>:3001` |
| 资源基址 | `<base>` 运行时指向 `./public/uploads/` | `<base>` 运行时指向 `./public/uploads/` |
| 新建模板 | 标题/日期/分类/标签 front-matter | 同左，支持同步日期与分类模板 |

**文件存放与链接规则（重要）**：

- 编辑器上传/保存的 Markdown 与附件统一存放在 `source/md_editor/public/uploads/`（该目录为指向 `source/_posts` 的符号链接）；RT 版使用同一后端，其预览目录 `source/md-editor-rt/public/uploads` 同样软链到 `source/_posts`。
- `source/IMG -> _posts/IMG`：`IMG` 是编辑器默认的媒体目录（上传时可切换 `destination`）。
- 编辑器插入并写入 `.md` 的图片/视频链接是**站点相对路径**（如 `IMG/xxx.png`、`<文章名>/xxx.png`），不带前导 `/`；这样 md 与资源目录一起移动、导出 `.tar.gz` 后仍然可用。
- 保存时后端会把视频引用统一重写为 `<文章名>/<文件名>`，并把媒体文件移动到文章同名目录；新建文章会同步 front-matter 的 `title`。
- Hexo 渲染阶段由 `scripts/media-relative-path.js`（`after_post_render` 过滤器）把 `<img>/<video>/<source>/<audio>` 的 `src`/`poster` 相对路径改写成站点根绝对路径（`/<文章名>/xxx.png`），裸文件名与外部链接保持原样——所以**页面显示正常，而 md 源文件保持相对路径**。
- 编辑器内预览资源时，`<base>` 指向 `./public/uploads/`，经 Hexo 静态服务读取 `public/` 下对应文件；因此 `_config.yml` 的 `exclude` **不会**排除 `md_editor/public/**` 与 `md-editor-rt/public/**`。
- 自动保存默认间隔为 **3600 秒**（`source/md_editor/index.html` 中 `DEFAULT_AUTOSAVE_INTERVAL`，可按需调整）。

---

## 🔌 后端 API 一览

后端地址：`http://localhost:3001`（所有接口的返回均为 JSON，除 `/tgz_download` 为二进制流）。

| 分组 | 方法 | 路径 | 说明 |
| :--- | :--- | :--- | :--- |
| 文件操作 | GET | `/get_md` | 获取 Markdown 文件内容（`filename`, `directory`） |
| 文件操作 | POST | `/save_md` | 保存 Markdown 及视频附件（`filename`, `directory`, `content`, `video_folder`） |
| 文件操作 | POST | `/upload` | 单文件上传（MD） |
| 文件操作 | GET | `/api/list-files` | 列出所有已管理的文件 |
| 资源管理 | POST | `/upimg` | 图片/视频附件上传（`file`, `destination`） |
| 资源管理 | POST | `/upload-folder` | 文件夹批量上传（`files`） |
| 资源管理 | POST | `/move_image` | 资源跨目录移动 |
| 系统工具 | GET | `/directory-tree` | 获取资源目录树（`directory`） |
| 系统工具 | POST | `/create_folder` | 创建新文件夹 |
| 系统工具 | POST | `/clean_hexo` | 手动清理 Hexo 缓存 |
| 系统工具 | POST | `/tgz_download` | 导出压缩打包文件（`.tar.gz`） |
| 系统工具 | GET | `/api/save-status` | 查询服务器处理状态 |
| 系统工具 | POST | `/api/check-file` | 检查文件是否存在 |

> 更多交互式说明请访问 `http://localhost:3001/` 查看内置接口文档看板。

---

## ⚙️ 配置说明

### `_config.yml` 关键项

| 配置 | 值 | 说明 |
| :--- | :--- | :--- |
| `permalink` | `:title/` | 文章固定链接（与 `marked.postAsset` 共同决定资源路径） |
| `post_asset_folder` | `true` | 文章资源文件夹（文章同名目录存放图片/视频） |
| `marked.prependRoot` | `true` | 渲染时给资源路径加上根路径 |
| `marked.postAsset` | `true` | 按文章 permalink 解析资源 |
| `relative_link` | `false` | 站点根绝对链接 |
| `skip_render` | `md_editor/**`、`md-editor-rt/**` | 编辑器目录跳过 Hexo 渲染，原样拷贝 |
| `exclude` | 9 条规则 | 仅排除 `node_modules`、日志、`.git`、`.husky`、未引用的 `editormd.amd*.js` / `editormd.js` / `src/**` 等；**保留 `public/uploads`** |

### `_config.butterfly.yml` 菜单

导航菜单已内置 `MDEditor`（`/md_editor/`）、`MDEditor-rt`（`/md-editor-rt/`）入口，`List||fas fa-list` 为下拉分组（Music、Movie）。

### 端口

| 服务 | 端口 | 位置 |
| :--- | :--- | :--- |
| Hexo 前端 | 4000 | `start.js` 的 `CONFIG.HEXO_PORT` / `ecosystem.config.js` |
| 编辑器后端 | 3001 | `start.js` 的 `CONFIG.BACKEND_PORT` / `ecosystem.config.js` |

---

## 🗂 项目结构

```text
zoyo_hexo/
├── Dockerfile                     # node:20-alpine 镜像（内置依赖 + pm2 + hexo-cli）
├── Docker-README.md               # Docker 部署专版说明
├── README.md                      # 本文件
├── .gitignore
└── Hexo-app/blog/
    ├── _config.yml                # Hexo 主配置
    ├── _config.butterfly.yml      # Butterfly 主题与菜单配置
    ├── package.json               # 依赖清单与脚本
    ├── package-lock.json          # 锁文件（lockfileVersion 3）
    ├── start.js                   # 一键启动器（Hexo 4000 + 后端 3001）
    ├── ecosystem.config.js        # PM2 进程配置
    ├── vendor/
    │   └── hexo-renderer-markdown-it-plus/   # 本地补丁版渲染器（适配 markdown-it 15）
    ├── scripts/
    │   └── media-relative-path.js           # Hexo 渲染层：媒体相对路径 → 站点根绝对路径
    ├── tools/
    │   └── upgrade.mjs                      # 依赖自动升级脚本（npm run upgrade）
    └── source/
        ├── _posts/                # 文章与文章资源（IMG/ 为默认媒体目录）
        ├── IMG -> _posts/IMG      # 默认媒体目录软链
        ├── md_editor/             # 经典版编辑器 + 后端 app.js
        └── md-editor-rt/          # RT 编辑器
```

---

## 🛡️ 安全说明

| 措施 | 说明 |
| :--- | :--- |
| **路径穿越防护** | `validateSafePath()` 将所有文件访问限定在 `source/md_editor/public/uploads` 内，越界返回 `403` |
| **CORS 收敛** | 仅允许 `http(s)://<任意主机>:4000` 来源；其他来源返回 `403` |
| **上传类型黑名单** | 拦截 `.js`、`.html`、`.php`、`.sh`、`.exe` 等 24 类可执行/脚本扩展名 |
| **请求容量限制** | JSON 请求体 10MB；Markdown 文件夹 5MB；图片/视频 50MB |
| **错误脱敏** | 生产环境不向前端返回堆栈信息 |
| **依赖安全** | `npm audit` 0 漏洞；`overrides` 收敛传递依赖；`vendor/` 修补 markdown-it v15 兼容 |

> 说明：`source/md_editor/public/uploads` 是编辑器的工作目录（符号链接到 `source/_posts`），文章原文可经 Hexo 静态路径访问属于编辑器预览与文件检查的设计行为，非漏洞。

---

## 🧪 开发与维护

```bash
cd Hexo-app/blog

npm run check                       # hexo clean + hexo generate（当前产物 443 files）
npm audit --registry=https://registry.npmjs.org   # 漏洞审计（npmmirror 不支持 audit 接口）
npm run clean                       # 清理 public/ 与 db.json
npm run build                       # 生成静态站点
npm run server                      # 仅启动 Hexo（4000）
npm run upgrade:check               # 依赖可升级检查（不改文件）
npm run upgrade                     # 依赖自动升级 + 验证 + 失败回滚
```

- **依赖升级**：修改 `package.json` 后执行 `npm install`（重新装配 `vendor/` 符号链接）；CI/部署环境使用 `npm ci` 严格按锁文件重建。
- **`vendor/` 渲染器**：`@upupming/hexo-renderer-markdown-it-plus` 2.0.2-patched.1，内联 `escapeHtml` 并提供 `lib/token-shim.js`，适配 `markdown-it@15`；根 `package.json` 通过 `file:vendor/hexo-renderer-markdown-it-plus` 引用。
- **启动器 `start.js`**：端口占用清理先发 `SIGTERM` 并最多等待 3 秒，仍未退出才 `SIGKILL`；子进程异常会自动退出并清理。

---

### 依赖自动升级

```bash
cd Hexo-app/blog
npm run upgrade:check              # 只检查可升级项（不改任何文件）
npm run upgrade                    # 升级 + 自动验证，任一步失败自动回滚
node tools/upgrade.mjs --major     # 允许 md-editor-rt 跨主版本（默认只升同主版本）
node tools/upgrade.mjs --no-rt     # 跳过 md-editor-rt
```

- **自动升级范围**：`hexo`、`hexo-theme-butterfly`、`hexo-*` 插件以及后端依赖（express / multer / tar / winston / cors 等）升到 npm registry 最新版；`md-editor-rt` 更新 `source/md-editor-rt/index.html` importmap 中 esm.sh 的版本号。
- **不自动升级**：`source/md_editor`（经典 Editor.md，上游长期停更，按约定保持原样）；`vendor/hexo-renderer-markdown-it-plus`（本地补丁版，仅在上游有新版时提示，不自动替换）。
- **自动验证**：`npm audit`；`hexo clean + generate` 产物数量与关键页面/上传映射检查；临时文章媒体相对路径渲染探针（确认 `scripts/media-relative-path.js` 仍生效）；`md-editor-rt` 导出符号（`MdEditor` / `DropdownToolbar`）与 esm.sh 可达性检查。
- **回滚**：每次升级前把 `package.json`、`package-lock.json`、`source/md-editor-rt/index.html` 备份到 `Hexo-app/blog/.upgrade-backup/<时间>/`（保留最近 5 份），验证失败时自动恢复并 `npm ci` + 重新构建。

---

## ❓ 常见问题

**Q1：本地 `node start.js` 提示依赖缺失？**
A：先执行 `npm ci`（或 `npm install`），仓库不含 `node_modules/`、`public/`、`db.json`。

**Q2：npm 11/12 提示 “blocked install scripts” 警告？**
A：属正常提示，本项目依赖不需要 postinstall 脚本，不影响运行。

**Q3：编辑器里图片/视频预览 404？**
A：确认 `source/_posts/` 下存在对应附件文件夹，并执行 `npm run check` 重新生成；编辑器预览走 Hexo 静态路径（`<base>` 指向 `./public/uploads/`）。

**Q4：端口 4000 / 3001 被占用？**
A：`node start.js` 会自动温和清理（先 SIGTERM 再 SIGKILL）；也可手动 `lsof -ti:4000 | xargs kill`。

**Q5：Docker 镜像还需要 `npm install` 吗？**
A：不需要，镜像已内置完整依赖与全局工具。

**Q6：导出压缩包是什么格式？**
A：gzip 压缩的 tar 包，文件名为 `*.tar.gz`。

**Q7：自动保存多久一次？**
A：默认 3600 秒，可在 `source/md_editor/index.html` 的 `DEFAULT_AUTOSAVE_INTERVAL` 调整。

**Q8：重建容器后 4000 端口返回 502？**
A：Hexo 8 首次启动需要渲染全站，等待约 30–60 秒即可；`docker logs <容器名>` 看到 `Hexo is running at http://localhost:4000/` 即就绪。

**Q9：升级镜像后编辑器还是旧界面、新功能没生效？**
A：多半是把整个 `source` 目录或 `node_modules` 挂进了容器，遮住了镜像内新版文件；按上文只挂 `_posts` 与 `_config*.yml` 即可（`md_editor/`、`md-editor-rt/`、`source/IMG` 软链均由镜像提供）。

---

## 📅 更新日志 (Recent Updates)

<details open>
<summary><b>🚀 2026-12-31: 依赖升级、漏洞清零与前后端优化</b></summary>

- **运行时升级**：Node.js 升级至 26.x（验证 v26.15.1），npm 升级至 12.2.3，`hexo-cli` 更新。
- **依赖全面升级**：Hexo `8.1.2`、Butterfly `5.7.3`、`hexo-renderer-marked` `7.0.1`、`hexo-generator-index` `4.0.0`、Express `5.3.0`、Multer `2.5.0`、tar `8.2.3`、winston `3.19.0`。
- **漏洞清零**：`npm audit` 0 漏洞；新增 `overrides` 收敛 `domutils` / `htmlparser2` / `parse5` / `jsdom` / `highlight.js` / `markdown-it` / `linkify-it` / `chokidar` 等传递依赖；`@upupming/hexo-renderer-markdown-it-plus` 迁入 `vendor/` 本地补丁版并适配 `markdown-it@15`。
- **安全加固**：CORS 收敛为仅允许 `:4000` 来源；上传扩展名黑名单；`express.json` 限制 10MB；完善路径穿越防护与生产环境错误脱敏。
- **编辑器优化**：经典版改用 `editormd.min.js`（163K→54K）；`ApiService` 增加请求超时（慢接口不设超时）；修复 favicon 404；导出文件名统一为 `.tar.gz`；自动保存保持 3600 秒。
- **启动器优化**：`start.js` 端口清理改为先 `SIGTERM` 后 `SIGKILL`。
- **配置修复**：`_config.yml` tab 缩进修复；`exclude` 精简；`public/` 产物优化。
- **移除冗余**：删除过时 `yarn.lock`；`npm run check` 纳入标准构建检查。
- **媒体路径修复**：编辑器写入 md 的图片/视频链接统一为站点相对路径（`IMG/x.png`、`<文章名>/x.png`），Hexo 渲染阶段由 `scripts/media-relative-path.js` 补成站点根绝对路径；保存时视频引用重写为 `<文章名>/<文件名>` 并同步 front-matter `title`；新增 `source/IMG -> _posts/IMG` 与 `source/md-editor-rt/public/uploads -> _posts` 软链。
- **依赖自动升级**：新增 `tools/upgrade.mjs`（`npm run upgrade` / `upgrade:check`），升级 hexo / butterfly / hexo-* 插件与后端依赖并更新 `md-editor-rt` importmap 版本，自动验证（audit、build 产物、媒体路径探针、esm 可达）失败自动回滚。
- **Docker 多架构镜像**：`latest` 改为 `linux/amd64 + linux/arm64` 多架构 OCI index（Node 20.20.2 / Hexo 8.1.2 / Butterfly 5.7.3 / md-editor-rt 6.5.6），`docker pull` 自动匹配架构。
- **文档**：重写 README，补齐本地运行、双编辑器、资源路径、安全说明、Docker 升级与自动升级命令。

</details>

<details open>
<summary><b>🚀 2026-04-02: v1.1.0 重构版发布 (极致镜像与体验优化)</b></summary>

- **Alpine 极致瘦身版**：镜像全量由 Debian 迁移至 `node:20-alpine`，体积骤降，显著提升了启动和构建速度。
- **Oh My Zsh 环境集成**：容器终端现已预装 `Oh My Zsh` 及其自动补全、语法高亮插件，并预置常见 Hexo 别名。
- **RT 编辑器首屏修复**：彻底解决了 `md-editor-rt` 初始化黑屏问题，现支持自动生成同步日期和分类模板。
- **文件过滤统一化**：隐藏新旧编辑器列表中的内部 `cache` 文件，保持创作区域洁净。
- **结构化控制 (Git)**：优雅实现了 `public/` 目录结构的保留但内容忽略。
</details>

<details>
<summary>历史更新记录 (Legacy Logs)</summary>

- **2026-04-01: 后端安全与架构闭环**：后端访问 `http://localhost:3001/` 即可进入全接口交互式文档与可视化监控面板。
- **路径安全锁与资产原子迁移**：重命名 MD 文件后，自动迁移其伴生资源文件夹，并执行全流程审计。
- **底层流式存储**：全量迁移至 `Multer DiskStorage` 模式，极大降低了大规模上传时的服务器内存占用。
</details>

<details>
<summary>更早的更新记录</summary>

- **2025-12-08**: Butterfly 主题升级 (5.5.2)；MD-Editor-RT 升级 (6.2.0)。
- **2025-09-17**: 为 MD-Editor-RT 引入 PDF 实时导出功能。
- **2025-08-30**: 增加拖拽上传支持；引入 PM2 进程守护。
- **2024-06-17**: 重构 Hexo 启动链路，实现单命令一键部署。
- **早期版本**: 完成了 Editor.md 的深层整合及多平台容器化映射逻辑。
</details>

---

## 🤝 致谢与开源引用 (Credits & Acknowledgments)

本项目的诞生离不开以下优秀开源项目的启发与支持：

- **[Hexo](https://github.com/hexojs/hexo)** - 快速、简洁且高效的博客框架。
- **[Editor.md](https://github.com/pandao/editor.md)** - 开源的可嵌入 Markdown 编辑器（经典版核心）。
- **[Md-Editor-RT](https://github.com/imzbf/md-editor-rt)** - 现代化的 React Markdown 编辑器（RT 版核心）。
- **[Oh My Zsh](https://github.com/ohmyzsh/ohmyzsh)** - 为容器提供极致终端体验的框架。
- **[hexo-theme-butterfly](https://github.com/jerryc127/hexo-theme-butterfly)** - 博客主题。

---

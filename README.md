# Jwz's Blog

以 Markdown 为内容源的 Vue 3 博客，同一套代码有两种部署形态：

- **GitHub Pages（纯静态）**：阅读、搜索与筛选、深浅色主题、目录与阅读进度、RSS 和 SEO。
- **VPS（完整功能）**：在静态功能之上增加 GitHub 登录、评论、点赞、阅读统计、写作台和管理后台。

文章以 Markdown 文件保存在仓库里。构建时会校验 Front Matter、资源和站内链接，并生成文章数据、RSS 和站点地图。

## 在线访问

- GitHub Pages：<https://jwz-git.github.io/Blog>
- VPS：<https://blog.jwzlab.com>

## 技术栈

| 模块 | 技术 |
| --- | --- |
| 前端 | Vue 3、Vue Router、Vite、markdown-it、highlight.js、KaTeX |
| 后端 | Node.js、TypeScript、Fastify 5 |
| 数据库 | PostgreSQL 16 |
| 部署 | GitHub Actions（Pages）、Docker Compose + Caddy（VPS） |
| 测试 | Vitest、Playwright、ESLint |

## 项目结构

```text
apps/
├── web/                # 前端
│   ├── src/pages/      # 页面：首页、文章列表与详情、关于、友链、写作台、管理后台
│   ├── src/components/ # 组件：article/ 文章、comments/ 评论、studio/ 写作台
│   ├── src/config/     # 站点信息（site.js）与服务端功能开关
│   ├── src/data/       # 友链、背景音乐列表
│   ├── src/styles/     # 设计变量（tokens.css）与全局样式
│   └── public/         # 图片、音乐等静态资源
└── api/                # 后端
    ├── src/app.ts      # 组装 Fastify 应用（插件、错误处理、路由）
    ├── src/routes/     # 接口：auth、articles、comments、admin
    └── migrations/     # 数据库结构
packages/
└── content/            # 文章解析与校验、RSS 和 sitemap 生成、写作台导出格式
content/articles/       # Markdown 文章
deploy/
├── monolith/           # 单容器镜像：PostgreSQL + API + Caddy
└── compose/            # docker compose 配置与数据库备份脚本
tests/                  # Vitest 单元测试与 API 集成测试
e2e/                    # Playwright 端到端测试
```

## 本地开发

需要 Node.js 20 或更高版本（npm 10+）。

```bash
npm install
npm run dev        # http://localhost:4000，纯静态模式，与 GitHub Pages 一致
```

只想预览 VPS 版的界面（登录入口、评论区等），不启动后端：

```bash
npx cross-env VITE_BASE_PATH=/ VITE_SERVER_FEATURES=true npm run dev
```

这时界面会出现，但接口请求会失败。要在本地跑完整功能，先启动数据库和 API：

```bash
docker run -d --name blog-db -e POSTGRES_PASSWORD=dev -p 127.0.0.1:5432:5432 postgres:16-alpine
export DATABASE_URL=postgres://postgres:dev@127.0.0.1:5432/postgres
export ALLOWED_ORIGINS=http://localhost:4000
npm run migrate -w @jwz/api
npm run dev:api    # http://localhost:3000
```

再在另一个终端启动前端，并把接口地址指向本地 API：

```bash
npx cross-env VITE_BASE_PATH=/ VITE_SERVER_FEATURES=true VITE_API_BASE_URL=http://localhost:3000 npm run dev
```

本地登录需要单独创建一个 GitHub OAuth App（回调地址 `http://localhost:3000/api/v1/auth/github/callback`），并设置 `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`、`API_PUBLIC_URL=http://localhost:3000`、`WEB_PUBLIC_URL=http://localhost:4000`；要使用写作台和管理后台，还要把自己的 GitHub 数字 ID 写进 `ADMIN_GITHUB_IDS`。

## 写文章

在 `content/articles/` 新建 Markdown 文件，文件名随意，公开地址由 `slug` 决定：`/articles/<slug>`。

```yaml
---
title: 文章标题
slug: article-slug
date: 2026-08-09
updated: 2026-08-10
type: 知识
tags:
  - Vue
  - 笔记
cover: /image/cover.png
coverPosition: center
summary: 一两句话的摘要
series: null
featured: false
draft: false
---

正文从这里开始。
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 是 | 标题 |
| `slug` | 是 | 唯一地址，只能用小写字母、数字和连字符 |
| `date` | 是 | 发布日期，`YYYY-MM-DD` |
| `type` | 是 | 分类，例如「知识」「随笔」「其他」 |
| `tags` | 是 | 至少一个标签 |
| `updated` | 否 | 最后更新日期，默认等于 `date` |
| `cover` / `coverPosition` | 否 | 列表卡片上的封面图及其对齐方式 |
| `summary` | 否 | 不写时从正文自动截取 |
| `series` | 否 | 所属系列 |
| `featured` | 否 | 预留字段，目前不影响页面展示 |
| `draft` | 否 | 草稿不会出现在生产构建里 |

- 图片放在 `apps/web/public/image/`，用 `/image/文件名` 引用。
- 链接到其他文章写 `/articles/<slug>`，不要带 `/Blog` 前缀，构建时会按部署位置自动补上。
- `npm run content:check` 会检查：必填字段、日期格式、slug 是否重复、图片是否存在，以及站内链接是否指向已发布的文章。有问题时构建直接失败，并指出文件和原因。

### 写作台

VPS 版的管理员可以在 `/write` 写文章，实时预览 Markdown，拖入或粘贴图片，并管理草稿。草稿和本地发布的文章都保存在当前浏览器里（文字在 localStorage，图片在 IndexedDB）。点「本地发布」后，可以回首页或文章列表查看效果。

公开上线时，先点「本地发布」，再点「导出上线包」。将 ZIP 解压到仓库根目录，把 `content/articles/<标题>.md` 和引用的图片一起提交到 `main`。GitHub Actions 会自动构建并更新 Pages。VPS 版需要拉取提交并重新构建容器。「导出草稿」保留 `draft: true`，生产构建会跳过这类文章。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 生成内容数据并启动前端开发服务器 |
| `npm run build:pages` | 构建 GitHub Pages 版（部署子路径 `/Blog/`） |
| `npm run build:vps` | 构建 VPS 版（根路径，开启服务端功能） |
| `npm run content:check` | 只校验文章，不生成文件 |
| `npm run lint` | ESLint |
| `npm run typecheck` | 检查 API 和内容包的类型，并校验文章 |
| `npm test` | Vitest 单元测试 |
| `npx playwright test` | 端到端测试（首次需 `npx playwright install chromium`） |
| `npm run dev:api` | 启动 API 开发服务器 |
| `npm run migrate -w @jwz/api` | 执行数据库迁移 |

API 的集成测试需要一个 PostgreSQL，设置 `TEST_DATABASE_URL` 后 `npm test` 会一并运行（测试在临时 schema 里建表，结束后删除）：

```bash
docker run -d --rm --name blog-test-db -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:16-alpine
TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:55432/postgres npm test
```

CI 会依次运行内容校验、lint、类型检查、全部测试（包括 API 集成测试）、两种构建和端到端测试。

## 部署

### GitHub Pages

推送到 `main` 后，`.github/workflows/deploy.yml` 会运行测试、以 `/Blog/` 子路径构建并发布。Pages 版是纯静态的，不显示任何需要服务端的入口；构建时会把 `index.html` 复制一份为 `404.html`，让直接打开或刷新文章地址也能正常显示。

### VPS（Docker Compose）

整个站点运行在一个容器里：PostgreSQL 存数据，Fastify 提供 `/api/*`，Caddy 负责静态文件、HTTPS 证书和反向代理。

```text
浏览器 → Caddy :80/:443 ─┬─ 静态文件（找不到时回退到 index.html）
                         └─ /api/* → Fastify 127.0.0.1:3000 → PostgreSQL
```

1. 把域名解析到服务器，并开放 80 和 443 端口。
2. 在 GitHub 创建 OAuth App，回调地址填 `https://你的域名/api/v1/auth/github/callback`。
3. 复制配置并填写：`cp .env.example .env`（各项含义见下表）。
4. 在仓库根目录构建并启动：

   ```bash
   docker compose --env-file .env -f deploy/compose/docker-compose.yml up -d --build
   ```

查看状态和日志用 `ps`、`logs -f`，停止用 `down`（命令前缀同上）。更新时 `git pull` 后重新执行第 4 步。容器每次启动都会先执行尚未应用的数据库迁移，再启动 API。

| 变量 | 说明 |
| --- | --- |
| `POSTGRES_PASSWORD` | 数据库密码，首次启动时用它初始化数据库 |
| `SITE_ADDRESS` | 站点域名，Caddy 用它申请证书；默认 `blog.jwzlab.com` |
| `API_PUBLIC_URL` | API 的公开地址，用于拼接 OAuth 回调地址；不填则无法登录 |
| `WEB_PUBLIC_URL` | 前端的公开地址，登录后跳回这里；同域部署时与上一项相同 |
| `ALLOWED_ORIGINS` | 允许跨域调用 API 的其他来源，逗号分隔；同域部署可留空 |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth App 的凭据 |
| `ADMIN_GITHUB_IDS` | 管理员的 GitHub 数字 ID，逗号分隔；每次登录时据此更新角色 |
| `SITE_URL` / `VITE_SITE_URL` | 构建时写入 RSS、sitemap 和 SEO 的站点地址 |

### 备份与恢复

```bash
BACKUP_DIR=/backups sh deploy/compose/backup.sh                         # 生成 blog-时间.sql.gz，自动清理 14 天前的备份
gunzip -c /backups/blog-xxx.sql.gz | docker exec -i jwz-blog psql -U blog -d blog   # 恢复
```

建议用 cron 每天执行一次备份，把文件同步到另一台机器，并定期在空数据库上演练恢复。升级前也先备份一次。

## API 概览

所有接口都在 `/api/v1` 下。出错时返回 `{ "error": "错误码" }`，前端据此显示中文提示。

| 接口 | 说明 |
| --- | --- |
| `GET /health` | 健康检查（会访问数据库） |
| `GET /auth/github?redirect=/path` | 跳转到 GitHub 登录，完成后回到 `redirect` 指定的站内页面 |
| `POST /auth/logout`、`GET /me` | 退出登录、当前用户 |
| `GET /articles/:slug/stats` | 阅读量、点赞数、当前用户是否已点赞 |
| `POST /articles/:slug/views` | 记一次阅读（同一浏览器每天每篇只计一次） |
| `PUT` / `DELETE /articles/:slug/like` | 点赞、取消点赞 |
| `GET` / `POST /articles/:slug/comments` | 评论列表、发表评论或回复 |
| `PATCH` / `DELETE /comments/:id` | 编辑、删除自己的评论（管理员可删除任何评论） |
| `/admin/*` | 数据概览、评论审核、彻底删除、封禁与解封（仅管理员） |

安全方面：会话 Cookie 为 HttpOnly + SameSite=Lax（HTTPS 下加 Secure），数据库只保存会话令牌的哈希；修改数据的请求会校验 Origin；每个 IP 每分钟最多 120 次请求，每位用户每分钟最多发 5 条评论；登录后只会跳回本站页面；评论按纯文本保存和展示。

## 常见问题

**VPS 版界面出现了，但接口都返回 404。** 只设置 `VITE_SERVER_FEATURES=true` 只会打开界面，不会启动 API。用 Docker Compose 启动完整服务，或按「本地开发」一节单独运行 API。

**登录后又回到未登录状态。** 检查 OAuth App 的回调地址是否与 `API_PUBLIC_URL` 一致，站点是否走 HTTPS，以及 `WEB_PUBLIC_URL`、`ALLOWED_ORIGINS` 是否与实际域名一致。登录没有完成时，页面右上角会出现提示。

**改了 `SITE_URL` 但 RSS 里还是旧域名。** 它是构建参数，需要用 `docker compose --env-file .env ...` 启动并加上 `--build` 重新构建。

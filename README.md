# 0x5E Blog

一个基于 **Notion + Elog + Hexo + GitHub Actions + Vercel** 的个人博客仓库。
站点地址：[https://bianyujie.cn](https://bianyujie.cn)

## 1. 项目概览

本仓库的核心目标是把内容生产和网站构建彻底解耦：

- 在 Notion 写作和管理文章状态
- 用 Elog 将「已发布」内容同步为本地 Markdown
- 用 Hexo 生成静态站点
- 用 GitHub Actions 自动拉取、生成摘要并提交
- 用 Vercel 托管并提供 CDN 加速

## 2. 技术栈

- 内容源：Notion Database
- 同步工具：`@elog/cli`
- 静态站点生成：Hexo `8.x`（要求 Node.js ≥ 20.19）
- 主题：`themes/brewski`（Pug + CSS + 原生 JS，不带前端框架）
- 自动化：GitHub Actions
- 部署：Vercel
- AI 摘要：DeepSeek `deepseek-flash`（带图像理解，可以看懂文章里的截图）

## 3. 目录结构

```text
.
├─ source/                     # Hexo 内容目录（文章、页面、图片、静态资源）
│  ├─ _posts/                  # Elog 同步后的 Markdown 文章
│  ├─ _data/projects.yml       # 项目页的数据（卡片列表）
│  ├─ projects/index.md        # 项目页（/projects）
│  └─ images/                  # Elog 同步后的图片资源
├─ themes/brewski/             # 博客主题
│  ├─ layout/                  # Pug 模板（projects.pug 为项目页）
│  └─ source/
│     ├─ css/theme.css         # 主题样式
│     ├─ js/theme.js           # 页面逻辑（pjax、目录、小猫咪、评论等）
│     └─ vendor/               # 第三方库本地副本（tippy、popper、nanoreset、live2d-widget、medium-zoom）
├─ scripts/
│  ├─ ai-summary-loader.js     # Hexo 渲染阶段注入摘要
│  └─ asset-helpers.js         # 给主题资源加版本号、生成小猫咪预加载列表
├─ tools/
│  └─ generate-ai-summaries.cjs# 调 DeepSeek 批量生成摘要并缓存
├─ docs/
│  └─ ai-summary-prompt.md     # 摘要提示词
├─ .github/workflows/
│  └─ sync.yaml                # 自动拉取 Notion + 生成摘要 + 提交
├─ .elog.env                   # 本地环境变量（已在 .gitignore，不提交）
├─ .elog.example.env           # 环境变量示例
├─ ai-summaries.json           # 摘要缓存
├─ elog.config.js              # Elog 同步规则
├─ _config.yml                 # Hexo 主配置
└─ vercel.json                 # Vercel 响应头与缓存配置
```

## 4. 内容发布链路

```text
Notion(状态=已发布)
  -> Elog 同步到 source/_posts + source/images
  -> AI 摘要脚本生成/更新 ai-summaries.json
  -> Hexo 读取文章 + 摘要缓存，生成 public/
  -> Vercel 部署上线
```

## 5. 本地开发调试

### 5.1 环境要求

- Node.js 20.19 以上（Hexo 8 的最低要求；CI 用的是 20.x）
- npm 10+

> 新增或修改 `scripts/` 目录下的 Hexo 脚本后，要重启 `hexo server` 才会生效；不重启的话本地预览可能渲染出错（比如文章页一直加载不出来）。

### 5.2 安装依赖

```bash
npm i
```

### 5.3 配置环境变量（本地）

在仓库根目录创建或维护 `.elog.env`（此文件不会被提交到远程仓库，可放心）。可以直接复制 `.elog.example.env` 再填写：

```env
NOTION_TOKEN=your_notion_token
NOTION_DATABASE_ID=your_database_id
DEEPSEEK_API_KEY=your_deepseek_key
```

必填项：

- `NOTION_TOKEN`：Notion 集成 Token
- `NOTION_DATABASE_ID`：Notion 数据库 ID
- `DEEPSEEK_API_KEY`：DeepSeek 接口 Key（用于生成摘要，在 <https://platform.deepseek.com> 申请）

可选项（AI 摘要）：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | 接口地址 |
| `DEEPSEEK_MODEL` | `deepseek-flash` | 模型，当前只有它同时支持图像理解和 1M 上下文 |
| `DEEPSEEK_THINKING` | `disabled` | 思考模式，`enabled` 为开启 |
| `DEEPSEEK_REASONING_EFFORT` | `high` | 思考强度，仅思考模式开启时生效 |
| `DEEPSEEK_MAX_INPUT_CHARS` | `400000` | 单篇正文最大输入字符数 |
| `DEEPSEEK_MAX_OUTPUT_TOKENS` | `1000` | 最大输出 token（思考模式下至少 8192，被截断会自动加大重试） |
| `DEEPSEEK_MAX_IMAGES` | `20` | 单篇最多送给模型理解的图片数 |
| `DEEPSEEK_MIN_SUMMARY_CHARS` | `120` | 摘要字数下限，需与提示词一致 |
| `DEEPSEEK_MAX_SUMMARY_CHARS` | `220` | 摘要字数上限，超出会重新生成一次 |
| `DEEPSEEK_TIMEOUT_MS` | `60000`（思考模式 `180000`） | 单次请求超时 |

### 5.4 运行

```bash
# 从 Notion 拉取文章到本地
npm run sync:local

# 启动本地预览
npm run server
```

### 5.5 命令解释

| 命令 | 作用 |
| --- | --- |
| `npm run server` | 清理并`启动本地预览` |
| `npm run sync:local` | 从 Notion 拉取文章到本地 |
| `npm run summary:generate` | 增量生成摘要（按哈希复用缓存） |
| `npm run summary:force` | 强制重算全部摘要（忽略缓存） |
| `npm run build` | 生成静态文件到 `public/` |
| `npm run clean` | 清理 Hexo 缓存与构建产物 |
| `npm run sync` | CI 使用的同步命令（不带 `.elog.env` 参数） |
| `npm run elog:clean` | 清空 Elog 同步内容 |

## 6. Elog 同步规则

`elog.config.js` 关键策略：

- 仅同步 `status = 已发布` 的 Notion 页面
- 输出到 `source/_posts`
- 文件名使用文章 `title`
- Front Matter 字段包含以下内容，每项说明如下：
  - `title`：文章标题
  - `date`：首次发布时间（ISO 格式）
  - `updated`：最近更新时间（ISO 格式，若无变更可等同于 `date`）
  - `permalink`：自定义永久链接，可用于指定文章访问路径
  - `tags`：文章标签列表（数组形式），用于分类
  - `ai`：是否由 AI 润色（布尔值）
  - `original`：是否为原创文章（布尔值）
- 图片导出到 `source/images`，并用 `/images` 前缀引用

## 7. AI 摘要系统

### 7.1 组成

- 提示词：`docs/ai-summary-prompt.md`
- 生成脚本：`tools/generate-ai-summaries.cjs`
- 缓存文件：`ai-summaries.json`
- 渲染注入：`scripts/ai-summary-loader.js`

### 7.2 机制

- 每篇文章会计算一个 SHA1 哈希，输入包括：脚本版本、标题、正文文本、文章里图片的内容哈希、当前模型和当前提示词
- 哈希不变时，`summary:generate` 直接复用缓存，不会请求接口
- 文章内容、配图、模型或提示词有任一变化，都会重算对应文章的摘要
- 删除文章时，会清理缓存里的孤儿项
- 使用 `npm run summary:force` 时，会无视哈希，强制全量重算
- 文章里的图片（PNG / JPEG / GIF / WebP）会一并交给 `deepseek-flash` 理解，用它来补全截图、架构图里的信息；图片超过数量或体积上限的部分会被跳过
- 摘要字数不在范围内时会自动重新生成一次；网络异常或接口 5xx 会重试，最多 3 次
- 代码块超过 2000 字符会被截断后再发送

### 7.3 渲染行为

- Hexo 在渲染前读取 `ai-summaries.json`
- 自动把摘要注入到文章对象 `ai_summary`
- 主题在文章标题下方渲染 `AI 摘要` 区块

## 8. GitHub Actions 自动化

工作流文件：`.github/workflows/sync.yaml`

触发方式：

- 定时自动触发：`cron: 0 0 * * *`（UTC，每天一次）
- 手动触发：`workflow_dispatch`（在 GitHub 仓库的 Actions 页面点击 "Run workflow" 按钮）

CI 所需的 GitHub Secrets（在仓库的 Settings -> Secrets and variables -> Actions 中添加，和 5.3 步骤中的参数一致）：

- `NOTION_TOKEN`
- `NOTION_DATABASE_ID`
- `DEEPSEEK_API_KEY`

未设置 `DEEPSEEK_API_KEY` 时，工作流不会失败，只会复用已有的摘要缓存。

## 9. 项目页

访问路径：`/projects`，导航栏里的「项目」入口。

- 数据文件：`source/_data/projects.yml`，按列表顺序渲染卡片，改完重新构建即可，不用改模板
- 模板：`themes/brewski/layout/projects.pug`
- 样式在 `themes/brewski/source/css/theme.css` 的「项目页」部分

每条数据的字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `name` | 是 | 项目名称 |
| `desc` | 否 | 项目描述，1-2 句，建议 35 字以内 |
| `link` | 否 | 点击卡片后在新标签页打开的地址，不填则卡片不可点击 |
| `icon` | 否 | 图标：站内路径（如 `/projects/earbuddy-mark.svg`）或图片地址，也可以写一个 emoji；不填显示项目名称首字 |

图标文件放在 `themes/brewski/source/` 下。显示规则：PC 一行最多 3 张卡片，窄一些两列，手机端一行一张。

## 10. 性能优化说明

- **页面逻辑独立成文件**：`themes/brewski/source/js/theme.js`，每页 HTML 从约 49KB 降到约 4KB，脚本可以被浏览器缓存
- **第三方库本地化**：tippy、popper、nanoreset、live2d-widget、medium-zoom 都放在 `themes/brewski/source/vendor/`，不再依赖 unpkg / jsDelivr，每个目录里保留了对应的 LICENSE
- **资源版本号**：`link` / `script` 引用的主题资源统一用 `asset_url()`（见 `scripts/asset-helpers.js`）输出，地址自带内容哈希（如 `theme.css?v=b820eecb`），内容一变地址就变
- **缓存策略**：`vercel.json` 里给 `/css`、`/js`、`/vendor` 设置了一年强缓存（地址带哈希，安全），给 `/images`、`/live2d` 设置了 30 天缓存
- **页面跳转（pjax）**：站内链接不整页刷新。页面空闲时会自动预取导航栏和前几个正文链接，并提前解析好；鼠标悬停在链接上也会预取。点击已预取的页面不发网络请求，直接换内容。预取与点击共用同一个请求，不会重复下载
- **小猫咪（live2d）加速**：`<head>` 里预加载 live2d 脚本、分块、模型和贴图，并行下载；手机端（宽度 ≤ 760px）不加载
- **文章目录**：PC 端是右侧的一列横条。鼠标贴近它时，离得最近的横条按距离放大，旁边只显示这一条的标题（不展开整个目录）；停顿 120ms 显示、离开 80ms 收起，点击横条滚动到对应标题。监听在 `pointermove` 上，每帧最多处理一次，目录条的位置只在初始化和窗口尺寸变化时测量一次。宽度 ≤ 1200px 时改为在文章顶部显示目录列表
- **滚动条**：全站统一为 4px 宽的浅色滚动条（页面、目录、代码块共用），样式在 `theme.css` 顶部的 `--scrollbar-*` 变量里

升级 `vendor/` 里的库：从 npm 包里取出同名文件替换；live2d-widget 的目录名带版本号（如 `live2d-widget-3.1.4`），升级时换目录，并同步修改 `themes/brewski/_config.yml` 里的 `live2d.script`。

## 11. 常见问题

### Q1：摘要脚本提示未设置 `DEEPSEEK_API_KEY`

- 确认你已经在 `.elog.env` 和 GitHub Secrets 中配置了 `DEEPSEEK_API_KEY`
- 旧的 `ZHIPU_AI_API_KEY` 已经不再使用，GitHub 上那个 Secret 可以删除

### Q2：为什么 `summary:generate` 没有新生成？

- 这是增量逻辑，哈希未变化会复用缓存
- 需要强制重算请使用 `npm run summary:force`

### Q3：Notion 文章没有同步下来

- 检查 Notion 页面状态是否为 `已发布`
- 检查 `.elog.env` 中 `NOTION_TOKEN` / `NOTION_DATABASE_ID` 是否正确

### Q4：本地预览时文章页打不开、一直转圈

- 多半是 `hexo server` 在修改 `scripts/` 或主题之前就启动了，渲染新模板时出错导致请求挂起
- 重启本地预览：`npm run server`
- Vercel 上如果构建报 Node 版本相关错误，把项目的 Node.js 版本设为 22.x（Hexo 8 要求 ≥ 20.19）

## 12. 注意事项

- 本地开发调试时，确保 `.elog.env` 文件存在且内容正确
- 线上部署时，确保 GitHub Secrets 中已添加对应变量（与 `.elog.env` 中的变量一致）
- Notion 文章中，状态确保为 `已发布`
- 改了参数、环境变量、脚本或配置，记得同步更新这份 README 和 `.elog.example.env`

---

基础模板来源：[`elog-x/notion-hexo`](https://github.com/elog-x/notion-hexo)
当前仓库在其基础上做了深度改造。

# Quartz 2.0 开发者指南

这份指南对应 React + TypeScript 前端和 Node.js + Express + SQLite 服务。先在本机验证导入，再按需接入落雪和水鱼。仓库自带曲库快照，首次启动不需要机器人、第三方密钥或曲库下载。

## 1. 在本机运行

在含有 `package.json` 的项目目录执行。建议使用 Node.js 24 LTS，最低 24.5。服务使用 Node 内置的 TypeScript 支持和 `node:sqlite`。

```sh
node --version
npm ci
npm run dev
```

打开 [本机总览](http://localhost:3000/#overview)。开发模式由 Express 挂载 Vite，前后端同源。生产构建会先执行 TypeScript 检查。切换模式前结束占用同一端口的服务。

| 任务 | 命令 | 结果 |
|---|---|---|
| 生产构建和启动 | `npm run build && npm start` | 从 dist 提供前端，保留 /api 服务 |
| 生成纯静态站点 | `npm run build:preview` | dist-preview 及 api 目录内的两个 JSON |
| 本机预览静态包 | `npx vite preview --outDir dist-preview --port 4173` | 浏览器访问终端显示的地址 |
| 单元测试 | `npm test` | 曲库、导入、评分、隔离与模拟上游 |
| 前端回归 | `node tests/browser.mjs` | 在运行中的站点上，用隔离浏览器执行操作 |

## 2. 选择部署方式

| 功能 | 完整服务 | Cloudflare 静态版 |
|---|---|---|
| 曲库、收藏、谱面预览 | 支持 | 支持 |
| 落雪、水鱼查询和写入 | 通过服务端转发 | 不提供 |
| 本地成绩和 AstroDX | SQLite 按账号或游客标识与来源分开存储 | 浏览器 localStorage 按域名与来源分开存储 |
| 备份 | 偏好设置导出 JSON，另备份数据库 | 切换域名或清理站点数据前导出 JSON |

**完整服务**　将项目和 Node 运行环境一起部署，持久挂载数据目录。生产环境使用 HTTPS 反向代理，转发同源页面和 /api。保留 Cookie 以及原始的 X-Forwarded-Proto。游客档案仅凭浏览器 Cookie 访问。已注册账号可重新登录后查询自己的档案。SQLite 使用 WAL，在线备份用 SQLite 的备份接口，或停服后复制整个数据目录。

**静态版**　Cloudflare Pages 使用构建命令 `npm run build:preview` 与输出目录 `dist-preview`。直接上传压缩包时，解压后的根目录应有 index.html。使用 Workers Static Assets 时，将 assets.directory 指向该目录即可。无需上传源码、.env、数据目录或开发者密钥。临时域名失效后，旧域名下的浏览器存储不会自动迁移。

### 环境变量

通过进程环境传入，服务不会主动加载 .env。密钥只配置在后端，避免使用 VITE_ 前缀。日志中请去除个人凭据、Cookie、上传文件和玩家标识。

| 名称 | 默认值 | 作用 |
|---|---|---|
| PORT | 3000 | 服务监听端口 |
| MAI_DATA_DIR | data | profiles.sqlite 和 accounts.sqlite 所在目录，进程必须有写权限 |
| MAI_VERSION | 按版本切换日选择 25000 或 25500 | 覆盖本地国服新曲版本阈值。静态版在构建时写入 |
| LXNS_DEVELOPER_TOKEN | 空 | 启用好友码查询，个人 API 密钥查询仍可单独使用 |
| DF_DEVELOPER_TOKEN | 空 | 水鱼公开玩家查询的可选开发者凭据 |
| HTTPS_PROXY | 空 | 服务端访问上游时的网络代理 |

## 3. 用样例验证完整 API

保持服务运行，在项目根目录另开 Bash 终端。下面的例子创建独立 Cookie 文件，先预览两条 AstroDX 成绩，再写入并回读。最后只删除这次演示创建的 ADX 档案。默认本地地址不会向任何真实玩家账号写入。

```bash
set -eu
base=http://127.0.0.1:3000/api
jar=$(mktemp)
trap 'rm -f "$jar"' EXIT
client() {
  curl --fail-with-body -sS -b "$jar" -c "$jar" -H 'X-Mai-Client: web' "$@"
}
client "$base/config"
client "$base/songs" | node -pe 'JSON.parse(require("fs").readFileSync(0)).length'
client -H 'Content-Type: application/octet-stream' --data-binary @tests/fixtures/adx-example.json "$base/import/adx"
client -H 'Content-Type: application/octet-stream' --data-binary @tests/fixtures/adx-example.json "$base/import/adx?confirm=1&name=Demo" | node -pe 'JSON.parse(require("fs").readFileSync(0)).message'
client -H 'Content-Type: application/json' --data '{"source":"adx"}' "$base/query" | node -pe 'JSON.parse(require("fs").readFileSync(0)).scores.length'
client "$base/archive/adx" | node -pe 'JSON.parse(require("fs").readFileSync(0)).scores.length'
client -X DELETE "$base/archive/adx"
```

验证时预览结果为 `count=2`、`skipped=0`、`adx=true`，查询和导出各返回 2 条，删除返回 `{"ok":true}`。样例曲目为 MarbleBlue. 和 Aegleseeker。若预览通过、查询返回 404，先检查确认请求是否带有 confirm=1，以及后续请求是否沿用同一个 Cookie 文件。

## 4. 接口约定

下表以站点根目录为基准。GET 之外的请求添加 `X-Mai-Client: web`，后端拒绝浏览器发起的跨站写请求。个人凭据仅放在 `X-Player-Token` 请求头中。所有响应为 JSON，导出时带附件下载头。静态站只提供 config、songs 对应的 .json 文件，本机档案操作由 src/preview.ts 执行。

| 方法与路径 | 请求 | 返回 |
|---|---|---|
| GET /api/config | 无 | friendCode 表示是否配置落雪开发者密钥，version 为版本号 |
| GET /api/songs | 无 | Song 数组，包含基本 ID、别名与不同谱面 |
| POST /api/query | application/json，最多 4 KB | Profile |
| POST /api/import/{source} | application/octet-stream，原始文件字节 | Preview，不写入 |
| POST /api/import/{source}?confirm=1 | 再次提交同一文件。可加 URL 编码的 name 参数，最多 30 字符 | 本地返回 message、profile，远端返回 message |
| GET /api/archive/{source} | 仅 local、adx，携带原 Cookie | 含 name、scores 的 JSON |
| DELETE /api/archive/{source} | 仅 local、adx，携带原 Cookie | 删除当前来源的档案，返回 ok |

### 查询方式

| 目标 | POST /api/query 请求体 | 凭据与范围 |
|---|---|---|
| 落雪本人 | `{"source":"lxns"}` | X-Player-Token 填个人 API 密钥，读取本人可见成绩 |
| 落雪好友码 | `{"source":"lxns","id":"123456789012345"}` | 服务端开发者密钥。返回 Best 50 和上游允许的近期记录、趋势 |
| 水鱼用户名 | `{"source":"df","mode":"id","id":"example"}` | 查询公开 Best 50 |
| 水鱼 QQ | `{"source":"df","mode":"qq","id":"12345678"}` | QQ 号用字符串传递 |
| 水鱼本人 | `{"source":"df"}` | X-Player-Token 填成绩导入 Token |
| 本地或 AstroDX | `{"source":"local"}` 或 `{"source":"adx"}` | 已登录使用 mai_session，游客使用 mai_owner |

### 上传与错误处理

- 普通文件参考 [tests/fixtures/example.json](tests/fixtures/example.json)。支持 scores、records 和数组。双谱歌曲明确填写 type，取 dx 或 standard。level_index 为 0 到 4。achievements 按百分数填写，如 100.8321。
- AstroDX 参考 [tests/fixtures/adx-example.json](tests/fixtures/adx-example.json)。只读取未加密的 JSON、raw Deflate、zlib 与 gzip。cache 使用 adx 目标。单文件上限 8 MB，解压上限 32 MB，最多 20,000 条。
- Preview.count 是合并同谱后的条数，skipped 是未匹配行数，failures 至多展示 6 个失败原因，items 最多列 3 条样例。预览不签发上传票据，确认时后端会重新解析文件。
- 确认写入 lxns 或 df 时，X-Player-Token 决定目标账号。只同步本人真实街机成绩。请求中途断开时先查上游结果，避免直接重复提交。项目测试使用模拟服务，未向真实账号写入。
- 错误体为 `{"error":"可读提示"}`。400 检查格式与目标，401 或 403 检查授权和请求来源，404 检查档案和标识，413 检查文件大小，429 等待限流窗口结束，502 检查上游。查询与导入共用每 IP 每分钟 60 次的限制，反向代理下需确认实际客户端地址的识别方式。

## 5. 扩展前端与数据模型

| 文件 | 修改入口 |
|---|---|
| src/main.tsx | 五页哈希路由、主题、弹窗、档案切换与快捷键 |
| src/Pages.tsx | Hero 玩家名牌、Best 50、曲库和成绩详情 |
| src/Charts.tsx、src/discovery.tsx | Rating 趋势、评级分布、快速搜索和收藏 |
| src/Dialogs.tsx、src/ui.tsx | 上传与查询表单、通用请求和模态框 |
| src/metal.css | 最后加载的钛银主题、玩家名牌和播放器 |
| shared/model.ts、shared/library.ts | 公共类型、曲目匹配、评分、合并与趋势 |
| server/services.ts、server/index.ts | 第三方字段适配、路由、限流与 CSP |
| server/archive.ts、src/preview.ts | SQLite 档案与静态版浏览器存储 |

**姓名框**　总览与 Best 50 复用 Hero。Profile.name 和 code 显示昵称与账号。落雪 icon 与 name_plate 的 ID 分别映射到 icon、plate，资源缺失时使用 public/dragon.webp 和 public/banner.webp。rank 为段位文本，className 为阶级展示文字。落雪 class_rank 按 UI_FBR_Class 的 00 到 25 号图标映射为 B5 至 LEGEND。缺失阶级与 0 号 B5 分开处理。可通过落雪的 [段位列表](https://maimai.lxns.net/api/v0/maimai/course/list) 核对 course_rank。未知字段请保持可选。仅当 oldTotal 与 newTotal 之和等于 rating 时才展示等号。

**成绩图标**　取自 [原插件维护者发布的 Resource CN1.55](https://github.com/Yuri-YuzuChaN/nonebot-plugin-maimaidx#配置)。按 [baka86 插件](https://github.com/baka86/baka86-nonebot-plugin-maimaidx) 的命名从 static/mai/pic/circle 取 UI_TTR_Rank_*.png，从 static/mai/pic 取 UI_MSS_MBase_Icon、UI_DNM_DaniPlate、UI_FBR_Class 三组文件，平铺到 public/ratings。评级末尾的加号对应小写 p，例 SSS+ 对应 UI_TTR_Rank_SSSp.png。FS、FSD 与 Sync 对应各自的同步图标。Insignia 组件保留图片替代文本并在图片加载失败时显示文字。素材出处在 [NOTICE](public/ratings/NOTICE.txt)，其权利独立于引擎的 MIT 许可证。

**主题**　先修改 metal.css 中的 --metal、--plate、--glassInk、--rim，再检查深色模式。大数字用背景裁切保留透明渐变，正文、状态与错误提示使用实色。手机底部导航依赖 fixed 定位，避免在其祖先节点创建额外的滤镜定位上下文。动效同时尊重系统偏好与站内「减少动态效果」。

**评分**　同谱主键由 id、type、index 组成。达成率保留四位小数。单曲 Rating 按定数、达成率和评级系数计算后向下取整，达成率计算上限为 100.5%。旧曲取 35 张、新曲取 15 张，宴会场排除在本地榜单之外。已有上游分组时优先使用上游结果。本地趋势每天保留一条 UTC 快照，最多 365 天。

**新增查分服务**　先在 shared/model.ts 扩展 Source，再实现 server/services.ts 的适配和 server/index.ts 的来源校验、查询分支与写入分支。转换成 Profile 后再提供给前端。在 Dialogs、ServerIcon 和档案切换逻辑中声明可用操作，静态版继续只接入浏览器本地档案。给新来源补充模拟测试，覆盖未知曲目、空榜、拒绝授权与请求失败。

## 6. 曲库与谱面预览

更新时先执行 `npm run catalog`，再执行 `npm run preview-index`。检查 server/songs.json 与 src/preview-index.json 的差异，跑完测试后重新构建并重启。曲库参考 [baka86 插件](https://github.com/baka86/baka86-nonebot-plugin-maimaidx) 的整合规则。本次快照有 1,615 首曲目，1,372 首匹配到 5,624 张预览谱面。快照数量与外站实时可用性可能不同。

- 示例路由为 `/#preview?song=1516&kind=dx&diff=5`。song 使用基本 ID，kind 取 dx、standard 或 utage，diff 等于内部 index 加 2。标准谱和宴会场使用原 ID，普通 DX 谱文件编号加 10000。
- src/ChartPlayer.tsx 校验索引并选谱。src/timeline.ts 使用落雪的 parseSimaiChart 和 TimingTimeline。音频时间换算为谱面毫秒时，加上引擎预置的一小节时长，再减去 firstMs。src/Scope.tsx 通过 MainRenderer.renderFrame 绘制 Canvas，并使用 ResizeObserver 适应大屏与高像素密度。镜像、统计、打击特效、播放速度与流速可以独立调整。音频加载失败时会静音继续。用户也可以打开「RainCore 播放器」。
- 引擎源码在 vendor/maimai-chart-engine，来自 [Lxns-Network 的 c51d089](https://github.com/Lxns-Network/maimai-prober-frontend/tree/c51d089593d211e877a6deaa283f2fc13ae2f739/packages/maimai-chart-engine)，保留 MIT 许可证，仅为 verbatimModuleSyntax 补充类型导入标记。引擎按需加载。更新时同步检查 ts-pattern 依赖和 public/lxns-engine-LICENSE.txt。
- [RainCore1115 项目](https://github.com/RainCore1115/Maimai-Chart-Preview) 的公开 Pages 提供 data/simai 与 data/analysis，后者用于 AWMC 物量统计。自定义 CSP 需允许 connect-src 访问 https://raincore1115.github.io ，允许 img-src 和 media-src 访问 https://assets2.lxns.net 。这些外站请求不附带查分密钥。
- 用「快乐合成器」测试双谱，标准谱 9+ 应指向 `song=44&kind=standard&diff=4`，DX 12+ 应指向 `song=44&kind=dx&diff=5`。这能检查曲库筛选、详情和播放链接是否一致。

## 7. 发布前检查

```sh
npm test
npm run build
npm run build:preview
# 以下命令要求对应站点已经启动
node tests/browser.mjs
APP=http://localhost:4173 node tests/browser.mjs
LIVE_CHART=1 node tests/browser.mjs
```

浏览器测试使用 playwright-core。默认 Chromium 路径为 /usr/bin/chromium，可用 CHROME_PATH 修改。默认用模拟谱面减少网络依赖，LIVE_CHART=1 使用在线文件。检查 390 像素和桌面宽度下的名牌、深浅色、高分数字、难度切换、音频降级与档案导出。静态站若出现空白，先核对首页引用的带哈希脚本与 api/config.json 是否来自同一批构建。

上游资料见 [落雪开发者文档](https://maimai.lxns.net/docs) 和 [水鱼接口说明](https://www.diving-fish.com/maimaidx/prober/)。公开部署时遵守各服务的使用条款与素材授权。

## 8. 从网页安装应用

生产构建支持安装为 PWA。用 HTTPS 或本机 localhost 从根路径提供服务。在 Chrome 或 Edge 中打开「设置 → 缓存与应用 → 安装应用」，在系统弹窗确认。如果浏览器尚未提供安装弹窗，按钮会给出手动安装说明。iPhone 和 iPad 用 Safari 的「分享 → 添加到主屏幕」，有「作为网页 App 打开」开关时将它开启。应用有独立窗口和主屏幕图标。临时预览到期后无法从原网址继续更新，换域名前先导出本地成绩。

安装清单位于 public/manifest.webmanifest。两种构建均由 scripts/pwa.ts 在 Vite 完成后生成 sw.js。保持 sw.js 和 HTML 可重新验证，按内容哈希长期缓存打包资源。新版安装完成后关闭旧窗口再打开。开发服务器不注册离线缓存。

首次联网加载并完成缓存后可离线打开界面、样例和曲库。静态版可读取当前浏览器本地档案。服务端档案、在线查询、授权、远程上传与在线音频谱面需要网络。scripts/worker.js 只保存公开资源和样例，私人成绩、授权接口和回调不进入离线缓存。修改公开接口时必须保留这一边界。

在构建后的站点运行 `APP=http://localhost:3000 node tests/pwa.mjs`。测试模拟安装提示及取消，检查缓存白名单和断网重启。真实安装需要用户点击系统确认。

## 9. 落雪与水鱼 OAuth

使用完整 Node 服务。在[落雪开发者平台](https://maimai.lxns.net/docs/oauth-guide)和[水鱼授权服务](https://auth.diving-fish.com/)分别登记应用。每家只需登记自己的地址，将下表域名替换为实际域名。协议、主机、端口和路径必须完全匹配。

| 服务 | 回调地址 | 查分权限 | 上传追加权限 |
|---|---|---|---|
| 落雪 | https://mai.example.com/api/oauth/lxns/callback | read_player | write_player |
| 水鱼 | https://mai.example.com/api/oauth/df/callback | prober.records.read | prober.records.write |

复制 .env.example 为 .env。OAUTH_ORIGIN 填站点来源，例如 `https://mai.example.com`。本地测试可使用 `http://localhost:3000` 并登记对应回调。LXNS_CLIENT_ID 和 DF_CLIENT_ID 分别填应用 ID。机密客户端还需配置对应的 LXNS_CLIENT_SECRET 或 DF_CLIENT_SECRET，使用 client_secret_post。只有提供方允许公开客户端时才留空密钥。未填 ID 的提供方不会启用。密钥只交给服务端环境，勿写入前端或日志。

```sh
npm run build
node --env-file=.env server/index.ts --production
```

1. GET /api/oauth/status 返回两家可用性、账号显示名、写权限和当前连接标识。POST /api/oauth/:site/start?access=read 返回授权网址，上传用 access=write。site 使用 lxns 或 df。非 GET 请求带 X-Mai-Client 头，值为 web。
2. 浏览器跳转到上游。服务端使用授权码和 PKCE S256，按浏览器 Cookie 与提供方校验一次性 state，10 分钟有效。同一浏览器对同一提供方重新发起会替换旧流程。回调成功后回到总览，授权本身不会提交成绩。
3. POST /api/query 发送 `{"source":"df","mode":"oauth"}` 或使用 lxns。上传先预览，用户确认后在原导入接口带上 X-Mai-Connection，值取当前连接标识。换号、断开或只读时拒绝写入。
4. DELETE /api/oauth/:site 清除本站连接。彻底撤销应用权限请到提供方管理授权。服务端仅在内存保存令牌，最长 12 小时，重启后需重连。提供刷新令牌时临近到期自动刷新。多实例需保持会话落在同一进程或实现共享存储。反向代理应透传 HTTPS 协议并避免记录回调查询串。

`npm test` 模拟两家授权与数据接口。正式发布前用本人测试账号验证回调、拒绝授权和只读查询，经确认后再测试写入。纯静态版没有 OAuth 回调服务。

## 10. 插件功能移植建议

参考 [baka86 插件](https://github.com/baka86/baka86-nonebot-plugin-maimaidx) 的命令与用途，合并同义指令后估计约 30–40 项玩家功能适合网页，含已有功能。约 20 项可基于现有曲库和成绩模型实现或完善。数字是产品规划估计，模块数与页面数并不一一对应。

| 优先级 | 功能 | 数据与约束 |
|---|---|---|
| 已有基础 | 多源查分、B50、曲目搜索、成绩详情、导入、谱面播放 | 按数据源明确区分全量成绩与公开榜单 |
| 第一批 | 推分建议、牌子进度、等级完成表、定数表、随机点歌 | 按新旧曲分别算入榜门槛。牌子需维护版本规则。只有 B50 时将缺失项标为未知 |
| 第二批 | B50 变化、日报周报月报、历代定数对比、个人能力分析 | 经用户同意定期留存快照，记录曲库版本。历史定数需另接可靠来源 |
| 后续 | 别名投稿与投票、好友对比、排行榜、猜曲绘与猜歌 | 需要身份、可见性设置、审核机制或音画素材许可 |

建议先在单曲详情展示达到目标分数后的 Rating 净增量，再从进度页一键进入缺口曲目的谱面预览。群管理指令可省略，机台专属操作需单独确认官方支持范围。

## 11. 组合筛选与 RainCore 分析

src/Filters.tsx 管理区间、标签与收录版本，区间包含上下界。src/Pages.tsx 对同一张谱面检查难度、定数、日版收录版本和游玩状态，预览与详情沿用匹配的谱面。成绩只覆盖当前档案返回的记录。仅有 B50 时，「无成绩」也包含未入榜的记录。曲库多选状态下「有成绩」与「无成绩」互斥。

src/ChartPlayer.tsx 按曲目 ID、谱面类型和难度请求 RainCore 的 data/analysis/{id}_{kind}_{diff}.json。src/Analysis.tsx 按 configAnalysis 实际字段展示物量、radarAxes 技巧雷达、evaluationAxes 倾向、difficultyTag 估算与 patterns 难点。仅有部分数据时隐藏缺失视图。难点按原始顺序显示，可按类型筛选或按 beat 排序。上游请求失败后可重试，播放不受影响。

RainCore 的 totalNotes、落雪播放器连击计数和曲库定数分别沿用其数据源。例如 Aegleseeker DX Master 的 RainCore 数据为 1093 Notes，落雪播放引擎显示 1084 连击。模型基准也可能与曲库定数不同。估算值不参与玩家 Rating 计算。

```sh
node tests/filters.mjs
node tests/analysis.mjs
```

前者由 Playwright 在隔离上下文提供测试档案，后者读取真实在线谱面。可用 APP 指定其他已部署站点。

## 12. 移动端成绩图标

src/inline 存放随应用加载的 23 枚评级与达成标记和 73 张示例曲绘缩略图。曲绘优先加载清晰版本，请求失败时使用内置缩略图。其他曲目按需访问落雪资源。替换 public/ratings 或 public/jackets 后，使用安装了 ImageMagick 的环境运行 `sh scripts/score-images.sh`，再重新构建。常规构建直接使用现有素材。

`node tests/mobile-scores.mjs` 拦截独立图标、曲绘请求并模拟图片解码失败，在 10 个宽度检查评级与 RA 间距。支持 APP 指定预览地址。

## 13. 设置中心

通过 `/#settings` 打开，子页使用 `?show=account`、appearance、profile、scores、player、cache。src/SettingsPage.tsx 提供设置搜索与响应式导航，src/preferences.ts 管理偏好模型。主题、收藏和首页布局可手动同步，头像仅保存在本机。缓存清理只操作本应用 Cache Storage 中 jackets 与 ratings 目录的下载资源。用 `node tests/settings.mjs` 验证保存、移动导航、播放器和展示精度。

## 14. 站内账号与会话

完整服务使用 server/accounts.ts。前端路由为 `/#login` 和 `/#register`。请求使用同源 Cookie，写请求必须带 `X-Mai-Client: web`。注册与登录使用 JSON 字段 name 和 password，用户名为 3–24 个汉字、字母、数字、下划线或短横线，密码为 10–128 个字符。登录和注册各自使用每 IP 每 15 分钟 20 次的限制。代理部署需校验转发来源并配置可信代理，避免共用出口触发限流。

| 方法与路径 | 行为 |
|---|---|
| GET /api/account | 返回 name，未登录时为 null |
| POST /api/account/code | 提交 email 和可选 captcha，注册验证码有效 10 分钟，同地址 60 秒后可重发 |
| POST /api/account/register | 邮箱注册提交 name、password、email、code。兼容用户名注册，后者按配置校验 captcha。重名返回 409 |
| POST /api/account/github/start | 提交可选 captcha，返回 url，浏览器跳转到 GitHub |
| GET /api/account/github/callback | 校验一次性 state、浏览器 Cookie 和 PKCE，按 GitHub 数字 ID 登录。访问令牌仅用于读取公开身份 |
| POST /api/account/login | name 接受用户名或已验证邮箱。认证成功后轮换会话，失败返回 401 |
| POST /api/account/logout | 注销当前会话并清除 Cookie |

密码用独立随机盐和 Node scrypt 派生。服务只保存会话随机值的 SHA-256 摘要，Cookie 为 HttpOnly、SameSite=Lax，HTTPS 下启用 Secure。会话有效期 14 天。账号档案按内部账号 ID 隔离，OAuth 连接只在对应会话有效。游客档案不会自动归并。生产部署使用 HTTPS，限制数据目录访问权限。请同时保护并备份 accounts.sqlite 与 profiles.sqlite，禁止向静态站点发布数据库、日志和 .env。

`npm test` 包含独立内存数据库的会话隔离测试。下列命令在单独的临时数据目录启动浏览器测试服务，另开终端运行 `node tests/auth.mjs`，完成后停止该测试服务。测试会创建随机账号和样例档案。

```sh
npm run build
MAI_DATA_DIR="$(mktemp -d)" PORT=3108 npm start
```

## 15. 玩家分析与上传记录

Best 50 页包含底力分析、含金量、含水量、推分推荐、等级完成表、牌子进度和练习清单。练习清单与本机曲目收藏同步。此版未实现 B50 快照。

- 底力为本站统计，取 Master 与 Re:Master 同半级定数段至少 5 张谱面、成绩中位数达到 SSS 的最高区间。只统计当前可见最佳成绩，不等同于 CRITLOG 六轴估计。
- 含金量沿用 baka86 插件的拟合难度减定数，含水量取相反数。水鱼 chart_stats 按标准谱 ID 或 DX ID 加 10000 取 fit_diff，未匹配的记录不纳入分母。通过 node scripts/fit.mjs 更新公开统计快照，重新构建后生效。
- 推分按 B35 与 B15 独立计算下一个有收益的达成率门槛。未入榜的谱面按替换最低分计算，多个推荐的收益不能直接相加。牌子按整合曲库中日版收录版本和常规条件估算，未校正地区差异和特殊例外。
- GET /api/uploads 分页返回当前账号或游客的提交批次，before 参数填上一页末尾的 id。GET /api/uploads/{id} 获取上传时的成绩和原最佳达成率。写入本地档案与批次在同一事务内完成。删除本地或 ADX 档案会删除对应批次。远端只在上游成功响应后记录本站提交，不能据此判断上游最终入库的条数。上传前应告知用户此保留策略。旧版上传无历史可回溯。
- 静态预览将批次与档案一起保存在当前域名的 localStorage。容量不足时保留原档案并提示写入失败。导出成绩 JSON 仅含合并后的最佳成绩。生产数据库备份包含全部批次。

## 16. 练习、报告与统计口径

- src/Planner.tsx 和 shared/planner.ts 按新旧曲分别重排 B15、B35。同谱只取最佳，优先选择差距较小、拟合难度较低、预计收益较高的候选。自动规划采用贪心排序，不保证全局最优。
- src/axes.json 保存 [CRITLOG](https://critlog.me/en/maimai/songs) 公开谱面投票与分段统计。本次 421 张谱面。六轴按同 Rating 分段中位数与四分位差估计相对表现，按投票量加权，计算相对个人平均的关联，至少匹配 35 张才展示。50 是中性值。样本偏向高难曲，结果只用于练习参考。
- 国服牌子按合并版本、落雪在库过滤表和目标标记估算。scripts/catalog.ts 同步生成 src/inactive.json。特殊例外、临时撤曲和更新延迟可能与机台不同。
- 日、周、月和年度报告只统计档案中带时间的可见记录。按本地日历归类，同谱同时间去重，超过 30 分钟的间隔不计入估算时长。上传增量单独按保留批次统计。没有完整流水时不能推断全年真实游玩次数。轻量分享图由浏览器 Canvas 生成，不保存 B50 快照。
- src/Scope.tsx 用谱面时间线做 AB 回放、逐帧定位和小节换算。备注存在本机。难点标记相对最后一处难点排布，点击按节拍定位并提前约两秒。音源起拍和上游解析差异可能需要手动微调。

## 17. 服务端接口

除插件接口外，私有数据使用站内会话或受支持的访客 Cookie。写请求设置 X-Mai-Client 为 web。账号管理使用 JSON。账号与权限详见 server/community.ts，所有时间范围使用 ISO 8601。

| 方法和路径 | 行为 |
| --- | --- |
| GET /api/site、GET /api/me | 站点公告和注册状态、自己的设备与好友 |
| POST /api/security/{action} | bind、verify、recover、reset、password、revoke、profile、friend、remove、key、unkey、delete |
| POST /api/admin | 管理员 read、block、site，最近 20 条非预期错误仅保留类型和时间。上游显示进程最近一次请求的 HTTP 状态，0 表示连接失败 |
| GET /api/board、POST /api/battle | 已登录可查看自愿公开的本地 Rating 前百。互加好友后提交 name 比较双方本地共同谱面 |
| GET /api/usage | 批次数、明细 JSON 字节数及容量配置 |
| GET /api/changes/{source}?from=...&to=... | 左闭右开区间内有增量数据的上传批次汇总 |
| GET /api/track/{id}/{type}/{index} | 当前档案所有来源最近 100 批中的匹配项，type 使用 standard 或 dx |
| DELETE /api/uploads/{id} | 删除自己的批次，不回滚档案最佳和上游记录 |
| GET /api/v1/scores/{source} | 插件只读接口，local 或 adx，返回 scores 数组 |

在账号设置中生成插件密钥，密钥只显示一次。示例从环境变量读取，不要把密钥放进 URL、浏览器构建或公开日志。

```sh
curl -fsS -H "Authorization: Bearer $MAI_KEY" https://mai.example.com/api/v1/scores/local
```

每个账号仅一把密钥，重新生成、撤销或改密使旧密钥失效。账号和档案分库存储，备份不包含会话、邮箱验证码与插件密钥。服务器仅同步站内本地和 ADX 档案、社交及账号资料。展示偏好和区间收藏保留在设备上。

测试使用 npm test，覆盖模拟邮件、Turnstile、关系权限、上传隔离和收益计算。浏览器回归使用 APP 指向隔离生产构建，运行 tests/browser.mjs、practice.mjs、settings.mjs、auth.mjs、filters.mjs、mobile-scores.mjs 和 pwa.mjs。不要在真实用户库运行写入测试。

## 18. 别名、游玩次数与专项练习

完整版首次启动在账号库中创建 alias_proposals 与 alias_votes。GET /api/aliases 返回 logged 和 rows。登录后可向同一路径 POST JSON，使用站内会话和 X-Mai-Client 请求头。

| 操作 | 请求体 |
| --- | --- |
| 提案 | `{"action":"propose","songId":47,"alias":"示例名称"}` |
| 投票或撤票 | `{"action":"vote","id":12}` |
| 删除本人提案或管理员删除 | `{"action":"delete","id":12}` |

每个账号每案一票，作者默认投票。至少三张有效票时 accepted 为真。客户端在应用启动、窗口重新获得焦点以及投票变动后刷新，按曲目 ID 合并进内存曲库。封禁用户的提案与投票不计入。静态预览仅保留内置别名。

累计次数通过 play_count、playCount 或 pc 读取，也支持 userMusicDetailList 机台明细。按谱面合并时保留最大累计值，本站 JSON 导出使用 play_count。对查分服务的上传不增加该字段。近期榜仅统计 recent，同谱同时间去重。

专项练习使用 CRITLOG 快照，选取对应轴值至少为 1 且有投票的谱面，按轴值与票数降序。个人样本至少 35 张才默认选择相对弱项。缺少同 Rating 段数据时不计算差距。

使用临时本地数据库运行 APP=http://localhost:3148 node tests/alias-ui.mjs。该测试创建三个账号，验证用户提案通过投票后可以搜到曲目。

## 19. 实验室与插件功能移植

路由为 `/#lab`。命令参数使用 `#lab?show=` 加 encodeURIComponent 的结果，例如 `/#lab?show=ap50`。加号编码成 %2B。入口 src/Lab.tsx 按需加载。客户端只做命令解析和站内跳转，未知指令作为曲名搜索，不执行代码。README.md 收录可用命令。

- src/LabSearch.tsx 在整合库中检索。相似谱面为基于已有元数据的近似推荐。scripts/catalog.ts 从水鱼、落雪、Miruku 补齐谱师和物量，并按版本顺序保留日版定数发生变化的节点。历史变化图横轴为节点次序。无法匹配的谱面无历史，不以当前定数反推往期数据。
- shared/lab.ts 中 noteStats 读取 TAP、HOLD、SLIDE、可选 TOUCH、BREAK 数量。按 1、2、3、1、5 加权，单个 TAP GREAT 损失为 20 除以总权重的百分点。其余均完美时，有 BREAK 的理论上限为 101%，没有时为 100%。网站展示等效容错与 DX 星数门槛，未模拟所有 BREAK 判定组合。
- shared/labRank.ts 按谱面 ID、类型、难度去重，支持分组 B50 或不分组 A50。相邻评级按一档计算。寸止与锁血以万分之一百分点比较，正好达标仅归锁血。合作榜在两份已有档案上选每张谱面的最高单曲 Rating，展示结果由档案完整度与版本决定。
- src/PracticeRoute.tsx 以账号、来源和玩家标识区分本机路线，保存谱面键、目标和分组。成绩更新后重新计算，缺失的谱面不会自动达标。周报从本地周一零时开始，月报从当月一日零时开始。
- /api/uploads 支持 paged=1、source、from、to、before，先按归属、来源及 [from,to) 上传时间过滤，再按批次 ID 倒序分页。新格式返回 rows、more。未传 paged=1 的旧客户端仍收到数组。

### 谱面印象

完整版启动时自动在账号库创建 impressions 与 impression_likes。GET /api/impressions/{id}/{type}/{index} 可公开读取，返回 logged 和 rows，每条主帖附最近 5 条回复，最多 30 条主帖。POST 同路径需要站内会话和 X-Mai-Client 请求头。正文以纯文本展示，限 1–200 个字符。

| 操作 | JSON 请求体 |
| --- | --- |
| 发帖 | `{"action":"write","text":"副歌开头注意换手"}` |
| 回复主帖 | `{"action":"write","parent":12,"text":"谢谢提示"}` |
| 切换点赞 | `{"action":"like","id":12}` |
| 删除 | `{"action":"delete","id":12}` |

作者与管理员可以删除帖子。删除主帖级联删除回复和点赞，注销删除账号关联内容。封禁会隐藏该用户内容，并撤销设备会话、插件密钥和待验证的邮件码。上线前明确社区规则，安排管理员处理不当内容。静态预览不提供此服务。

### 回归

运行 npm test、npm run build 和 npm run build:preview。以 APP 指向隔离测试服务，分别执行 node tests/lab.mjs 和 node tests/drills.mjs。前者检查实验室、指令路由及固定目标，后者使用合成谱面验证分段练习。其余浏览器测试见第 17 节。

## 20. 生涯、模拟与玩家空间

### 成绩时间与版本

- 导入预览中的 `duplicates` 是有效记录数减去不同谱面数，跳过的无效项另计。导出本地 JSON 时保留时间来源。`Score.timeSource` 的 play、last、upload 分别表示游玩、最后游玩、上传。旧档案缺少时间来源时沿用原有时间，无法回溯识别过去混入的上传时间。
- `shared/career.ts` 按本地日期聚合，同谱同刻去重。上传时间不计出勤。用户可手动补充当前 local 或 adx 档案最近五批、合计最多 6000 条明细。曲线来自档案实际提供的趋势点。
- `npm run catalog` 同时生成 shared/editions.ts 与 server/songs.json，必须一起提交。Chart.editions 按版本列表下标保存有明确记录的定数。版本模拟从日版 DX 开始，用该发行批次的首发谱面组成 B15，较早谱面组成 B35。缺失值可选排除，估算时使用当前成绩定数。换代模型将两组并入旧曲前 35，忽略新收录、下架及未来定数变化。
- 随机段位只在当前页面保存判定，按配置扣血，存活且还有下一曲才回复。TAP 理论达成率假设其他音符满分，GREAT、GOOD、MISS 分别损失普通 TAP 基础分的 20%、50%、100%。

### 账号接口

以下接口接受 JSON POST。除读取分享空间外均需同源登录会话。客户端使用 src/ui.tsx 的 request，并传入 x-mai-client 请求头。

| 路径 | 操作 | 数据范围 |
| --- | --- | --- |
| /api/social | publish、revoke、activity、feed | 分享链接独立于排行榜。好友动态需主动开启，仅显示开启后的本地上传摘要 |
| /api/space | token | 通过 URL 片段传到页面，再在请求体中提交。默认公开用户名和签名，scores 为 true 时额外公开本地 Rating 与最佳成绩，不含时间和好友码 |
| /api/challenges | create、list、remove | 仅互关双方，每对最多 20 项，解除关系清空 |
| /api/workspace | save、read、delete | 每个账号一份配置，保存时 data 仅取 theme、accent、dashboard、favorites。无副本时返回 JSON null |

启动时自动建表。升级前按 DEPLOY.md 备份，恢复副本时分享链接与会话一起失效。静态版不提供站内社交或配置云同步。使用隔离数据目录运行 npm test、npm run build、npm run build:preview，再将 APP 指向本地测试服务，运行 node tests/lab.mjs、node tests/season.mjs 和 node tests/studio.mjs。

## 21. 节奏时间轴与练习诊断

`src/timeline.ts` 用谱面引擎解析后的毫秒事件减去含首拍偏移的前置小节时间，输出与播放器同源的秒数。`shared/research.ts` 的 rhythm 将整首按时长向上取整切成等宽时间窗，最多 100 格。密度为起点数量除以窗口秒数，长押尾和播放区间外事件不计。同刻事件各计一次。显示值始终按原速计算。最后一格包含播放结束时的游标。

`src/Scope.tsx` 使用播放器的同一时间状态绘制游标、当前格、已播放区域和读数。高亮只在跨格时更新，进度可点击、拖动或通过键盘调整。相同峰值取第一格。研究室使用 profileSegments 按用户选择的秒数分段，末尾不足一秒并入前段，按实际秒数归一化。两个视图的窗口长度可能不同，因此峰值位置可能不同。

`shared/planner.ts` 的 axisEvidence 使用雷达图同一组有效样本，只统计所选轴值至少 1 的成绩。按同 Rating 段中位数减去个人达成率升序排列正差值，给出最多三个目标。相同谱面可覆盖多个方向。定数表沿用本站曲库，牌子完成度仅供参考，连击和同步攻略顺序用达成率近似。

本地构建后，将 APP 指向隔离的测试服务，依次运行 node tests/rhythm.mjs、node tests/drills.mjs、node tests/goal.mjs、node tests/studio.mjs。节奏测试使用合成的 20 秒与两分钟以上的谱面，拦截外部资源，可设置 CAPTURE 为截图目录。运行 npm test 覆盖时间窗边界、空拍、长押、定数表和诊断逻辑。

## 22. 训练与双谱对照

- shared/coach.ts 为每日曲单，按日期、换组序号和个人数据选曲。shared/coachTarget.ts 为目标模式。每选一首后重算 B35 和 B15 门槛，优先选择预计收益较高且达成率差距小的候选。若六首仍不足，会再试一轮按最大收益选曲。结果属于启发式估算，不保证全局最优。
- shared/recap.ts 使用曲目、谱种和难度对齐开练前与当前最佳。勾选不改变成绩。页面上的 Rating 变化包含曲单外的成绩。训练和复盘按账号、档案分开存储，本地及 ADX 按来源区分，改名不丢记录。删除档案时尝试清理当前浏览器的相关训练数据。
- shared/bottlenecks.ts 使用最近六批、合计最多三万条上传明细。自当前最佳首次出现后，只有在至少两次观察到游玩次数或游玩时间增加且有效游玩时间跨度达到七天时，才提示疑似瓶颈。
- src/Scope.tsx 的双谱共用同一个媒体时钟和谱面文件，各自按谱面时间线换算拍数。对照加载失败不影响主谱。src/HandNotes.tsx 按时间、事件种类、键位和同刻序号区分标注。手序保存在当前浏览器，未上传。
- 用 npm run build:preview 生成静态版，将 APP 指向静态站点。依次运行 node tests/coach.mjs、node tests/coachImport.mjs、node tests/duo.mjs、node tests/tempo.mjs 和 node tests/hands.mjs。各测试使用独立浏览器上下文和合成数据。

# maiPulse · 舞萌 DX 查分器

[生产部署指南](DEPLOY.md) · 单机 Docker Compose、Caddy HTTPS、备份与恢复

[开发者指南](DEVELOPER.md) · [设计灵感](DESIGN.md)

从零编写的 React、TypeScript、Express 和 SQLite 应用。建议使用 Node.js 24.5 或更新的 24 LTS。运行时使用内置 SQLite，数据目录应持久化。

```sh
npm ci
npm run build
npm start
```

默认端口为 3000。开发使用 `npm run dev`，自动化测试使用 `npm test`。在默认端口运行应用后，可用 `node tests/browser.mjs` 在独立浏览器中验证主要流程。可通过 CHROME_PATH 指定 Chromium。

## 连接和上传

- 落雪个人成绩使用个人 API 密钥。按 [LXNS 文档](https://maimai.lxns.net/docs/api/maimai) 调用个人玩家与成绩接口。部署时设置环境变量 `LXNS_DEVELOPER_TOKEN` 并重启，可开启好友码、上游 Best 50、最近游玩和趋势查询。可见范围受玩家授权控制。
- 水鱼支持用户名或 QQ 查询 Best 50，也支持用成绩导入 Token 读取或上传个人成绩。可选环境变量 `DF_DEVELOPER_TOKEN`。上游服务可能限制第三方访问，线上写入请先核对目标账户。两个服务的个人凭据仅在本次请求中转发。请使用可信的 HTTPS 部署。
- 选择「上传成绩」，选定目标后拖入文件，核对匹配结果后再确认。支持落雪 scores、水鱼 records 或 JSON 数组。参见 [格式示例](public/example.json)。只提交本人真实街机成绩到对应查分器，勿提交示例数据。
- AstroDX 单独存档。Android 通常位于 Android/data/com.Reflektone.AstroDX/files/cache，iOS 位于「文件 → 我的 iPhone → AstroDX」。支持未加密 JSON、raw Deflate、zlib 和 gzip，不支持加密 cache。参见 [ADX 示例](public/adx-example.json)。双谱曲目可用 [DX]、[ST] 或 [SD] 标记。无法识别的曲目会在预览中提示。每次最多 8 MB，解压上限 32 MB。
- 本地和 ADX 档案放在服务端 data/profiles.sqlite，可用 MAI_DATA_DIR 自定义。已登录时按账号隔离，游客模式按浏览器 Cookie 隔离。在设置中可导出或删除当前档案。清理 Cookie 前请备份。首页默认显示独立的虚构示例数据。真实查询缺少历史数据时图表显示空状态。
- 第三方接口已做模拟测试，未使用真人账户测试写入。首次部署应先用自己的账户验证授权和同步结果。

## 曲库

依照 [baka86 插件](https://github.com/baka86/baka86-nonebot-plugin-maimaidx) 主分支 435fb57 的整合规则重新实现数据构建。水鱼为主，落雪补缺，Miruku 补充谱面和定数，otoge-db 补充编号。标准谱与 DX 谱在同一基本 ID 下分开存放，宴会场不计入 Rating。别名取自落雪和 Miruku。曲库快照随源码提供，执行 `npm run catalog` 重新拉取，成功后重启服务。仓库不需要接入机器人或读取其配置。

国服以北京时间 2026 年 12 月 16 日 07:00 为版本切换点，此后按 PRiSM PLUS 和 CiRCLE 计算本地新曲。ADX 按 MAGiCAL 计算新曲。上游直接提供榜单时优先显示其分组。部分地区、历史定数和自制谱可能与实际游戏不同。重新生成曲库后需重新导入已存档成绩才能更新其定数。

## 谱面预览

导航栏「谱面预览」可以直接切歌，也可以在成绩详情中选定一张谱面后点播放。按 `/` 或 Ctrl / Cmd + K 搜索曲名、曲师、别名或 ID。收藏、深色模式、Best 50 视图和减少动效偏好保存在当前浏览器中。

站内播放器按需加载 [RainCore1115 / Maimai-Chart-Preview](https://github.com/RainCore1115/Maimai-Chart-Preview) 的公开 Simai 谱面和 AWMC 分析数据，音频由落雪提供。站内 Canvas 使用 [Lxns-Network 的谱面引擎](https://github.com/Lxns-Network/maimai-prober-frontend) 绘制，支持镜像、流速、打击特效与统计开关。保留 RainCore 播放器入口。详见 [引擎许可](vendor/maimai-chart-engine/LICENSE) 和 [插件图标来源](public/ratings/NOTICE.txt)。网络要求和数据格式详见开发者指南。

本次快照包含 1,615 首曲目，其中 1,372 首匹配到 5,624 张预览谱面。目录匹配不保证每张谱面的音源或分析始终可用。更新曲库后依次执行 `npm run preview-index`、`npm run build`，再重启服务。仅更新预览目录时可跳过曲库下载。

## Cloudflare 静态预览

执行 `npm run build:preview`，将 dist-preview 目录内容发布到静态站点的根路径。Cloudflare Pages 可直接使用此构建命令与目录，也可上传静态压缩包。站点使用哈希路由，刷新详情链接时无需配置重写。

静态版提供示例档案、曲库、谱面预览和本地文件导入。在「上传成绩」中可试用示例文件。浏览器在本机解析文件，并按域名将本地成绩与 AstroDX 成绩分开存放。更换域名或清理站点数据前，请在偏好设置中导出 JSON。静态版没有远程服务密钥输入和网络查分功能。完整接口需运行本文开头的 Node 服务。

浏览器测试默认使用隔离上下文与内置样例，不需要真实账号。用 `APP=http://localhost:4173 node tests/browser.mjs` 可测试另一个端口上的静态版。设置 `LIVE_CHART=1` 可连到在线播放器验证谱面分析和画布，默认测试会模拟第三方请求。

## 视觉素材

站点标志为独立绘制的 SVG。主横幅为本项目生成的插画。默认白龙头像基于用户提供的角色参考图生成，游戏账号提供有效头像时优先展示该账号的头像。曲绘来自 LXNS 游戏资源服务，少量示例缩略图随应用附带，其他曲绘按需加载。音乐、曲绘和角色设计的权利归各自权利方。详见 [LXNS 开发者指南](https://maimai.lxns.net/docs/developer-guide)。

## 安装与账号授权

生产版支持「设置 → 缓存与应用 → 安装应用」。iOS 使用 Safari 分享菜单添加到主屏幕。完整服务可配置落雪和水鱼 OAuth，见[开发者指南第 8 至 10 节](DEVELOPER.md)。

## 站内账号和设置

打开 `/#register` 注册，或从「设置 → 账号与数据」进入登录页。本站使用独立的用户名和密码，不需要填写落雪或水鱼密码。登录后选择本地档案或 AstroDX 即可读取同一账号在该服务器上传的成绩。游客档案与账号分开，若需迁移，先导出 JSON 再登录导入。管理员配置 Resend 后可绑定邮箱和找回密码。

设置中心位于 `/#settings`，含账号与数据、外观与动效、个人资料、成绩显示、谱面播放器及缓存与应用。头像、昵称和界面偏好保存在本浏览器，同一浏览器的不同账号会共用这些展示设置。

静态部署只能预览登录和注册页面。需要真实账号功能时请部署完整 Node 服务并持久化数据目录。

## 1.5 使用入口

- 总览可调整卡片，按本机日期生成今日出勤与年度报告。手机上可下拉刷新本地档案，成绩行左滑或长按松开可收藏。
- Best 50 中可使用六维底力、拟合难度、推分模拟、国服牌子和匿名 PNG 分享。网格支持双指放大。
- 成绩详情可按来源对比本次浏览加载过的档案，查看上传走势。上传记录可按来源和日期筛选已加载批次，导出和删除单批明细。
- 谱面预览中可选择难点跳转，设置 AB 循环、跳至小节、逐帧练习和保存左右手备注。
- 登录后在设置的账号与数据中管理会话、安全、签名、排行榜、好友及只读插件密钥。排行榜默认关闭。管理员配置、可选服务和自动化参见 DEPLOY.md。

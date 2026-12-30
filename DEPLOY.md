# Quartz 2.0 单机生产部署

推荐 Ubuntu 24.04 LTS，2 核 4 GB，40 GB SSD。部署脚本需要 util-linux 提供的 flock。使用 Docker Engine 和 Compose V2（建议 2.24 以上）。本项目使用单实例 SQLite，不要横向复制 app。首次上线前检查素材使用权、上游服务条款与隐私告知。

## 从预览版升级

保留原来的 Compose 项目名、`.env`、数据卷和备份卷。在旧版本上先执行 `sh scripts/backup.sh` 并记录快照名和原提交。确认两份数据库都在原数据卷内，再更新代码。新建空目录会被视为首次安装，务必核对挂载路径。若已有文件只剩一份，服务拒绝启动。检查挂载或按第 3 节恢复，切勿删除另一份数据库。

`sh scripts/deploy.sh` 使用互斥锁，先构建并运行测试，更新前对运行中实例备份，等待健康检查，再核对容器内首页和 API 版本。失败后检查日志，必要时使用旧提交的镜像与原卷恢复服务。程序不会自动覆盖数据卷。公开域名还需按下方命令单独核对。

直接运行 Node 时，在项目根目录构建并设置绝对路径 `MAI_DATA_DIR`，以无特权用户执行 `npm start`，数据目录必须位于每次发布都会保留的位置。缺省目录为工作目录下的 data。生产模式会检查 dist/index.html 版本。请使用进程管理器并预留至少 70 秒的停机宽限期。仅反向代理可访问服务端口时才可启用 TRUST_CADDY=1。

## 1. 上线

将域名的 A 记录指向服务器。仅在服务器具备 IPv6 时设置 AAAA。放通 TCP 80、443，可选 UDP 443。保留自己的 SSH 登录通道。建议 Cloudflare 首次使用仅 DNS 模式，Caddy 自动签发和续期。开启橙云需另行配置受信 Cloudflare 网段与真实 IP，否则多个用户可能共用同一限流额度。回源加密使用 Full (strict)，禁止缓存 /api/*。

服务器需要有该私有仓库读取权限。也可以上传源码 ZIP 并解压，直接从复制配置开始。

```sh
git clone https://github.com/project-baka86/rain-sequence.git
cd rain-sequence
cp .env.example .env
chmod 600 .env
nano .env
sh scripts/deploy.sh
docker compose logs --tail=50 app caddy
```

只需将 DOMAIN 改为实际域名，例如 mai.yourdomain.com，不带协议、路径或引号。Compose 自动以 https 和此域名构造 OAUTH_ORIGIN，.env 中的 localhost 值仅用于直接运行 Node。第三方密钥可暂时留空。不要把 .env 发给他人或提交到 Git。应用容器以非 root 用户运行，只有 Caddy 暴露公网端口。不要单独暴露 3000，TRUST_CADDY 仅适合前方有一层可信代理的部署。

```sh
curl -fsS https://mai.yourdomain.com/healthz
curl -fsS -H 'Cache-Control: no-cache' https://mai.yourdomain.com/ | grep application-version
```

从 2.0.0-preview.29 起，健康检查返回的 version 是运行中服务的包版本。将其与首页 application-version 和目标提交的 package.json 对照。也可以在「偏好设置 → 缓存与应用」点击「核对服务器版本」。版本号相同不能证明提交 SHA 相同。旧服务只返回 ok 时，仍须检查首页及部署日志。

本次发布预期返回 `{"ok":true,"version":"2.1.0"}`。用浏览器检查 /#register、/#login、/#scores、/#best 和 /#settings。先用测试账号把 tests/fixtures/example.json 上传到本地档案，检查上传记录、导出以及重新登录。邮箱验证与密码重置需单独配置，正式开放注册前建议在入口加注册频率和请求体限制，监控磁盘容量。

落雪、水鱼需分别登记回调 https://你的域名/api/oauth/lxns/callback 与 https://你的域名/api/oauth/df/callback，再配置客户端 ID 和密钥，详见 DEVELOPER.md 第 9 节。重启会清除内存中的第三方连接。

## 2. 备份与升级

```sh
sh scripts/backup.sh
docker compose exec -T app ls /app/backups
```

使用 SQLite 在线备份分别复制账号与档案库，执行完整性校验并清除备份中的会话。两个文件按顺序复制，建议低峰期运行。独立 backups 卷保留最近 14 批。Compose 默认开启 AUTO_BACKUP=1。启动后和每小时检查一次，当 UTC 当天没有快照时执行备份，失败会记入服务日志并在下次检查重试。直接运行 Node 时需显式开启，指定已创建且可写的 BACKUP_DIR。使用独立定时备份时可设置 AUTO_BACKUP=0。请监控最新快照日期和日志中的 Quartz backup failed。备份会移除登录会话、验证码、插件密钥和分享链接，还原后须重新登录并重新创建这些授权。

备份含密码派生值、游客标识与个人成绩，请定期加密复制到异机并限制权限。同机卷不能防止整机丢失。更新使用 git pull --ff-only 后运行 sh scripts/deploy.sh，脚本会先备份运行中的服务。避免 docker compose down -v。若修改 Caddyfile，执行 docker compose restart caddy。

## 3. 恢复演练

先记录当前 DATA_VOLUME（默认 records）。用输出的批次名替换下方 SNAP。只恢复到空的 restored 卷，保留原卷。恢复脚本拒绝非空目标。再次演练可在 compose.yaml 的 volumes 增加新的空卷名。

```sh
SNAP=替换成备份批次名
docker compose stop app
DATA_VOLUME=restored docker compose run --rm --no-deps app node server/backup.mjs restore "$SNAP"
```

成功后在 .env 追加或修改 DATA_VOLUME=restored，再执行 docker compose up -d --wait。重新登录并核对档案与历史记录。恢复失败时保持原 DATA_VOLUME 并重新启动。还原后签发过的登录会话不再有效。

## 4. 排查

请求错误会返回 400、413 或 415。内部失败返回 500，数据库忙或磁盘异常可能返回 503 并提供 Retry-After。可凭页面上的错误编号检索容器日志中的 requestId。对远端成绩写入，遇到超时或失败时应先查询上游确认结果，再决定是否重试。请勿在问题报告中粘贴 Cookie、令牌、验证码或成绩文件。


- 构建阶段需能访问 Docker Hub 和 npm。企业代理环境使用受信任的 CA，不要关闭 TLS 校验。
- 启动异常先看 docker compose ps 和 docker compose logs --tail=100。监控磁盘剩余空间、备份状态和 /healthz。健康检查失败仅标记 unhealthy，进程退出由重启策略处理。
- 当前静态 Pages 版本没有后端服务。部署完整站点请使用仓库根目录的 Compose 配置。

## 5. 可选配置与权限

下列设置在 .env 中填写，修改后执行 `docker compose up -d --wait` 重建容器。留空即可使用基础账号和成绩功能。

| 参数 | 用途 |
| --- | --- |
| ADMIN_ACCOUNT_ID | 先注册自己的账号，在「设置 → 账号与数据 → 账号安全」复制内部 ID。只授予该 ID 管理权。重新登录后进入管理后台，可搜索、封禁、暂停注册、发布公告和查看运行信息。管理员注销前先移交权限。 |
| GITHUB_CLIENT_ID、GITHUB_CLIENT_SECRET | 在 GitHub OAuth App 中获取，两项一起填写。留空隐藏 GitHub 登录。 |
| RESEND_API_KEY、MAIL_FROM | 同时配置 Resend 密钥和通过验证的发信地址。上线前向自己的测试邮箱验证绑定、修改与重置。验证码十分钟有效。未绑定邮箱的账号不能通过邮箱找回。 |
| TURNSTILE_SITE_KEY、TURNSTILE_SECRET | 在 Cloudflare Turnstile 注册实际域名并同时填写两个值。只配置一个会阻止服务启动。 |
| UPLOAD_HISTORY_LIMIT | 每个账号或访客保留的上传批次上限，正整数。留空不限。达到上限会拒绝后续确认上传，导出并删除旧批次后可继续。无自动清理。 |

邮件服务与人机验证启用后涉及第三方数据处理。请按实际运营主体补充隐私联系方式、保留期、备份位置及申诉方式。站内注销只清除活动库中的对应数据。异地备份也应配置到期清理。账号设备、成绩和令牌请勿写入访问日志。第三方 OAuth 授权需在提供方单独撤销。

## 6. 运维与自动化

服务器运行源码构建时，可安装 Node 24.5+，在项目根目录执行以下命令。定时任务有独立的环境变量，不能假定自动读取 .env。

- `node scripts/health.mjs https://你的域名` 检查健康接口、资源文件、RainCore 目录和一张落雪曲绘。任一失败退出码非零。该检查只做抽样。
- `sh scripts/refresh.sh` 在临时目录生成曲库、在库过滤表、预览索引和水鱼拟合统计，全部下载成功后才更新对应文件。默认不发布。设置 DEPLOY_REFRESH=1 可接着运行部署脚本。UPDATE_AXES=1 另需 Python 3 和 curl，会读取较多 CRITLOG 公开页面，请低频使用并遵守来源条款。更新会修改工作树，升级前保留本地改动。
- `sh scripts/remote-backup.sh` 需要 age、scp、已核验的 SSH 主机指纹及非交互 SSH 认证。设置 AGE_RECIPIENT 为 age 公钥，BACKUP_REMOTE 为 user@host:/path/。保管好离线私钥。远端只接收密文。恢复时先用 age -d -i 解密，解包至隔离目录，核对快照目录名，再复制进 backups 卷按第 3 节恢复。建议用本任务替代每日普通备份，避免重复。
- 定时任务可用 cron 配置，例如以下示例。按实际路径设置 PATH、公钥和目标，并将任务失败输出接入自己的告警渠道。

```cron
15 3 * * * cd /opt/rain-sequence && sh scripts/remote-backup.sh
30 4 * * 0 cd /opt/rain-sequence && DEPLOY_REFRESH=1 sh scripts/refresh.sh
*/30 * * * * cd /opt/rain-sequence && node scripts/health.mjs https://mai.example.com
```

## 7. 镜像发布与回滚

GitHub Actions 的 image.yml 在 main 推送时构建并测试。仓库变量 PUBLISH_IMAGE 设为 true 后才发布到 GHCR，标签为完整提交 SHA。保持包为私有，并核对 GitHub Actions 权限。部署机用可读取包的凭据完成 docker login ghcr.io，先同步同一版本的 Compose 配置与脚本。

```sh
sh scripts/release.sh "$(git rev-parse HEAD)"
sh scripts/release.sh rollback
```

第二条仅在需要回滚时运行。脚本依赖 flock，首次安装请先按第 1 节完成 Caddy 部署。升级时先备份，把旧镜像标记为 previous，再等待健康检查。启动失败时尝试启动旧镜像。回滚只切换镜像，涉及不兼容的数据库迁移时还需恢复对应备份。源码构建与镜像更新选择一种，避免定时任务互相覆盖。

## 站内登录与验证邮件（2.1.0）

在 [GitHub OAuth Apps](https://github.com/settings/developers) 新建 OAuth App。生产站点登记以下内容。

| 字段 | 值 |
| --- | --- |
| Application name | Quartz |
| Homepage URL | `https://rs.baka86.love` |
| Authorization callback URL | `https://rs.baka86.love/api/account/github/callback` |

将 Client ID 和新生成的 Client secret 分别写入服务器 .env 的 GITHUB_CLIENT_ID 与 GITHUB_CLIENT_SECRET。无需仓库权限。Compose 依照 DOMAIN=rs.baka86.love 设置 OAUTH_ORIGIN。直接启动 Node 时显式配置 OAUTH_ORIGIN=https://rs.baka86.love。本地开发请另建应用，使用 http://localhost:3000 和对应回调路径。禁止记录回调查询参数或把密钥打进前端。

在 Resend 验证发件域名，配置 RESEND_API_KEY 与 MAIL_FROM（该域名下的发信地址）。重建容器后检查 /api/site 的 github 和 mail 均为 true。在无痕窗口检查游客查分、邮箱注册、退出、邮箱登录、忘记密码和 GitHub 授权。未配置邮件时保留用户名注册，旧账号仍能用用户名登录。已验证邮箱可直接登录。

GitHub 首次登录创建独立账号，改名不影响档案。登录后十分钟内可在账号安全设置密码，重新登录后再绑定邮箱。GitHub 登录不会按同名或邮箱合并站内账号。账号与身份映射持久化在 accounts.sqlite。正在进行的注册验证码和 GitHub 授权状态仅限当前进程，服务重启后需重新发起。部署使用单实例。

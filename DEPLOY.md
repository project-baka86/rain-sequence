# Rain Sequence 单机部署

推荐 Ubuntu 24.04 LTS，2 核 4 GB，40 GB SSD。使用 Docker Engine 和 Compose V2（建议 2.24 以上）。本项目使用单实例 SQLite，不要横向复制 app。首次上线前检查素材使用权、上游服务条款与隐私告知。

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
```

预期返回 `{"ok":true}`。用浏览器检查 /#register、/#login、/#scores、/#best 和 /#settings。先用测试账号把 public/example.json 上传到本地档案，检查上传记录、导出以及重新登录。站内暂未提供密码重置或邮箱验证，正式开放注册前建议在入口加注册频率和请求体限制，监控磁盘容量。

落雪、水鱼需分别登记回调 https://你的域名/api/oauth/lxns/callback 与 https://你的域名/api/oauth/df/callback，再配置客户端 ID 和密钥，详见 DEVELOPER.md 第 9 节。重启会清除内存中的第三方连接。

## 2. 备份与升级

```sh
sh scripts/backup.sh
docker compose exec -T app ls /app/backups
```

使用 SQLite 在线备份分别复制账号与档案库，执行完整性校验并清除备份中的会话。两个文件按顺序复制，建议低峰期运行。独立 backups 卷保留最近 14 批。首次部署后设置服务器 crontab，例如项目位于 /opt/rain-sequence 时，每日凌晨 3 点运行以下任务。

```cron
0 3 * * * cd /opt/rain-sequence && /bin/sh scripts/backup.sh
```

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

- 构建阶段需能访问 Docker Hub 和 npm。企业代理环境使用受信任的 CA，不要关闭 TLS 校验。
- 启动异常先看 docker compose ps 和 docker compose logs --tail=100。监控磁盘剩余空间、备份状态和 /healthz。健康检查失败仅标记 unhealthy，进程退出由重启策略处理。
- 当前静态 Pages 版本没有后端服务。部署完整站点请使用仓库根目录的 Compose 配置。

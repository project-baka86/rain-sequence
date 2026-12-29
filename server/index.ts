import pkg from "../package.json" with { type: "json" };
import { batch } from "../shared/uploads.ts";
import { registerAccounts } from "./accounts.ts";
import { registerOAuth } from "./oauth.ts";
import { scheduleBackups } from "./snapshots.ts";
import { config, prepareData } from "./runtime.ts";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { setGlobalProxyFromEnv } from "node:http";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { InputError, songs, newVersion } from "./charts.ts";
import { openArchive } from "./archive.ts";
import { parseImport } from "./import.ts";
import { queryLx, queryDf, submit, exportRows } from "./services.ts";
import type { Request, Response, NextFunction } from "express";
const production =
  process.argv.includes("--production") ||
  process.env.NODE_ENV === "production";
if (production) {
  process.env.NODE_ENV = "production";
  process.umask(0o077);
  const html = readFileSync("dist/index.html", "utf8");
  if (
    !html.includes('name="application-version" content="' + pkg.version + '"')
  )
    throw Error("Missing or stale web build. Run npm run build.");
}
const { port, dataDir, historyLimit } = config(process.env);
prepareData(dataDir);
const store = openArchive(dataDir + "/profiles.sqlite");
if (process.env.HTTPS_PROXY || process.env.https_proxy) setGlobalProxyFromEnv();
const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_CADDY === "1") app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: production
      ? {
          directives: {
            "script-src": ["'self'", "https://challenges.cloudflare.com"],
            "frame-src": ["'self'", "https://challenges.cloudflare.com"],
            "img-src": ["'self'", "data:", "https://assets2.lxns.net"],
            "media-src": ["https://assets2.lxns.net"],
            "connect-src": ["'self'", "https://raincore1115.github.io"],
            "upgrade-insecure-requests": null,
          },
        }
      : false,
  }),
);
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method !== "GET" &&
    (req.get("x-mai-client") !== "web" ||
      req.get("sec-fetch-site") === "cross-site")
  ) {
    return next(new InputError("请求来源无效。", 403));
  }
  next();
});
const limit = rateLimit({
  windowMs: 60000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "操作过于频繁，请稍后重试。" },
});
function guest(req: Request, res: Response) {
  const key = req.headers.cookie?.match(
    /(?:^|;\s*)mai_owner=([a-f0-9]{64})(?=;|$)/,
  )?.[1];
  if (key) return key;
  const id = randomBytes(32).toString("hex");
  res.cookie("mai_owner", id, {
    httpOnly: true,
    sameSite: "lax",
    secure: req.secure || req.get("x-forwarded-proto") === "https",
    maxAge: 365 * 86400000,
  });
  return id;
}
const accounts = registerAccounts(app, dataDir + "/accounts.sqlite", store);
const owner = (req: Request, res: Response) =>
  accounts.archiveOwner(req, () => guest(req, res));
const connectionOwner = (req: Request, res: Response) =>
  accounts.connectionOwner(req, () => guest(req, res));
const oauthAccess = registerOAuth(app, connectionOwner, limit);
function checkSource(s: string) {
  if (s !== "local" && s !== "adx" && s !== "df" && s !== "lxns")
    throw new InputError("未知的服务器。");
  return s;
}
app.get("/healthz", (_req, res) => {
  res.set("Cache-Control", "no-store");
  store.check();
  accounts.check();
  res.set("Cache-Control", "no-store").json({ ok: true, version: pkg.version });
});
app.get("/api/config", (_req, res) =>
  res.json({
    friendCode: !!process.env.LXNS_DEVELOPER_TOKEN,
    version: newVersion,
  }),
);
app.get("/api/songs", (_req, res) =>
  res.set("Cache-Control", "public, max-age=3600").json(songs),
);
app.post(
  "/api/query",
  limit,
  express.json({ limit: "4kb" }),
  async (req, res) => {
    const source = checkSource(req.body?.source);
    const id = String(req.body.id || "").trim();
    const bearer =
      req.body.mode === "oauth" && (source === "lxns" || source === "df");
    const token = bearer
      ? await oauthAccess(source, connectionOwner(req, res))
      : req.get("x-player-token")?.trim();
    if (source === "lxns") return res.json(await queryLx(id, token, bearer));
    if (source === "df")
      return res.json(await queryDf(id, token, req.body.mode === "qq", bearer));
    const result = store.read(owner(req, res), source);
    if (!result) throw new InputError("暂无存档，请先上传成绩。", 404);
    res.json(result);
  },
);
app.post(
  "/api/import/:source",
  limit,
  express.raw({
    type: "application/octet-stream",
    limit: "8mb",
    inflate: false,
  }),
  async (req, res) => {
    const source = checkSource(String(req.params.source));
    if (!Buffer.isBuffer(req.body)) throw new InputError("请上传文件。");
    const { preview, scores } = await parseImport(req.body);
    if (preview.adx && source !== "adx")
      throw new InputError("检测到 AstroDX cache，请将目标切换到 AstroDX。");
    if (req.query.confirm !== "1") return res.json(preview);
    const max = historyLimit;
    if (max > 0 && Number(store.usage(owner(req, res)).batches) >= max)
      throw new InputError("上传历史已满，请先导出并删除旧批次。", 409);
    if (source === "df" || source === "lxns") {
      const connection = req.get("x-mai-connection");
      const token = connection
        ? await oauthAccess(source, connectionOwner(req, res), connection)
        : req.get("x-player-token")?.trim();
      if (!token) throw new InputError("请填写上传凭据。");
      const user = owner(req, res);
      const message = await submit(source, token, scores, !!connection);
      const b = batch(source, scores);
      try {
        store.record(user, b);
      } catch {
        return res.json({
          message: message + " 本站记录写入失败，请勿重复提交。",
          at: b.at,
        });
      }
      return res.json({ message, at: b.at });
    }
    const name = String(req.query.name || "")
      .trim()
      .slice(0, 30);
    const user = owner(req, res),
      old = store.read(user, source)?.rating || 0;
    const data = store.merge(user, source, scores, name);
    res.json({
      profile: data,
      at: data.updated,
      message:
        "已合并 " +
        scores.length +
        " 条成绩。Rating " +
        (data.rating >= old ? "+" : "") +
        (data.rating - old),
    });
  },
);
app.get("/api/track/:id/:type/:index", limit, (req, res) =>
  res.json(
    store.track(
      owner(req, res),
      Number(req.params.id),
      String(req.params.type),
      Number(req.params.index),
      req.query.source == null
        ? undefined
        : checkSource(String(req.query.source)),
    ),
  ),
);
app.delete("/api/uploads/:id", limit, (req, res) => {
  store.dropBatch(owner(req, res), Number(req.params.id));
  res.json({ ok: true });
});
app.get("/api/changes/:source", limit, (req, res) => {
  const from = new Date(String(req.query.from)),
    to = new Date(String(req.query.to));
  if (!Number.isFinite(+from) || !Number.isFinite(+to))
    throw new InputError("日期无效");
  res.json(
    store.changes(
      owner(req, res),
      String(req.params.source),
      from.toISOString(),
      to.toISOString(),
    ),
  );
});
app.get("/api/usage", limit, (req, res) =>
  res.json({
    ...store.usage(owner(req, res)),
    max: Number(process.env.UPLOAD_HISTORY_LIMIT) || 0,
  }),
);
app.get("/api/uploads", limit, (req, res) => {
  const { source, from, to, before, paged } = req.query;
  const result = store.historyPage(
    owner(req, res),
    before ? Number(before) : Number.MAX_SAFE_INTEGER,
    {
      source: source ? checkSource(String(source)) : undefined,
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
    },
  );
  res.json(paged === "1" ? result : result.rows);
});
app.get("/api/uploads/:id", limit, (req, res) => {
  const rows = store.detail(owner(req, res), Number(req.params.id));
  if (!rows) throw new InputError("没有此上传记录。", 404);
  res.json(rows);
});
app.get("/api/archive/:source", (req, res) => {
  const source = checkSource(String(req.params.source));
  if (source !== "local" && source !== "adx")
    throw new InputError("仅提供本地档案导出。");
  const data = store.read(owner(req, res), source);
  if (!data) throw new InputError("暂无存档。", 404);
  res.attachment(source + "-scores.json").json({
    name: data.name,
    scores: exportRows(data.scores),
  });
});
app.delete("/api/archive/:source", (req, res) => {
  const source = checkSource(String(req.params.source));
  if (source !== "local" && source !== "adx")
    throw new InputError("只能删除本地档案。");
  store.remove(owner(req, res), source);
  res.json({ ok: true });
});
if (production)
  app.use(
    express.static("dist", {
      setHeaders(res, file) {
        if (file.endsWith("index.html") || file.endsWith("sw.js"))
          res.setHeader("Cache-Control", "no-cache, must-revalidate");
      },
    }),
  );
app.use("/api", (_req, _res, next) =>
  next(new InputError("未知的接口。", 404)),
);
app.use(
  (
    err: Error & { status?: number; errcode?: number },
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    if (res.headersSent) return next(err);
    if (err instanceof InputError)
      return res.status(err.status).json({ error: err.message });
    if (err.status === 413)
      return res.status(413).json({
        error: req.path.startsWith("/api/import/")
          ? "文件超过 8 MB。"
          : "请求内容过大。",
      });
    if (err.status === 415)
      return res.status(415).json({ error: "不支持此请求编码。" });
    if (err.status === 400)
      return res.status(400).json({ error: "请求格式错误。" });
    app.locals.recordFailure(err.name);
    const requestId = randomBytes(8).toString("hex");
    const code = (err.errcode ?? 0) & 255;
    const status =
      req.path === "/healthz" || [5, 6, 8, 10, 13, 14].includes(code)
        ? 503
        : 500;
    console.error(
      JSON.stringify({
        requestId,
        status,
        method: req.method,
        route: req.route?.path,
        sqlite: code || undefined,
      }),
    );
    res.set("X-Request-Id", requestId).set("Cache-Control", "no-store");
    if (status === 503) res.set("Retry-After", "10");
    res
      .status(status)
      .json({ error: "服务暂时不可用，请稍后重试。", requestId });
  },
);
if (!production) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: {
      middlewareMode: true,
      fs: {
        deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**"],
      },
    },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
const server = app.listen(port, "0.0.0.0", () =>
  console.log("Quartz " + pkg.version + " on port " + port),
);
server.requestTimeout = 60000;
server.headersTimeout = 15000;
const backups =
  production && process.env.AUTO_BACKUP === "1"
    ? scheduleBackups(dataDir, process.env.BACKUP_DIR || "/app/backups")
    : undefined;
function shutdown() {
  clearInterval(backups);
  server.close(() => {
    accounts.close();
    store.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 60000).unref();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

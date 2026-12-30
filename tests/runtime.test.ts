import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../server/runtime.ts";

test("生产配置拒绝非法端口、不完整凭据、非安全 OAuth 和无效开关", () => {
  assert.equal(config({}).port, 3000);
  for (const env of [
    { PORT: "0" },
    { PORT: "65536" },
    { UPLOAD_HISTORY_LIMIT: "-1" },
    { AUTO_BACKUP: "true" },
    { TRUST_CADDY: "2" },
    { LXNS_CLIENT_SECRET: "invalid" },
    { DF_CLIENT_ID: "invalid" },
    { GITHUB_CLIENT_ID: "invalid", OAUTH_ORIGIN: "https://example.invalid" },
    { GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "secret" },
    { RESEND_API_KEY: "invalid" },
    { TURNSTILE_SITE_KEY: "invalid" },
    { OAUTH_ORIGIN: "http://invalid.example" },
  ])
    assert.throws(() => config(env));
  assert.equal(
    config({
      OAUTH_ORIGIN: "https://rs.baka86.love",
      LXNS_CLIENT_ID: "client",
      UPLOAD_HISTORY_LIMIT: "500",
    }).historyLimit,
    500,
  );
});

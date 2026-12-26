import { chromium } from "playwright-core";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const base = process.env.APP;
assert.ok(
  base && ["localhost", "127.0.0.1"].includes(new URL(base).hostname),
  "Use an isolated local test database",
);
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const users = await Promise.all(
    [0, 1, 2].map(async () => {
      const context = await b.newContext({
        viewport: { width: 320, height: 780 },
      });
      const response = await context.request.post(
        base + "/api/account/register",
        {
          headers: { "x-mai-client": "web" },
          data: {
            name: "tester" + randomUUID().slice(0, 8),
            password: randomUUID(),
          },
        },
      );
      assert.equal(response.status(), 200);
      return context;
    }),
  );
  const page = await users[0].newPage();
  await page.route("https://**/*", (r) => r.abort());
  await page.goto(base + "/#lab?show=" + encodeURIComponent("查别名 47"));
  const alias = "新别名" + randomUUID().slice(0, 8);
  await page.getByLabel("新别名").fill(alias);
  await page.getByRole("button", { name: "提案", exact: true }).click();
  await page
    .locator(".aliasBallot")
    .filter({ hasText: alias })
    .first()
    .waitFor();
  const result = await users[0].request.get(base + "/api/aliases");
  const proposal = (await result.json()).rows.find((x) => x.alias === alias);
  assert.equal(proposal.votes, 1);
  for (const user of users.slice(1)) {
    const voted = await user.request.post(base + "/api/aliases", {
      headers: { "x-mai-client": "web" },
      data: { action: "vote", id: proposal.id },
    });
    assert.equal(voted.status(), 200);
  }
  await page.reload();
  await page.locator(".aliasTags").getByText(alias).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByLabel("实验室指令").fill(alias);
  await page.getByLabel("实验室指令").press("Enter");
  await page.locator(".labFind .labOpen").first().waitFor();
  console.log("Three votes enabled the alias in chart search");
} finally {
  await b.close();
}

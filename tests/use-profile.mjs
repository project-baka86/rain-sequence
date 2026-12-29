import { sample } from "./fixture.ts";

// Supply scores inside Playwright only. Never upload fixtures to the application.
export async function useProfile(page, source = "local", transform = () => {}) {
  await page.addInitScript(
    ({ source, profile }) => {
      if (!sessionStorage.getItem("test-started")) {
        localStorage.setItem("archive", source);
        localStorage.setItem(
          "maiPulse.profile." + source,
          JSON.stringify({ ...profile, source }),
        );
        sessionStorage.setItem("test-started", "1");
      }
    },
    { source, profile: sample() },
  );
  await page.route("**/api/query", async (route) => {
    if (route.request().postDataJSON().source !== source)
      return route.fallback();
    const data = { ...sample(), source };
    transform(data);
    return route.fulfill({ json: data });
  });
}

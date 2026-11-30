import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright";

export async function checkNavigation({ base, customer, admin }) {
  for (const mobile of [true, false]) {
    const browser = await (mobile ? webkit : chromium).launch();
    const context = await browser.newContext(mobile ? { ...devices["iPhone 13"], viewport: { width: 320, height: 568 } } : { viewport: { width: 1440, height: 900 } });
    try {
      let actor = customer, heldPath, release;
      const gate = new Promise(resolve => { release = resolve; });
      await context.route("**/*", async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin !== base) return route.abort();
        if (url.pathname === heldPath && request.headers().rsc === "1") await gate;
        if (!["document", "fetch"].includes(request.resourceType())) return route.continue();
        // Proxy only local page/data reads: mobile WebKit will not send production Secure cookies over HTTP.
        const headers = await request.allHeaders();
        const response = await route.fetch({ maxRedirects: 0, headers: { ...headers, cookie: [headers.cookie, actor.cookie].filter(Boolean).join("; ") } });
        return route.fulfill({ response });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const bar = page.locator(".gallery-nav"), menu = bar.locator("summary");
      const activate = locator => mobile ? locator.tap() : locator.click();
      async function follow(link) {
        const target = new URL(await link.getAttribute("href"), base);
        await activate(link);
        await page.waitForURL(url => url.pathname === target.pathname && url.search === target.search);
      }
      await page.goto(`${base}/our-story`);
      // On a short first-visit viewport the cookie prompt and the open menu overlap.
      if (mobile) {
        await page.getByRole("button", { name: "Reject optional cookies" }).waitFor();
        await activate(menu);
        await follow(bar.getByRole("link", { name: "Contact", exact: true }));
      }
      await page.getByRole("button", { name: "Reject optional cookies" }).click();

      // Hold a cold route response: a single activation must be acknowledged before it arrives.
      heldPath = "/account";
      await page.reload();
      const account = bar.getByRole("link", { name: "Account", exact: true });
      try {
        await activate(account);
        await account.getByRole("status").waitFor({ timeout: 1500 });
      } finally { heldPath = undefined; release(); }
      await page.waitForURL(`${base}/account`);
      const sections = page.getByRole("navigation", { name: "Account sections" });
      for (const label of ["Profile", "Custom artwork", "Orders & returns", "Overview"]) {
        await follow(sections.getByRole("link", { name: label, exact: true }));
      }

      for (const label of ["Home", "Shop", "Collections", "Custom artwork", "Our story", "Contact"]) {
        if (mobile) await activate(menu);
        await follow(bar.getByRole("link", { name: label, exact: true }));
      }
      await follow(bar.getByRole("link", { name: "Search artwork" }));
      await follow(bar.getByRole("link", { name: /^Shopping cart/ }));
      await follow(bar.getByRole("link", { name: "Habel Accessories home" }));
      await page.evaluate(() => scrollTo(0, 500));
      await activate(bar.getByRole("link", { name: "Habel Accessories home" }));
      await page.waitForFunction(() => scrollY === 0);
      if (mobile) await activate(menu);
      const theme = bar.getByRole("button", { name: /^(Light|Dark) mode$/ });
      const previousLabel = await theme.innerText();
      await activate(theme);
      assert.notEqual(await theme.innerText(), previousLabel);
      if (mobile) {
        await menu.press("Escape");
        assert.equal(await bar.locator("details").getAttribute("open"), null);
      }

      actor = admin;
      await page.goto(`${base}/admin`);
      const nav = page.getByRole("navigation", { name: "Administration" });
      for (const link of await nav.getByRole("link").all()) {
        if (mobile) assert((await link.boundingBox()).height >= 44, await link.textContent());
        await follow(link);
        await page.locator("main h1").waitFor();
        assert(!await page.getByRole("heading", { name: "We couldn’t load this page" }).count());
      }
      assert(await nav.getByRole("link").count() >= 11);
      if (!mobile) {
        const orders = nav.getByRole("link", { name: "Orders", exact: true });
        await orders.focus(); await page.keyboard.press("Enter");
        await page.waitForURL(`${base}/admin/orders`);
      }
      console.log(`One-activation navigation passed: ${mobile ? "iPhone-sized WebKit touch" : "desktop Chromium mouse and keyboard"}, storefront, account sections and MFA-protected administration.`);
    } finally {
      await context.unrouteAll({ behavior: "wait" });
      await browser.close();
    }
  }
}

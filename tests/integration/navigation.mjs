import assert from "node:assert/strict";
import { chromium, devices, webkit } from "playwright";
import sharp from "sharp";

async function checkOwnerGallery(page, base) {
  await page.goto(base + "/admin/products");
  const create = page.locator("form").filter({ has: page.getByRole("button", { name: "Save and add photos" }) });
  const slug = "fixture-owner-gallery";
  for (const [name, value] of Object.entries({ name: "Fixture gallery", slug, sku: "FIXTURE-GALLERY", description: "Artwork for the gallery test.", price: "50" })) {
    await create.locator(`[name="${name}"]`).fill(value);
  }
  await create.locator('[name="productType"]').selectOption("READY_MADE");
  await create.locator('[name="isPublished"]').check();
  await create.getByRole("button", { name: "Save and add photos" }).click();
  await page.waitForURL(/\/admin\/products\/[\w-]+#photos$/);
  const gallery = page.locator("#photos");
  const buffer = await sharp({ create: { width: 120, height: 80, channels: 3, background: "blue" } }).png().toBuffer();
  await gallery.locator('input[type="file"]').setInputFiles(["front.png", "side.png"].map(name => ({ name, buffer, mimeType: "image/png" })));
  await gallery.getByLabel("Description for front.png").fill("Front of the fixture artwork");
  await gallery.getByLabel("Description for side.png").fill("Side of the fixture artwork");
  await gallery.getByRole("button", { name: "Upload selected photos" }).click();
  await gallery.getByText("2 photos saved.", { exact: true }).waitFor();
  const side = gallery.locator("figure").filter({ hasText: "Side of the fixture artwork" });
  await side.getByRole("button", { name: "Make cover" }).click();
  await side.getByText("Cover photo", { exact: true }).waitFor();
  await gallery.locator("summary").click();
  await gallery.getByLabel("Image URL").fill("https://media.example.invalid/site/mounted.jpg");
  await gallery.getByLabel("Image description", { exact: true }).fill("The artwork mounted on the wall");
  await gallery.getByRole("button", { name: "Add image link" }).click();
  await gallery.getByText("Hosted image linked.", { exact: true }).waitFor();
  await gallery.locator("figure").filter({ hasText: "Front of the fixture artwork" }).getByRole("button", { name: "Remove" }).click();
  await gallery.getByText("Photo removed.", { exact: true }).waitFor();
  assert.equal(await gallery.locator("figure").count(), 2);
  await page.goto(`${base}/shop/${slug}`);
  assert.equal(await page.locator("main section").first().locator("img").first().getAttribute("alt"), "Side of the fixture artwork");
  assert.equal(await page.getByAltText("The artwork mounted on the wall").count(), 1);
}

async function checkSalesLayout(page, width) {
  const previous = page.viewportSize();
  await page.setViewportSize({ width, height: previous.height });
  const entry = page.getByRole("region", { name: "Record a sale" });
  await entry.getByRole("combobox", { name: /^Product\b/ }).waitFor();
  const card = await entry.boundingBox();
  const history = await page.getByRole("region", { name: "Recent sales" }).boundingBox();
  const escaped = await entry.locator("input, select, textarea, button").evaluateAll(controls => controls.filter(el => {
    const field = el.getBoundingClientRect(), form = el.form.getBoundingClientRect();
    return field.left < form.left - 1 || field.right > form.right + 1;
  }).map(el => el.name || el.textContent));
  assert.deepEqual(escaped, [], `Controls outside the form at ${width}px`);
  assert(card.x >= 0 && history.x + history.width <= width + 1, `Cards exceed ${width}px`);
  if (width >= 1280) assert(Math.abs(card.y - history.y) < 1 && card.x + card.width < history.x);
  else assert(card.y + card.height <= history.y, "Recent sales should stack below the form");
  await page.setViewportSize(previous);
}

export async function checkNavigation({ base, origin, customer, admin, inboxOffer }) {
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
        if (["POST", "PATCH", "DELETE"].includes(request.method()) && url.pathname.startsWith("/api/") && headers.origin === base) headers.origin = origin;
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
      await follow(bar.getByRole("link", { name: /^Notifications/ }));
      const notices = page.getByRole("region", { name: "Account notifications" });
      if (mobile) {
        await activate(notices.getByRole("button", { name: "Claim offer" }));
        await notices.getByRole("link", { name: "Use at checkout" }).waitFor();
        await activate(notices.getByRole("button", { name: "Mark this page as read" }));
        await notices.getByText("0 unread", { exact: true }).waitFor();
        assert(await bar.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Bell must fit the 320px navigation");
      } else {
        await page.goto(`${base}/shop/${inboxOffer.productSlug}`);
        await page.getByRole("button", { name: "Add to cart" }).click();
        await follow(bar.getByRole("link", { name: /^Notifications/ }));
        await follow(notices.getByRole("link", { name: "Use at checkout" }));
        assert.equal(await page.getByLabel("Coupon code (optional)").inputValue(), inboxOffer.code);
        assert.equal(await page.getByLabel("Saved offers").inputValue(), inboxOffer.code);
        await page.getByLabel("Saved offers").selectOption("");
        assert.equal(await page.getByLabel("Coupon code (optional)").inputValue(), "");
        await page.getByLabel("Saved offers").selectOption(inboxOffer.code);
        assert.equal(await page.getByLabel("Coupon code (optional)").inputValue(), inboxOffer.code);
        await page.goto(base + "/account");
      }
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
      const adminMenu = page.locator("aside summary");
      if (mobile) {
        await page.setViewportSize({ width: 767, height: 568 });
        assert(await adminMenu.isVisible());
        assert(!await nav.isVisible());
        await activate(adminMenu);
        const mobileLinks = await nav.getByRole("link").allTextContents();
        await nav.getByRole("link", { name: "Orders", exact: true }).press("Escape");
        assert(!await nav.isVisible());
        assert(await adminMenu.evaluate(el => el === document.activeElement));
        await activate(adminMenu);
        await page.getByText("Habel Accessories · Kenya", { exact: true }).tap();
        assert(!await nav.isVisible());
        await page.setViewportSize({ width: 768, height: 568 });
        assert(!await adminMenu.isVisible());
        assert.deepEqual(await nav.getByRole("link").allTextContents(), mobileLinks);
      }
      const labels = await nav.getByRole("link").allTextContents();
      assert(labels.length >= 11);
      if (mobile) await page.setViewportSize({ width: 320, height: 568 });
      for (const label of labels) {
        if (mobile) await activate(adminMenu);
        const link = nav.getByRole("link", { name: label.trim(), exact: true });
        if (mobile) assert((await link.boundingBox()).height >= 44, await link.textContent());
        await follow(link);
        await page.locator("main h1").waitFor();
        assert(!await page.getByRole("heading", { name: "We couldn’t load this page" }).count());
        if (mobile) {
          await nav.waitFor({ state: "hidden" });
          assert((await adminMenu.innerText()).includes(label.trim()));
        }
        if (new URL(page.url()).pathname === "/admin/external-sales") {
          if (mobile) {
            await page.getByText("No external sales recorded yet.").waitFor();
            const entry = page.getByRole("region", { name: "Record a sale" });
            await entry.getByRole("combobox", { name: /^Product\b/ }).selectOption({ index: 1 });
            await entry.getByLabel("Actual unit price (KES)", { exact: true }).fill("75.00");
            await activate(entry.getByRole("button", { name: "Record sale" }));
            await entry.getByRole("status").filter({ hasText: "saved and stock deducted" }).waitFor();
          }
          await page.getByRole("table", { name: "Recent sales" }).getByText("KSh 75.00").waitFor();
          for (const width of mobile ? [320, 768] : [1366]) await checkSalesLayout(page, width);
        }
      }
      if (mobile) {
        await activate(adminMenu);
        await follow(page.getByRole("link", { name: "View storefront" }));
      } else {
        const orders = nav.getByRole("link", { name: "Orders", exact: true });
        await orders.focus(); await page.keyboard.press("Enter");
        await page.waitForURL(`${base}/admin/orders`);
        await checkOwnerGallery(page, base);
      }
      console.log(`One-activation navigation passed: ${mobile ? "iPhone-sized WebKit touch" : "desktop Chromium mouse and keyboard"}, storefront, account sections and MFA-protected administration.`);
    } finally {
      await context.unrouteAll({ behavior: "wait" });
      await browser.close();
    }
  }
}

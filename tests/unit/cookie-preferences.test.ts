import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { readCookieChoice, themeBootstrap } from "../../src/lib/cookie-preferences.ts";

test("a legacy theme, rejection, or a similarly named cookie never opts a visitor in", () => {
  for (const [cookie, expected] of [
    ["gallery-theme=dark", null],
    ["gallery-theme=dark; gallery-cookie-choice=reject", "reject"],
    ["other-gallery-cookie-choice=allow; gallery-theme=dark", null],
    ["gallery-cookie-choice=allow-extra; gallery-theme=light", null],
  ] as const) {
    assert.equal(readCookieChoice(cookie), expected);
    const root = { dataset: {} };
    runInNewContext(themeBootstrap, { document: { cookie, documentElement: root } });
    assert.deepEqual(root.dataset, {});
  }
});

test("the pre-paint bootstrap restores an explicitly allowed saved theme", () => {
  for (const theme of ["light", "dark"]) {
    const cookie = `gallery-theme=${theme}; gallery-cookie-choice=allow`;
    const root = { dataset: {} };
    runInNewContext(themeBootstrap, { document: { cookie, documentElement: root } });
    assert.deepEqual(root.dataset, { theme });
  }
});

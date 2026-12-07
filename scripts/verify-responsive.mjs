import assert from "node:assert/strict";
import { chromium } from "playwright";
import { makeStellarAddress } from "../tests/stellar-fixtures.mjs";

const base = process.env.STELLOC_TEST_URL ?? "http://127.0.0.1:3001";
const widths = [320, 375, 768, 1280];
const routes = ["/", "/allocations", "/allocations/new", "/funding", "/payments", "/approvals", "/records", "/team", "/allocations/123", "/allocations/123/fund"];
const browser = await chromium.launch({ headless: true });
try {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1, isMobile: width < 768, hasTouch: true });
    for (const route of routes) {
      const response = await page.goto(new URL(route, base).toString(), { waitUntil: "networkidle" });
      assert.ok(response?.ok(), `HTTP status for ${route} at ${width}px was ${response?.status()}`);
      const screen = await page.evaluate(() => {
        const viewport = document.documentElement.clientWidth;
        const scroll = document.documentElement.scrollWidth;
        const controls = [...document.querySelectorAll("button,input:not([type=checkbox]),select,.app-nav a,.action-link")]
          .filter((node) => node.getClientRects().length > 0)
          .map((node) => ({ tag: node.tagName, text: (node.textContent ?? "").trim().slice(0, 25), height: node.getBoundingClientRect().height }));
        const sections = [document.querySelector(".app-nav"), document.querySelector(".account-control")]
          .filter(Boolean).map((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
        return { viewport, scroll, tooSmall: controls.filter((item) => item.height < 43), sections };
      });
      assert.ok(screen.scroll <= screen.viewport + 1, `Horizontal overflow on ${route} at ${width}px: ${JSON.stringify(screen)}`);
      assert.deepEqual(screen.tooSmall, [], `Touch controls too short on ${route} at ${width}px: ${JSON.stringify(screen.tooSmall)}`);
      if (screen.sections.length === 2) {
        const [nav, account] = screen.sections;
        const overlap = nav.left < account.right && nav.right > account.left && nav.top < account.bottom && nav.bottom > account.top;
        assert.equal(overlap, false, `Navigation overlaps account controls on ${route} at ${width}px`);
      }
      console.log(`OK ${width}px ${route}`);
    }
    await page.close();
  }

  // Draft persistence and the multi-step contract rule review must work without a backend.
  const wizard = await browser.newPage({ viewport: { width: 375, height: 850 } });
  await wizard.goto(new URL("/allocations/new", base).toString(), { waitUntil: "networkidle" });
  await wizard.getByLabel("Allocation number").fill("142");
  await wizard.getByLabel("Purpose label").fill("Clinic supplies");
  await wizard.reload({ waitUntil: "networkidle" });
  assert.equal(await wizard.getByLabel("Allocation number").inputValue(), "142", "Unsigned allocation number draft did not survive reload");
  assert.equal(await wizard.getByLabel("Purpose label").inputValue(), "Clinic supplies", "Unsigned purpose draft did not survive reload");
  await wizard.getByRole("button", { name: "Continue" }).click();
  await wizard.getByLabel("Stellar token contract").fill(makeStellarAddress(16, 4));
  await wizard.getByLabel("Allowed recipient wallets").fill(makeStellarAddress(48, 3));
  await wizard.getByRole("button", { name: "Continue" }).click();
  await wizard.getByLabel("Largest single payment (token base units)").fill("300");
  await wizard.getByLabel("Independent approver wallet").fill(makeStellarAddress(48, 2));
  await wizard.getByLabel("Expiry ledger").fill("900000");
  await wizard.getByRole("button", { name: "Continue" }).click();
  assert.ok(await wizard.getByText("4. Review immutable on-chain rules").isVisible(), "Final immutable rule review is missing");
  assert.ok(await wizard.getByText("Clinic supplies").count(), "Purpose label not displayed in review");
  await wizard.getByRole("button", { name: "Edit rules" }).click();
  await wizard.getByRole("button", { name: "Clear saved draft" }).click();
  assert.equal(await wizard.evaluate(() => localStorage.getItem("stelloc:allocation-draft:v1")), null, "Clearing a draft must remove local storage");
  await wizard.close();
  console.log("OK wizard: drafts persist, review displays rules and clearing removes local data");
} finally { await browser.close(); }

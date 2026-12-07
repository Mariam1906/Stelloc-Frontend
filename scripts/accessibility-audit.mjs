import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { makeStellarAddress } from "../tests/stellar-fixtures.mjs";

const baseUrl = "http://127.0.0.1:3100";
async function bounded(label, work, timeoutMs = 20000) {
  console.log("[a11y] starting " + label);
  let timer;
  try {
    const result = await Promise.race([
      Promise.resolve().then(work),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label + " exceeded " + timeoutMs + "ms")), timeoutMs);
      }),
    ]);
    console.log("[a11y] passed " + label);
    return result;
  } finally {
    clearTimeout(timer);
  }
}
const server = spawn("npm", ["run", "start", "--", "-p", "3100"], {
  stdio: ["ignore", "pipe", "pipe"],
  detached: process.platform !== "win32",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
let output = "";
server.stdout.on("data", chunk => { output += chunk.toString(); });
server.stderr.on("data", chunk => { output += chunk.toString(); });
async function ready() {
  for (let attempt = 0; attempt < 90; attempt++) {
    if (server.exitCode !== null) throw new Error("Next server exited: " + output);
    try { const response = await fetch(baseUrl); if (response.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("Server failed to start: " + output);
}
let browser;
try {
  await ready();
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(20000);
  await page.addInitScript((walletAddress) => {
    window.freighterApi = {
      isConnected: async () => ({ isConnected: true }),
      requestAccess: async () => ({ address: walletAddress }),
      getNetwork: async () => ({ networkPassphrase: "Test SDF Network ; September 2015" }),
      signTransaction: async () => ({ signedTxXdr: "SIGNED_MOCK_XDR" }),
    };
  }, makeStellarAddress(48, 1));
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, x-stelloc-organization-id",
  };
  await page.route("**/v1/vault/transactions", route => route.request().method() === "OPTIONS"
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ action: JSON.parse(route.request().postData() ?? "{}").action, contractId: makeStellarAddress(16, 6), transactionXdr: "MOCK_XDR" }) }));
  await page.route("**/v1/organization/members", route => route.request().method() === "OPTIONS"
    ? route.fulfill({ status: 204, headers: cors })
    : route.fulfill({ status: 403, contentType: "application/json", headers: cors,
      body: JSON.stringify({ error: { message: "PRIVATE_ORGANISATION_MEMBER_FOUND" } }) }));

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  assert.equal(await page.locator("main").count(), 1);
  assert.equal(await page.locator("h1").count(), 1);
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(".skip-link").evaluate(el => el === document.activeElement), true, "skip link should receive first keyboard focus");

  for (const locale of ["en", "pcm"]) {
    await page.getByRole("combobox", { name: /language/i }).selectOption(locale);
    assert.equal(await page.locator("html").getAttribute("lang"), locale);
    const results = await bounded("axe " + locale, () => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze(), 30000);
    const violations = results.violations.map(v => v.id + ": " + v.nodes.map(n => n.target.join(" ")).join(", ")).join("\n");
    assert.equal(results.violations.length, 0, locale + " WCAG violations:\n" + violations);
  }
  await page.getByRole("combobox", { name: /language/i }).selectOption("en");

  const team = page.locator(".onboard");
  const adminAddress = makeStellarAddress(48, 1);
  await team.getByLabel("Organisation connection code").fill("SECRET_EXAMPLE");
  await team.getByLabel("Organisation ID").fill("private-org");
  await team.getByLabel("Person’s name").fill("Demo Member");
  await team.getByLabel("Stellar wallet address").fill(adminAddress);
  await team.getByRole("button", { name: "Add this person" }).focus();
  await page.keyboard.press("Enter");
  await team.getByText(/could not verify this request/i).waitFor();
  assert.equal(await team.getByLabel("Organisation connection code").inputValue(), "");
  assert.equal((await page.locator("body").innerText()).includes("PRIVATE_ORGANISATION_MEMBER_FOUND"), false);

  console.log("[a11y] team privacy checks passed");
  await page.getByRole("button", { name: "Connect wallet" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /disconnect/i }).waitFor();

  console.log("[a11y] wallet connection passed");
  // The upstream workspace now uses dedicated routes and a four-step allocation wizard.
  await page.getByRole("link", { name: "Create an allocation", exact: true }).click();
  const wizard = page.locator(".wizard");
  await wizard.getByLabel("Allocation number").fill("1");
  await wizard.getByLabel("Purpose label").fill("Clinic");
  await wizard.getByRole("button", { name: "Continue" }).click();
  await wizard.getByLabel("Stellar token contract").fill(makeStellarAddress(16, 4));
  await wizard.getByLabel("Allowed recipient wallets").fill(makeStellarAddress(48, 3));
  await wizard.getByRole("button", { name: "Continue" }).click();
  await wizard.getByLabel("Largest single payment (token base units)").fill("50");
  await wizard.getByLabel("Independent approver wallet").fill(makeStellarAddress(48, 2));
  await wizard.getByLabel("Expiry ledger").fill("999999");
  await wizard.getByRole("button", { name: "Continue" }).click();
  const prepareAllocation = wizard.getByRole("button", { name: "Prepare wallet transaction" });
  await prepareAllocation.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert.equal(await dialog.getByRole("heading").evaluate(el => el === document.activeElement), true);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await prepareAllocation.evaluate(el => el === document.activeElement), true, "allocation focus must return to trigger");

  console.log("[a11y] allocation review passed");
  await page.getByRole("link", { name: "Funding", exact: true }).click();
  const funding = page.getByRole("form", { name: "Fund an allocation" });
  await funding.getByLabel("Allocation ID").fill("1");
  await funding.getByLabel("Token amount").fill("20");
  const reviewFunding = funding.getByRole("button", { name: "Review funding" });
  await reviewFunding.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await reviewFunding.evaluate(el => el === document.activeElement), true, "funding focus must return");

  console.log("[a11y] funding review passed");
  await page.getByRole("link", { name: "Payments", exact: true }).click();
  await page.locator(".workspace-page > label input").fill("1");
  await page.getByLabel("Allowed recipient account").fill(makeStellarAddress(48, 3));
  await page.getByLabel("Amount (token base units)").fill("10");
  await page.getByLabel("Evidence reference (64 hexadecimal characters)").fill("a".repeat(64));
  const requestPayment = page.getByRole("button", { name: "Check rules and review request" });
  await requestPayment.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await requestPayment.evaluate(el => el === document.activeElement), true, "payment focus must return");

  console.log("[a11y] payment review passed");
  // The approval screen must load independently verified request evidence
  // before the user can reach a wallet review. No synthetic approval is signed.
  await page.getByRole("link", { name: "Approvals", exact: true }).click();
  await page.getByLabel("Payment ID").fill("1");
  const reviewApproval = page.getByRole("button", { name: "Review approval (no transfer)" });
  await reviewApproval.click();
  assert.equal(await page.getByRole("dialog").count(), 0, "Unverified approval must not open wallet review");
  console.log("Route-aware bilingual WCAG, organisation privacy, keyboard and transaction-review smoke checks passed.");
} finally {
  if (browser) await browser.close();
  // npm spawns Next as a subprocess. Stop the whole process group so a failed
  // browser assertion cannot leave a server running and hold CI open.
  if (process.platform !== "win32" && server.pid) {
    try { process.kill(-server.pid, "SIGTERM"); } catch {}
  } else {
    server.kill("SIGTERM");
  }
  server.stdout.destroy();
  server.stderr.destroy();
}

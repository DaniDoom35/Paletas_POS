import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    hasTouch: true,
    viewport: { width: 1275, height: 686 },
  });
  p.setDefaultTimeout(3500);
  await p.goto("http://localhost:4173");
  await p.fill(".login input", "1234");
  await p.click(".login button");
  const add = async (i) => p.locator(".tile").nth(i).tap();
  const pick = async (name) =>
    p.getByRole("button", { name, exact: true }).tap();
  const total = async (n) =>
    assert.ok(
      (await p.innerText(".flavorFoot strong")).includes("$" + n + ".00"),
    );
  await add(0);
  await add(0);
  await p.click(".flavorBtn");
  await pick("Agua / Mango");
  await pick("Agua / Limón");
  await total(86);
  await pick("Leche / Fresa");
  await total(129);
  if (process.env.PROOF) await p.screenshot({ path: process.env.PROOF });
  await pick("Quitar unidad 2");
  await total(86);
  await p.click(".flavors .go");
  assert.equal(await p.locator(".entry").count(), 2);
  await p.click(".basket>.posRow button");
  await add(1);
  await p.click(".flavorBtn");
  await pick("Leche / Chocolate");
  await pick("Leche / Fresa");
  await total(63);
  await pick("Agua / Mango");
  await total(126);
  await p.click(".flavors .go");
  await p.click(".basket>.posRow button");
  await p.setViewportSize({ width: 390, height: 844 });
  await add(0);
  await p.click(".flavorBtn");
  await pick("Agua / Mango");
  await pick("Agua / Mango");
  await total(86);
  await p.click(".flavors .go");
  assert.equal(await p.locator(".entry").count(), 1);
  console.log("PASS");
} finally {
  await b.close();
}

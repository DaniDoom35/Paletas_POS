import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    viewport: { width: 1275, height: 686 },
    hasTouch: true,
  });
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  const click = (s) => p.click(s),
    nav = (t) => click('[title="' + t + '"]');
  await p.goto("http://localhost:4173/?demo=1");
  await nav("Catálogo");
  await click(".artPicker summary");
  assert.equal(await p.locator(".artPicker button").count(), 3);
  await click('.artPicker button:has-text("Calcomanía")');
  await click('.catalogTiles button:has-text("Helado 1 bola")');
  await click('.flavorSettings button:has-text("Mango")');
  await click(".productEditor .pinkBtn");
  await p.waitForSelector(".productEditor", { state: "hidden" });
  await p.getByRole("button", { name: "Promociones", exact: true }).click();
  await click('button:has-text("2x1 en paletas")');
  await click(".offerChecks input:not([name])");
  await p.check('.offerChecks [value="branch-centro"]');
  await click(".dealForm button");
  await p.waitForSelector('p:has-text("Guardada")');
  await nav("Caja");
  await click('.tile:has-text("Helado 2 bolas")');
  assert.ok(await p.locator('[aria-label="Agua / Mango"]').isDisabled());
  await p.keyboard.press("Escape");
  await p.selectOption("select.branchBadge", "branch-norte");
  await click('.tile:has-text("Helado 2 bolas")');
  assert.ok(await p.locator('[aria-label="Agua / Mango"]').isEnabled());
  await p.keyboard.press("Escape");
  assert.doesNotMatch(await p.innerText(".quickDeals"), /2x1/);
  await nav("Usuarios");
  await click(".accessSettings summary");
  await p.check('[name="requirePin"]');
  await p.fill('.accessSettings [name="confirm"]', "9999");
  await click(".accessSettings button");
  await p.waitForSelector(".accessSettings small:has-text('guardada')");
  await click(".logoutButton");
  await p.fill(".login input", "4101");
  await p.waitForSelector('.login small:has-text("PIN")');
  await p.fill(".login input", "1234");
  await click('.tile:has-text("Paleta de agua")');
  await click(".flavors section button");
  await click(".flavors section button");
  await click(".flavors .go");
  await click(".basket .go");
  await click(".notes button:last-child");
  assert.ok(await p.locator(".paybox[open] .go").isDisabled());
  await click(".operator button");
  await p.fill(".operatorPin input", "4101");
  await p.waitForSelector(".operatorPin small");
  await p.fill(".operatorPin input", "4100");
  await p.waitForSelector('.operator:has-text("Sofía")');
  if (await p.locator(".operatorPin input").count())
    await p.fill(".operatorPin input", "4100");
  if (
    await p.locator('.paybox[open] button:has-text("Confirmar PIN")').count()
  ) {
    await click('.paybox[open] button:has-text("Confirmar PIN")');
    await p.fill(".operatorPin input", "4100");
  }
  await click(".paybox[open] .go");
  await p.waitForSelector(".paidNotice");
  const receipt = await p.locator(".printOnly").textContent();
  assert.match(receipt, /Sofía/);
  assert.match(receipt, /2x1/);
  assert.match(receipt, /Folio \d{3}-0001/);
  console.log("PASS access");
} finally {
  await b.close();
}

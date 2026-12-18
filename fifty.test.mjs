import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    viewport: { width: 1275, height: 686 },
    hasTouch: true,
  });
  p.setDefaultTimeout(4500);
  p.on("pageerror", console.error);
  const click = (s) => p.click(s),
    nav = (t) => click('[title="' + t + '"]');
  await p.goto("http://localhost:4173");
  await p.fill(".login input", "1234");
  await p.waitForSelector(".basket");
  await p.evaluate(() => (window.print = () => {}));
  for (let n = 1; n <= 50; n++) {
    await p.locator('.tile:has-text("Papas")').evaluate((e) => e.click());
    await p.locator(".basket .go").evaluate((e) => e.click());
    await p.waitForSelector(".paybox[open]");
    await p.locator(".notes button:last-child").evaluate((e) => e.click());
    await p.waitForFunction(
      () => !document.querySelector(".paybox[open] .go").disabled,
    );
    await p.locator(".paybox[open] .go").evaluate((e) => e.click());
    await p.waitForSelector(".paybox[open]", { state: "hidden" });
  }
  await nav("Corte de caja");
  await p.waitForSelector(".cutTickets");
  assert.equal(await p.locator(".cutScroll tbody tr").count(), 6);
  assert.equal(await p.locator(".allTickets tbody tr").count(), 50);
  const rect = await p
    .locator('.drawerBox button:has-text("Cerrar turno")')
    .boundingBox();
  assert.ok(rect.y >= 0 && rect.y + rect.height <= 686);
  await click('.pageCut button:has-text("Siguiente")');
  await click('.drawerBox button:has-text("Cerrar turno")');
  await p.fill(".drawerBox [name=amount]", "2750");
  await click(".cutRef");
  await p.waitForSelector(".cutTickets dialog[open] .soldItems");
  await p.keyboard.press("Escape");
  assert.equal(await p.inputValue(".drawerBox [name=amount]"), "2750");
  assert.match(await p.innerText(".pageCut"), /2 \/ 9/);
  await p.fill(".ticketFilters input", "0050");
  await p.waitForSelector('.cutRef:has-text("0050")');
  assert.equal(await p.locator(".cutRef").count(), 1);
  await p.emulateMedia({ media: "print" });
  assert.equal(await p.locator(".allTickets tbody tr:visible").count(), 50);
  console.log("PASS 50");
} finally {
  await b.close();
}

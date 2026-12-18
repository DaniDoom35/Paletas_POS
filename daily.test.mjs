import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ hasTouch: true });
  p.setDefaultTimeout(4000);
  await p.goto("http://localhost:4173/?demo=1");
  await p.click('[title="Catálogo"]');
  await p.click(".artPicker summary");
  if (process.env.PROOF)
    await p.locator(".artPicker").screenshot({ path: process.env.PROOF });
  await p.click('[title="Administración"]');
  await p.click('.storeTabs button:has-text("Centro")');
  await p.waitForSelector(".activity .saleRow");
  for (const [width, height] of [
    [1275, 686],
    [768, 1024],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.locator(".activity").scrollIntoViewIfNeeded();
    const pos = await p.evaluate(() => {
      const m = document.querySelector(".app>.main");
      m.scrollTop = 500;
      window.scrollTo(0, 500);
      return [
        m.querySelector("header").getBoundingClientRect().top,
        m.scrollTop + scrollY,
        m.scrollWidth - m.clientWidth,
        scrollY,
        m.scrollTop,
        m.clientHeight,
        getComputedStyle(m.querySelector("header")).position,
        getComputedStyle(m).overflowY,
      ];
    });
    console.log(width, pos);
    assert(pos[0] === 0 && pos[1] > 0 && pos[2] <= 1);
  }
  await p.setViewportSize({ width: 1275, height: 686 });
  await p.selectOption('[aria-label="Todos los pagos"]', "Efectivo");
  assert.deepEqual(
    [...new Set(await p.locator(".activity .way").allTextContents())],
    ["Efectivo"],
  );
  await p.fill('[aria-label="Folio o producto"]', "ZZZZZ");
  await p.waitForSelector(".activity p:has-text('Sin coincidencias')");
  await p.click('button:has-text("Limpiar filtros")');
  await p.waitForSelector(".activity .saleRow");
  await p.click('button:has-text("Billetes y monedas")');
  await p.fill('[name="50000"]', "2");
  await p.waitForSelector('.cashBand:has-text("1,000.00")');
  await p.fill("[name=note]", "Prueba");
  await p.click('button:has-text("Guardar arqueo")');
  await p.waitForSelector("text=Arqueo guardado");
} finally {
  await b.close();
}

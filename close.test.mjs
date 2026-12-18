import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1275, height: 686 } });
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  await p.goto("http://localhost:4173");
  async function login(pin) {
    await p.fill(".login input", pin);
    await p.click(".login button");
    await p.waitForSelector(".basket");
  }
  await login("1234");
  await p.click('[title="Corte de caja"]');
  await p.fill(".drawerBox [name=amount]", "559");
  await p.click(".drawerBox form.pinkBtn,.drawerBox .correction .pinkBtn");
  await p.click('.drawerBox button:has-text("Cerrar turno")');
  await p.fill(".drawerBox [name=amount]", "550");
  await p.waitForSelector('.cutWarning:has-text("9.00")');
  await p.click(".drawerBox .correction .pinkBtn");
  await p.fill("[name=explanation]", "Reconteo con gerente");
  await p.click(".drawerBox .correction .pinkBtn");
  await p.waitForSelector('.drawerBox h2:has-text("Turno cerrado")');
  assert.equal(await p.locator(".basket").count(), 0);
  assert.equal(
    await p.evaluate(() => localStorage.getItem("paletas-user")),
    null,
  );
  await p.emulateMedia({ media: "print" });
  await p.waitForSelector(".cutBrand img");
  assert.ok(
    await p.locator(".cutBrand img").evaluate((i) => i.naturalWidth > 0),
  );
  await p.emulateMedia({ media: "screen" });
  await p.click(".drawerBox .actionGroup .pinkBtn");
  await login("2345");
  await p.click('[title="Reportes"]');
  await p.click('button:has-text("Cortes de caja")');
  await p.click('button:has-text("Pendiente de revisión")');
  await p.fill(".reviewCut textarea", "Verificados comprobantes");
  await p.click(".reviewCut button");
  await p.waitForSelector('.cutWarning:has-text("Verificados comprobantes")');
  await p.keyboard.press("Escape");
  await p.click('[title="Inventario"]');
  await p.click('button:has-text("Bitácora")');
  await p.waitForSelector('.ops .best:has-text("Verificados comprobantes")');
  await p.waitForSelector('.ops .best:has-text("Reconteo con gerente")');
  console.log("PASS");
} finally {
  await b.close();
}

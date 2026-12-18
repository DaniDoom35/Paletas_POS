import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1024, height: 768 } });
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  const click = (t) => p.getByRole("button", { name: t, exact: true }).click(),
    fill = (k, v) => p.fill(".drawerBox [name=" + k + "]", v),
    save = () => p.click(".drawerBox .correction .pinkBtn");
  await p.goto("http://localhost:4173");
  await p.fill(".login input", "1234");
  await p.click('[title="Corte de caja"]');
  await fill("amount", "1000");
  await save();
  await click("Resguardo");
  await fill("amount", "1000");
  await fill("reason", "Entrega a gerente");
  await save();
  await p.waitForSelector(
    '.salePair:has-text("En resguardo"):has-text("$1,000.00")',
  );
  await p.waitForSelector('.expected:has-text("$0.00")');
  await click("Cerrar turno");
  await fill("amount", "0");
  assert.equal(await p.locator(".cutWarning").count(), 0);
  await click("Volver");
  await click("Reintegrar");
  await fill("approval", "1234");
  await fill("amount", "1000");
  await fill("reason", "No salió del cajón");
  await save();
  await p.waitForSelector('.drawerBox [role="alert"]:has-text("PIN")');
  await fill("approval", "2345");
  await save();
  await p.waitForSelector('.expected:has-text("$1,000.00")');
  await p.waitForSelector('.salePair:has-text("Autorizó Encargado Luis")');
  await click("Cerrar turno");
  await fill("amount", "1000");
  await save();
  await p.waitForSelector('.salePair:has-text("Diferencia"):has-text("$0.00")');
  console.log("PASS resguardo");
} finally {
  await b.close();
}

import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1024, height: 768 } });
  p.setDefaultTimeout(3500);
  p.on("pageerror", console.error);
  await p.goto("http://localhost:4173");
  await p.fill(".login input", "9999");
  await p.click('[title="Catálogo"]');
  await p.getByRole("button", { name: "Sucursales", exact: true }).click();
  await p.click('.branchCards button:has-text("Centro")');
  await p.fill(".branchEditor [name=limit]", "200");
  await p.click(".branchEditor .pinkBtn");
  await p.click('[title="Corte de caja"]');
  assert.equal(await p.locator(".cashRules input").count(), 0);
  async function move(amount) {
    await p.fill(".drawerBox [name=amount]", String(amount));
    await p.click(".drawerBox form .pinkBtn");
  }
  await move(300);
  await p.waitForSelector(".drawerBox .safeAlert");
  await p.click('.drawerBox button:has-text("Resguardo")');
  await p.fill(".drawerBox [name=reason]", "Entrega a gerencia");
  await move(400);
  await p.waitForSelector("text=El retiro", { state: "visible" });
  await move(150);
  await p.waitForSelector(
    '.drawerBox .salePair:has-text("Salida · Resguardo")',
  );
  await p.waitForSelector(".drawerBox .safeAlert", { state: "hidden" });
  await p.waitForSelector(
    '.drawerBox .salePair:has-text("Efectivo esperado"):has-text("$150.00")',
  );
  await p.keyboard.press("Escape");
  await p.click('[title="Inventario"]');

  for (const type of ["in", "classify"]) {
    await p
      .getByRole("button", { name: "Registrar movimiento", exact: true })
      .click();
    await p.selectOption(".stockEntry [name=id]", "menu-0");
    await p.selectOption(".stockEntry [name=type]", type);
    if (type === "classify")
      await p.selectOption(".stockEntry [name=flavor]", "Agua / Mango");
    await p.fill(".stockEntry [name=qty]", type === "in" ? "5" : "3");
    await p.fill(".stockEntry [name=reason]", "Conteo inicial");
    await p.click(".stockEntry button[type=submit]");
    await p.waitForSelector(".stockEntry", { state: "hidden" });
  }
  await p.click('button:has-text("Bitácora")');
  await p.waitForSelector('.activityTable tr:has-text("Asignación")');
  const download = p.waitForEvent("download");
  await p.getByRole("button", { name: "Exportar vista CSV" }).click();
  const d = await download;
  if (process.env.LOG_EXAMPLE) await d.saveAs(process.env.LOG_EXAMPLE);
  const data = await (
    await import("node:fs/promises")
  ).readFile(await d.path(), "utf8");
  for (const term of ["Resguardo", "Error", "Mango", "5 → 5"])
    assert.ok(data.includes(term), term);
  console.log("PASS caja");
} finally {
  await b.close();
}

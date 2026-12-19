import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1320, height: 880 } });
try {
  page.setDefaultTimeout(6000);
  await page.goto("http://localhost:4173/?demo=1");
  await page.click('[title="Inventario"]');
  await page.waitForSelector(".groups summary");
  await page.getByRole("button", { name: /Existencias bajas/ }).click();
  assert.equal(
    await page.getByLabel("Estado de existencias").inputValue(),
    "low",
  );
  assert.match(await page.locator(".groups").innerText(), /Existencias bajas/);
  await page.getByRole("button", { name: /Solo ventas/ }).click();
  assert.doesNotMatch(await page.locator(".groups").innerText(), /Reponer/);

  await page.click('[title="Bitácora"]');
  await page.waitForSelector(".activityTable tbody tr");
  await page.getByLabel("Tipo", { exact: true }).selectOption("Inventario");
  const visible = page.locator(".activityTable tbody tr");
  assert.ok(await visible.count());
  assert.ok(
    (await visible.locator(".activityBadge").allTextContents()).every(
      (name) => name === "Inventario",
    ),
  );
  await page.locator(".activityOpen").first().click();
  await page.waitForSelector(".eventDialog[open]");
  assert.match(await page.locator(".eventDialog").innerText(), /Centro/);
  await page.getByRole("button", { name: "Cerrar detalle" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar vista CSV" }).click(),
  ]);
  assert.match(download.suggestedFilename(), /bitacora-.*\.csv/);
  await page.getByRole("button", { name: "Limpiar filtros" }).click();
  await page.getByRole("button", { name: "Siguiente" }).click();
  assert.match(
    await page.locator(".operationPager span").innerText(),
    /Página 2/,
  );
  await page
    .getByLabel("Sucursal", { exact: true })
    .selectOption("branch-norte");
  await page.locator(".activityOpen").first().click();
  assert.match(await page.locator(".eventDialog").innerText(), /Norte/);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const title of ["Bitácora", "Inventario"]) {
    await page.click('[title="' + title + '"]');
    assert(
      await page
        .locator(".main")
        .evaluate((main) => main.scrollWidth <= main.clientWidth + 1),
    );
  }
  console.log("PASS · Inventario y Bitácora");
} finally {
  await browser.close();
}

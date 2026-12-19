import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
try {
  page.setDefaultTimeout(8500);
  await page.goto("http://127.0.0.1:4173/");
  await page.fill(".login input", "9999");
  await page.click('[title="Inventario"]');

  const stock = page.getByRole("dialog", { name: "Detalle de inventario" });
  const openPaleta = async () => {
    await page
      .getByRole("button", { name: "Ver existencias de Paleta", exact: true })
      .click();
    await stock
      .getByRole("button", { name: "Paleta de agua", exact: true })
      .click();
  };
  const flavor = (name) =>
    stock
      .locator(".inventoryFlavor")
      .filter({ has: page.getByText(name, { exact: true }) });
  await openPaleta();
  assert.equal(await stock.locator(".inventoryFlavor").count(), 14);
  assert.match(await flavor("Limón").innerText(), /Sin conteo por sabor/);
  await stock
    .getByRole("button", { name: "Capturar conteo por sabor" })
    .click();
  await page.getByLabel("Cantidad de Agua / Limón", { exact: true }).fill("12");
  await page.getByLabel("Cantidad de Agua / Fresa", { exact: true }).fill("0");
  await page
    .getByRole("button", { name: "Guardar conteo", exact: true })
    .click();
  await page.getByText(/2 movimientos registrados/).waitFor();
  await page.locator(".stockTile").filter({ hasText: "12 uds." }).waitFor();
  await openPaleta();
  assert.match(await flavor("Limón").innerText(), /Mostrador 12/);
  assert.match(await flavor("Fresa").innerText(), /Mostrador 0/);
  assert.match(await flavor("Piña").innerText(), /Sin conteo/);
  if (process.env.INVENTORY_PROOF)
    await page.screenshot({ path: process.env.INVENTORY_PROOF });
  await stock
    .getByRole("button", { name: "Cerrar detalle de inventario" })
    .click();

  await page.getByRole("button", { name: /^Insumos/ }).click();
  await page.getByRole("button", { name: "Nuevo insumo", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Nuevo insumo" });
  await create.getByRole("button", { name: "Vasos", exact: true }).click();
  await create.locator('[name="qty"]').fill("40");
  await create.locator('[name="minimum"]').fill("10");
  await create
    .getByRole("button", { name: "Guardar insumo", exact: true })
    .click();
  const supply = page.getByRole("button", {
    name: "Ver existencias de Vasos",
    exact: true,
  });
  await supply.getByText("40 piezas", { exact: true }).waitFor();
  await supply.click();
  await stock
    .getByRole("button", { name: "Registrar movimiento", exact: true })
    .click();
  await page.locator(".stockEntry [name=type]").selectOption("out");
  await page
    .locator(".stockEntry [name=cause]")
    .selectOption("Consumo interno");
  await page.locator(".stockEntry [name=qty]").fill("5");
  await page.locator(".stockEntry [name=reason]").fill("Egreso para mostrador");
  await page
    .getByRole("button", { name: "Guardar movimiento", exact: true })
    .click();
  await supply.getByText("35 piezas", { exact: true }).waitFor();
  await page.click('[title="Caja"]');
  await page.waitForSelector(".tile");
  assert.equal(await page.locator('.tile:has-text("Vasos")').count(), 0);

  await page.click('[title="Inventario"]');
  await page.setViewportSize({ width: 390, height: 844 });
  await openPaleta();
  assert(
    await stock.evaluate(
      (dialog) => dialog.scrollWidth <= dialog.clientWidth + 1,
    ),
  );
  console.log(
    "PASS · sabores, conteo cero y pendiente, insumos internos y móvil",
  );
} finally {
  await browser.close();
}

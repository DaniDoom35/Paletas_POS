import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1275, height: 686 } });
  p.setDefaultTimeout(3500);
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto("http://localhost:4173/?demo=1");
  const nav = async (title) => {
    await p.click('[title="' + title + '"]');
    const r = await p.locator("header").boundingBox();
    assert.equal(r.height, 86);
    console.log(title, r.y);
  };
  await p.click(".tile");
  await p.click(".flavors section button");
  await p.click(".flavors .go");
  await p.click(".hold");
  await p.click(".hold");
  await p.waitForSelector(".entry");
  await p.click(".basket>.posRow button");
  await nav("Usuarios");
  await p.waitForSelector(".profile");
  assert.equal(await p.locator(".profile").count(), 6);
  await p.screenshot({ path: "users.png" });
  await nav("Inventario");
  await p.waitForSelector(".groups summary");
  await p.click(".groups summary");
  await p.screenshot({ path: "stock.png" });
  await p.click("text=Nuevo producto");
  await p.fill(".ops dialog[open] [name=name]", "Helado 4 bolas");
  await p.fill(".ops dialog[open] [name=price]", "95");
  await p.fill(".ops dialog[open] [name=qty]", "10");
  await p.click(".ops dialog[open] .pinkBtn");

  await p
    .getByRole("button", { name: "Registrar movimiento", exact: true })
    .click();
  await p.selectOption(".stockEntry [name=id]", { label: "Helado 4 bolas" });
  await p.selectOption(".stockEntry [name=type]", "out");
  await p.selectOption(".stockEntry [name=cause]", "Daño");
  await p.fill(".stockEntry [name=reason]", "Revisión prueba");
  await p.click(".stockEntry button[type=submit]");
  await p.waitForSelector("text=Movimiento registrado");
  await p.getByRole("button", { name: "Bitácora" }).click();
  await p.waitForSelector("text=Daño · Revisión prueba");
  await nav("Administración");
  await nav("Reportes");
  await p.waitForSelector(".salesPanel .saleRow");
  console.log("tickets", await p.locator(".salesPanel .saleRow").count());
  await p.getByText("Ventas por cajero", { exact: true }).click();
  await p.click(".employee>button");
  await p.waitForSelector(".history .historyOpen");
  await p.screenshot({ path: "history.png" });
  await p.goto("http://localhost:4173/");
  await p.waitForSelector(".login");
  console.log("PASS");
} finally {
  await b.close();
}

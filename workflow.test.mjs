import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    viewport: { width: 1275, height: 686 },
    hasTouch: true,
  });
  p.setDefaultTimeout(3500);
  p.on("pageerror", console.error);
  const click = (s) => p.click(s),
    nav = (t) => click('[title="' + t + '"]');
  async function login(pin) {
    await p.fill(".login input", pin);
    await click(".login button");
    await p.waitForSelector(".basket");
  }
  await p.goto("http://localhost:4173/?demo=1");
  await nav("Administración");
  await click('.storeTabs button:has-text("Norte")');
  await click(".storeInfo summary");
  for (const [k, v] of Object.entries({
    address: "Av. Ejemplo 3",
    postalCode: "01234",
    city: "Prueba",
  }))
    await p.fill(".storeInfo [name=" + k + "]", v);
  await click(".storeInfo button");
  await p.waitForSelector(".storeInfo small:has-text('Guardado')");
  await nav("Caja");
  assert.equal(await p.inputValue("select.branchBadge"), "branch-norte");
  await nav("Corte de caja");
  assert.equal(await p.inputValue(".cutBranch select"), "branch-norte");
  await click(".drawerBox .saleTitle button");
  await nav("Catálogo");
  await click('.storeTabs button:has-text("Lista")');
  await click('.catalogRows button:has-text("Topping")');
  await click('.productEditor button:has-text("Eliminar")');
  await click('.productEditor button:has-text("Confirmar eliminación")');
  await p.waitForSelector('.catalogRows button:has-text("Topping")', {
    state: "hidden",
  });
  await click('.storeTabs button:has-text("Eliminados")');
  await click('.catalogRows button:has-text("Topping")');
  await click('.productEditor button:has-text("Restaurar")');
  await click('.storeTabs button:has-text("Volver a productos")');
  await click('.storeTabs button:has-text("Cuadrícula")');
  await click('.catalogTiles button:has-text("Helado 1 bola")');
  await click(".productEditor input[type=checkbox]:not([name])");
  await p.check('.productEditor [value="branch-centro"]');
  await click(".productEditor .actionGroup .pinkBtn");
  await p.waitForSelector(".productEditor", { state: "hidden" });
  await nav("Caja");
  await p.waitForSelector(".tile");
  assert.equal(await p.locator('.tile:has-text("Helado 1 bola")').count(), 0);
  await p.evaluate(() => {
    window.print = () => (window.printed = true);
  });
  await click('.tile:has-text("Helado 2 bolas")');
  await click(".flavors section button");
  await click(".flavors .go");
  await click(".basket .go");
  await click(".notes button:last-child");
  await click(".previewSwitch");
  await click(".paybox[open] .go");
  await p.waitForSelector(".receiptPreview");
  assert.match(await p.innerText(".receiptPreview"), /01234/);
  assert.ok(!(await p.evaluate(() => window.printed)));
  await nav("Inventario");
  await click(".unitPanel summary");
  await p.waitForSelector(".unitRows div");
  await click('.unitPanel button:has-text("Comparar")');
  await p.selectOption('.unitPanel [aria-label="Barras"]', "Pastel");
  await p.waitForSelector(".pie");
  await nav("Usuarios");
  await click('.profile:has-text("Mario") button:has-text("Eliminar")');
  await p.fill(".staffRecord[open] input[name=reason]", "Prueba");
  await click(".staffRecord[open] .redBtn");
  await click('button:has-text("Eliminados")');
  await click('.profile:has-text("Mario") button:has-text("Historial")');
  await p.waitForSelector(".staffRecord[open] .saleRow");
  await p.keyboard.press("Escape");
  await click(".logoutButton");
  await login("1234");
  await click(".ticketTools button");
  const requested = await p.innerText(".lookup .saleRow b");
  await click(".lookup .saleRow");
  await click('button:has-text("Solicitar cancelación")');
  await p.fill(".correction textarea", "Pedido equivocado");
  await click(".correction .redBtn");
  await p.waitForSelector('.lookup .badge:has-text("Por revisar")');
  await p.keyboard.press("Escape");
  await click(".logoutButton");
  await login("2345");
  await nav("Reportes");
  await p.fill('[placeholder="Buscar folio"]', requested);
  await p.selectOption('[aria-label="Estado"]', "pending");
  await click('.salesPanel .saleRow:has-text("Por revisar")');
  if (process.env.REJECT) {
    await click('button:has-text("Rechazar solicitud")');
    await p.fill(".correction textarea", "Revisión");
    await click(".correction .redBtn");
    await p.waitForSelector(".salesPanel .saleRow", { state: "hidden" });
    await p.selectOption('[aria-label="Estado"]', "paid");
    await click(".salesPanel .saleRow");
    await p.waitForSelector(".cutWarning:has-text('Rechazada')");
  } else {
    await click('button:has-text("Autorizar cancelación")');
    await p.fill(".correction textarea", "Verificado");
    await click(".correction .redBtn");
    await p.waitForSelector(".salesPanel .saleRow", { state: "hidden" });
    await p.selectOption('[aria-label="Estado"]', "cancelled");
    await click(".salesPanel .saleRow");
    await p.waitForSelector(".cutWarning:has-text('Autorizada')");
  }
  console.log("PASS");
} finally {
  await b.close();
}

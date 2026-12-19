import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1275, height: 686 } });
  p.setDefaultTimeout(3000);
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto("http://localhost:4173/");
  await p.fill(".login input", "9999");
  const nav = (t) => p.click('[title="' + t + '"]');
  await nav("Inventario");

  for (const flavor of ["Jamaica", "Horchata"]) {
    await p
      .getByRole("button", { name: "Registrar movimiento", exact: true })
      .click();
    await p.selectOption(".stockEntry [name=id]", "menu-12");
    await p.selectOption(".stockEntry [name=flavor]", "Agua / " + flavor);
    await p.fill(".stockEntry [name=qty]", "5");
    await p.fill(".stockEntry [name=reason]", "Preparación");
    await p.click(".stockEntry button[type=submit]");
    await p.waitForSelector(".stockEntry", { state: "hidden" });
  }
  await nav("Caja");
  await p.click('.tile:has-text("Agua ½ litro")');
  await p.click('.flavors button:has-text("Frutas")');
  assert.match(await p.innerText(".flavorFoot strong"), /40.00/);
  await p.keyboard.press("Escape");
  await p.click('.tile:has-text("Agua 1 litro")');
  for (const n of ["Jamaica", "Horchata"])
    await p.click('.flavors button:has-text("' + n + '")');
  assert.match(await p.innerText(".flavorFoot strong"), /110.00/);
  await p.click(".flavors .go");
  await p.evaluate(() => (window.print = () => {}));
  await p.click(".basket .go");
  await p.click(".notes button:nth-child(4)");
  await p.click(".paybox[open] .go");
  assert.match(await p.innerText(".paidNotice"), /Cambio .*90.00/);
  async function verify(qty) {
    await nav("Inventario");
    await p.click('.stockTile:has-text("Agua")');
    await p
      .locator(".inventoryPresentations")
      .getByRole("button", { name: "Agua 1 litro", exact: true })
      .click();
    for (const n of ["Jamaica", "Horchata"]) {
      const flavorCard = p
        .locator(".inventoryFlavor")
        .filter({ has: p.getByText(n, { exact: true }) });
      assert.equal(
        await flavorCard.locator(".inventoryFlavorTop strong").innerText(),
        String(qty),
      );
    }
    await p
      .getByRole("button", { name: "Movimientos", exact: true })
      .first()
      .click();
    for (const n of ["Jamaica", "Horchata"]) {
      await p.selectOption(".stockHistory select", "Agua / " + n);
      await p.waitForSelector(".stockRow");
      assert.equal(await p.locator(".stockRow").count(), qty === 4 ? 2 : 3);
    }
    await p.keyboard.press("Escape");
  }
  await verify(4);
  await nav("Reportes");
  await p.click(".salesPanel .saleRow");
  await p.click("text=Cancelar ticket");
  await p.fill(".correction textarea", "Prueba");
  await p.click(".correction .redBtn");
  await p.waitForSelector(".saleRow .void");
  await verify(5);
  console.log("PASS");
} finally {
  await b.close();
}

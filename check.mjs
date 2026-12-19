import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({ hasTouch: true });
  page.setDefaultTimeout(3000);
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto("http://localhost:4173", {
    waitUntil: "domcontentloaded",
    timeout: 12000,
  });
  await page.locator("input").fill("9999");
  await page.click('[title="Inventario"]');

  await page
    .getByRole("button", { name: "Registrar movimiento", exact: true })
    .click();
  await page.selectOption(".stockEntry [name=id]", "menu-0");
  await page.fill(".stockEntry [name=qty]", "4");
  await page.fill(".stockEntry [name=reason]", "Compra");
  await page.click(".stockEntry button[type=submit]");
  await page
    .getByRole("button", { name: "Ver existencias de Helado", exact: true })
    .locator(".metricRing")
    .getByText("4", { exact: true })
    .waitFor();
  await page.click('[title="Catálogo"]');
  await page.getByText("Promociones", { exact: true }).click();
  await page.fill("[name=percent]", "10");
  await page.click(".dealForm button");
  await page.waitForSelector("text=Desactivar");
  await page.click('[title="Caja"]');
  await page.locator(".tile").first().tap();
  await page.click(".flavors section button");
  await page.click(".flavors .go");
  await page.locator(".step button").last().tap();
  await page.click(".undo");

  console.log(await page.locator(".bill").innerText());
  for (const [width, height] of [
    [1275, 686],
    [768, 1024],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".basket>.posRow,.entry>.posRow,.shelf>.posRow",
          ),
        ].every(
          (x) =>
            x.offsetHeight >= 24 &&
            x.getBoundingClientRect().bottom <=
              x.nextElementSibling.getBoundingClientRect().top + 1,
        ),
      ),
    );
    await page.locator(".basket .go").tap();
    await page.locator(".notes").getByText("$100", { exact: true }).tap();
    assert.deepEqual(
      await page.evaluate(() => [
        document.body.scrollWidth,
        ...Array.from(
          document.querySelectorAll(".paybox[open],.notes,.basket,.till"),
        ).map((x) => x.scrollWidth - x.clientWidth),
      ]),
      [width, 0, 0, 0, 0],
    );
    await page.click(".paybox[open] .posRow button");
  }
  await page.evaluate(() => (window.print = () => (window.printed = true)));
  await page.click(".basket .go");
  await page.click(".notes button:last-child");
  await page.click(".paybox[open] .go");
  await page.waitForFunction(() => window.printed);
  await page.emulateMedia({ media: "print" });
  assert.match(await page.locator(".thermalTicket").innerText(), /38.70/);
  console.log(
    await page.locator(".thermalTicket").evaluate((e) => {
      let a = [e.textContent];
      while (e) {
        a.push([
          e.className,
          getComputedStyle(e).visibility,
          getComputedStyle(e).display,
        ]);
        e = e.parentElement;
      }
      return a;
    }),
  );
  assert.ok(
    await page
      .locator(".thermalTicket img")
      .evaluate((el) => el.naturalWidth > 0),
  );
  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 1275, height: 686 });
  await page.getByRole("button", { name: "Mis tickets" }).click();
  await page.click('.findSale button:has-text("Ayer")');
  assert.equal(await page.locator(".lookup .saleRow").count(), 0);
  await page.click('.findSale button:has-text("Hoy")');
  await page.click(".lookup .saleRow");
  await page.click(".saleDialog[open] .pinkBtn");
  await page.waitForFunction(() =>
    document.querySelector(".thermalTicket").textContent.includes("COPIA"),
  );
  async function login(pin) {
    await page.click(".logoutButton");
    await page.fill(".login input", pin);
    await page.waitForSelector(".basket");
  }
  await page.click('[title="Corte de caja"]');
  await page.waitForSelector(".cutTickets tbody tr");
  assert.match(await page.innerText(".cutTickets tbody"), /38.70/);
  await page.click('.drawerBox button:has-text("Cerrar turno")');
  await page.fill(".drawerBox [name=amount]", "38.70");
  await page.click(".drawerBox form .pinkBtn");
  await page.waitForSelector(
    '.drawerBox .salePair:has-text("Diferencia"):has-text("$0.00")',
  );
  await page.waitForSelector(".drawerBox .sendClose input");
  await page.click(".drawerBox .saleTitle button");
  await page.fill(".login input", "9999");
  await page.click('[title="Inventario"]');
  await page
    .getByRole("button", { name: "Ver existencias de Helado", exact: true })
    .locator(".metricRing")
    .getByText("3", { exact: true })
    .waitFor();
  await page.click('[title="Caja"]');
  await login("1234");
  assert.equal(
    await page
      .locator('[title="Administración"],[title="Catálogo"],[title="Reportes"]')
      .count(),
    0,
  );
  await page.click(".ticketTools button:first-child");
  await page.waitForSelector(".lookup[open]");
  assert.equal(await page.locator(".lookup .saleRow").count(), 0);
  await page.click(".lookup .posRow button");
  await login("2345");
  await page.click('[title="Usuarios"]');
  await page.fill("[name=name]", "Prueba local");
  await page.fill("[name=pin]", "6789");
  await page.click(".productForm button");
  await page.waitForSelector('.tr:has-text("Prueba local"):has-text("Centro")');
  await page.click('[title="Administración"]');
  assert.equal(await page.locator('[title="Catálogo"]').count(), 0);
  await page.fill("[name=counted]", "38.70");
  await page.click(
    ".cashCheck button[type=submit], .cashCheck button:not([type])",
  );
  await page.waitForSelector("text=Diferencia $0.00");
  await page.click('[title="Reportes"]');
  await page.waitForSelector(".salesPanel");
  await page.click(".salesPanel .saleRow");
  await page.getByText("Cambiar pago", { exact: true }).click();
  await page.selectOption(".correction select", "Tarjeta");
  await page.fill(".correction textarea", "Prueba");
  await page.click(".correction .pinkBtn");
  await page.waitForSelector('.saleRow:has-text("Tarjeta")');
  await page.click(".salesPanel .saleRow");
  await page.getByText("Cancelar ticket", { exact: true }).click();
  await page.fill(".correction textarea", "Prueba");
  await page.click(".correction .redBtn");
  await page.waitForSelector(".saleRow .void");
  await page.getByText("Ventas por cajero", { exact: true }).click();
  await page.click(".employee>button");
  await page.waitForSelector(".person[open]");
  await page.keyboard.press("Escape");
  await page.click('[title="Inventario"]');
  await page
    .getByRole("button", { name: "Ver existencias de Helado", exact: true })
    .locator(".metricRing")
    .getByText("4", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Bitácora" }).click();
  await page.waitForSelector('.activityTable tr:has-text("Cancelación")');
} finally {
  await browser.close();
}

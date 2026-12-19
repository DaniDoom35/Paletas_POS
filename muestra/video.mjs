import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { writeFileSync, copyFileSync } from "node:fs";
const b = await chromium.launch({ channel: "msedge" });
const size = { width: 1280, height: 720 };
const p = await b.newPage({
  viewport: size,
  offline: true,
  recordVideo: { dir: "muestra-local", size },
});
const video = p.video();
const start = Date.now();
const stamp = () =>
  new Date(Date.now() - start).toISOString().slice(11, 23).replace(".", ",");
let captions = "",
  n = 0;
const wait = (ms) => p.waitForTimeout(ms);
async function show(title, actions, ms = 3200) {
  const t = stamp();
  await actions();
  await wait(ms);
  captions += ++n + "\n" + t + " --> " + stamp() + "\n" + title + "\n\n";
}
p.setDefaultTimeout(2500);
try {
  await p.goto(pathToFileURL("muestra-local/La-Michoacana-Demo.html").href);
  await show(
    "La Michoacana Natural Prime    /    Dos sucursales con datos de prueba",
    async () => {},
    2500,
  );
  await show(
    "Caja    /    Elige un producto para iniciar la venta",
    () => p.click("#tour footer button"),
    2600,
  );
  await show(
    "La paleta de agua cuesta $35. Elegimos limón.",
    async () => {
      await p.click('.tile:has-text("Paleta de agua")');
      await wait(900);
      await p.click('[aria-label="Agua / Limón"]');
    },
    2200,
  );
  await show("La promoción se aplica sola. El cliente ahorra $3.50.", () =>
    p.click(".flavors .go"),
  );
  await show("Recibimos $50. La caja calcula $18.50 de cambio.", async () => {
    await p.click(".basket .go");
    await wait(800);
    await p.click(".notes button:nth-child(2)");
    await p.click(".previewSwitch");
  });
  await show(
    "El ticket guarda sucursal, hora, cajero, sabor y descuento.",
    async () => {
      await p.click(".paybox[open] .go");
      await p.waitForSelector(".receiptPreview .thermalTicket");
    },
    4000,
  );
  await show(
    "Corte de caja    /    Revisa el efectivo esperado y los tickets del turno.",
    async () => {
      await p.click('[title="Corte de caja"]');
      await p.waitForSelector(".expected");
      console.log(await p.innerText(".expected"));
    },
    4000,
  );
  await p.keyboard.press("Escape");
  await show(
    "Tienda    /    El dueño consulta el total de ambas sucursales.",
    async () => {
      await p.click('[title="Administración"]');
      await p.waitForSelector(".activity .saleRow");
    },
  );
  await show("Selecciona Norte para ver sus ventas y formas de pago.", () =>
    p.click('.storeTabs button:has-text("Norte")'),
  );
  await show(
    "Actividad del día    /    Busca un ticket por folio, cajero o forma de pago.",
    async () => {
      await p
        .locator(".activity")
        .evaluate((x) => x.scrollIntoView({ behavior: "smooth" }));
      await wait(1100);
      await p.selectOption('[aria-label="Todos los pagos"]', "Efectivo");
    },
  );
  await show(
    "Reportes    /    Compara el desempeño y consulta los tickets de cada persona.",
    async () => {
      await p.click('[title="Reportes"]');
      await p.getByText("Ventas por cajero", { exact: true }).click();
      await wait(1500);
      await p.click(".employee>button");
    },
    3500,
  );
  await p.keyboard.press("Escape");
  await show(
    "La prueba local es gratuita. Aquí puedes comparar opciones para operar en línea.",
    async () => {
      await p.click(".tourLogo");
      await p.click("#tour nav button:last-child");
    },
    5000,
  );
  writeFileSync("muestra-local/guion.srt", captions);
} finally {
  await p.close();
  await b.close();
  copyFileSync(await video.path(), "muestra-local/rec.webm");
}

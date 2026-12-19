import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    viewport: { width: 1275, height: 686 },
    offline: true,
  });
  p.setDefaultTimeout(3500);
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto(pathToFileURL("muestra-local/La-Michoacana-Demo.html").href);
  await p.click("#tour nav button:last-child");
  assert.match(await p.innerText("#plans"), /450.00/);
  await p.click("#tour footer button");
  await p.click('.tile:has-text("Paleta de agua")');
  await p.click('[aria-label="Agua / Limón"]');
  await p.click(".flavors .go");
  await p.click(".basket .go");
  await p.click(".notes button:nth-child(2)");
  console.log(await p.innerText(".amounts"));
  await p.click(".previewSwitch");
  await p.click(".paybox[open] .go");
  await p.waitForSelector(".receiptPreview .thermalTicket");
  console.log(await p.innerText(".receiptPreview"));
  await p.click('[title="Administración"]');
  await p.waitForSelector(".activity .saleRow");
  await p.click(".tourLogo");
  await p.waitForSelector("#tour[open]");
  console.log(await p.evaluate(async () => await indexedDB.databases()));
} finally {
  await b.close();
}

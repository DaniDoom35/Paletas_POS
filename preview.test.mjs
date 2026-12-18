import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({
    viewport: { width: 1275, height: 686 },
    hasTouch: true,
  });
  p.setDefaultTimeout(4000);
  await p.goto("http://localhost:4173");
  await p.fill(".login input", "1234");
  for (const show of [true, false]) {
    await p.evaluate(() => {
      window.print = () => (window.requested = true);
      window.requested = false;
    });
    await p.tap('.tile:has-text("Malteada")');
    await p.waitForSelector('[aria-label="Agua / Mango"]');
    await p.tap('[aria-label="Leche / Chocolate"]');
    await p.tap(".flavors .go");
    await p.tap(".basket .go");
    await p.tap(".notes button:last-child");
    assert.equal(
      await p.getAttribute(".previewSwitch", "aria-checked"),
      String(!show),
    );
    await p.tap(".previewSwitch");
    await p.tap(".paybox[open] .go");
    await p.waitForFunction(() => window.requested);
    assert.equal(
      await p.locator(".receiptPreview .thermalTicket").count(),
      Number(show),
    );
    if (show)
      assert.match(
        await p.innerText(".receiptPreview"),
        /Malteada Leche \/ Chocolate/,
      );
    await p.reload();
    await p.fill(".login input", "1234");
  }
  console.log("PASS");
} finally {
  await b.close();
}

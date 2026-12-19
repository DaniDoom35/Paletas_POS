import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { db } from "./src/db/index.js";
import { adjust, available, catalog } from "./src/services/stock.js";

test("a reserve receipt and transfer keep flavor totals consistent through sale and cancellation", async () => {
  const branch = "test-branch";
  const id = "test-paleta";
  const flavor = "Agua / Limón";
  const user = { id: "test-staff", name: "Prueba" };
  await db.products.add({
    id,
    name: "Paleta de agua",
    category: "Paletas",
    stock: 0,
    trackStock: false,
  });
  const move = (params) =>
    db.transaction(
      "rw",
      db.products,
      db.deviceConfig,
      db.inventoryMovements,
      () => adjust({ branch, user, id, flavor, reason: "Prueba", ...params }),
    );
  const inventory = async () =>
    (await catalog(branch)).find((product) => product.id === id);

  await move({ delta: 12, enabled: true, location: "reserve" });
  await move({
    delta: 5,
    enabled: true,
    location: "reserve",
    flavor: "Agua / Fresa",
  });
  let product = await inventory();
  assert.equal(product.stock, 17);
  assert.equal(available(product, flavor), 0);
  await assert.rejects(move({ delta: -1, saleId: "test-sale" }), /mostrador/);
  await move({ delta: -4, transfer: true });
  product = await inventory();
  assert.equal(product.stock, 17);
  assert.equal(available(product, flavor), 4);
  assert.equal(product.reserveByFlavor[flavor], 8);
  await assert.rejects(move({ delta: -9, transfer: true }), /reserva/);
  const sale = await move({ delta: -1, saleId: "test-sale" });
  product = await inventory();
  assert.equal(available(product, flavor), 3);
  assert.equal(product.reserveByFlavor[flavor], 8);
  await move({
    delta: 1,
    saleId: "test-sale",
    returning: true,
    restoreNamed: sale.named,
  });
  product = await inventory();
  assert.equal(available(product, flavor), 4);
  assert.equal(product.stock, 17);
});

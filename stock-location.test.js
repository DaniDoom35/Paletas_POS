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

test("physical counts preserve untouched flavors and a zero is recorded distinctly", async () => {
  const branch = "count-branch";
  const id = "count-paleta";
  const user = { id: "staff", name: "Prueba" };
  await db.products.add({
    id,
    name: "Paleta de agua",
    category: "Paletas",
    stock: 0,
  });
  async function count(flavor, physicalCount, location = "counter") {
    return db.transaction(
      "rw",
      db.products,
      db.deviceConfig,
      db.inventoryMovements,
      () =>
        adjust({
          branch,
          id,
          user,
          flavor,
          physicalCount,
          location,
          reason: "Conteo físico",
          enabled: true,
        }),
    );
  }
  await count("Agua / Limón", 12, "reserve");
  await count("Agua / Limón", 4);
  await count("Agua / Fresa", 0);
  const inventory = () =>
    catalog(branch).then((items) => items.find((item) => item.id === id));
  let product = await inventory();
  assert.equal(product.stock, 16);
  assert.equal(product.byFlavor["Agua / Fresa"], 0);
  assert.equal(product.byFlavor["Agua / Mango"], undefined);
  await count("Agua / Limón", 2);
  product = await inventory();
  assert.equal(product.stock, 14);
  assert.equal(available(product, "Agua / Limón"), 2);
  assert.equal(product.reserveByFlavor["Agua / Limón"], 12);
});

test("internal supplies are tracked but cannot be registered as sales", async () => {
  const id = "supply-cups";
  const branch = "supply-branch";
  const user = { id: "staff", name: "Prueba" };
  await db.products.add({
    id,
    name: "Vasos",
    category: "Insumos",
    inventoryOnly: true,
    stock: 0,
    stockUnit: "piezas",
  });
  const move = (params) =>
    db.transaction(
      "rw",
      db.products,
      db.deviceConfig,
      db.inventoryMovements,
      () => adjust({ branch, user, id, reason: "Prueba", ...params }),
    );
  await move({ delta: 40, enabled: true });
  await assert.rejects(
    move({ delta: -1, saleId: "sale" }),
    /Producto no disponible/,
  );
  await move({ delta: -5 });
  const supply = (await catalog(branch)).find((item) => item.id === id);
  assert.equal(supply.stock, 35);
});

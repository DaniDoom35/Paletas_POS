import { db } from "../db/index.js";
export const stockKey = (branch, id) => "stock:" + branch + ":" + id;
export async function catalog(branch) {
  const products = await db.products.toArray();
  const stocks = await db.deviceConfig.bulkGet(
    products.map((p) => stockKey(branch, p.id)),
  );
  return products.map((p, i) =>
    stocks[i]
      ? { ...p, stock: stocks[i].stock, trackStock: stocks[i].trackStock }
      : p,
  );
}
export async function adjust({
  branch,
  user,
  id,
  delta,
  reason,
  saleId,
  enabled,
  returning = false,
}) {
  const p = await db.products.get(id);
  if (!p) throw Error("Producto no disponible");
  const key = stockKey(branch, id);
  const before = (await db.deviceConfig.get(key)) || p;
  if (saleId && !returning && !before.trackStock) return false;
  const stock = before.stock + delta;
  if (!Number.isSafeInteger(stock) || stock < 0)
    throw Error("Existencia insuficiente: " + p.name);
  const trackStock = enabled ?? before.trackStock;
  await db.deviceConfig.put({ key, stock, trackStock });
  await db.inventoryMovements.add({
    id: crypto.randomUUID(),
    branchId: branch,
    userId: user.id,
    userName: user.name,
    productId: id,
    name: p.name,
    createdAt: new Date().toISOString(),
    before: before.stock,
    stock,
    trackStock,
    delta,
    reason,
    saleId,
  });
  return true;
}

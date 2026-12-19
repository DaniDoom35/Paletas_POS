import { db } from "../db/index.js";
export const flavorKey = (branch, p) =>
  "availability:" +
  branch +
  ":" +
  (p.category === "Helados"
    ? "Helados"
    : /^aguas? /i.test(p.variantName || p.name)
      ? "Aguas"
      : p.id);
export const stockKey = (branch, id) => "stock:" + branch + ":" + id;
export function stockStatus(product, minimum) {
  if (!product.trackStock) return "sales";
  if (Number(product.stock || 0) <= 0) return "empty";
  return Number(product.stock) <= minimum ? "low" : "ready";
}
export async function catalog(branch) {
  const products = (await db.products.toArray()).filter(
    (p) => !p.deletedAt && (!p.branchIds || p.branchIds.includes(branch)),
  );
  const rules = await db.deviceConfig.bulkGet(
    products.map((p) => flavorKey(branch, p)),
  );
  const stocks = await db.deviceConfig.bulkGet(
    products.map((p) => stockKey(branch, p.id)),
  );
  return products
    .map((raw, i) => ({ ...raw, blocked: rules[i]?.blocked || [] }))
    .map((p, i) =>
      stocks[i]
        ? {
            ...p,
            stock: stocks[i].stock,
            byFlavor: stocks[i].byFlavor,
            reserveByFlavor: stocks[i].reserveByFlavor,
            trackStock: stocks[i].trackStock,
          }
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
  flavor = "",
  restoreNamed = false,
  classify = false,
  location = "counter",
  transfer = false,
}) {
  const p = await db.products.get(id);
  if (
    !p ||
    (!returning &&
      (p.deletedAt ||
        (p.branchIds && !p.branchIds.includes(branch)) ||
        (saleId && p.active === false)))
  )
    throw Error("Producto no disponible");
  if (saleId && !returning) {
    const disabled =
      (await db.deviceConfig.get(flavorKey(branch, p)))?.blocked || [];
    const unavailable = flavor.split(" · ").find((f) => disabled.includes(f));
    if (unavailable)
      throw Error("Sabor agotado: " + unavailable + ". Edita el pedido.");
  }
  const key = stockKey(branch, id);
  const before = (await db.deviceConfig.get(key)) || p;
  if (saleId && !returning && !before.trackStock) return false;
  if (
    (location === "reserve" || transfer) &&
    (p.category !== "Paletas" ||
      !flavor ||
      !Number.isSafeInteger(delta) ||
      !delta ||
      (transfer && !before.trackStock))
  )
    throw Error("Elige un sabor de paleta con unidades para este movimiento.");
  if (
    classify &&
    (!flavor ||
      !Number.isSafeInteger(delta) ||
      delta <= 0 ||
      delta > unclassified(before))
  )
    throw Error("Unidades sin clasificar disponibles: " + unclassified(before));
  const stock = before.stock + (classify || transfer ? 0 : delta);
  if (!Number.isSafeInteger(stock) || stock < 0)
    throw Error("Existencia insuficiente: " + p.name);
  const trackStock = enabled ?? before.trackStock;
  const byFlavor = { ...before.byFlavor };
  const reserveByFlavor = { ...before.reserveByFlavor };
  const named =
    Boolean(flavor) &&
    (returning
      ? restoreNamed
      : delta > 0 || Object.hasOwn(byFlavor, flavor) || transfer);
  const prior = named ? byFlavor[flavor] || 0 : unclassified(before);
  const flavorAfter = prior + (transfer ? 0 : delta);
  const reserveBefore = reserveByFlavor[flavor] || 0;
  const reserveAfter =
    reserveBefore + (location === "reserve" || transfer ? delta : 0);
  if (reserveAfter < 0)
    throw Error("Existencia insuficiente en reserva: " + flavor);
  if (flavorAfter < reserveAfter)
    throw Error(
      "Existencia insuficiente para " +
        (flavor || "unidades sin clasificar") +
        (reserveBefore > 0 ? " en mostrador." : "."),
    );
  if (named) byFlavor[flavor] = flavorAfter;
  if (reserveAfter) reserveByFlavor[flavor] = reserveAfter;
  else delete reserveByFlavor[flavor];
  await db.deviceConfig.put({
    key,
    stock,
    trackStock,
    byFlavor,
    reserveByFlavor,
  });
  await db.inventoryMovements.add({
    id: crypto.randomUUID(),
    branchId: branch,
    userId: user.id,
    userName: user.name,
    productId: id,
    name: p.name,
    createdAt: new Date().toISOString(),
    flavor,
    named,
    flavorBefore: prior,
    flavorAfter,
    before: before.stock,
    stock,
    trackStock,
    delta: classify || transfer ? 0 : delta,
    ...(transfer || location === "reserve" || reserveBefore > 0
      ? { reserveBefore, reserveAfter }
      : {}),
    reason: transfer
      ? (delta < 0 ? "Reserva → Mostrador" : "Mostrador → Reserva") +
        " · " +
        Math.abs(delta) +
        " uds. · " +
        reason
      : classify
        ? "Asignación de " + delta + " uds. · " + reason
        : location === "reserve"
          ? "Reserva · " + reason
          : reason,
    saleId,
  });
  return { named };
}
export function unclassified(p) {
  return p.stock - Object.values(p.byFlavor || {}).reduce((a, b) => a + b, 0);
}
export function available(p, flavor) {
  return p.trackStock
    ? (p.byFlavor?.[flavor] ?? unclassified(p)) -
        (p.reserveByFlavor?.[flavor] || 0)
    : Infinity;
}
export async function describeMoves(moves) {
  const names = new Map((await db.users.toArray()).map((u) => [u.id, u.name]));
  const ids = [
    ...new Set(moves.filter((m) => m.saleId && !m.flavor).map((m) => m.saleId)),
  ];
  const numbers = new Map(
    (
      await db.sales.bulkGet([
        ...new Set(moves.map((m) => m.saleId).filter(Boolean)),
      ])
    )
      .filter(Boolean)
      .map((s) => [s.id, s.ticketNumber]),
  );
  const lookup = new Map();
  for (const line of await db.saleItems.where("saleId").anyOf(ids).toArray()) {
    const key = line.saleId + ":" + line.productId;
    if (!lookup.has(key)) lookup.set(key, new Set());
    lookup.get(key).add(line.flavor || "");
  }
  return moves.map((m) => {
    const options = lookup.get(m.saleId + ":" + m.productId);
    return {
      ...m,
      ticketNumber: numbers.get(m.saleId),
      userName: m.userName || names.get(m.userId) || "Sin responsable",
      flavor: m.flavor || (options?.size === 1 ? [...options][0] : ""),
    };
  });
}

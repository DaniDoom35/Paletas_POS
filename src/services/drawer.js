import { db } from "../db/index.js";
export const folio = (id) =>
  id
    .replaceAll("-", "")
    .slice(0, 10)
    .toUpperCase()
    .replace(/^(.{5})/, "$1-");
export function matches(id, q) {
  const clean = (v) => v.toLowerCase().replace(/[-#\s]/g, "");
  return clean(id).includes(clean(q));
}
export function current(user, branchId) {
  return db.shifts
    .where("userId")
    .equals(user.id)
    .filter((s) => s.branchId === branchId && s.status === "open")
    .first();
}
export async function start(user, branchId, openingCash = 0) {
  const old = await current(user, branchId);
  if (old) return old;
  const s = {
    id: crypto.randomUUID(),
    branchId,
    userId: user.id,
    userName: user.name,
    status: "open",
    startedAt: new Date().toISOString(),
    openingCash,
    moves: [],
  };
  await db.shifts.add(s);
  return s;
}
export async function balance(s) {
  const rows = await db.sales
    .where("shiftId")
    .equals(s.id)
    .filter((x) => !x.cancelled)
    .toArray();
  const by = (m) =>
    rows
      .filter((x) => x.paymentMethod === m)
      .reduce((a, x) => a + Math.round(x.total * 100), 0) / 100;
  const cash = by("Efectivo"),
    card = by("Tarjeta"),
    transfer = by("Transferencia");
  const moves = s.moves || [];
  const expected =
    Math.round(
      (s.openingCash + cash + moves.reduce((a, x) => a + x.amount, 0)) * 100,
    ) / 100;
  return {
    ...s,
    tickets: rows.map(({ id, date, paymentMethod, total }) => ({
      id,
      date,
      paymentMethod,
      total,
    })),
    saleIds: rows.map((r) => r.id),
    cash,
    card,
    transfer,
    expected,
    count: rows.length,
    moves,
  };
}

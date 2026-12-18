import { db } from "../db/index.js";
// The UUID stays authoritative. Allocate the display number in the sale transaction.
export async function nextTicket() {
  const key = "ticket-sequence";
  const counter = (await db.deviceConfig.get(key)) || {
    key,
    prefix: 100 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900),
    value: 0,
  };
  counter.value++;
  await db.deviceConfig.put(counter);
  return counter.prefix + "-" + String(counter.value).padStart(4, "0");
}
export function folio(value) {
  if (typeof value === "string") return original(value);
  if (value.ticketNumber) return value.ticketNumber;
  const digits = String(
    [...value.id].reduce(
      (h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0,
      2166136261,
    ) % 100000000,
  ).padStart(8, "0");
  return digits.slice(0, 4) + "-" + digits.slice(4);
}
export const original = (id) =>
  id
    .replaceAll("-", "")
    .slice(0, 10)
    .toUpperCase()
    .replace(/^(.{5})/, "$1-");
export function matches(id, q) {
  const clean = (v) => v.toLowerCase().replace(/[-#\s]/g, "");
  const term = clean(q);
  return (
    clean(folio(id)).includes(term) ||
    clean(typeof id === "string" ? id : id.id).includes(term)
  );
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
    tickets: rows.map(({ id, date, paymentMethod, total, ticketNumber }) => ({
      ticketNumber,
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
export function shiftLabel(s) {
  const d = new Date(s.startedAt || s.date);
  return (
    d.toLocaleDateString("es-MX", { day: "numeric", month: "short" }) +
    " · " +
    d.toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
  );
}
export function deposits(s) {
  const moves = s?.moves || [];
  return moves
    .map((m, index) => ({ ...m, ref: m.id || "legacy-" + index }))
    .filter(
      (m) =>
        m.type === "Resguardo" ||
        (!m.type && m.amount < 0 && m.reason?.startsWith("Resguardo · ")),
    )
    .map((m) => ({
      ...m,
      remaining:
        (-Math.round(m.amount * 100) -
          moves
            .filter((r) => r.returnOf === m.ref)
            .reduce((n, r) => n + Math.round(r.amount * 100), 0)) /
        100,
    }))
    .filter((m) => m.remaining > 0);
}
export const secured = (s) =>
  deposits(s).reduce((n, m) => n + Math.round(m.remaining * 100), 0) / 100;

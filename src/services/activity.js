import { db } from "../db";
import { folio, shiftLabel } from "./drawer";
import { describeMoves } from "./stock";

const money = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
const amount = (value) => (value == null ? "Sin dato" : money.format(value));
const notes = (...values) => values.filter(Boolean).join(" · ");

export async function branchActivity(branchId, owner) {
  const [sales, shifts, moves, logs, people] = await Promise.all([
    db.sales.where("branchId").equals(branchId).toArray(),
    db.shifts.where("branchId").equals(branchId).toArray(),
    db.inventoryMovements.where("branchId").equals(branchId).toArray(),
    db.auditLogs
      .filter((x) => x.branchId === branchId || (!x.branchId && owner))
      .toArray(),
    db.users.toArray(),
  ]);
  const users = new Map(people.map((person) => [person.id, person.name]));
  const rows = [];
  function add(
    id,
    date,
    actorId,
    actor,
    type,
    label,
    detail,
    branch = branchId,
  ) {
    if (!date || !Number.isFinite(Date.parse(date))) return;
    rows.push({
      id,
      date,
      actorId,
      actor: actor || users.get(actorId) || actorId || "Sin responsable",
      type,
      label,
      detail,
      branchId: branch,
    });
  }

  for (const sale of sales) {
    const reference = "#" + folio(sale);
    add(
      "sale:" + sale.id,
      sale.date,
      sale.userId,
      sale.userName,
      "Ventas",
      "Venta " + reference,
      notes(
        sale.paymentMethod,
        amount(sale.total),
        sale.cancelled ? "Cancelada" : "",
      ),
    );
    (sale.actions || []).forEach((action, index) => {
      const label = action.kind === "cancel" ? "Cancelación" : "Cambio de pago";
      const change = [action.before, action.after].filter(Boolean).join(" → ");
      add(
        "sale:" + sale.id + ":" + index,
        action.date,
        action.actor,
        action.actorName,
        "Ventas",
        label + " " + reference,
        notes(change, action.reason),
      );
    });
  }
  for (const shift of shifts) {
    const reference = shiftLabel(shift);
    add(
      "open:" + shift.id,
      shift.startedAt,
      shift.userId,
      shift.userName,
      "Caja",
      "Apertura · " + reference,
      "Fondo " + amount(shift.openingCash),
    );
    (shift.moves || []).forEach((move, index) =>
      add(
        "shift:" + shift.id + ":" + index,
        move.date,
        move.userId || shift.userId,
        move.userName,
        "Caja",
        move.type || (move.amount < 0 ? "Retiro" : "Entrada"),
        notes(amount(move.amount), move.reason, reference),
      ),
    );
    if (shift.endedAt)
      add(
        "close:" + shift.id,
        shift.endedAt,
        shift.userId,
        shift.userName,
        "Caja",
        "Corte · " + reference,
        notes(
          "Esperado " + amount(shift.expected),
          "Contado " + amount(shift.countedCash),
          "Diferencia " + amount(shift.difference),
          shift.explanation,
        ),
      );
  }
  for (const move of await describeMoves(moves)) {
    add(
      "stock:" + move.id,
      move.createdAt,
      move.userId,
      move.userName,
      "Inventario",
      notes(
        move.name,
        move.flavor,
        move.stock == null ? "" : move.before + " → " + move.stock,
      ),
      notes(
        move.named
          ? "Sabor " + move.flavorBefore + " → " + move.flavorAfter
          : "",
        move.reason,
        move.saleId
          ? "#" + folio({ id: move.saleId, ticketNumber: move.ticketNumber })
          : "",
        move.trackStock ? "" : "Control desactivado",
      ),
    );
  }
  for (const log of logs) {
    const isCount = log.action === "cash.check";
    add(
      "log:" + log.id,
      log.createdAt,
      log.actorId,
      log.actor,
      isCount ? "Caja" : "Sistema",
      isCount ? "Arqueo diario" : log.action || "Registro del sistema",
      isCount
        ? notes(
            "Esperado " + amount(log.expected),
            "Contado " + amount(log.counted),
            log.note,
          )
        : notes(log.afterData?.name, log.note) || log.entityId || "",
      log.branchId || null,
    );
  }
  return rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

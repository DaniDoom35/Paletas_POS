import { db } from "../db/index.js";
import { prefs } from "../mode.js";
export async function record(action, detail = "", branch, actor) {
  try {
    const user = JSON.parse(prefs?.getItem("paletas-user") || "null");
    await db.auditLogs.add({
      id: crypto.randomUUID(),
      action,
      note: detail,
      branchId:
        branch ||
        (user?.role === "owner" ? prefs?.activeBranchId : user?.branchId) ||
        prefs?.activeBranchId ||
        "branch-centro",
      actorId: actor || user?.id || "Sistema",
      createdAt: new Date().toISOString(),
    });
  } catch {
    console.error("Bitácora local no disponible", action);
  }
}
export function fault(source, error, branch) {
  const code = String(error?.code || error?.name || "Error")
    .replace(/[^a-z0-9_-]/gi, "")
    .slice(0, 32);
  const message = String(error?.message || "");
  const safe =
    /^(Existencia insuficiente|No hay|Producto no disponible|Elige el sabor|El retiro|Cambió el saldo|Escribe el motivo|Vuelve a abrir|Cantidad inválida)/.test(
      message,
    )
      ? " · " + message.slice(0, 100)
      : "";
  return record("Error · " + source, code + safe, branch);
}
export function exportEvents(rows, branch) {
  const quote = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[\s]*[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const data = [
    [
      "Fecha y hora local",
      "UTC",
      "Sucursal",
      "Responsable",
      "Operación",
      "Detalle",
    ],
    ...rows.map((x) => [
      new Date(x.date).toLocaleString("es-MX", { hour12: false }),
      x.date,
      x.branchId === null ? "Sin sucursal asignada" : branch,
      x.actor,
      x.label,
      x.detail,
    ]),
  ]
    .map((row) => row.map(quote).join(","))
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", data], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "bitacora-" + new Date().toLocaleDateString("sv-SE") + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

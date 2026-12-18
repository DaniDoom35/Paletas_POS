import { db, seedProducts, pinHash } from "./db";
import { demo, prefs } from "./mode";
import { flavors } from "./views/Treat";
import { balance } from "./services/drawer";
import { stockKey } from "./services/stock";
export async function examples() {
  if (!demo) return;
  const uid = () => crypto.randomUUID(),
    centro = "branch-centro",
    norte = "branch-norte";
  const extra = await Promise.all(
    ["Sofía Ríos", "Mario Luna", "Valeria Cruz"].map(async (name, i) => ({
      id: "example" + i,
      name,
      branchId: i === 0 ? centro : norte,
      role: i === 2 ? "branch_manager" : "cashier",
      active: true,
      email: "caja" + i + "@example.com",
      pinHash: await pinHash(String(4100 + i)),
    })),
  );
  await db.transaction("rw", db.tables, async () => {
    if (await db.deviceConfig.get("examples")) return;
    await db.users.bulkAdd(extra);
    const team = (await db.users.toArray()).map((x) => ({
      ...x,
      branchId: x.branchId || centro,
    }));
    const when = (d, h, m = 0) => {
      const date = new Date();
      date.setDate(date.getDate() - d);
      date.setHours(h, m, 13, 0);
      return date.toISOString();
    };
    await db.promotions.add({
      id: "summer",
      category: "Paletas",
      name: "Paletas · 10% de descuento",
      type: "percent",
      percent: 10,
      active: true,
    });
    for (const branchId of [centro, norte]) {
      const actor = team.find((x) => x.branchId === branchId);
      for (const [i, p] of seedProducts.entries()) {
        if (i < 8 || i === 13) continue;
        const stock = 20 + i;
        await db.deviceConfig.put({
          key: stockKey(branchId, p.id),
          trackStock: true,
          stock,
        });
        for (const [before, delta, reason, hour] of [
          [0, stock + 2, "Compra inicial", 7],
          [stock + 2, -2, "Merma · Empaque dañado", 8],
        ])
          await db.inventoryMovements.add({
            id: uid(),
            productId: p.id,
            name: p.name,
            before,
            stock: before + delta,
            delta,
            trackStock: true,
            reason,
            branchId,
            userId: actor.id,
            createdAt: when(7, hour),
          });
      }
    }
    for (let d = 6; d >= 0; d--)
      for (const [j, u] of team.entries()) {
        const shift = {
          id: uid(),
          userId: u.id,
          userName: u.name,
          branchId: u.branchId,
          startedAt: when(d, 8),
          openingCash: 300,
          moves: [
            { amount: -50, date: when(d, 12), reason: "Compra de servilletas" },
          ],
        };
        for (let k = 0; k < 6 + ((j + d) % 5); k++) {
          const id = uid(),
            date = when(d, 9 + k, 12 + j),
            paymentMethod = ["Efectivo", "Tarjeta", "Transferencia"][
              (j + k + d) % 3
            ],
            cancelled = k === 2 && (d + j) % 3 === 0;
          const lines = [
            seedProducts[(k + d + j) % 5],
            seedProducts[8 + ((k + j) % 3)],
          ].map((p, i) => {
            const group = Object.entries(flavors(p))[i ? 0 : k % 2],
              qty = i ? 1 : 1 + (k % 2);
            return {
              saleId: id,
              name: p.name,
              productId: p.id,
              stockApplied: i === 1,
              category: p.category,
              qty,
              price: p.price,
              subtotal: qty * p.price,
              flavor: group[0] + " / " + group[1].split(",")[k % 4],
            };
          });
          const grossTotal = lines.reduce((n, x) => n + x.subtotal, 0),
            discount = lines[1].price / 10,
            total = grossTotal - discount;
          const actions =
            cancelled || (k === 1 && d === 2)
              ? [
                  {
                    kind: cancelled ? "cancel" : "change",
                    reason: cancelled
                      ? "Pedido duplicado"
                      : "Corrección de terminal",
                    actor: u.id,
                    actorName: u.name,
                    date: when(d, 9 + k, 28),
                    before: cancelled
                      ? paymentMethod
                      : paymentMethod === "Tarjeta"
                        ? "Efectivo"
                        : "Tarjeta",
                    after: paymentMethod,
                  },
                ]
              : [];
          await db.sales.add({
            id,
            date,
            branchId: u.branchId,
            branchName: u.branchId === centro ? "Centro" : "Norte",
            userId: u.id,
            userName: u.name,
            shiftId: shift.id,
            paymentMethod,
            total,
            grossTotal,
            discount,
            offers: [{ id: "summer", name: "Paletas 10%", amount: discount }],
            cash: total,
            change: 0,
            cancelled,
            actions,
            syncStatus: "sincronizado",
            itemsCount: lines[0].qty + 1,
          });
          await db.saleItems.bulkAdd(lines);
          const line = lines[1],
            key = stockKey(u.branchId, line.productId),
            item = await db.deviceConfig.get(key);
          for (const delta of cancelled ? [-1, 1] : [-1]) {
            if (item.stock === 0 && delta === -1) {
              await db.inventoryMovements.add({
                id: uid(),
                productId: line.productId,
                name: line.name,
                branchId: u.branchId,
                userId: u.id,
                createdAt: date,
                before: 0,
                delta: 40,
                stock: 40,
                trackStock: true,
                reason: "Reposición",
              });
              item.stock = 40;
            }
            await db.inventoryMovements.add({
              id: uid(),
              productId: line.productId,
              name: line.name,
              branchId: u.branchId,
              userId: u.id,
              createdAt: delta < 0 ? date : actions[0].date,
              before: item.stock,
              delta,
              stock: item.stock + delta,
              trackStock: true,
              reason: delta < 0 ? "Venta" : "Devolución",
              saleId: id,
            });
            item.stock += delta;
          }
          await db.deviceConfig.put(item);
        }
        const snap = await balance(shift),
          difference = d === 3 && j === 0 ? -5 : 0;
        await db.shifts.add({
          ...snap,
          endedAt: when(d, 20),
          status: "closed",
          countedCash: snap.expected + difference,
          difference,
        });
      }
    await db.deviceConfig.put({ key: "examples" });
  });
  if (!prefs.firstVisit) {
    prefs.firstVisit = "1";
    prefs.setItem(
      "paletas-user",
      JSON.stringify(await db.users.get("user-owner")),
    );
  }
}

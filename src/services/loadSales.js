import { fault } from "../services/log.js";
import { db } from "../db/index.js";
import { supabase } from "./sync.js";
export async function loadSales(set, status, client = supabase) {
  const [sales, items, products] = await Promise.all([
    db.sales.toArray(),
    db.saleItems.toArray(),
    db.products.toArray(),
  ]);
  const categories = new Map(products.map((p) => [p.id, p.category]));
  const detail = new Map();
  for (const i of items) {
    if (!detail.has(i.saleId)) detail.set(i.saleId, []);
    detail
      .get(i.saleId)
      .push({ ...i, category: i.category || categories.get(i.productId) });
  }
  const all = new Map(
    sales.map((x) => [
      x.id,
      { ...x, items: detail.get(x.id) || [], local: true },
    ]),
  );
  set([...all.values()]);
  status("Dexie · local");
  if (!client) return;
  try {
    for (let offset = 0; ;) {
      const { data, error } = await client
        .from("sales")
        .select("*,sale_items(*,products(category))")
        .order("id")
        .range(offset, offset + 499);
      if (error) throw error;
      if (!data.length) break;
      for (const r of data) {
        const old = all.get(r.id);
        if (old && old.syncStatus !== "sincronizado") continue;
        const x = r.pos_payload || {
          userId: r.user_id,
          userName: r.user_name,
          branchId: r.branch_id,
          shiftId: r.shift_id,
          paymentMethod: r.payment_method,
          items: r.sale_items.map((i) => ({
            ...i,
            qty: i.quantity,
            category: i.products?.category,
          })),
        };
        all.set(r.id, {
          ...x,
          id: r.id,
          total: Number(r.total),
          cancelled: r.cancelled,
          date: new Date(r.date).toISOString(),
          local: !!old,
          syncStatus: "sincronizado",
        });
      }
      offset += data.length;
    }
    set([...all.values()]);
    status("Dexie + Supabase");
  } catch (err) {
    fault("loadSales", err);
    status("Solo local · revisar conexión o sesión Supabase");
  }
}

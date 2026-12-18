import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "./src/db/index.js";
import { serialize } from "./src/services/sync.js";
import { loadSales } from "./src/services/loadSales.js";
import { audit, sample } from "./src/services/reportsService.js";
test("Dexie, Supabase simulado, duplicados, alertas y muestra", async () => {
  const remote = [];
  for (let i = 0; i < 12; i++) {
    const sale = {
      id: String(i),
      date: new Date().toISOString(),
      userId: i < 6 ? "a" : "b",
      branchId: "centro",
      total: i < 6 ? 43 : 83,
      syncStatus: "sincronizado",
    };
    const item = {
      saleId: sale.id,
      name: i < 6 ? "sencillo" : "triple",
      qty: 1,
      category: "Helados",
    };
    await db.sales.add(sale);
    await db.saleItems.add(item);
    remote.push(serialize(sale, [item]));
  }
  const client = {
    from() {
      return this;
    },
    select() {
      return this;
    },
    order() {
      return this;
    },
    range(offset) {
      return { data: remote.slice(offset) };
    },
  };
  async function run(source) {
    let data;
    await loadSales(
      (x) => (data = x),
      () => {},
      source,
    );
    const events = data.map((x) => ({
      ...x,
      branch: x.branchId,
      user: x.userId,
      kind: "sale",
      day: "2026-12-17",
    }));
    events.push(
      {
        kind: "cancel",
        ref: "0",
        branch: "centro",
        user: "a",
        day: "2026-12-17",
      },
      { kind: "change", branch: "centro", user: "b", day: "2026-12-17" },
    );
    return audit(events, {
      category: "Helados",
      from: "2026-12-17",
      to: "2026-12-17",
      branch: "centro",
    });
  }
  const local = await run(null);
  assert.equal(local.rows[0].avg, 43);
  assert.equal(local.rows[0].n, 5);
  assert.equal(local.rows[0].cancel, 1);
  assert.equal(local.rows[1].change, 1);
  assert.ok(local.rows[0].low && local.rows[0].parts[0].high);
  assert.equal(new Set(sample(local.sales)).size, 5);
  assert.deepEqual((await run(client)).rows, local.rows);
  await db.sales.clear();
  assert.deepEqual((await run(client)).rows, local.rows);
});

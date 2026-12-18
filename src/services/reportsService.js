export function audit(events, { branch, from, to, category }) {
  const visible = (e) =>
    (!branch || branch === e.branch) && e.day >= from && e.day <= to;
  const voided = new Set(
    events.filter((e) => e.kind === "cancel").map((e) => e.ref),
  );
  const sales = events.filter((e) => e.kind === "sale" && visible(e));
  const groups = new Map();
  for (const e of events.filter(visible)) {
    const key = JSON.stringify([e.branch, e.user]);
    if (!groups.has(key))
      groups.set(key, {
        branch: e.branch,
        user: e.user,
        n: 0,
        total: 0,
        units: 0,
        mix: {},
        cancel: 0,
        change: 0,
      });
    const g = groups.get(key);
    if (e.kind !== "sale") {
      g[e.kind]++;
      continue;
    }
    if (voided.has(e.id)) continue;
    g.n++;
    g.total += e.total;
    for (const i of e.items.filter((i) => i.category === category)) {
      g.units += i.qty;
      g.mix[i.name] = (g.mix[i.name] || 0) + i.qty;
    }
  }
  const rows = [...groups.values()];
  for (const g of rows) {
    const peers = rows.filter((p) => p.branch === g.branch && p !== g);
    const sum = (f) => peers.reduce((a, p) => a + f(p), 0);
    g.avg = g.total / (g.n || 1);
    g.base = sum((p) => p.total) / (sum((p) => p.n) || 1);
    g.low = g.n >= 5 && sum((p) => p.n) >= 5 && g.avg < 0.8 * g.base;
    g.parts = Object.keys(g.mix).map((name) => {
      const pct = (100 * g.mix[name]) / g.units;
      const base =
        (100 * sum((p) => p.mix[name] || 0)) / (sum((p) => p.units) || 1);
      return {
        name,
        pct,
        base,
        high: g.units >= 5 && sum((p) => p.units) >= 5 && pct - base >= 20,
      };
    });
  }
  return { sales, rows, voided };
}
export function sample(list) {
  const pool = list.slice(),
    out = [];
  while (pool.length && out.length < 5)
    out.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
  return out;
}

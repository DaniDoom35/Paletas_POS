export function priceCart(cart, rules, branch, now = new Date()) {
  const gross = cart.reduce((n, p) => n + Math.round(p.price * 100) * p.qty, 0);
  const eligible = rules.filter(
    (r) =>
      r.active &&
      (!r.branchId || r.branchId === branch) &&
      (!r.days?.length || r.days.includes(now.getDay())) &&
      (!r.startsAt || now >= new Date(r.startsAt)) &&
      (!r.endsAt || now <= new Date(r.endsAt)),
  );
  const offers = [];
  let saving = 0;
  for (const category of new Set(cart.map((p) => p.category))) {
    const units = cart
      .filter((p) => p.category === category)
      .flatMap((p) => Array(p.qty).fill(Math.round(p.price * 100)))
      .sort((a, b) => b - a);
    let best = 0,
      winner;
    for (const rule of eligible.filter(
      (r) => r.category === category && !r.productId,
    )) {
      let value = 0;
      if (rule.type === "percent")
        value = Math.round(
          (units.reduce((a, b) => a + b, 0) * rule.percent) / 100,
        );
      if (rule.type === "bundle" && rule.qty >= 2) {
        for (let i = 0; i + rule.qty <= units.length; i += rule.qty)
          value += Math.max(
            0,
            units.slice(i, i + rule.qty).reduce((a, b) => a + b, 0) -
              Math.round(rule.bundlePrice * 100),
          );
      }
      if (value > best && Number.isFinite(value)) {
        best = value;
        winner = rule;
      }
    }
    if (winner) {
      saving += best;
      offers.push({ id: winner.id, name: winner.name, amount: best / 100 });
    }
  }
  return {
    grossTotal: gross / 100,
    discount: saving / 100,
    total: (gross - saving) / 100,
    offers,
    eligible,
  };
}

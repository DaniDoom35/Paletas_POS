import MyTickets from "./MyTickets";
import { catalog, adjust } from "../services/stock";
import { start } from "../services/drawer";
import Treat, { flavors } from "./Treat";
import { priceCart } from "../services/offers";
import {
  Printer,
  X,
  Delete,
  ArrowRight,
  ReceiptText,
  Tag,
  Banknote,
  CreditCard,
  Landmark,
} from "lucide-react";
import Hold from "./Hold";import React, { useEffect, useState } from "react";
import { db } from "../db";
import { useAuth } from "../context/AuthContext";
import { Search, Plus, Minus, Trash2, Check, ShoppingCart } from "lucide-react";
import ThermalTicket from "../components/ThermalTicket";
const money = (n) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
    n,
  );
export default function CashierView({ tick, branchId }) {
  const { user } = useAuth();
  const [products, setProducts] = useState([]),
    [rules, setRules] = useState([]),
    [query, setQuery] = useState(""),
    [cat, setCat] = useState("Todo"),
    [cart, setCart] = useState([]),
    [payment, setPayment] = useState("Efectivo"),
    [cash, setCash] = useState(""),
    [lastTicket, setLastTicket] = useState(null);
  async function load() {
    setProducts(
      (await catalog(branchId))
        .filter((p) => p.active !== false)
        .sort((a, b) => a.id.localeCompare(b.id, "es", { numeric: true })),
    );
    setRules(await db.promotions.toArray());
  }
  useEffect(() => {
    load();
  }, [tick, branchId]);
  const cats = [
      "Todo",
      ...new Set(
        products.map(
          (p) =>
            ({
              Frutales: "Paletas de agua",
              Cremosas: "Paletas de leche",
              Agüitas: "Aguas de sabor",
            })[p.category] || p.category,
        ),
      ),
    ],
    shown = products.filter(
      (p) =>
        (cat === "Todo" ||
          p.category === cat ||
          {
            Frutales: "Paletas de agua",
            Cremosas: "Paletas de leche",
            Agüitas: "Aguas de sabor",
          }[p.category] === cat) &&
        p.name.toLowerCase().includes(query.toLowerCase()),
    ),
    { total, grossTotal, discount, offers, eligible } = priceCart(
      cart,
      rules,
      branchId,
    );
  const [choice, choose] = useState(null),
    flavorBox = React.useRef(),
    [chosen, select] = useState([]);
  function add(p) {
    setUndo(null);
    if (
      (p.trackStock &&
        p.stock <= cart.reduce((n, x) => (x.id === p.id ? n + x.qty : n), 0)) ||
      (0 && p.trackStock)
    )
      return;
    setCart((c) => {
      const old = c.find((x) => x.id === p.id && !x.flavor);
      return old
        ? c.map((x) => (x === old ? { ...x, qty: x.qty + 1 } : x))
        : [...c, { ...p, qty: 1 }];
    });
  }
  const lock = React.useRef(false);
  async function charge() {
    if (!cart.length || lock.current) return;
    lock.current = true;
    try {
      const branchName = (await db.branches.get(branchId))?.name || branchId;
      const id = crypto.randomUUID(),
        date = new Date().toISOString();
      await db.transaction(
        "rw",
        db.products,
        db.sales,
        db.saleItems,
        db.shifts,
        db.deviceConfig,
        db.inventoryMovements,
        async () => {
          const tracked = new Set();
          for (const x of cart)
            if (
              await adjust({
                user,
                branch: branchId,
                id: x.id,
                delta: -x.qty,
                reason: "Venta",
                saleId: id,
              })
            )
              tracked.add(x.id);
          const shift = await start(user, branchId);
          await db.sales.add({
            id,
            date,
            branchName,
            total,
            grossTotal,
            discount,
            offers,
            cash: payment === "Efectivo" ? Number(cash) : total,
            change:
              payment === "Efectivo" ? Math.max(0, Number(cash) - total) : 0,
            paymentMethod: payment,
            syncStatus: "pendiente",
            itemsCount: cart.reduce((a, x) => a + x.qty, 0),
            branchId,
            userId: user.id,
            userName: user.name,
            shiftId: shift.id,
          });
          await db.saleItems.bulkAdd(
            cart.map((x) => ({
              saleId: id,
              productId: x.id,
              stockApplied: tracked.has(x.id),
              category: x.category,
              name: x.name,
              flavor: x.flavor,
              qty: x.qty,
              price: x.price,
              subtotal: x.qty * x.price,
            })),
          );
        },
      );
      const receipt = {
        id,
        branchName,
        date,
        total,
        paymentMethod: payment,
        offers,
        discount,
        grossTotal,
        cashier: user.name,
        branchId,
        items: cart.map((x) => ({
          name: x.name,
          flavor: x.flavor,
          qty: x.qty,
          price: x.price,
        })),
        cash: (payment === "Efectivo" ? Number(cash) : total) || total,
        change: Math.max(
          0,
          ((payment === "Efectivo" ? Number(cash) : total) || total) - total,
        ),
      };
      setLastTicket(receipt);
      setCart([]);
      setUndo(null);
      dialog.current.close();
      setPayment("Efectivo");
      setCash("");

      load();
    } catch (e) {
      alert(e.message);
    } finally {
      lock.current = false;
    }
  }
  useEffect(() => {
    if (lastTicket) {
      const img = document.querySelector(".thermalTicket img");
      if (img)
        img
          .decode()
          .catch(() => {})
          .then(() => window.print());
      else window.print();
    }
  }, [lastTicket]);

  const [undo, setUndo] = useState(null),
    dialog = React.useRef(),
    list = React.useRef();
  const count = cart.reduce((n, x) => n + x.qty, 0);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [cart.length]);
  function remove(x, all) {
    setUndo(cart);
    setCart((c) =>
      !x
        ? []
        : c.flatMap((a) =>
            a !== x
              ? [a]
              : all || a.qty === 1
                ? []
                : [{ ...a, qty: a.qty - 1 }],
          ),
    );
  }
  function digit(d) {
    const next = cash + d;
    if (/^\d{0,7}(\.\d{0,2})?$/.test(next)) setCash(next);
  }
  return (
    <>
      <div className="till">
        <section className="shelf">
          <div className="posRow">
            <h2>Menú</h2>
            <label>
              <Search size={18} />
              <input
                value={query}
                placeholder="Buscar producto"
                onChange={(e) => setQuery(e.target.value)}
                type="search"
              />
            </label>
          </div>
          <Hold user={user} branch={branchId} cart={cart} replace={lines=>{setUndo(null);setCart(lines);setCash("");setPayment("Efectivo")}}/><div className="tabs">
            {cats.map((c) => (
              <button
                key={c}
                aria-pressed={cat === c}
                onClick={() => {
                  setCat(c);
                  setQuery("");
                }}
              >
                {c}
              </button>
            ))}
          </div>
          {eligible
            .filter((r) => products.some((p) => p.category === r.category))
            .map((r) => (
              <small className="saving" key={r.id}>
                <Tag size={16} />
                {r.name}
              </small>
            ))}
          <div className="tiles">
            {shown.map((p) => {
              const qty =
                cart.reduce((n, x) => (x.id === p.id ? n + x.qty : n), 0) || 0;
              return (
                <button
                  className="tile"
                  style={{ background: p.color }}
                  key={p.id}
                  disabled={p.trackStock && qty >= p.stock}
                  onClick={() => add(p)}
                >
                  <Treat p={p} />
                  <b>{p.name}</b>
                  <strong>{money(p.price)}</strong>
                  {flavors(p) && <small>Sabores en el ticket</small>}
                  <i>{qty || <Plus size={20} />}</i>
                </button>
              );
            })}
            {!shown.length && <p>Sin resultados</p>}
          </div>
        </section>
        <aside className="basket">
          <div className="posRow">
            <h2>
              <ReceiptText /> Ticket · {count}
            </h2>
            <button disabled={!count} onClick={() => remove(null)}>
              <Trash2 size={17} /> Vaciar
            </button>
          </div>
          <div className="lines" ref={list}>
            {!count && (
              <div className="blank">
                <ReceiptText size={46} />
                <b>Ticket vacío</b>Toca un producto para agregarlo
              </div>
            )}
            {cart.map((x) => (
              <div key={x.id + (x.flavor || "")} className="entry">
                <div className="posRow">
                  <b>
                    {x.name}
                    {x.flavor && <small>{x.flavor}</small>}
                  </b>
                  <b>{money(x.qty * x.price)}</b>
                </div>
                {flavors(x) && (
                  <button
                    className="flavorBtn"
                    onClick={() => {
                      choose(x);
                      select(x.flavor?.split(" · ") || []);
                      flavorBox.current.showModal();
                    }}
                  >
                    {x.flavor ? "Editar sabor" : "Elegir sabor"}
                  </button>
                )}
                <div className="step">
                  <button
                    aria-label={"Restar " + x.name}
                    onClick={() => remove(x)}
                  >
                    <Minus />
                  </button>
                  <b>{x.qty}</b>
                  <button
                    disabled={
                      x.trackStock &&
                      cart.reduce(
                        (n, i) => (i.id === x.id ? n + i.qty : n),
                        0,
                      ) >= x.stock
                    }
                    aria-label={"Añadir " + x.name}
                    onClick={() =>
                      setCart((c) =>
                        c.map((i) => (i === x ? { ...i, qty: i.qty + 1 } : i)),
                      )
                    }
                  >
                    <Plus />
                  </button>
                  <button onClick={() => remove(x, true)}>
                    <Trash2 size={18} /> Borrar
                  </button>
                </div>
              </div>
            ))}
          </div>
          {undo && (
            <button
              className="undo"
              onClick={() => {
                setCart(undo);
                setUndo(null);
              }}
            >
              Deshacer último cambio
            </button>
          )}
          <div className="bill">
            {discount > 0 && (
              <>
                <div className="posRow">
                  Subtotal <b>{money(grossTotal)}</b>
                </div>
                {offers.map((o) => (
                  <div key={o.id} className="saving">
                    {o.name} −{money(o.amount)}
                  </div>
                ))}
              </>
            )}
            <button
              className="go"
              disabled={!count}
              onClick={() => {
                setCash("");
                dialog.current.showModal();
              }}
            >
              Cobrar <b>{money(total)}</b>
              <ArrowRight />
            </button>
            <MyTickets
              user={user}
              branchId={branchId}
              print={setLastTicket}
            />{" "}
          </div>
        </aside>
        <dialog className="paybox flavors" ref={flavorBox}>
          <div className="posRow">
            <h2>{choice?.name}</h2>
            <button onClick={() => flavorBox.current.close()}>
              <X />
            </button>
          </div>
          {choice &&
            Object.entries(flavors(choice)).map(([group, opts]) => (
              <section key={group}>
                <h3>{group}</h3>
                {opts.split(",").map((n) => {
                  const label = group + " · " + n,
                    val = group + " / " + n;
                  return (
                    <button
                      key={label}
                      aria-pressed={chosen.includes(val)}
                      onClick={() =>
                        select((c) =>
                          c.includes(val)
                            ? c.filter((v) => v !== val)
                            : choice.category === "Helados"
                              ? [...c, val]
                              : [val],
                        )
                      }
                    >
                      {n}
                    </button>
                  );
                })}
              </section>
            ))}
          <button
            className="go"
            onClick={() => {
              const flavor = chosen.join(" · ");
              setCart((c) => {
                const other = c.find(
                  (i) =>
                    i !== choice &&
                    i.id === choice.id &&
                    (i.flavor || "") === flavor,
                );
                return other
                  ? c
                      .filter((i) => i !== choice)
                      .map((i) =>
                        i === other ? { ...i, qty: i.qty + choice.qty } : i,
                      )
                  : c.map((i) => (i === choice ? { ...i, flavor } : i));
              });
              flavorBox.current.close();
            }}
          >
            Guardar sabores
          </button>
        </dialog>
        <dialog ref={dialog} className="paybox">
          <div className="posRow">
            <h2>Total {money(total)}</h2>
            <button
              aria-label="Volver al ticket"
              onClick={() => dialog.current.close()}
            >
              <X />
            </button>
          </div>
          <div className="methods">
            {["Efectivo", "Tarjeta", "Transferencia"].map((m, i) => {
              const Icon = [Banknote, CreditCard, Landmark][i];
              return (
                <button
                  aria-pressed={payment === m}
                  key={m}
                  onClick={() => setPayment(m)}
                >
                  <Icon />
                  {m}
                </button>
              );
            })}
          </div>
          {payment === "Efectivo" && (
            <>
              <div className="amounts">
                <div>
                  Recibido<b>{cash ? "$" + cash : "$0"}</b>
                </div>
                <div>
                  {+cash < total ? "Faltan" : "Cambio"}
                  <b>{money(Math.abs(total - Number(cash)))}</b>
                </div>
              </div>
              <div className="notes">
                {[20, 50, 100, 200, 500].map((n) => (
                  <button key={n} onClick={() => setCash(String(n))}>
                    ${n}
                  </button>
                ))}
                <button onClick={() => setCash(String(total))}>Exacto</button>
              </div>
              <div className="pad">
                {"123456789.0".split("").map((d) => (
                  <button key={d} onClick={() => digit(d)}>
                    {d}
                  </button>
                ))}
                <button
                  aria-label="Borrar dígito"
                  onClick={() => setCash(cash.slice(0, -1))}
                >
                  <Delete />
                </button>
              </div>
            </>
          )}
          <button
            className="go"
            disabled={
              !count || (payment === "Efectivo" && !(Number(cash) >= total))
            }
            onClick={charge}
          >
            <Check />
            Confirmar cobro · {money(total)}
          </button>
        </dialog>
      </div>
      <div className="printOnly">
        <ThermalTicket ticket={lastTicket} />
      </div>
    </>
  );
}

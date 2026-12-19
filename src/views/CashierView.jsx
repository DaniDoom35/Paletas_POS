import { demo, prefs } from "../mode";
import { QuickDeals } from "./Offers";
import FlavorEditor from "./FlavorEditor";
import { CashAlert } from "../CashLimit";
import { record, fault } from "../services/log";
import { nextTicket, folio } from "../services/drawer";
import MyTickets from "./MyTickets";
import { catalog, adjust, available } from "../services/stock";
import { start } from "../services/drawer";
import Treat, { tone, flavors, needsFlavor } from "./Treat";
import { priceCart } from "../services/offers";
import {
  Printer,
  X,
  Delete,
  ArrowRight,
  ReceiptText,
  Banknote,
  CreditCard,
  Landmark,
} from "lucide-react";
import Hold from "./Hold";
import React, { useEffect, useState } from "react";
import { db, terminal, loginPin } from "../db";
import { useAuth } from "../context/AuthContext";
import { Search, Plus, Minus, Trash2, Check, ShoppingCart } from "lucide-react";
import ThermalTicket from "../components/ThermalTicket";
const money = (n) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
    n,
  );
export default function CashierView({ tick, branchId }) {
  const { user, login, busy, error } = useAuth();
  const [pinMode, promptPin] = useState(""),
    [digits, digitPin] = useState(""),
    [verified, verify] = useState(""),
    [required, requirePin] = useState(false),
    [checking, check] = useState(false),
    [changing, change] = useState(false);
  async function enterPin(e) {
    const value = e.target.value.replace(/[^0-9]/g, "");
    digitPin(value);
    if (value.length !== 4) return;
    check(true);
    try {
      if (pinMode === "switch") {
        const incoming = await login(value, branchId);
        if (!incoming) {
          change(true);
          return;
        }
        setLastTicket(null);
        notify(null);
        setUndo(null);
        fail("");
        verify(incoming.id);
      } else {
        if (!(await loginPin(value, { expected: user.id, branch: branchId }))) {
          fail("PIN no válido para el cajero activo.");
          return;
        }
        verify(user.id);
        fail("");
      }
      promptPin("");
      change(false);
    } catch (err) {
      fault("PIN en caja", err, branchId);
      fail(err.message);
    } finally {
      digitPin("");
      check(false);
    }
  }
  const previewKey = "receipt-preview:" + branchId + ":" + user.id;
  const [preview, setPreview] = useState(
    () => prefs.getItem(previewKey) === "yes",
  );
  const [visible, showReceipt] = useState(false);
  useEffect(() => {
    setPreview(prefs.getItem(previewKey) === "yes");
  }, [previewKey]);
  function togglePreview() {
    const next = !preview;
    setPreview(next);
    try {
      prefs.setItem(previewKey, next ? "yes" : "no");
    } catch (error) {
      fault("Preferencia de ticket", error, branchId);
    }
  }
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
        .filter((p) => p.active !== false && !p.inventoryOnly)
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
  const [choice, choose] = useState(null);
  function add(p) {
    setUndo(null);
    if (
      p.trackStock &&
      p.stock <= cart.reduce((n, x) => (x.id === p.id ? n + x.qty : n), 0)
    )
      return;
    setCart((c) => {
      const old = c.find((x) => x.id === p.id && !x.flavor);
      return old
        ? c.map((x) => (x === old ? { ...x, qty: x.qty + 1 } : x))
        : [...c, { ...p, qty: 1 }];
    });
  }
  const [success, notify] = useState(null),
    [failure, fail] = useState(""),
    [printError, reportPrint] = useState(false);
  const lock = React.useRef(false);
  async function charge() {
    if (!cart.length || lock.current || busy || checking || pinMode) return;
    lock.current = true;
    fail("");
    reportPrint(false);
    let saved = false;
    try {
      const store = await db.branches.get(branchId),
        branchName = store?.name || branchId,
        branchInfo = [
          /^Sucursal (principal|norte)$/i.test(store?.address)
            ? ""
            : store?.address,
          store?.city,
          store?.postalCode && "C.P. " + store.postalCode,
          store?.phone && "Tel. " + store.phone,
        ]
          .filter(Boolean)
          .join(" · ");
      let ticketNumber;
      const id = crypto.randomUUID(),
        date = new Date().toISOString();
      await db.transaction(
        "rw",
        db.products,
        db.users,
        db.branches,
        db.sales,
        db.saleItems,
        db.shifts,
        db.deviceConfig,
        db.inventoryMovements,
        async () => {
          const config = await terminal(),
            staff = await db.users.get(user.id),
            place = await db.branches.get(branchId);
          if (
            !staff?.active ||
            staff.deletedAt ||
            !place ||
            place.active === false ||
            staff.role !== user.role ||
            (staff.role !== "owner" &&
              (staff.branchId !== branchId || branchId !== config.branchId)) ||
            JSON.parse(prefs.getItem("paletas-user") || "null")?.sessionId !==
              user.sessionId
          )
            throw Error("Acceso de caja no válido. Vuelve a iniciar sesión.");
          if (config.requirePin && verified !== user.id)
            throw Error("Abre de nuevo el cobro y confirma tu PIN.");
          const tracked = new Map();
          for (const x of cart) {
            if (needsFlavor(x) && !x.flavor)
              throw Error("Elige el sabor de " + x.name);
            const movement = await adjust({
              user,
              branch: branchId,
              id: x.id,
              delta: -x.qty,
              reason: "Venta",
              saleId: id,
              flavor: x.flavor,
            });
            if (movement) tracked.set(x, movement);
          }
          const shift = await start(user, branchId);
          ticketNumber = await nextTicket();
          await db.sales.add({
            ticketNumber,
            sessionId: user.sessionId,
            id,
            date,
            branchName,
            branchInfo,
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
              stockApplied: tracked.has(x),
              stockNamed: tracked.get(x)?.named,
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
        ticketNumber,
        id,
        branchName,
        branchInfo,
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
      saved = true;
      showReceipt(preview);
      notify(receipt);
      setLastTicket(receipt);
      setCart([]);
      setUndo(null);
      dialog.current.close();
      setPayment("Efectivo");
      setCash("");

      load();
    } catch (e) {
      fault(saved ? "Después del cobro" : "Cobro", e, branchId);
      fail(
        saved
          ? "Venta guardada. No vuelvas a cobrar."
          : e.message || "No se pudo registrar la venta.",
      );
      load().catch((err) => fault("Recarga de catálogo", err));
    } finally {
      lock.current = false;
    }
  }
  useEffect(() => {
    if (!lastTicket || (demo && !lastTicket.copy)) return;
    async function print() {
      try {
        const img = document.querySelector(".printOnly .thermalTicket img");
        if (img)
          await img
            .decode()
            .catch((err) => fault("Logo del ticket", err, branchId));
        record(
          lastTicket.copy ? "Reimpresión solicitada" : "Impresión solicitada",
          folio(lastTicket),
          branchId,
        );
        window.print();
      } catch (err) {
        fault("Impresión", err, branchId);
        reportPrint(true);
      }
    }
    print();
  }, [lastTicket]);

  const [undo, setUndo] = useState(null),
    dialog = React.useRef(),
    list = React.useRef();
  useEffect(() => {
    if (cart.length) notify(null);
  }, [cart]);
  const count = cart.reduce((n, x) => n + x.qty, 0);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [cart.length]);
  function remove(x, all) {
    record(
      x ? "Producto retirado" : "Ticket vaciado",
      x
        ? [x.name, x.flavor, (all ? x.qty : 1) + " uds."]
            .filter(Boolean)
            .join(" · ")
        : count + " uds.",
      branchId,
    );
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
          <Hold
            user={user}
            branch={branchId}
            cart={cart}
            replace={(lines) => {
              setUndo(null);
              setCart(lines);
              setCash("");
              setPayment("Efectivo");
            }}
          />
          <div className="tabs">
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
          <QuickDeals
            offers={offers}
            rules={eligible.filter((r) =>
              products.some(
                (p) =>
                  p.category === r.category &&
                  (!r.productId || r.productId === p.id),
              ),
            )}
          />
          <div className="tiles">
            {shown.map((p) => {
              const qty =
                cart.reduce((n, x) => (x.id === p.id ? n + x.qty : n), 0) || 0;
              return (
                <button
                  className="tile"
                  data-tone={tone(p)}
                  key={p.id}
                  disabled={p.trackStock && qty >= p.stock}
                  onClick={() =>
                    flavors(p) ? choose({ ...p, qty: 1 }) : add(p)
                  }
                >
                  <Treat p={p} />
                  <b>{p.name}</b>
                  <strong>{money(p.price)}</strong>
                  {flavors(p) && <small>Elegir sabor</small>}
                  <i>{qty || <Plus size={20} />}</i>
                </button>
              );
            })}
            {!shown.length && <p>Sin resultados</p>}
          </div>
        </section>
        <aside className="basket">
          <CashAlert user={user} branchId={branchId} ticket={lastTicket} />
          {success && (
            <div className="paidNotice" role="status">
              <div>
                <b>✓ Venta registrada · #{folio(success)}</b>
                <strong>
                  {success.paymentMethod !== "Efectivo"
                    ? success.paymentMethod + " · " + money(success.total)
                    : success.change > 0
                      ? "Cambio " + money(success.change)
                      : "Pago exacto · " + money(success.total)}
                </strong>
                <small>
                  Recibido {money(success.cash)} · Total {money(success.total)}
                </small>
              </div>
              <button aria-label="Cerrar aviso" onClick={() => notify(null)}>
                <X />
              </button>
            </div>
          )}
          {printError && (
            <p role="alert">Venta guardada. Usa Reimprimir último.</p>
          )}
          <div className="posRow">
            <h2>
              <ReceiptText /> Ticket · {count}
            </h2>
            <button disabled={!count} onClick={() => remove(null)}>
              <Trash2 size={17} /> Vaciar
            </button>
          </div>
          <div className="lines" ref={list}>
            {!count && success && (
              <div className="receiptPreview">
                <button
                  type="button"
                  aria-expanded={visible}
                  onClick={() => showReceipt(!visible)}
                >
                  <ReceiptText size={18} />
                  {visible ? "Ocultar ticket" : "Ver ticket"}
                </button>
                {visible && <ThermalTicket ticket={success} />}
              </div>
            )}
            {!count && !success && (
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
                      x.qty >= available(x, x.flavor) ||
                      (x.trackStock &&
                        cart.reduce(
                          (n, i) => (i.id === x.id ? n + i.qty : n),
                          0,
                        ) >= x.stock)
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
                record("Deshacer eliminación", "", branchId);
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
              onClick={async () => {
                const config = await terminal();
                verify("");
                promptPin(config.requirePin ? "verify" : "");
                digitPin("");
                change(false);
                requirePin(!!config.requirePin);
                setCash("");
                fail("");
                dialog.current.showModal();
              }}
            >
              Cobrar <b>{money(total)}</b>
              <ArrowRight />
            </button>
            <MyTickets
              key={user.id}
              user={user}
              branchId={branchId}
              print={setLastTicket}
            />{" "}
          </div>
        </aside>
        {choice && (
          <FlavorEditor
            item={choice}
            cart={cart.includes(choice) ? cart : [...cart, choice]}
            rules={rules}
            branchId={branchId}
            close={() => choose(null)}
            save={(next) => {
              setUndo(cart);
              record(
                "Selección de sabores",
                next
                  .filter((a) => a.id === choice.id)
                  .map((a) => a.qty + " × " + a.name + " · " + a.flavor)
                  .join(", ") || "Retirado: " + choice.name,
                branchId,
              );
              setCart(next);
              choose(null);
            }}
          />
        )}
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
          <div className="operator">
            <div>
              <small>Cobra con el perfil de</small>
              <strong>{user.name}</strong>
            </div>
            <button
              type="button"
              disabled={busy || checking}
              onClick={() => {
                fail("");
                change(false);
                digitPin("");
                promptPin(
                  pinMode === "switch" ? (required ? "verify" : "") : "switch",
                );
                verify("");
              }}
            >
              {pinMode === "switch" ? "Volver" : "Cambiar cajero"}
            </button>
          </div>
          {pinMode && (
            <label className="operatorPin">
              {pinMode === "switch"
                ? "PIN del nuevo cajero · misma sucursal"
                : "Confirma tu PIN"}
              <input
                key={pinMode}
                autoFocus
                autoComplete="off"
                type="password"
                maxLength={4}
                inputMode="numeric"
                value={digits}
                readOnly={busy || checking}
                onChange={enterPin}
              />
              {changing && error && <small role="alert">{error}</small>}
            </label>
          )}
          {required && !pinMode && verified !== user.id && (
            <button onClick={() => promptPin("verify")}>Confirmar PIN</button>
          )}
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
            type="button"
            className="previewSwitch"
            role="switch"
            aria-checked={preview}
            onClick={togglePreview}
          >
            <ReceiptText size={20} />
            Ver ticket en pantalla <b>{preview ? "Sí" : "No"}</b>
          </button>
          <small className="printHint">
            {demo
              ? "Demo · Impresión solo al reimprimir"
              : "La impresión automática permanece activa"}
          </small>
          {failure && <p role="alert">{failure}</p>}
          <button
            className="go"
            disabled={
              busy ||
              checking ||
              !!pinMode ||
              (required && verified !== user.id) ||
              !count ||
              (payment === "Efectivo" && !(Number(cash) >= total))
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

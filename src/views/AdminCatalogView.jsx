import { prefs, demo } from "../mode";
import Offers from "./Offers";
import React, { useEffect, useState } from "react";
import { db } from "../db";
import { useAuth } from "../context/AuthContext";
import { queueSync } from "../services/sync";
const uid = () => crypto.randomUUID();
export default function AdminCatalogView({ staff = false }) {
  const { user } = useAuth(),
    [ps, setPs] = useState([]),
    [bs, setBs] = useState([]),
    [us, setUs] = useState([]),
    [tab, setTab] = useState(staff ? "Usuarios" : "Productos"),
    [msg, setMsg] = useState("");
  async function load() {
    setPs(await db.products.toArray());
    setBs(await db.branches.toArray());
    setUs(
      (await db.users.toArray()).filter(
        (u) => user.role === "owner" || u.branchId === user.branchId,
      ),
    );
  }
  useEffect(() => {
    load();
  }, []);
  const branches = bs.filter((x) => x.active !== false);
  async function product(e) {
    e.preventDefault();
    const branchId = null,
      f = new FormData(e.currentTarget),
      id = uid(),
      price = +f.get("price");
    const p = {
      id,
      name: String(f.get("name")).trim(),
      category: f.get("category"),
      sku: id.slice(0, 6).toUpperCase(),
      price,
      basePrice: price,
      stock: 0,
      trackStock: false,
      lowStock: 8,
      active: true,
      emoji: "🍦",
      color: "#f6c3bc",
    };
    await db.products.add(p);
    await db.priceHistory.add({
      id: uid(),
      productId: id,
      newPrice: price,
      branchId: branchId || null,
      createdAt: new Date().toISOString(),
      userId: user.id,
    });
    if (branchId)
      await db.branchPrices.add({
        branchProduct: `${branchId}:${id}`,
        branchId,
        productId: id,
        price,
      });
    await queueSync("products", p);
    await audit("product.create", id, p);
    e.target.reset();
    setMsg("Producto guardado offline y agregado a sincronización");
    load();
  }
  async function branch(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      b = {
        id: uid(),
        name: f.get("name"),
        address: f.get("address"),
        lowStock: +f.get("lowStock") || 8,
        active: true,
      };
    await db.branches.add(b);
    await queueSync("branches", b);
    await audit("branch.create", b.id, b);
    e.target.reset();
    setMsg("Sucursal creada");
    load();
  }
  async function userAdd(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      pin = String(f.get("pin"));
    if (!/^\d{4,6}$/.test(pin)) {
      setMsg("El PIN debe tener 4 a 6 dígitos");
      return;
    }
    const bytes = new TextEncoder().encode(pin),
      digest = await crypto.subtle.digest("SHA-256", bytes),
      pinHash = [...new Uint8Array(digest)]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join(""),
      u = {
        id: uid(),
        name: f.get("name"),
        email: f.get("email") || "",
        role: f.get("role"),
        branchId: f.get("branch") || null,
        pinHash,
        active: true,
      };
    if (user.role !== "owner") {
      u.branchId = user.branchId;
      u.role = "cashier";
    }
    if (u.role === "owner") u.branchId = null;
    else if (!branches.some((b) => b.id === u.branchId))
      return setMsg("Elige una sucursal activa");
    if ((await db.users.toArray()).some((x) => x.pinHash === pinHash))
      return setMsg("PIN ocupado. Elige otro.");
    await db.users.add(u);
    await queueSync("users", { ...u, pinHash: undefined });
    await audit("user.create", u.id, { ...u, pinHash: "[hash]" });
    e.target.reset();
    setMsg("Usuario guardado; PIN almacenado como hash en este equipo");
    load();
  }
  async function audit(action, entityId, data) {
    const a = {
      id: uid(),
      action,
      entityId,
      afterData: data,
      actorId: user.id,
      branchId:
        data.branchId || user.branchId || prefs.getItem("activeBranchId"),
      createdAt: new Date().toISOString(),
      syncStatus: "pendiente",
    };
    await db.auditLogs.add(a);
    await queueSync("audit_logs", a);
  }
  async function toggle(store, obj) {
    const next = { ...obj, active: obj.active === false };
    await db[store].put(next);
    await audit(store + (next.active ? " · Activación" : " · Baja"), obj.id, {
      name: obj.name,
      branchId: obj.branchId,
    });
    if (store !== "users") await queueSync(store, next);
    load();
  }
  return (
    <div className="manager">
      <div className="card">
        {!staff && (
          <div className="adminTabs">
            {(staff
              ? ["Usuarios"]
              : [
                  "Productos",
                  "Sucursales",

                  ...(user.role === "owner" ? ["Promociones"] : []),
                ]
            ).map((t) => (
              <button
                className={tab === t ? "category selected" : "category"}
                onClick={() => setTab(t)}
                key={t}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        {tab === "Promociones" && user.role === "owner" && (
          <Offers products={ps} />
        )}
        {msg && <p className="notice">{msg}</p>}
        {tab === "Productos" && (
          <>
            <h3>Productos y precios · MXN</h3>
            <p>El precio guardado en cada venta permanece como histórico.</p>
            {user.role === "owner" && (
              <form className="productForm" onSubmit={product}>
                <input required name="name" placeholder="Ej. Fresa con crema" />
                <select required name="category">
                  <option>Paletas de agua</option>
                  <option>Paletas de leche</option>
                  <option>Helados</option>
                  <option>Aguas de sabor</option>
                </select>
                <input
                  required
                  name="price"
                  type="number"
                  min="0"
                  step=".01"
                  placeholder="Precio en MXN"
                />
                <button className="addProductButton">+ Agregar producto</button>
              </form>
            )}
            <div className="productList">
              {ps.map((p) => (
                <article className="productRow" key={p.id}>
                  <span className="productEmoji">{p.emoji || "🍦"}</span>
                  <div className="productRowName">
                    <strong>{p.name}</strong>
                    <small>{p.category}</small>
                  </div>
                  <strong className="productPrice">
                    ${Number(p.price).toFixed(2)} <small>MXN</small>
                  </strong>
                  <span
                    className={
                      p.active === false
                        ? "productStatus inactive"
                        : "productStatus"
                    }
                  >
                    {p.active === false ? "Inactivo" : "Activo"}
                  </span>
                  {user.role === "owner" && (
                    <button
                      className="simpleAction"
                      onClick={() => toggle("products", p)}
                    >
                      {p.active === false ? "Activar" : "Desactivar"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
        {tab === "Sucursales" && (
          <>
            <h3>Sucursales</h3>
            {user.role === "owner" && (
              <form className="productForm" onSubmit={branch}>
                <input required name="name" placeholder="Nombre de sucursal" />
                <input name="address" placeholder="Dirección" />
                <input
                  name="lowStock"
                  type="number"
                  placeholder="Umbral stock bajo"
                />
                <button className="export">Nueva sucursal</button>
              </form>
            )}
            <div className="table">
              {bs.map((b) => (
                <div className="tr" key={b.id}>
                  <span>{b.name}</span>
                  <span>{b.address}</span>
                  <span>
                    Umbral {b.lowStock || 8} ·{" "}
                    {b.active === false ? "Inactiva" : "Activa"}
                  </span>
                  {user.role === "owner" && (
                    <button onClick={() => toggle("branches", b)}>
                      {b.active === false ? "Activar" : "Desactivar"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "Usuarios" && (
          <>
            <h3>Alta de personal · PIN de 4–6 dígitos</h3>
            {(user.role === "owner" || user.role === "branch_manager") && (
              <form className="productForm" onSubmit={userAdd}>
                <input required name="name" placeholder="Nombre" />
                <input
                  name="email"
                  type="email"
                  placeholder="Correo opcional"
                />
                <input
                  required
                  name="pin"
                  type="password"
                  minLength="4"
                  maxLength="6"
                  inputMode="numeric"
                  placeholder="PIN numérico"
                />
                {user.role === "owner" ? (
                  <>
                    <select name="role">
                      <option value="cashier">Cajero</option>
                      <option value="branch_manager">Encargado</option>
                      <option value="owner">Dueño</option>
                    </select>
                    <select name="branch">
                      <option value="">Seleccionar sucursal</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <b>Cajero · {bs.find((b) => b.id === user.branchId)?.name}</b>
                )}
                <button className="export">Nuevo usuario</button>
              </form>
            )}
            <div className="staffCards">
              {us.map((u) => (
                <div className="tr profile" key={u.id}>
                  <i>
                    {u.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)}
                  </i>
                  <span>
                    <b>{u.name}</b>
                    <small>{u.email || "Sin correo"}</small>
                  </span>
                  <span>
                    {
                      {
                        owner: "Dueño",
                        branch_manager: "Gerente",
                        cashier: "Cajero",
                      }[u.role]
                    }
                  </span>
                  <span
                    className={u.active === false ? "inactive" : "activeUser"}
                  >
                    {bs.find((b) => b.id === u.branchId)?.name || "Global"} ·{" "}
                    {u.active === false ? "Inactivo" : "Activo"}
                  </span>
                  {user.role === "owner" && user.id !== u.id && (
                    <button onClick={() => toggle("users", u)}>
                      {u.active === false ? "Activar" : "Desactivar"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

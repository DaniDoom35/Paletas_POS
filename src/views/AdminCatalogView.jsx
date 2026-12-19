import { prefs, demo } from "../mode";
import { AccessSettings, ResetPin } from "./AccessSettings";
import { BranchCards } from "./BranchCards";
import StaffRecord from "./StaffRecord";
import DashboardBanner, { MetricRing } from "./DashboardBanner";
import Products from "./Products";
import Offers from "./Offers";
import React, { useEffect, useState } from "react";
import { db } from "../db";
import { useAuth } from "../context/AuthContext";
import { queueSync } from "../services/sync";
const uid = () => crypto.randomUUID();
export default function AdminCatalogView({ staff = false }) {
  const { user } = useAuth(),
    [archived, archive] = useState(false),
    [ps, setPs] = useState([]),
    [bs, setBs] = useState([]),
    [us, setUs] = useState([]),
    [tab, setTab] = useState(staff ? "Usuarios" : "Productos"),
    [msg, setMsg] = useState("");
  async function load() {
    setPs(
      await db.products.filter((product) => !product.inventoryOnly).toArray(),
    );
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
  const currentUsers = us.filter((account) => !account.deletedAt);
  const enabledUsers = currentUsers.filter(
    (account) => account.active !== false,
  ).length;
  const enabledPercent = currentUsers.length
    ? Math.round((enabledUsers * 100) / currentUsers.length) + "%"
    : "—";
  async function userAdd(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      pin = String(f.get("pin"));
    if (!/^\d{4}$/.test(pin)) {
      setMsg("El PIN debe tener 4 dígitos");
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
    if (store === "users" && (await db.users.get(obj.id))?.deletedAt)
      return load();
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
      <DashboardBanner
        section={
          staff
            ? "Personal · " +
              (user.role === "owner"
                ? "Todas las sucursales"
                : bs.find((branch) => branch.id === user.branchId)?.name ||
                  "Sucursal")
            : "Configuración de ventas"
        }
        title={staff ? "Equipo y accesos" : "Catálogo y promociones"}
        description={
          staff
            ? "Administra accesos y consulta el historial de cada empleado."
            : "Administra productos, sucursales y ofertas vigentes."
        }
        tone={staff ? "sky" : "peach"}
      >
        <div className="bannerMetric">
          {staff && (
            <MetricRing
              value={enabledPercent}
              total={currentUsers.length}
              series={[{ count: enabledUsers, color: "#427ab8" }]}
            />
          )}
          <div>
            <b>
              {staff
                ? enabledUsers + " usuarios activos"
                : ps.filter(
                    (product) => !product.deletedAt && product.active !== false,
                  ).length + " productos activos"}
            </b>
            <small>
              {staff
                ? currentUsers.length + " perfiles vigentes"
                : branches.length + " sucursales activas"}
            </small>
          </div>
        </div>
      </DashboardBanner>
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
          <Offers branches={branches} products={ps} />
        )}
        {msg && <p className="notice">{msg}</p>}
        {tab === "Productos" && (
          <>
            <h3>Productos y precios · MXN</h3>
            <p>El precio guardado en cada venta permanece como histórico.</p>
            <Products {...{ ps, bs, user, load }} />
          </>
        )}
        {tab === "Sucursales" && user.role === "owner" && (
          <BranchCards {...{ bs, user, load }} />
        )}
        {tab === "Usuarios" && (
          <>
            <AccessSettings user={user} branches={bs} />
            <h3>Alta de personal · PIN de 4 dígitos</h3>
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
                  maxLength="4"
                  pattern="[0-9]{4}"
                  inputMode="numeric"
                  placeholder="PIN de 4 dígitos"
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
            <div className="storeTabs">
              <button aria-pressed={!archived} onClick={() => archive(false)}>
                Personal
              </button>
              <button aria-pressed={archived} onClick={() => archive(true)}>
                Eliminados ({us.filter((u) => u.deletedAt).length})
              </button>
            </div>
            <div className="staffCards">
              {us
                .filter((u) => !!u.deletedAt === archived)
                .map((u) => (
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
                    <ResetPin actor={user} u={u} />
                    <StaffRecord {...{ actor: user, u, load, bs }} />
                    {!u.deletedAt &&
                      user.role === "owner" &&
                      user.id !== u.id && (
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

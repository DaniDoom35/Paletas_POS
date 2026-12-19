import { terminal } from "./db";
import { fault } from "./services/log";
import { prefs, demo } from "./mode";
import Operations from "./views/Operations";
import ActivityLog from "./views/ActivityLog";
import { Users, Boxes, ClipboardList } from "lucide-react";
import Drawer, { ClosedReceipt } from "./views/Drawer";
import React, { useEffect, useState } from "react";
import {
  ShoppingBag,
  LayoutDashboard,
  Wifi,
  WifiOff,
  RefreshCw,
  IceCream,
  Shield,
  Package,
  BarChart3,
  LogOut,
  LockKeyhole,
} from "lucide-react";
import CashierView from "./views/CashierView";
import ManagerView from "./views/ManagerView";
import AdminCatalogView from "./views/AdminCatalogView";
import ReportsView from "./views/ReportsView";
import { syncPending, supabaseReady } from "./services/sync";
import { useAuth } from "./context/AuthContext";
import { db } from "./db";
function Clock() {
  const [now, set] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => set(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="clockFace">
      <time>
        {now.toLocaleTimeString("es-MX", {
          hourCycle: "h23",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })}
      </time>
      <small>
        {now.toLocaleDateString("es-MX", {
          weekday: "short",
          day: "numeric",
          month: "short",
        })}
      </small>
    </div>
  );
}
export default function App() {
  const { user, login, logout, error, busy } = useAuth(),
    [receipt, setReceipt] = useState(null),
    [store, setStore] = useState(""),
    [view, setView] = useState("cashier"),
    [fixed, setFixed] = useState(""),
    [pin, setPin] = useState(""),
    [online, setOnline] = useState(navigator.onLine),
    [tick, setTick] = useState(0),
    [syncing, setSyncing] = useState(false),
    [branches, setBranches] = useState([]),
    [activeBranch, setActiveBranch] = useState(
      prefs.getItem("activeBranchId") || "branch-centro",
    );
  useEffect(() => {
    const refresh = () => db.branches.toArray().then(setBranches);
    refresh();
    window.addEventListener("branch-change", refresh);
    terminal().then((t) => setFixed(t.branchId));
    return () => window.removeEventListener("branch-change", refresh);
  }, [view, user]);
  useEffect(() => {
    const on = () => {
      setOnline(navigator.onLine);
      setTick((x) => x + 1);
    };
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);
  async function sync() {
    setSyncing(true);
    try {
      await syncPending();
    } catch (err) {
      fault("Sincronización", err);
    } finally {
      setSyncing(false);
    }
    setTick((x) => x + 1);
  }
  useEffect(() => {
    if (online) sync();
  }, [online]);
  if (receipt && !user)
    return <ClosedReceipt {...receipt} close={() => setReceipt(null)} />;
  if (!user)
    return (
      <div className="login">
        <form onSubmit={(e) => e.preventDefault()}>
          <img src="/logo-michoacana.jpeg" alt="La Michoacana" />
          <h1>Acceso a caja</h1>
          <p>Sucursal · {branches.find((b) => b.id === fixed)?.name}</p>
          <label>
            PIN de 4 dígitos
            <input
              aria-label="PIN de 4 dígitos"
              autoFocus
              autoComplete="off"
              type="password"
              inputMode="numeric"
              readOnly={busy}
              maxLength={4}
              placeholder="••••"
              value={pin}
              onChange={async (e) => {
                const value = e.target.value.replace(/[^0-9]/g, "");
                setPin(value);
                if (value.length === 4) {
                  await login(value);
                  setPin("");
                }
              }}
            />
          </label>
          {error && <small>{error}</small>}
        </form>
      </div>
    );
  function chooseBranch(id) {
    if (!id || id === "all") {
      setStore("");
      return true;
    }
    if (!branches.some((b) => b.id === id && b.active !== false)) return false;
    if (id !== activeBranch && document.querySelector(".basket .entry")) {
      window.alert("Termina o pausa el ticket antes de cambiar de sucursal.");
      return false;
    }
    setActiveBranch(id);
    prefs.setItem("activeBranchId", id);
    setStore(id);
    return true;
  }
  const owner = user.role === "owner",
    manager = owner || user.role === "branch_manager";
  const title = {
    cashier: "Punto de venta",
    manager: "Administración",
    inventory: "Inventario",
    activity: "Bitácora",
    users: "Usuarios y sucursales",
    catalog: "Catálogo y promociones",
    reports: "Reportes y cortes",
  }[view];
  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <img src="/logo-michoacana.jpeg" alt="La Michoacana" />
        </div>
        <button
          className={!manager || view === "cashier" ? "nav active" : "nav"}
          onClick={() => setView("cashier")}
          title="Caja"
        >
          <ShoppingBag />
          <small>Caja</small>
        </button>
        <Drawer
          branches={branches}
          chooseBranch={chooseBranch}
          onClosed={(s) => {
            setReceipt({ s, user });
            setView("cashier");
            logout();
          }}
          branchName={
            branches.find(
              (b) =>
                b.id === (owner ? activeBranch : user.branchId || activeBranch),
            )?.name
          }
          user={user}
          branchId={owner ? activeBranch : user.branchId || activeBranch}
        />
        {manager && (
          <>
            <button
              className={view === "manager" ? "nav active" : "nav"}
              onClick={() => setView("manager")}
              title="Administración"
            >
              <LayoutDashboard />
              <small>Tienda</small>
            </button>
            <button
              className={view === "inventory" ? "nav active" : "nav"}
              title="Inventario"
              onClick={() => setView("inventory")}
            >
              <Boxes />
              <small>Inventario</small>
            </button>
            <button
              className={view === "activity" ? "nav active" : "nav"}
              title="Bitácora"
              onClick={() => setView("activity")}
            >
              <ClipboardList />
              <small>Bitácora</small>
            </button>
            <button
              className={view === "users" ? "nav active" : "nav"}
              title="Usuarios"
              onClick={() => setView("users")}
            >
              <Users />
              <small>Usuarios</small>
            </button>
            {owner && (
              <button
                className={view === "catalog" && owner ? "nav active" : "nav"}
                onClick={() => setView("catalog")}
                title="Catálogo"
              >
                <Package />
                <small>Catálogo</small>
              </button>
            )}
            <button
              className={view === "reports" ? "nav active" : "nav"}
              onClick={() => setView("reports")}
              title="Reportes"
            >
              <BarChart3 />
              <small>Reportes</small>
            </button>
          </>
        )}
      </aside>
      <main key={view} className="main">
        <header>
          <div className="heading">
            <img className="logo" src="/logo-michoacana.jpeg" />
            <div>
              <div className="eyebrow">
                {demo
                  ? "DEMO · DATOS FICTICIOS"
                  : "LA MICHOACANA · NATURAL PRIME"}
              </div>
              <h1>{title}</h1>
              <small className="today">
                {new Date().toLocaleDateString("es-MX", { dateStyle: "full" })}
              </small>
            </div>
          </div>
          <Clock />
          <div className="headerRight">
            <span className={online ? "connection" : "connection offline"}>
              {online ? <Wifi size={15} /> : <WifiOff size={15} />}{" "}
              {online ? "Con internet" : "Modo sin conexión"}
            </span>
            {owner && ["inventory", "activity", "cashier"].includes(view) ? (
              <select
                aria-label={
                  view === "cashier" ? "Sucursal de caja" : "Sucursal"
                }
                className="branchBadge"
                value={activeBranch}
                onChange={(e) => {
                  chooseBranch(e.target.value);
                }}
              >
                {branches
                  .filter((x) => x.active !== false)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            ) : (
              <span className="branchBadge">
                {owner && ["manager", "reports"].includes(view)
                  ? branches.find((x) => x.id === store)?.name ||
                    store ||
                    "Todas las sucursales"
                  : owner && view !== "cashier"
                    ? "Todas las sucursales"
                    : branches.find((b) => b.id === user.branchId)?.name ||
                      branches.find((b) => b.id === activeBranch)?.name ||
                      "Sucursal sin asignar"}
              </span>
            )}
            <button
              className="syncBtn"
              onClick={sync}
              disabled={syncing || !supabaseReady}
            >
              {syncing ? (
                <RefreshCw className="spin" size={16} />
              ) : (
                <RefreshCw size={16} />
              )}{" "}
              Sincronizar
            </button>
            <span className="userPill">
              <Shield size={14} />
              <span>
                {user.name}
                <small>
                  {owner ? "Dueño" : manager ? "Gerente" : "Vendedor"}
                </small>
              </span>
            </span>
            <button
              className="logoutButton"
              onClick={() => {
                setView("cashier");
                logout();
              }}
            >
              <LogOut size={17} /> Cerrar sesión
            </button>
          </div>
        </header>
        {!manager || view === "cashier" ? (
          <CashierView
            key={activeBranch}
            tick={tick}
            branchId={owner ? activeBranch : user.branchId || activeBranch}
          />
        ) : view === "manager" ? (
          <ManagerView
            store={store}
            setStore={chooseBranch}
            tick={tick}
            navigate={setView}
          />
        ) : view === "inventory" ? (
          <Operations
            key={owner ? activeBranch : user.branchId}
            user={user}
            branches={branches}
            branch={owner ? activeBranch : user.branchId}
          />
        ) : view === "activity" ? (
          <ActivityLog
            key={owner ? activeBranch : user.branchId}
            user={user}
            branch={branches.find(
              (b) => b.id === (owner ? activeBranch : user.branchId),
            )}
          />
        ) : view === "users" ? (
          <AdminCatalogView key="users" staff />
        ) : view === "catalog" && owner ? (
          <AdminCatalogView />
        ) : (
          <ReportsView store={store} chooseBranch={chooseBranch} tick={tick} />
        )}
      </main>
    </div>
  );
}

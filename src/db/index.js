import { demo } from "../mode.js";
import Dexie from "dexie";
export const db = new Dexie(demo ? "prime-sandbox-v1" : "paletas-pos");
db.version(1).stores({
  products: "id,category,name,stock",
  sales: "id,date,syncStatus,paymentMethod",
  saleItems: "++id,saleId,productId",
});
db.version(3).stores({
  branches: "id,name,active",
  users: "id,pin,role,branchId",
  shifts: "id,userId,branchId,status,startedAt",
  products: "id,category,name,stock,active,sku",
  sales: "id,date,syncStatus,paymentMethod,branchId,userId,shiftId",
  saleItems: "++id,saleId,productId",
  promotions: "id,active,branchId,type",
  inventoryMovements: "id,branchId,productId,createdAt,syncStatus",
  auditLogs: "id,createdAt,syncStatus",
  priceHistory: "id,productId,createdAt",
  expenses: "id,shiftId,branchId,createdAt",
  branchPrices: "++id,&branchProduct,branchId,productId",
  deviceConfig: "key",
  syncQueue: "id,table,status,createdAt",
});
export const seedProducts = [
  ["Helado 1 bola", 43],
  ["Helado 2 bolas", 63],
  ["Helado 3 bolas", 83],
  ["Helado ½ litro", 100],
  ["Helado 1 litro", 200],
  ["Cazuelita sencilla", 50],
  ["Cazuelita doble", 70],
  ["Cazuelita triple", 90],
  ["Paleta de agua", 35, "Paletas"],
  ["Paleta de leche", 40, "Paletas"],
  ["Paleta especial", 50, "Paletas"],
  ["Agua ½ litro", 40, "Bebidas"],
  ["Agua 1 litro", 55, "Bebidas"],
  ["Malteada", 85, "Bebidas"],
  ["Cono jumbo", 5, "Extras"],
  ["Papas", 55, "Extras"],
  ["Cobertura", 7, "Extras"],
  ["Topping", 5, "Extras"],
].map(([name, price, category = "Helados"], i) => ({
  id: "menu-" + i,
  name,
  price,
  category,
  stock: 0,
  active: true,
  trackStock: false,
  color: ["#ffe3ed", "#fff0cf", "#daf5ec"][i % 3],
  emoji: { Helados: "🍨", Paletas: "🍧", Bebidas: "🥤", Extras: "🍫" }[
    category
  ],
}));
export const seedBranches = [
  { id: "branch-centro", name: "Centro", address: "Sucursal principal" },
  { id: "branch-norte", name: "Norte", address: "Sucursal norte" },
];
export const pinHash = async (pin) => {
  const bytes = new TextEncoder().encode(pin);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
};
export async function ensureSeed() {
  if (!(await db.products.count())) await db.products.bulkAdd(seedProducts);
  if (!(await db.branches.count())) await db.branches.bulkAdd(seedBranches);
  if (!(await db.users.count())) {
    const users = [
      ["user-caja", "Cajera Ana", "1234", "cashier", "branch-centro"],
      [
        "user-encargado",
        "Encargado Luis",
        "2345",
        "branch_manager",
        "branch-centro",
      ],
      ["user-owner", "Dueño", "9999", "owner", null],
    ];
    await db.users.bulkAdd(
      await Promise.all(
        users.map(async ([id, name, pin, role, branchId]) => ({
          id,
          name,
          pinHash: await pinHash(pin),
          role,
          branchId,
          active: true,
        })),
      ),
    );
  }
  if (!(await db.promotions.count()))
    await db.promotions.add({
      id: "promo-crema-3",
      name: "3 cremosas por $70",
      type: "bundle",
      category: "Cremosas",
      qty: 3,
      bundlePrice: 70,
      active: true,
      days: [0, 1, 2, 3, 4, 5, 6],
    });
}
export async function loginPin(pin) {
  const hash = await pinHash(pin);
  return (await db.users.toArray()).find(
    (u) => u.pinHash === hash && u.active && !u.deletedAt,
  );
}

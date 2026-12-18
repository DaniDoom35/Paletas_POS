import React from "react";
import {
  IceCreamCone,
  IceCreamBowl,
  Popsicle,
  CupSoda,
  Milk,
  PlusCircle,
  Cherry,
} from "lucide-react";
const fruit = "Limón,Fresa,Mango,Maracuyá,Frutos rojos,Guayaba";
const milk =
  "Fresa,Chocolate,Vainilla,Mamey,Queso,Queso con zarzamora,Fresas con crema,Gansito,Pay de limón,Nuez,Chocomenta,Pistache,Oreo,Ron con pasas,Piñón,Café con almendras,Ferrero,Chicle,Nutella con crema,Cajeta,Chocochips";
export const tone = (p) =>
  /^menu-\d+$/.test(p.id)
    ? Number(p.id.slice(5)) % 6
    : [...p.id].reduce((n, c) => (n + c.charCodeAt(0)) % 6, 0);
export const isWater = (p) =>
  /^agua(?:s)?\s/i.test(p.variantName || p.name) && p.category !== "Helados";
export const needsFlavor = (item) => {
  const p = { ...item, name: item.variantName || item.name };
  return (
    isWater(p) ||
    p.name === "Malteada" ||
    (/^paleta /i.test(p.name) && !!flavors(p))
  );
};
export function flavors(item) {
  const p = { ...item, name: item.variantName || item.name };
  if (isWater(p))
    return { Agua: "Frutas,Rompope,Horchata,Jamaica,Limón con chía,Maracuyá" };
  if (p.category === "Helados" || p.name === "Malteada")
    return { Agua: fruit, Leche: milk };
  if (p.name === "Paleta de agua")
    return {
      Agua: "Limón,Limón con panditas,Fresa,Piña,Melón,Grosella,Mango chamoy,Mango,Tamarindo,Guanábana,Coco,Guayaba,Gaspacho,Uva",
    };
  if (p.name === "Paleta de leche")
    return {
      Leche:
        "Coco,Vainilla,Chocolate,Fresa,Mamey,Oreo,Fresas con crema,Arroz con leche,Queso con zarzamora,Nuez picada,Chocomenta",
    };
  if (p.name === "Paleta especial")
    return {
      Especial:
        "Ferrero,Piñón,Pistache,Yogurt con frutos rojos,Nuez entera,Café con almendras,Chemisse,Nutella con crema",
    };
}
export default function Treat({ p }) {
  const Icon =
    p.category === "Helados"
      ? p.name.includes("bola")
        ? IceCreamCone
        : IceCreamBowl
      : p.category === "Bebidas"
        ? p.name === "Malteada"
          ? Milk
          : CupSoda
        : p.category === "Extras"
          ? Cherry
          : p.category.includes("Paleta")
            ? Popsicle
            : PlusCircle;
  return (
    <span className="foodIcon">
      <Icon size={34} strokeWidth={1.7} />
    </span>
  );
}

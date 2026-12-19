import React from "react";
import { prefs } from "../mode";
export const themes = ["Frutal", "Dulce pastel", "Calcomanía"];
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
export function flavorList(item) {
  return Object.entries((item && flavors(item)) || {}).flatMap(
    ([base, names]) =>
      names
        .split(",")
        .map((label) => ({ base, label, key: base + " / " + label })),
  );
}
export default function Treat({
  p,
  theme = prefs.getItem("art") || themes[0],
}) {
  const pastel = theme === themes[1],
    sticker = theme === themes[2];
  const [berry, orange, cream, cocoa, mint, blue, red] = pastel
    ? [
        "#ffabc8",
        "#ffca97",
        "#fff3c3",
        "#b88c7d",
        "#80d9c6",
        "#9eaffc",
        "#ec7095",
      ]
    : [
        "#ff659b",
        "#ffae34",
        "#ffedb5",
        "#925241",
        "#17bb97",
        "#6189fc",
        "#e12659",
      ];
  const n = p.variantName || p.name;
  const scoops = /3 bola|triple/i.test(n) ? 3 : /2 bola|doble/i.test(n) ? 2 : 1;
  const scoop = (cx, cy, r, color) => (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <path
        d={`M${cx - r * 0.64} ${cy - r * 0.12}q1 -5 ${r * 0.55} ${-r * 0.55}`}
        fill="none"
        stroke="white"
        strokeWidth="3"
        opacity=".77"
      />
    </g>
  );
  const balls =
    scoops === 1 ? (
      scoop(32, 24, 17, berry)
    ) : (
      <>
        {scoop(22, 27, 13, berry)}
        {scoop(42, 27, 13, cocoa)}
        {scoops > 2 && scoop(32, 15, 12, orange)}
      </>
    );
  let shape;
  if (/bola|cono/i.test(n))
    shape = (
      <>
        <path fill={orange} d="M14 31H50L32 61Z" />
        <path d="M21 36L37 48M43 36L27 48" stroke={cream} strokeWidth="3" />
        {!/^cono/i.test(n) && balls}
        <rect x="13" y="32" width="38" height="6" rx="3" fill={cream} />
      </>
    );
  else if (/paleta/i.test(n))
    shape = (
      <g transform="rotate(18 32 32)">
        <rect x="28" y="39" width="8" height="22" rx="4" fill={orange} />
        <path
          d="M15 41V21a17 17 0 1 1 34 0V41Q49 46 44 46H20Q15 46 15 41Z"
          fill={/especial/i.test(n) ? cocoa : /leche/i.test(n) ? orange : berry}
        />
        <path
          d="M16 30q6-6 15 0t17-2v13q0 4-5 4H21q-5 0-5-5Z"
          fill={/agua/i.test(n) ? red : cream}
          stroke="none"
        />
        <path
          d="M23 24v-4q0-6 5-7"
          fill="none"
          stroke="white"
          strokeWidth="4"
        />
      </g>
    );
  else if (/agua|malteada/i.test(n))
    shape = (
      <g transform={n.includes("½") ? "translate(4 9) scale(.85)" : ""}>
        <path d="M39 25L45 6H55" stroke={red} strokeWidth="6" fill="none" />
        <path fill={/malte/i.test(n) ? berry : mint} d="M13 19H51L45 58H19Z" />
        <path d="M24 30L26 48" stroke="white" strokeWidth="4" />
        {/malte/i.test(n) ? (
          <>
            {scoop(30, 17, 12, cream)}
            <circle cx="33" cy="6" r="5" fill={red} />
          </>
        ) : (
          <circle cx="15" cy="17" r="10" fill="#bce647" stroke="#76ad28" />
        )}
        <rect x="10" y="19" width="44" height="5" rx="2" fill={cream} />
      </g>
    );
  else if (/papas/i.test(n))
    shape = (
      <>
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={11 + i * 9}
            y={5 + (i % 3) * 4}
            width="8"
            height="38"
            rx="2"
            fill={i % 2 ? orange : "#ffdb58"}
          />
        ))}
        <path d="M7 24Q32 44 57 24L50 58H14Z" fill={red} />
        <circle cx="32" cy="44" r="7" fill={cream} />
      </>
    );
  else if (/cobertura/i.test(n))
    shape = (
      <g transform="rotate(-32 32 32)">
        <rect x="14" y="5" width="36" height="54" rx="5" fill={cocoa} />
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={18 + (i % 2) * 15}
            y={9 + Math.floor(i / 2) * 13}
            width="13"
            height="11"
            rx="2"
            fill="#c5815e"
          />
        ))}
        <path d="M13 33H51V59H13Z" fill={red} />
        <path stroke={cream} strokeWidth="6" d="M15 36H49" />
      </g>
    );
  else if (/topping/i.test(n))
    shape = (
      <>
        {[berry, blue, mint, red, orange, cocoa, blue, mint, orange].map(
          (c, i) => (
            <rect
              key={i}
              x={10 + (i % 3) * 18}
              y={7 + Math.floor(i / 3) * 18}
              width="8"
              height="15"
              rx="4"
              transform={`rotate(${i % 2 ? 38 : -35} ${14 + (i % 3) * 18} ${14 + Math.floor(i / 3) * 18})`}
              fill={c}
            />
          ),
        )}
      </>
    );
  else
    shape = (
      <g transform={n.includes("½") ? "translate(5 9) scale(.84)" : ""}>
        {balls}
        <path d="M6 31H58L50 56H14Z" fill={/litro/.test(n) ? blue : red} />
        <rect x="5" y="30" width="54" height="6" rx="3" fill={cream} />
        <path d="M21 45H43" stroke="white" strokeWidth="4" />
      </g>
    );
  return (
    <span className="foodIcon">
      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className={sticker ? "sticker" : ""}
        strokeLinejoin="round"
        strokeLinecap="round"
        stroke={sticker ? "#412338" : pastel ? "#966675" : "none"}
        strokeWidth={sticker ? 2.8 : 1.4}
      >
        {shape}
      </svg>
    </span>
  );
}
export function ArtPicker() {
  const [theme, T] = React.useState(prefs.getItem("art") || themes[0]);
  return (
    <details className="artPicker">
      <summary>Estilo de iconos · {theme}</summary>
      <div>
        {themes.map((t) => (
          <button
            key={t}
            aria-pressed={theme === t}
            onClick={() => {
              prefs.setItem("art", t);
              T(t);
              window.dispatchEvent(new Event("art-change"));
            }}
          >
            <span>
              {[
                "Helado 3 bolas",
                "Paleta de agua",
                "Agua 1 litro",
                "Papas",
              ].map((name) => (
                <Treat key={name} p={{ name }} theme={t} />
              ))}
            </span>
            <b>{t}</b>
          </button>
        ))}
      </div>
    </details>
  );
}

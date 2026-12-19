import { build } from "vite";
import react from "@vitejs/plugin-react";
import tw from "@tailwindcss/vite";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const logo =
  "data:image/jpeg;base64," +
  readFileSync("public/logo-michoacana.jpeg").toString("base64");
const output = process.argv[2] || "muestra-local";
const bundle = await build({
  configFile: false,
  publicDir: false,
  envFile: false,
  mode: "muestra",
  define: {
    "import.meta.env.VITE_SUPABASE_URL": "undefined",
    "import.meta.env.VITE_SUPABASE_ANON_KEY": "undefined",
  },
  plugins: [
    {
      name: "muestra-local",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/src/mode.js"))
          return (
            "export const demo=true;" +
            code
              .slice(code.indexOf("export const prefs"))
              .replaceAll("demo:", "presentacion-prime:")
          );
        if (id.endsWith("/src/db/index.js"))
          return code.replace("prime-sandbox-v1", "presentacion-prime-v1");
        if (id.endsWith("/src/main.jsx"))
          return code.split(
            "if (import.meta.env.PROD && navigator.serviceWorker)",
          )[0];
        if (id.endsWith("/src/App.jsx"))
          return code
            .replaceAll("/logo-michoacana.jpeg", logo)
            .replace(
              '<img className="logo"',
              '<button type="button" className="tourLogo" aria-label="Abrir guía de la demo" onClick={()=>document.querySelector("#tour").showModal()}><img className="logo"',
            )
            .replace(
              'className="logo" src="' + logo + '" />',
              'className="logo" src="' + logo + '" /></button>',
            );
        if (id.endsWith("/src/views/Tickets.jsx"))
          return code.replaceAll("/logo-michoacana.jpeg", logo);
      },
    },
    react(),
    tw(),
  ],
  build: {
    write: false,
    rollupOptions: {
      input: "src/main.jsx",
      output: { inlineDynamicImports: true },
    },
  },
});
const js = bundle.output.find((x) => x.type === "chunk").code;
const css = bundle.output
  .filter((x) => x.fileName.endsWith(".css"))
  .map((x) => x.source)
  .join("\n");
if (!js.includes("presentacion-prime-v1") || js.includes(".supabase.co"))
  throw Error("Revisar aislamiento");
const html = readFileSync("muestra/guia.html", "utf8")
  .replace("LOGO", logo)
  .replace("/*CSS*/", () => css)
  .replace("/*APP*/", () => js.replaceAll("</script", "<\\/script"));
mkdirSync(output, { recursive: true });
writeFileSync(output + "/La-Michoacana-Demo.html", html);

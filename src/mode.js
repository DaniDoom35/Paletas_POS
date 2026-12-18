export const demo = new URLSearchParams(globalThis.location?.search).has(
  "demo",
);
export const prefs = demo
  ? new Proxy(
      {},
      {
        get(_, k) {
          if (k === "getItem")
            return (key) => localStorage.getItem("demo:" + key);
          if (k === "setItem")
            return (key, v) => localStorage.setItem("demo:" + key, v);
          if (k === "removeItem")
            return (key) => localStorage.removeItem("demo:" + key);
          return localStorage.getItem("demo:" + k);
        },
        set(_, k, v) {
          localStorage.setItem("demo:" + k, v);
          return true;
        },
      },
    )
  : globalThis.localStorage;

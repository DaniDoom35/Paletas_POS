# Paletas POS

POS offline-first construido con React, Vite, Tailwind CSS v4, Dexie e IndexedDB. La caja sigue operando sin red; cada venta se guarda localmente con UUID y el descuento de inventario ocurre en una transacción Dexie. La sincronización usa `upsert` con `id` como clave idempotente.

## Inicio

1. Instala Node.js 20+.
2. Copia `.env.example` a `.env` y agrega credenciales Supabase si las tienes (opcional).
3. Ejecuta `npm install` y `npm run dev`.
4. En DevTools > Network activa Offline; agrega productos y cobra. Recarga: el catálogo, existencias y ventas siguen en IndexedDB.
5. Al volver online, o pulsar Sincronizar, la cola se sube a Supabase.

Para instalar PWA y validar el service worker, ejecuta `npm run build` y `npm run preview` (los service workers requieren localhost o HTTPS).

## Supabase

Crea una tabla `sales` con `id uuid primary key`, `date timestamptz`, `total numeric`, `paymentMethod text`, `syncStatus text`, `itemsCount integer`, `syncedAt timestamptz`, y `items jsonb`. Habilita RLS y configura políticas adecuadas antes de conectar clientes. Mantén la llave anon en el cliente y nunca expongas la service role. El Manager puede consultar la tabla `sales`; para inventario remoto multi-dispositivo, añade tabla/proceso de sincronización de productos separado.

Sin variables de entorno, Supabase no se inicializa y la app permanece totalmente local. Los datos de ejemplo se insertan solo al inicializar una base vacía.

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

## Operación por sucursal

- En Usuarios, el dueño elige sucursal y perfil. El gerente registra cajeros de su sucursal. Usa PIN distintos.
- En Inventario, la primera entrada activa el control de unidades para ese producto en esa sucursal. Bitácora reúne operaciones, cambios, movimientos y cierres de este dispositivo.
- En Caja, agrega el producto y elige el sabor en la línea del ticket. Usa líneas distintas para sabores diferentes.
- En Corte de caja, registra el fondo antes de vender. La primera venta sin apertura inicia el turno con fondo cero. Registra entradas o retiros con motivo. Al cerrar, cuenta el efectivo y confirma. Los cortes cerrados son fotografías del turno. Las correcciones posteriores quedan en la bitácora.
- Preparar correo abre un borrador en el cliente de correo del equipo. El dueño puede guardar el destinatario en este navegador. El sistema no confirma la entrega.
- Para Supabase aplica supabase/tickets.sql después del esquema base. Usuarios, movimientos de inventario, perfiles y cierres requieren almacenamiento local. La sincronización de ventas no consolida el inventario entre dispositivos. Restringe las políticas de acceso y sustituye las cuentas de prueba antes de producción.

## Verificación

Ejecuta npm ci, npm run build y node --test audit.test.js. Con npm run preview en el puerto 4173 y Edge instalado, ejecuta node check.mjs para probar la interfaz en una sesión aislada.

## Demostración aislada

En desarrollo, abre `/?demo=1` para cargar datos ficticios en una base aparte. Para ejecutar las pruebas sobre `npm run preview`, compila con `VITE_ENABLE_TEST_DEMO=1`. En PowerShell usa `$env:VITE_ENABLE_TEST_DEMO="1"` en la terminal de pruebas antes de compilar. La compilación normal desactiva este modo.

El dueño puede registrar productos desde Inventario. Las salidas requieren causa y explicación. Los pedidos pausados pertenecen al empleado y la sucursal en el dispositivo. Al retomarlos se aplican los precios y promociones vigentes.

Con la vista previa activa, node demo-check.mjs prueba la demo en Edge y captura las vistas de usuarios, inventario e historial.

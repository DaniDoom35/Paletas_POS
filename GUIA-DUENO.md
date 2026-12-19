# Guía para dueño y gerencia

## Preparar una caja en cada sucursal

### Ensayo con datos ficticios

1. En la computadora de prueba, abre `muestra-local/La-Michoacana-Demo.html` en Edge o Chrome. El archivo también se puede copiar a otra computadora. Si tienes el código fuente y necesitas regenerarlo, ejecuta `npm ci` y `node muestra/build.mjs` desde la raíz del proyecto.
2. En el perfil de dueño de la muestra, abre **Usuarios → Acceso de esta caja → Sucursal autorizada**. Selecciona Centro o Norte y confirma con `9999`. Haz la asignación antes de abrir el primer turno.
3. Cierra sesión. En Centro puedes entrar como Ana con `1234`. En Norte puedes entrar como Mario con `4101`. Registra una venta de prueba y revisa el ticket.
4. Entra como dueño y abre **Tienda** para revisar la venta. Cada copia conserva sus propios datos en el navegador donde se probó.

### Instalación para el negocio

**Una sola vez.** Publica la app con HTTPS y conecta una base central de Supabase para el negocio. Registra las sucursales con nombre, dirección y código postal, y asigna los empleados a su tienda. Habilita el acceso del dueño a todas las sucursales y aplica los permisos por sucursal en el servidor. El alta central de dispositivos, la autenticación remota y la sincronización completa siguen pendientes en la versión actual.

**En cada caja.**

1. Prepara una computadora con Edge o Chrome y un perfil de navegador dedicado a la caja. Instala la impresora y haz una impresión de prueba desde el sistema operativo.
2. Abre la dirección HTTPS de Paletas POS. Usa el icono **Instalar** de Edge o **Enviar, guardar y compartir → Instalar página como aplicación** en Chrome. El almacenamiento local lo crea la app al abrirla. No hace falta instalar Node.js ni PostgreSQL en las sucursales.
3. Autoriza el dispositivo para su sucursal. Usa un nombre que identifique la caja, por ejemplo **Norte · Caja 01**. El flujo previsto para producción vincula esa caja desde la cuenta del dueño. Mientras tanto, **Usuarios → Acceso de esta caja** solo guarda la sucursal en el navegador actual.
4. Entra con un empleado de esa tienda. Configura el ancho de papel y verifica que el ticket muestre la sucursal, dirección, cajero y total correctos.
5. Antes de abrir al público, haz una venta de prueba sin internet, reconecta y busca su folio desde otro equipo con acceso de dueño. Debe aparecer una sola vez y en la sucursal correcta. Comprueba también que un empleado de la otra tienda no pueda entrar ni ver datos ajenos. En el celular del dueño, abre la misma dirección y entra con su cuenta personal.

[Instalación en Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/ux) · [Instalación en Chrome](https://support.google.com/chrome/answer/9658361?hl=es).

## Cancelaciones

1. En **Caja → Mis tickets**, el vendedor abre una venta propia y pulsa **Solicitar cancelación**. Escribe el motivo y envía la solicitud. La venta sigue vigente.
2. En el dispositivo que registró la venta, el gerente de esa sucursal o el dueño entra en **Reportes → Ventas → Tickets**. En el filtro de estado elige **Solicitudes de cancelación**. Puede buscar por folio y revisar los productos, el cajero y el importe.
3. Selecciona **Autorizar cancelación** o **Rechazar solicitud**, explica la decisión y confirma. También puede iniciar una cancelación directa con motivo en un ticket local vigente.
4. Verifica el resultado en el ticket y en **Bitácora → Ventas**. Una cancelación descuenta la venta completa de los totales y repone las unidades que se habían descontado. Si el producto ya no se puede vender, registra una salida por merma con el folio como referencia.

La cancelación en el POS no mueve dinero en el banco ni en la terminal. Documenta el reembolso real y concilia el efectivo. Un corte cerrado conserva los valores del cierre. Revisa por separado las cancelaciones posteriores para evitar registrar la misma devolución dos veces.

## Sucursales y existencias

- En **Inventario**, las tarjetas filtran las presentaciones activas que están bajas, agotadas o sin conteo. El círculo muestra el porcentaje de presentaciones con conteo que superan el mínimo de su sucursal.
- Para contar paletas, abre **Inventario → Registrar movimiento**, elige la presentación y selecciona **Mostrador** o **Reserva (refri)**. Usa **Añadir otro sabor** para registrar el lote de una sola vez. Al surtir, selecciona **Traslado entre ubicaciones → Reserva → Mostrador**. El traslado conserva la existencia total. Las ventas descuentan del mostrador.
- Al abrir una tarjeta de producto verás los sabores configurados, sus cantidades y los movimientos. **Capturar conteo por sabor** registra la cantidad física final de los sabores que llenes. Escribe cero si verificaste que se agotó y deja vacío cualquier sabor que no hayas contado. Si ya registraste unidades sin identificar, asígnales sabor antes de hacer el conteo.
- Usa **Inventario → Insumos → Nuevo insumo** para dar de alta vasos, cucharas y materiales. Define cómo los cuentas y a partir de cuántas unidades quieres ver el aviso de reposición. Registra las salidas al consumirlos. Los insumos se gestionan por sucursal y quedan fuera de Caja.
- En **Bitácora**, filtra por tipo, responsable o fechas. Abre una operación para consultar su información completa o exporta la selección a CSV.

- Elige una sucursal en **Tienda**. En **Datos del ticket** guarda el domicilio y el código postal para las nuevas ventas de esa caja. Se conserva el texto de la venta al reimprimir.
- **Todas las sucursales** permite consultar información agregada. Caja y Corte operan sobre una sola sucursal. Verifica el selector antes de registrar operaciones.
- En **Catálogo → Productos**, toca la tarjeta o la fila. Desmarca **Todas las sucursales** para elegir las tiendas donde se vende. El precio es común a las sucursales seleccionadas.
- En **Inventario**, las tarjetas indican unidades vendidas locales acumuladas. En **Ver gráficas** puedes elegir el periodo y filtrar por categoría. Cada helado cuenta una vez por presentación y combinación de sabores. Tres bolas en un vaso son una venta de una unidad, sin inferir litros consumidos.
- Para helado servido a mano conviene usar **Solo ventas**. Para paletas individuales registra una entrada por sabor para activar existencias físicas. **Asignar sabor** clasifica unidades existentes.
- En **Usuarios → Eliminados → Historial** se conservan tickets, cortes, movimientos y actividad. El dueño debe cerrar o pedir que se cierre el turno antes de la baja.

## Acceso a distancia

La demo usa datos aislados. Los reportes pueden combinar ventas de Dexie y Supabase cuando existe una conexión autorizada. Verifica la fuente de datos y la última sincronización de las cajas. Las ventas pendientes sin conexión pueden faltar en otra computadora.

| Prioridad | Función propuesta para acceso remoto | Condición |
|---|---|---|
| 1 | Consultar ventas netas, tickets, sabores y formas de pago por tienda | Sincronización validada y acceso de lectura por rol |
| 2 | Ver alertas de diferencias, solicitudes de cancelación y cajas sin sincronizar | Replicar cortes y bitácoras con responsable y fecha |
| 3 | Revisar mínimos de paletas y preparar reposiciones | Movimientos sincronizados por sucursal y sabor |
| 4 | Autorizar cancelaciones o publicar cambios de precios | Validar permisos en servidor y prevenir autorizaciones duplicadas |

Las revisiones de cortes, bajas de personal, asignaciones, conteos físicos y autorizaciones de cancelación operan localmente. Antes de habilitar el acceso remoto, vincula los usuarios a Supabase Auth, sustituye la política amplia authenticated_all del esquema de ejemplo por permisos por rol y sucursal, y prueba que un gerente no pueda leer ni modificar otra tienda. El PIN local por sí solo no autentica al usuario ante Supabase.

Referencias de diseño y permisos en [informes de Square](https://squareup.com/help/us/es/article/5381-in-app-summaries-and-reports) y [seguridad por fila de Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).

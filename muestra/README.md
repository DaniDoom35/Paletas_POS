# Presentación local de La Michoacana

La [demo en línea](https://danidoom35.github.io/Paletas_POS/) se publica en GitHub Pages desde la rama `codex/demo-web`. La raíz de esa rama contiene el HTML compilado como `index.html` y el archivo `.nojekyll`. Cada navegador genera sus propios datos ficticios.

Desde la raíz del proyecto, ejecuta `node muestra/build.mjs` y después `node muestra/test.mjs`. Abre **muestra-local/La-Michoacana-Demo.html** con Edge o Chrome. Puedes compartir solo el HTML. No requiere servidor. Para empezar de cero, usa una ventana privada nueva tras cerrar las ventanas privadas anteriores.

La muestra compila la aplicación con datos ficticios y guarda sus cambios en una base local separada. El logo superior abre el recorrido y el presupuesto. El archivo incluye PIN de ejemplo. No sirve como caja de producción ni comparte operaciones entre equipos.

Para regenerar el video en Windows con Edge y FFmpeg con libass, instala el componente de grabación con `node_modules/.bin/playwright-core.cmd install ffmpeg` y ejecuta `./muestra/grabar.ps1` desde PowerShell. El resultado es **muestra-local/Recorrido.mp4**.

Antes del piloto real verifica que dos terminales autorizadas para tiendas distintas no puedan leer ni modificar ventas ajenas, que una venta offline se sincronice una sola vez, que el dueño la vea en otro dispositivo y que un respaldo pueda restaurarse en una caja limpia.

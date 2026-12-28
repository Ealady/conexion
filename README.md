# Conexión — juego de cartas para parejas

PWA estática, sin dependencias ni compilación.

## Estructura
| Archivo | Contenido |
|---|---|
| `js/config.js` | Precios, enlaces de compra, códigos, límites, correo |
| `js/data.js` | Cartas (`free` / `plus` / `total`), textos ES/EN, ideas para citas |
| `js/storage.js` | Guardado local y reglas de los planes |
| `js/ui.js` | Pintado de pantallas, modales, imagen para compartir |
| `js/app.js` | Eventos y lógica de juego |
| `js/firebase-config.js` | Credenciales de Firebase (Modo en Vivo) |
| `js/live.js` | Salas y sincronización en tiempo real |
| `database.rules.json` | Reglas de seguridad de Realtime Database |
| `css/theme.css`, `css/layout.css` | Apariencia y disposición |

## Activar el Modo en Vivo (gratis, plan Spark)
1. En [console.firebase.google.com](https://console.firebase.google.com) crea un proyecto y añade una app **Web** (icono `</>`).
2. **Authentication → Método de acceso → Anónimo → Habilitar**.
3. **Realtime Database → Crear base de datos** (modo bloqueado) y, en la pestaña **Reglas**, pega el contenido de `database.rules.json` y pulsa **Publicar**.
4. Copia la configuración de la app Web (incluida `databaseURL`) en `js/firebase-config.js` y vuelve a publicar el sitio.

### Qué protegen las reglas
- Nadie puede listar salas: hay que conocer el código.
- Solo dos identidades anónimas por sala; con la sala llena, un tercero no puede leer ni escribir.
- Las respuestas del modo Adivinar no se pueden leer hasta que ambos enviaron, ni cambiar después.
- Solo quien creó la sala puede borrarla.

Límites: una sala que nadie cierra queda guardada (se borra al crear la siguiente desde el mismo celular, o a mano en la consola). Alguien que adivine el código antes de que entre tu pareja podría ocupar su lugar: compartan el código solo entre ustedes. El plan Spark admite 100 conexiones simultáneas (unas 50 parejas jugando a la vez).

## Antes de vender
1. En `js/config.js`: tu `contactEmail` y el `buyUrl` de `plus` y `total`.
2. Pon `allowTestCodes: false`. Si no, cualquiera activa los planes con `PLUS-PRUEBA` o `TOTAL-PRUEBA`.
3. Crea códigos reales largos y aleatorios. Este comando genera uno y su huella:

       node -e "const c=require('crypto'),k='CNX-'+c.randomBytes(8).toString('hex').toUpperCase();console.log('Código:',k);console.log('Huella:',c.createHash('sha256').update(k.replace(/[^A-Z0-9]/g,'')).digest('hex'))"

   La **huella** va en `codeHashes` del plan; el **código** lo entrega Gumroad / Ko-fi al comprador. No guardes el código en el proyecto.

Límites sin servidor: las cartas de pago van dentro de `data.js` y alguien con conocimientos técnicos puede leerlas o activar el plan desde el navegador. Un código se puede compartir y no se puede revocar.

## Probar
    npx serve .

## Publicar
- **GitHub Pages:** sube todo el contenido de la carpeta (con `css/` y `js/`) a un repositorio público; Settings → Pages → rama `main`, carpeta `/ (root)`.
- **Vercel:** `npx vercel` y luego `npx vercel --prod`. Netlify: arrastra la carpeta a app.netlify.com/drop.

El plan gratuito (Hobby) de Vercel no permite uso comercial: vender códigos, afiliados o anuncios requiere el plan de pago u otro alojamiento. Revisa las condiciones vigentes del que elijas.

Si añades archivos, inclúyelos en `sw.js`.

## Publicidad (más adelante)
AdSense normalmente exige dominio propio y restringe el contenido sexual. Actualiza la privacidad, añade aviso de consentimiento y `ads.txt`, y luego quita `hidden` de `#ad-slot`.

## Editar cartas
En `js/data.js`, añade filas al final de cada grupo con un `id` nuevo. No cambies los `id` existentes: favoritas y notas dependen de ellos.

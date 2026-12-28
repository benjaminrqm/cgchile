# cgchile.com

Sitio y portal de Creator Growth. HTML, CSS y JavaScript sin dependencias, publicado con GitHub Pages desde `docs/`.

## Páginas

| Ruta | Qué es |
|---|---|
| `/` y `/que-hacemos.html` | Sitio público |
| `/acceso/` | Entrada: Founder o Cliente, y después Marketing o Comercial |
| `/cliente/` | Portal de cada marca: resultados, calendario, contenido, plan e ideas, y pipeline comercial |
| `/founder/` | Panel de todas las marcas, datos del mes, conexión con Meta y claves |
| `/organizador/` | Gantt, flujo y calendario para armar el contenido |

## Dónde viven los datos

- **`benjaminrqm/organizador-data`** (privado): fuente de verdad. Se edita desde el organizador y el panel founder.
- **`docs/c/<marca>.json`**: lo que ve cada marca, cifrado con la clave de su portal (AES-256-GCM, PBKDF2 con 600.000 vueltas).
- **Planilla del pipeline**: la sección Comercial lee y escribe ahí mediante `apps-script/pipeline-comercial.gs`.
- **Planilla del EERR** (privada): el estado de resultados de Comercial, mediante el mismo script. Se activa con la propiedad `EERR_ID`.
- **Planilla del plan de desarrollo** (privada): la página Plan de desarrollo de Comercial, solo con clave de administrador. Se activa con la propiedad `PLAN_ID`.
- **Planilla «Marketing Meta»**: Instagram, Facebook y anuncios, mediante `docs/assets/meta-apps-script.js`. Se conecta desde Founder, Conexiones.

## Seguridad

- Este repositorio es público: nunca subas claves, tokens ni datos sin cifrar.
- Quien descargue un archivo de `docs/c/` puede probar claves sin límite. Usa siempre «Generar clave fuerte».
- El token de GitHub del founder queda cifrado con su contraseña en cada equipo y la sesión se cierra tras 30 minutos sin uso.
- El token de Meta vive solo en las propiedades de Apps Script.
- Cada página declara una política de contenido: solo corre el código de `docs/`. No agregues `<script>` ni `onclick` dentro del HTML.

## Piezas compartidas (`docs/assets/`)

`secure.js` sesiones y cifrado local · `cal.js` calendario y cifrado del portal · `metrics.js` cálculos · `dash.js` dashboard · `content.js` calendario, biblioteca y ficha · `pipeline.js` comercial · `eerr.js` estado de resultados · `plan.js` plan de desarrollo · `store.js` guardar y publicar · `icons.js` iconos propios · `ui.css` base visual

Para probar en tu equipo: `python3 -m http.server -d docs 8000` y abre `http://localhost:8000`. Con `?mock=1` el pipeline usa datos de prueba (clave `demo`).

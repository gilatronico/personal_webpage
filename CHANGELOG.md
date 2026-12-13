# Changelog de alexgilabert.xyz

Registro de todos los cambios de la web, del más reciente al más antiguo.
Antes de tocar nada, lee el **Último punto** y los **Pendientes abiertos**.
Al terminar cualquier cambio, añade una entrada arriba y actualiza esas dos secciones.
Las reglas completas están en `CLAUDE.md`.

---

## Último punto

- **Fecha:** 2026-12-13
- **Estado:** en producción hasta `0f98215` (más el commit del changelog `4a7815d`); las entradas #4 (menú), #5 (cuestionario y PDF de custodia) y #6 (home) están **en local, sin commit**.
- **Producción (alexgilabert.xyz):** commit `4a7815d`. Vercel despliega solo; no se ha comprobado el despliegue.
- **Siguiente paso:** revisar el copy de la entrada #6 y los textos de la #5, y decidir si se suben #4, #5 y #6. Después, comprobar en alexgilabert.xyz la home y `/web3` a 375 y 1440 px.

## Pendientes abiertos

- [x] ~~**KPI "Activos reales tokenizados" del Web3 Lab engañoso.**~~ Cerrado 2026-11-09: se quita (entrada #3). La API de RWA.xyz exige clave y DefiLlama no cubre los grandes emisores (BlackRock BUIDL, Ondo, Circle USYC, Spiko, WisdomTree…). Si se quiere volver a mostrar, hace falta una fuente con clave (RWA.xyz daba ~39 mil millones $ de valor distribuido a 1-nov-2026, sin stablecoins).
- [x] ~~**Versionar `CHANGELOG.md`, `CLAUDE.md` y `AGENTS.md`**~~ Cerrado 2026-11-09 en `0f98215`.
- [ ] Limpieza de archivos muertos: `index_professional.html`, `static/css/main.css`, `styles_2026*.css`, `static/js/main.js`, `main_2026.js`, `views_*_alternative.py`, `refactor_html.py`, carpeta `staticfiles/`.
- [ ] Mensajes del formulario de contacto: en Vercel se guardan en SQLite dentro de `/tmp` y se pierden; solo queda el email.
- [x] ~~Commits con mensajes descriptivos~~ Cerrado 2026-11-09: los últimos commits ya los llevan (el historial antiguo tipo "kkk", "mm" no se reescribe).

---

## Historial

### 2026-12-13 #6 · Home: copy con más gancho, hero móvil sin foto grande, alineación del career.ledger y enlaces de Onyze
- **Estado:** en local, sin commit.
- **Qué:**
  - **Copy (ES y EN):** titular (texto de Alex) "Convierto la complejidad de los activos digitales en productos institucionales." / "Turning digital asset complexity into live institutional products." y entradilla más corta; docencia "Menos teoría de manual, más casos reales."; la sección de cómo trabajo pasa de Regulación / Tecnología / Negocio a **Compliance / Producto / Negocio** (centro del diagrama: "Roadmap"). Cifra de proyectos de 15+ a 10+.
  - **Móvil y tableta (≤1060 px):** desaparece la foto grande que ocupaba la primera pantalla; queda un avatar redondo de 64 px junto al nombre. En ≤520 px las tres cifras van en una fila, los logos en 2×2 y se ocultan los hashes del registro (salían cortados).
  - **Alineación:** todos los logos de empresa van en una caja igual (título, empresa y descripción caen en el mismo punto en los 6 bloques); la evolución "Product Owner → Head of Product" baja bajo la descripción; los 6 bloques del registro miden lo mismo y la línea de la cadena llega de nodo a nodo. Se quita la píldora "génesis" repetida en la cabecera del panel.
  - **Enlaces:** vuelven los de Onyze (Crypto-as-a-service y Creand) en una viñeta nueva, en el nombre de la empresa y en el hito de Creand. El antiguo `onyze.com/es/#custody` ya no existe; ahora apunta a `onyze.com/es/oy-custodial-connect`.
  - **Hitos:** Bitpanda, "Deutsche Bank elige Bitpanda Enterprise para su custodia" con enlace al artículo de LinkedIn (sustituye a "non-custodial", término que el artículo no usa). Block Invest, "Ponencias de activos digitales · Universidad de Alcalá de Henares", sin fecha porque no se ha indicado.
  - Corregida la errata "Autoridad Financera".
  - Verificado a 320, 375, 768, 1024, 1100, 1236 y 1440 px, sin desbordes.
- **Archivos:** `landing/content.py`, `landing/views.py`, `landing/i18n.py`, `landing/templates/landing/home.html`, `static/css/home.css` (v35), `web3.html` y `article.html` (solo versión del CSS).
- **Pendiente de esta entrada:** revisar el copy nuevo, confirmar el año de las ponencias de Alcalá, comprobar a mano el enlace de Creand (la web bloquea las comprobaciones automáticas); commit y deploy.

### 2026-11-09 #5 · Cuestionario de custodia: 10 preguntas, resultado mucho más completo y PDF rediseñado
- **Estado:** en local, sin commit.
- **Qué:**
  - Dos preguntas nuevas: **dónde corre la infraestructura de claves** (on-premise, nube con HSM dedicados o enclaves, SaaS del proveedor, o "aún no lo sé") y **capacidad interna para operar la seguridad** (equipo 24/7, parcial, ninguna). Ambas puntúan y el despliegue suma plazo.
  - El resultado en la web añade: por qué este modelo (barras de puntuación y las respuestas que más pesan), despliegue recomendado con ventajas, riesgos y avisos (p. ej. banco con volumen alto, delegada con on-premise, custodia propia sin equipo), arquitectura de wallets en frío, templado y caliente según los usos, tabla de quién hace qué, implicaciones regulatorias con nota por tipo de entidad, hoja de ruta en 5 fases por modelo, preguntas para proveedores y normativa de referencia (MiCA arts. 60, 70 y 75, DORA, TFR y, si hay security tokens, régimen piloto DLT).
  - PDF rehecho desde cero: portada con recomendación, tres cifras clave, por qué y perfil; después 9 secciones numeradas con tablas, columnas, hoja de ruta y casillas; llamada a la acción con enlace a contacto y pie con paginación. Se corrige el título que se solapaba con su etiqueta.
  - Probado con 3 perfiles (banco con custodia propia, gestora delegada en EN, EMI híbrida): sin errores de consola, PDF de 5 páginas sin desbordes.
- **Archivos:** `data/custody-quiz.json` (preguntas `deployment` y `ops`; bloques nuevos `deployments`, `deploymentDefaults`, `deploymentNotes`, `wallets`, `raci`, `roadmap`, `checklist`, `entityNotes`, `refs` y textos de `ui`), `static/js/web3-lab.js` (v8: `compute`, `viewResult`, `makePdf`, icono `cloud`), `static/css/web3.css` (v20), `landing/templates/landing/web3.html` (versiones).
- **Pendiente de esta entrada:** revisar los textos regulatorios (notas por entidad, art. 60 MiCA para bancos y EMI) y el reparto de "quién hace qué"; commit y deploy.

### 2026-11-09 #4 · El menú del header solo enlaza al Web3 Lab, con una píldora animada
- **Estado:** en local, sin commit.
- **Qué:**
  - El header deja de listar Trayectoria, Cómo trabajo, Docencia y Artículos: solo queda "Web3 Lab" (en escritorio, tableta y móvil), más ES/EN, tema y "Hablemos" en escritorio. Se elimina el menú hamburguesa, que con un solo enlace ya no tenía sentido.
  - El enlace pasa a ser una píldora animada: borde de color que gira, punto verde que late, destello que la cruza cada ~5 s y flecha que se desliza (y avanza al pasar el ratón). Con `prefers-reduced-motion` queda estática. En `/web3` se marca como página actual.
  - En móvil la píldora va visible en la barra (verificado a 320, 375 y 768 px, claro y oscuro, sin desbordes).
- **Consecuencia a vigilar:** en móvil (≤1060 px) ya no hay botón "Hablemos" en el header; el contacto sigue en el CTA del hero, en el de Docencia y en la sección `#contacto`. El resto de secciones de la home solo se alcanzan haciendo scroll. La cabecera de los artículos (`article.html`) tiene su propio header y no cambia.
- **Archivos:** `landing/templates/landing/partials/nav.html`, `static/css/home.css` (v34; fuera `.burger` y `.mobile-menu`), `home.html`, `web3.html` y `article.html` (solo versión del CSS).
- **Pendiente de esta entrada:** commit y deploy.

### 2026-11-09 #3 · Web3 Lab: se quita el KPI "Activos reales tokenizados"
- **Estado:** commit `0f98215`, subido a `main`.
- **Qué:**
  - La cabecera del Web3 Lab pasa de 4 a 3 cifras: stablecoins en circulación, bancos con depósitos tokenizados y cuota del euro. El KPI retirado mostraba ~3,6 mil millones $ (TVL de la categoría RWA de DefiLlama), muy por debajo de lo real (~39 mil millones $ según RWA.xyz a 1-nov-2026).
  - Se comprobó si se podía cambiar de fuente: la API de RWA.xyz devuelve 401 sin clave y rascar su web (6 MB) sería frágil, así que se retira en vez de sustituir.
  - Rejilla de la cabecera: 3 columnas en escritorio y tableta (verificado a 1440 y 768 px), 1 columna por debajo de 760 px (verificado a 375 px). Sin desbordes ni errores de consola, en ES y EN.
  - Se elimina el endpoint `/api/lab/rwa/` (ahora devuelve 404).
- **Archivos:** `landing/views.py` (fuera `_build_lab_rwa` y `lab_rwa`), `landing_project/urls.py`, `landing/templates/landing/web3.html` (`web3.css` v19, `web3-lab.js` v7), `static/js/web3-lab.js` (fuera `initRwa`), `static/css/web3.css`, `data/lab-curated.json` (fuera `hk.rwa` y `hk.rwaSub`).
- **Pendiente de esta entrada:** comprobar en producción que el KPI ya no aparece.

### 2026-11-09 #2 · Web3 Lab: el menú lleva a la página y la home enseña una portada con datos en vivo
- **Estado:** commit `0f98215`, subido a `main`.
- **Qué:**
  - El enlace "Web3 Lab" del header lleva siempre a `/web3` (o `/en/web3`), también desde la home. Antes, en la home, bajaba al bloque `#lab`. Lleva un punto verde animado.
  - El bloque `#lab` de la home pasa de solo texto a portada del lab: tarjeta "Ahora mismo" con stablecoins en circulación (cifra animada, variación a 30 días, minigráfica de 12 meses), cuota del euro y bancos con depósitos tokenizados; y cuatro accesos a los módulos (Stablecoins, Comparador, Cronología, Custodia) con enlace a su sección en `/web3`.
  - El botón "Abrir el Web3 Lab" respeta el idioma (antes iba siempre a `/web3`).
  - Nuevo endpoint `/api/lab/snapshot/`: resume `stablecoins.llama.fi/stablecoincharts/all` en el servidor (caché 10 min). Cifras verificadas contra el lab: 294,8 mil millones $, −4,2 % a 30 días, euro 0,29 %.
- **Archivos:** `landing/views.py` (`_nav_ctx`, `_build_lab_snapshot`, `lab_snapshot`, `LAB_TEASER_UI`, `_lab_teaser`), `landing_project/urls.py`, `landing/i18n.py`, `landing/templates/landing/home.html`, `landing/templates/landing/partials/nav.html`, `static/css/home.css` (v32), `static/js/home.js` (v14), `static/js/lab-teaser.js` (nuevo), `web3.html` y `article.html` (solo versión del CSS).
- **Pendiente de esta entrada:** comprobar la portada en producción. Probada en local (backend, plantillas y navegador: cifras en vivo, 4 accesos con enlaces correctos, sin errores de consola).

### 2026-11-09 #1 · `1ce9ba4`
- **Estado:** desplegado (commit `1ce9ba4`).
- **Qué:**
  - **Home, career.ledger:** el registro (izquierda) y el panel de detalle (derecha) miden siempre lo mismo y esa altura no cambia al pasar de un bloque a otro (688 px en escritorio). El panel tiene cabecera fija ("Bloque #000X" y flechas) y el contenido se desplaza dentro, con barra fina y un degradado inferior de 32 px que desaparece al llegar al final. Al cambiar de bloque el scroll vuelve arriba; los tags quedan anclados abajo. Espaciados más compactos: solo "Head of Product" necesita scroll interno apreciable (~120-130 px).
  - **Home, fila de empresa del panel:** logo y nombre en una sola fila con separador fino. Bitpanda usa su logo (`bitpanda.png`) y dice "Bitpanda Enterprise". Si el panel es estrecho (container query), los logos anchos (Sopra Steria, Onyze) van encima del nombre; por debajo de ~360 px útiles desaparece el separador.
  - **Home, responsive:** las dos columnas pasan a apilarse por debajo de 1100 px (antes 900) para que el panel no quede estrecho; el ledger baja de 540 a 480 px de ancho máximo. Apilado, el panel crece con transición suave de altura.
  - **Web3 Lab:** cabecera con 4 cifras (stablecoins, activos reales, bancos con depósitos tokenizados, cuota del euro), crédito de precios (CoinGecko), barra fina con accesos y "Modelo de custodia →", comparador de stablecoin / fondo tokenizado / depósito tokenizado rehecho, cuestionario de custodia rehecho; fuera las secciones de fondos y tesorería. Imágenes OG regeneradas ("58 hitos…", "3 bancos…"). Nuevo bloque de la home con retícula de puntos animada (`lab-canvas.js`).
  - **Limpieza:** eliminados `partials/chains_sprite.html` y los PNG `static/images/lab/{blackrock,fidelity,spiko,wisdomtree}.png`.
  - **Bug de caché corregido:** `home.css` no subía de versión en `home.html` (la etiqueta lleva `{% static %}`); ahora va con `?v=` actualizado.
- **Archivos:** `landing/templates/landing/home.html` (`home.css` v31, `home.js` v13), `landing/templates/landing/web3.html`, `landing/views.py`, `landing/content.py`, `landing/i18n.py`, `static/css/home.css`, `static/css/web3.css`, `static/js/home.js`, `static/js/web3-lab.js` (v6), `static/js/lab-canvas.js` (nuevo), `data/custody-quiz.json`, `data/lab-curated.json`, `landing_project/urls.py`, `static/images/og-web3-{es,en}.png`.
- **Pendiente de esta entrada:** el KPI "Activos reales tokenizados" que se incluyó aquí es engañoso (se retira en la entrada #3). No se revisaron a fondo el tema claro ni EN en la última pasada del panel.

### 2026-10-31 · `9e9e4ba`
- Web3 Lab: dinero institucional onchain, cronología de la tokenización, cuestionario de custodia y Bitpanda Enterprise.

### 2026-10-31 · `9ab7bb1`
- Nueva home (rediseño completo): hero con foto, career.ledger con eventos, cómo trabajo, docencia con enlaces, Web3 Lab (DeFi y staking), modo oscuro, versión EN en `/en/`, logos Aticco, Block Invest, USDT, USDC y LINK.

### 2026-10-13 · Revisión y diseño (sin código)
- Auditoría de la web (nota 58/100) y diseño de la nueva home en un lienzo de Claude: tipografía, career.ledger, diagrama de negocio, tecnología y regulación, docencia, contacto, claro y oscuro, móvil.

### 2026-08-18 · `917d317`
- Precios reales de acciones cripto vía Yahoo Finance (proxy Django).

### 2026-08-15 y 2026-08-16 · `5108880`, `fc3c29b`, `490b645`
- Web3: Acciones Cripto y Strategy Instrument Explorer; simulador v2 (i18n EN, gauge de mNAV, categorías, contexto Strategy).
- Ticker: Hyperliquid, logo real de Avalanche, arreglo del bucle e id de CoinGecko; errores del formulario en el idioma correcto.

### 2026-08-02 · `ae0a8fe`, `7136988`
- Mejoras de formato y textos; deuda técnica.

### 2025-12-20 a 2026-06-18
- Primera versión en Django desplegada en Vercel (`api/index.py` como entrada WSGI), favicon, cambios estructurales y actualización a Bitpanda.

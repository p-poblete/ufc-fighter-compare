# Contexto de sesión — ufc-fighter-compare

Actualizado: 2026-12-18

## Estado
- Repo público https://github.com/p-poblete/ufc-fighter-compare. Spec v0.2 aprobada en `docs/spec.md`.
- **Corte 1 (datos) terminado (2026-11-23).** `python -m pipeline.build` genera `data/processed/{fights,fighters}.parquet`, `slugs.csv`, `unmatched.csv` y `web/public/data/{index,meta}.json` + `fighters/<slug>.json`. Datos a 2026-11-21: 7.750 peleas, 2.304 peleadores; `index.json` 65 KB comprimido; ficha máx. 17 KB. Build determinista (mismos hashes en dos ejecuciones). `LICENSE` MIT añadida.
- Módulos: `pipeline/{sources,data,metrics,export,validate,build,refresh_enrichment,paths}.py`; tests en `pipeline/tests/` (87); `pyproject.toml` configura pytest y ruff (B905 ignorado).
- Separado de `~/Proyectos/Personales/ufc-fight-analytics` (consumirá `data/processed/*.parquet`).

## Decisiones (2026-11-23)
- **Regla de trabajo (Piero):** toda decisión de diseño (formas, colores, iconos, tipografía, disposición) se le pregunta antes de aplicarla; solo se aplica directamente lo pedido de forma explícita y los arreglos de bugs.
- Stack: Astro 7 + TypeScript + ECharts 6, web estática en Cloudflare Pages.
- Licencias: jerzyszocik CC0, mdabbert CC BY 4.0 → **variante A** (snapshot `data/raw/enrichment.parquet` versionado, cuotas en los JSON, atribución a Matt Dabbert en pie y README). Licencias leídas de la página de Kaggle vía búsqueda web (Kaggle no se deja leer sin JS); conviene confirmarlas a ojo una vez.
- Cruce con ±1 día: 98,0 %. Homónimos separados por URL de UFCStats (solo Bruno Silva → `bruno-silva` mosca, `bruno-silva-2` medio). Perfil con 8 métricas a 0 = sin datos.
- Percentil = rango medio (por debajo + ½ empates) / N × 100; SApM guardado ya invertido (`percentiles.inverted`). `duration.decision_pct` sobre W/L/D (sin NC).
- Dirección visual (Piero): fondo negro, bordes naranja #f08c00, sombra del color de la esquina (A rojo, B azul) en los componentes de cada peleador. Boceto en vault `Proyectos/UFC/UFC - Interfaz*.md`.
- Interfaz, código y README en inglés. Al publicar: borrar la app antigua de Streamlit Cloud.

- Par destacado: Makhachev vs Topuria. Apodos "NULL" de la fuente → `null` (`data.text_or_none`) y validación que lo impide.
- Web (corte 2): Astro 7.4.13 + TS, CSS propio (`web/src/styles/app.css`), Inter Variable autoalojada. Estilo base «true-black-flat» del skill con la paleta de Piero encima (bordes naranja y sombras de esquina permitidos a propósito: `--allow heavy-shadow,heavy-borders`). Un panel por esquina (identidad + buscador + filtros), botón Swap, «Tale of the tape» en espejo y récord en barras CSS (carrera y UFC). Lógica pura en `web/src/lib/{render,search,url-state,format}.ts`; el par destacado se prerenderiza y el cliente (`lib/app.ts`) re-renderiza según `?a=&b=`. ECharts entra en el corte 3.
- npm: registry.npmjs.org caído el 23-nov; instalado desde registry.npmmirror.com y `package-lock.json` reescrito a registry.npmjs.org (npm ci limpio + build comprobados).

## Verificaciones
- `.venv/bin/pytest` → 88 passed; `ruff check`/`format --check` limpios; `pipeline.build --offline` OK.
- Web: `tsc --noEmit` y `npm run build` OK; `npm ci` limpio desde el lockfile OK. Inspector del skill (`--app`) 0 FAIL a 1440/768/390 (WARN `numeric-align` defendido: el tale of the tape va en espejo). Prueba e2e con Chromium (script temporal, no versionado): CA3 («jose aldo»/«JOSÉ ALDO»), CA4 (URL reabierta + swap, sin errores de consola), CA5 (4 casos) y 360 px sin scroll horizontal → 10/10.

## Dashboard v0.3 (2026-11-23, tarde)
- Rediseño decidido por Piero (spec §3.1): gris carbón casi monocromo, resplandor rojo desde la izquierda y azul desde la derecha; columnas propias pegadas a los bordes (ficha, R3, M2, apuestas por tipo de cuota, historial), centro compartido (K2, T2, estilo P1 radar + P3, R1 + M3) y fila completa con los gráficos de app.py: rendimiento por pelea con selector, retorno por pelea y duración (ECharts 6.1, carga diferida, 182 KB comprimidos).
- Perfil estático por peleador en `/fighters/<slug>/` (2.304 páginas; build en ~10 s).
- Laboratorios sin versionar: `web/src/pages/lab*.astro` y `web/public/lab/` (fotos de Commons para la prueba). Borrar al cerrar el diseño.
- Pendiente de decidir: fotos (Wikidata/Commons ~25 % de cobertura; tratamiento en escala de grises).
- e2e (script temporal): CA3, CA4, swap, CA5 y 360 px → 10/10.

## v0.5 (2026-11-23, noche)
- Barra superior = navegación (Compare, Fighters, Method, Source) + herramientas elegidas por Piero: búsqueda Ctrl+K (`lib/tools.ts`, paleta con Enter=rojo, Shift+Enter=azul, Ctrl+Enter=perfil), recientes (localStorage), compartir (nativo en móvil o copiar), exportar imagen (`lib/card.ts`, PNG 1200×630), menú View con unidades métrico/imperial y base de percentiles (`lib/settings.ts`). Swap se mantiene como herramienta en la portada.
- Selector de peleador con filtro arriba de cada columna; forma de 10 = índice clicable; historial completo plegado; alturas al contenido y espejo por pares en JS (`mirror()` en app.ts); relieve en W/L, racha y chips; detalle del radar tras icono.
- Páginas nuevas: `/fighters/` (directorio filtrable, prerenderizado) y `/method/`.
- Material de bloques: escarcha de esquina (C) desde 2026-11-24 (antes vidrio A): bloques de cada columna teñidos de rojo/azul desde el borde exterior; bloques compartidos con rojo a la izquierda y azul a la derecha; perfil en naranja (solo) desde la izquierda. Historial abierto con scroll que llena la columna; detalle del radar a la derecha del radar; selector con filtros género + división.
- Pendiente de confirmar por Piero (decisiones tomadas sin consulta): iconos de herramientas, agrupar unidades+base en «View», leyenda de métodos solo en el lado rojo, maquetación de la imagen exportada, columnas del directorio, textos de Method.

## v0.5.2–v0.6 y cierre (2026-11-24)
- v0.5.2: iconos de postura por arquetipo, selector de esquina en una línea, récord en cuadros estilo GitHub, leyenda en ambas esquinas. v0.6: especialidades y disciplina (pipeline + iconos), identidad en retrato cuadrado (monograma), todas las peleas como cuadros, desplegables de vidrio.
- Push hecho (13 commits, hasta 48007d1).
- Laboratorios borrados (respaldo en `~/Respaldos/ufc-compare-labs-20261124.tgz`) y sus líneas quitadas de `.gitignore`. Build OK (2.307 páginas).
- Fotos (decisión de Piero: A+B): Commons vía Wikidata, en color natural, con monograma si no hay foto; crédito tras un © arriba a la derecha del retrato (tooltip con autor, licencia y enlace). `pipeline/photos.py` (`python -m pipeline.photos`, manual) genera el snapshot versionado `data/raw/photos.csv`: emparejado por «UFC athlete ID» P9722 = slug y, si no, por nombre único con ID de Sherdog. 563/2.304 (24 %). La web enlaza la miniatura de Commons (480 px). Pendiente: la imagen exportada (`lib/card.ts`) aún usa monograma.

## v0.7 — revisión pez dorado de interfaz (2026-11-24)
- Aplicado lo que pidió Piero (ronda registrada en spec §10): orden bajo 1180 px con `display: contents` en las columnas y áreas de grid (identidad+récord de A y B → comparación → métodos → historiales); flechas verde/roja en tasas sin «Edge», neutras en edad y peso; badges con foco visible, tooltip anclado al borde de la esquina, Escape (en `tools.ts`), arquetipo con palabra, 3 especialidades + «+N»; «No data» en radar con capa desactivada; 44 px en móvil; `.panel:hover/:focus-within { z-index: 10 }` arregla tooltips tapados por el bloque vecino.
- Piero: barras de método se quedan con colores de esquina; forma = toda la carrera.
- Piero: el bloque del radar empieza a la altura del récord y termina donde acaban los historiales (≥1181 px). `alignRadar()` en app.ts estira el tale of the tape (filas repartidas); `.col--mid` en `auto 1fr` y radar flexible. Si el tape es más alto que la ficha (1181–1300 px), `alignRadar()` reduce el padding de sus filas (`--mu-pad`). Radio del radar en píxeles (lo máximo que deja el bloque, con margen para las etiquetas) y redibujado al cambiar el alto. Alineado comprobado a 1200–1920 px.
- Verificado: tsc y build OK; Playwright a 1440/768/390 sin scroll horizontal, comparación a 1.319 px en móvil (antes 2.419), ningún tooltip tapado, Escape y foco OK. Sin commit.
- Menores no aplicados: Tab en cuadros de forma, desalineación del nombre cuando los badges ocupan dos filas (Makhachev a 1440), barra partida a 768, tabla de /fighters/ en móvil.

- Detalle del radar: un solo bloque de filas en una columna de 230 px; cada fila lleva el nombre de la métrica arriba y las cifras de A y B debajo (perfil: una cifra). Sin texto explicativo debajo. Con el detalle abierto no sale el tooltip del radar: se iluminan el nombre del eje (rich text de ECharts) y sus vértices (`.radar__vertex`, DOM); fila ↔ eje en los dos sentidos.
- Cabecera del radar: selector de capa a la izquierda, botón de la ficha a la derecha; quitado «vs all fighters» (y `popLabel`/`aside` sin uso). La población del percentil ya no se indica en la página.
- Icono de campeón aplicado: `title_bout` nuevo en `enrichment.parquet` (mdabbert, 330 peleas hasta 2026-03-28; jerzyszocik solo 17 por la etiqueta «Title»), reconstruido desde la caché de kagglehub con el resto de columnas idénticas; `fights.parquet` + `title_bout`; JSON: `titles` {wins, divisions, last} por peleador y `title` por pelea. 127 peleadores con título. Cinturón dorado arriba a la izquierda del retrato con tooltip. Títulos posteriores a marzo de 2026 faltan salvo los que marque jerzyszocik.
- Cuadros UFC del récord: brillo del color de la esquina (antes blanco).
- Coherencia de datos (script en scratchpad, sin versionar): títulos coherentes (322 peleas, ambos lados, un ganador). Bug arreglado: 250 peleadores sin récord profesional mostraban «null-null-null» (récord, meta description del perfil, imagen exportada); ahora usan el récord UFC como ya hacía `index.json` (`careerRecord()`/`recordText()` en render.ts; tipo `record` anulable). Pendiente de decidir: 14 peleadores con récord profesional por debajo del UFC (fuente desactualizada, p. ej. Aljamain Sterling 26-5 con 6 derrotas UFC).
- Arreglado 2026-11-27: el servidor dev daba 404 en parte de los perfiles tras `pipeline.build` (rmtree de fighters/); ahora `write_payloads` escribe en sitio solo lo cambiado.

## v0.3 en borrador (2026-11-25)
- Revisión de Piero (`UFC - Revision 24_11_26.md` en el vault) pasada a `docs/spec.md` §11: qué entra, qué queda para otro avance (calculadora de ROI, prime, métodos de toda la carrera, mapa de golpes y acciones por momento: sin datos), cortes y preguntas abiertas §11.4. Decisiones de §11.4 cerradas el 2026-11-25 (grupos: radar superpuesto 3–4 con colores dinámicos; tarjeta B con índice compuesto; campeón oro/plata/gris; exportar con casillas; volteo 3D). Pez dorado: ronda 1 NO LISTO, ronda 2 LISTO CON CAMBIOS; todo aplicado en spec §11 y registrado en §10. Spec renombrada a v0.8. Volteo en todo corner.identity; en la comparación el reverso omite lo del tale of the tape.

## v0.8 cerrada con /minerva (2026-11-27)
- Seis cortes con commit (1562fff, ea7456b, fd7753c, 18b1d21, 7fb65ec, 10b1d79) + menores de minos (dddfb53). Minos: APROBADO CON MENORES. Detalle en `docs/minerva-estado.md` (no versionado); decisiones en spec §11.5.
- Corte 3 perfil: color de arquetipo (gris #b4b8bf sin él), volteo de identidad (`lib/flip.ts`), gráfico de carrera, `lib/fit.ts` (+N).
- Corte 4 directorio: `directory.json` (pipeline, 232 KB gzip, con crédito de foto), carrusel en `/fighters/` (`lib/directory.ts`): tarjeta con acento de arquetipo, foto fundida, disciplina; filtros en la URL (+ active, belt, min); flechas a los lados y barra de progreso.
- Corte 5 grupos: `/groups/` (`lib/groups.ts`, `groups-page.ts`, `picker.ts`, `components/Picker.astro`), paleta Okabe-Ito, tabla valor+barra.
- Corte 6 exportar: `lib/export.ts` con modern-screenshot 4.7.0 (import dinámico); `lib/card.ts` retirado.
- Bug arreglado: el servidor dev daba 404 en ~1/6 de los perfiles tras `pipeline.build` (rmtree de fighters/); `write_payloads` escribe en sitio solo lo cambiado.
- Pruebas en navegador: Chromium headless de `~/.cache/ms-playwright/chromium_headless_shell-1243` por CDP con scripts Node en el scratchpad (Playwright MCP no conecta y los scripts de linceo fueron bloqueados). Linceo solo mira PNG ya generados.
- registry.npmjs.org caído otra vez (27-nov): instalar desde registry.npmmirror.com y reescribir el lockfile a npmjs.

## Verificaciones (2026-11-27)
- pytest 102, ruff limpio, tsc, build 2.308 páginas. CDP: CA17, CA18, CA24 (PNG 2400 px, carga diferida), 360 px sin desborde en todas las páginas. Lighthouse sin ejecutar (npm caído; CA10 es sobre la demo publicada).

## Siguiente paso
1. Pasada estética de Piero (pendientes vistos: radar pequeño y bloques juntos en el PNG, © tapa +N en la identidad B, vacío alrededor del radar de grupos).
2. Decidido 2026-11-27: Piero acepta el desfase de 13 px (CA15, 1181–1200×900); `/fighters/` → `sitemap.xml` (endpoint desde index.json) + `robots.txt` + aviso noscript.
3. Cloudflare Pages conectado (despliega en cada push; v0.8 publicada en https://ufc-fighter-compare.pages.dev, comprobado 2026-11-27). Pendiente: Lighthouse móvil sobre la demo (CA10) y que Piero borre la app de Streamlit Cloud.
3b. SEO (2026-11-28): canonical sin query + Open Graph/Twitter sin imagen (5be089c), enlace a la demo en README y homepage del repo, verificación de Search Console por archivo y meta (65752b2). Propiedad verificada y `sitemap.xml` enviado. Pendiente: «Solicitar indexación» de portada, `/fighters/` y 2–3 perfiles (Google no lo permitió aún; reintentar), Bing Webmaster (importar desde GSC), og:image (decisión de Piero). Ojo: Cloudflare redirige `*.html` a la ruta sin extensión (308).
4. Menores sin aplicar: `rf` de directory.json sin uso, mirror duplicado tras fonts.ready (app.ts:91/204), RESULT duplicado en charts.ts.

## v0.9 en borrador (2026-11-28)
- Pendientes del vault (`UFC - Pendientes.md`) pasados a spec §12: 8 puntos, CA28–CA35, 6 cortes. Pez dorado ronda 1: NO LISTO por las decisiones abiertas; sus 12 hallazgos aplicados en §12 y registrados en §10.
- Piero respondió P1–P8 (2026-11-28; §12.3): mismo nombre con logo nuevo (`logo-design`), barra sosa que compite con la página, tabla como la v0.5 con datos de la tarjeta, pestañas, línea en todos, Fighters alike (5, misma división), grupos con más gráficos (Methods nuevo). Ronda 2 de pez dorado: LISTO CON CAMBIOS, aplicada.
- Cortes 1–4 en 7e257c1 y corte 5 (Fighters alike, `similar` en el pipeline; módulo bajo «How the fights end», sitio aprobado por Piero) en commit propio. Censor: 1–4 LISTO CON CAMBIOS menores, 5 LISTO. Verificado: pytest 108, ruff, tsc, build 2.308 páginas, ficha máx. 25 KB.
- Menores abiertos: «Last UFC fight» de la tabla del directorio en ISO (decisión de formato de Piero); Methods de grupos de 280 px con 4 peleadores a 360 px; CA32/CA33 sin comprobar a ojo (Playwright MCP no conectó).
- Corte 6 cerrado: logo octógono partido D1 (2f07f7e); perfil con Fighters alike bajo el historial (ad7d355); barra «Cartelera» elegida por Piero (B; P2 = estaba muy sosa; presencia: dejar como está) en 763ea5c. Comprobación visual de cortes 1–5: Piero OK. Menor: la búsqueda se centra entre nav e iconos, no en el hueco exacto.
- Minos (2 rondas): APROBADO CON MENORES tras arreglar CA29 (logo en el PNG) y registrar D1 (Piero asume el octógono). Push hecho.
- Menores abiertos: `esc` en slugs de href (render.ts:288), `lf` ISO en la tabla del directorio (formato: Piero), descripción de Length «per fighter» en el perfil (render.ts:493), `tabindex="0"` en tabpanels, marcar CA28–CA35, PNG exportado sin mirar con el logo.

## v0.10 (2026-11-29)
- Estado: v0.10 (spec §13) aprobada por minos (sin bloqueantes) y cerbero (sin críticos). Commit 36d903c en local, sin push.
- Decisiones de Piero (2026-11-29): sin polling ni WebSockets (web estática); actualización por GitHub Actions; enriquecimiento mensual con commit directo; martes 06:00 UTC; sin aviso por champions.csv; freshness a 35 días; continuidad entre módulos con sessionStorage.
- Contenido: `.github/workflows/update-data.yml` (semanal), `refresh-sources.yml` (mensual, guard del 95 % de filas), `pipeline/freshness.py` y `guard.py` con tests, `web/src/lib/last-view.ts`, README.
- Verificaciones: 117 tests, tsc y build OK. P1: kagglehub sin credenciales en local (sin comprobar).
- Pendiente: push (con confirmación de Piero); lanzar a mano los dos workflows desde Actions para comprobar CA37, CA38, CA41 y P1; luego marcar esas casillas en spec §13.3.
- Seguridad (cerbero, fuera del diff, sin arreglar): aceptar solo https:// en license_url/page de photos.py (render.ts:134); revisar tip.innerHTML con label sin escapar (charts.ts:204). npm audit y pip-audit sin ejecutar.

### Siguiente paso (v0.10)
1. Confirmar push a Piero; después lanzar los workflows a mano y marcar CA37, CA38, CA41 y P1 en spec §13.3.
2. Arreglos de seguridad anotados por cerbero (https en photos.py; escapar label en charts.ts).

## Historial que gira (2026-12-02)
- En la comparación, `corner.history` gira como `corner.identity`; la cara trasera lista las 5 peleas del peleador contra los rivales de estilo más cercano al otro (distancia euclídea sobre los 8 percentiles de división, `alikeFights` en render.ts) con «NN% similar». Decisiones de Piero: ranking por estilo (no la lista `similar` de 5: dejaba vacío el 57 % de los pares), 5 peleas con %, línea secundaria en dos filas, material igual que el perfil (sin desenfoque en las caras).
- Datos: cada pelea lleva `opp_style` (pipeline/export.py `style_vectors`). flip.ts y export.ts son genéricos para cualquier bloque con `.flip`. Arreglado de paso: la exportación sacaba el historial a 96 px y la cara trasera en espejo.
- Verificaciones: 119 tests, ruff y tsc OK; comprobado en navegador (giro, Escape, exportación).

## Diálogo de pelea (2026-12-02, commit 4adbd78)
- Rediseño: cara a cara, grupos Betting/Striking/Grappling con barras, 640 px, hoja inferior y etiquetas cortas en móvil.

## v0.11 Vista de pelea (2026-12-02, commit 3e31c72)
- Cortes 1–5 aprobados; minos sin bloqueantes. Decisiones de Piero: página estática, 4 secciones, entradas desde el diálogo y el historial del perfil, la comparación sigue con el diálogo, donas en tonos de esquina, CSS externo.
- Contenido: `/fights/<id>/` (7.750 páginas) con cabecera cara a cara, Result, Betting, Striking, Grappling, Career context y Same night; sin ECharts; en el sitemap. Build 44 s, 18 KB por pelea.
- Verificaciones: pytest 121, tsc, `npm run check:fight-stats`, build 10.058 páginas en 44 s.

### Siguiente paso (v0.11)
1. Push cuando Piero lo confirme; después revisar la vista a ojo en el despliegue.
2. Menores abiertos: columnas Result/Betting vs Striking/Grappling desiguales en escritorio; segmento «suelo» tenue en la dona.

## Rangos a mano (2026-12-18, sin commit)
- Gráficos (Performance/Returns/Length): `All · [5] years · Last [10]` con campos numéricos (años 1–30, peleas 1–99; se recorta al salir). Quitado el preset «3 years». `rangeOf`/`wireRangeInputs` en charts.ts; `Range` = "all" | "Ny" | "N".
- Directorio: «Active» + «last [2] years» (`years` en el estado y en la URL solo si ≠ 2) y «Min. UFC fights [0]» numérico (0–99; `clampInt` en directory.ts, `MINS` retirado).
- Verificado: tsc, build 10.058 páginas, Chromium headless (puntos cambian según el rango, URL y recarga, 360 px sin desborde, sin errores de consola). Falta revisión visual de Piero.

## Vista de pelea rediseñada (2026-12-18)
- Cabecera: título grande centrado (división + «title bout» con cinturón) y fecha encima; «Compare» secundario. Tarjetas de identidad de la comparación (con volteo) a los lados; el ganador va en un bloque verde con banda WINNER. Centro: un bloque neutro con Result (método una sola vez; en decisión solo el detalle; asaltos apilados, el final en el color de la esquina ganadora) y Betting (cuotas, On 100, barra de probabilidad justa).
- Performance: un bloque a todo el ancho (dona A | filas en espejo con barras | dona B); precisión con barra del valor real; filas a 0 atenuadas. Betting ya no es un panel aparte.
- Career context: posteriores arriba («After this fight»), esta pelea, «Before this fight» y anteriores, de más reciente a más antigua.
- Descartado por Piero: franja de Result, VS de fondo, colores por método (morado).
- Verificado: tsc, check:fight-stats, build 10.058 páginas, capturas revisadas por linceo (los últimos retoques sin revisar a ojo).

## v0.12 Categorías en Groups (2026-12-18, commit 3818bca)
- Estado: spec §15 aprobada por minos sin bloqueantes. Commit en local, sin push.
- Contenido: `groups.json` en el pipeline (26 categorías con members, ids e iniciales fijos); URL mixta `?f=` con peleadores y categorías; selector Fighters/Categories; panel «See N fighters» con Add y Add all; categoría en radar, tabla, Methods y Fight length (porcentajes).
- Decisiones de Piero: promedio A + lista de miembros en el panel; categoría sola = sus peleadores; sin límite de miembros (carga por tandas, colores solo distintos generados, radar fino, tarjetas compactas); iniciales; cabeceras de Fighters y Groups retiradas, tarjetas del directorio al final de Groups y esqueleto (5f481b5).
- Verificaciones: pytest 128, ruff, tsc, build 10.058 páginas, revisiones visuales a 1280 y 390 px.

### Siguiente paso (v0.12)
1. Push y despliegue cuando Piero lo apruebe.
2. Menores abiertos: (a) `groups-page.ts`: si falla la carga de un miembro con categoría sola, el aviso «A fighter could not load» queda pisado; (b) `pipeline/groups.py`: KeyError sin guarda si un miembro no tiene `ix` o peleas; (c) `r1_pct` sin uso en Groups (no hay tabla lateral); (d) radar ilegible con cientos de miembros (aceptado, P7; Piero decide si quiere tope).

## v0.12.1 (2026-12-18, commit 4e80d5b)
- Módulo Fighters de Groups = carrusel del directorio; «See N fighters» despliega los miembros como tarjetas del directorio en una banda con el color y la etiqueta de la categoría (tandas de 24, filtro, Add / In group, Add all, foco conservado). Tarjeta compartida en `web/src/lib/dcard.ts`. Retiradas las filas del panel y las tarjetas compactas (spec §15.1 #13).
- Verificado: tsc, build 10.058 páginas, pytest 128; linceo 1280/390 OK; censor LISTO tras arreglar el foco.
- Siguiente: push y despliegue cuando Piero lo apruebe (6 commits locales).

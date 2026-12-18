# Especificación — UFC Fighter Compare

> Fase 1 (Elefante) del Método de trabajo con IA. Debe permitir construir **sin preguntar**: lo que no esté aquí no existe.

Versión: 0.2 · Fecha: 2026-11-23 · Estado: aprobada (Piero, 2026-11-23) · Ampliación v0.8 (§11), decisiones cerradas 2026-11-25 · Ampliación v0.9 (§12), decisiones de Piero 2026-11-28 · Ampliación v0.10 (§13), borrador 2026-11-29

## 1. Encuadre

- **Objetivo:** una web pública que compare dos peleadores de la UFC lado a lado (perfil físico, récord, estilo, vías de victoria y derrota, historial, duración de peleas y rendimiento frente a las cuotas), con datos que se actualizan cada semana. Pieza de portafolio de Piero Poblete.
- **Usuario:** (1) reclutadores y técnicos que abren el enlace desde el CV o GitHub, a menudo en el móvil; (2) aficionados que quieren comparar a dos peleadores antes de un evento.
- **Métrica de éxito:** demo pública estable. La URL carga en un móvil medio con LCP < 2,5 s (Lighthouse móvil) y no falla con ningún par de peleadores del índice.
- **Fecha límite y horas:** 2 semanas desde la aprobación de la spec (≈ 2026-12-07), unas 10 h en total.

## 2. Problema

El comparador actual vive dentro de `ufc-fight-analytics/src/app.py`: un archivo Streamlit de 1.370 líneas que mezcla carga, métricas y gráficos, descarga Kaggle en cada arranque y usa un dataset parado en 2026-03-28. Streamlit no permite el nivel de diseño que necesita una pieza de portafolio, y el repositorio no tiene README, demo ni versiones fijadas.

## 3. Alcance

Incluye:

- **Pipeline de datos en Python** dentro de este repositorio: descarga, limpieza, cruce de fuentes, métricas y generación de JSON estáticos.
- **Web estática (Astro + TypeScript)** con:
  - Selector de dos peleadores (A y B): búsqueda por nombre con autocompletado, sin distinguir mayúsculas ni tildes, y filtros opcionales por género y división. Botón para intercambiar A y B.
  - Estado en la URL (`?a=<slug>&b=<slug>`) para compartir una comparación. Reglas:
    - Sin parámetros: se muestra el par destacado de `web/src/config.ts` (el build falla si alguno de sus slugs no existe en `index.json`).
    - Un solo parámetro válido: se rellena ese lado y el otro selector queda vacío.
    - Slug inexistente: aviso «Fighter not found» y selector vacío en ese lado (si lo son los dos, ambos vacíos).
    - `a == b`: aviso «Pick a different fighter» y B vacío.
    - Las vistas comparativas solo se dibujan con A y B válidos; con un solo lado se ve su ficha.
  - **Ficha**: nombre, apodo si existe, edad (calculada en el cliente a partir de `dob`; si no hay, la `age` del JSON), altura, alcance, peso, guardia, división y récord profesional total (V-D-E). Todo campo nulo se muestra como «—».
  - **Récord en barras**: victorias, derrotas y empates de ambos.
  - **Radar de estilo** con las 8 métricas de carrera de UFCStats (SLpM, StrAcc, SApM, StrDef, TDAvg, TDAcc, TDDef, SubAvg), normalizadas como percentil 0–100.
    - Población: peleadores con ≥ 3 peleas en la UFC desde 2010 y las 8 métricas no nulas.
    - Si A y B comparten división, se usa el percentil de esa división; si no, o si alguno no tiene división, el global. La leyenda dice cuál («vs Lightweight» / «vs all fighters»).
    - SApM se invierte (100 − percentil) para que más alto sea siempre mejor; la leyenda lo indica.
    - Peleador fuera de la población o con métricas nulas: «No data» en el radar.
  - **Arquetipo** (Striker / Grappler / Balanced): sustituye los umbrales fijos de `clasificar_arquetipo_base`. Con percentiles de su división (global si no tiene división): Striker si SLpM ≥ 70 y TDAvg < 70; Grappler si TDAvg ≥ 70 y SLpM < 70; si no, Balanced. Fuera de la población del percentil: `null` y no se muestra.
  - **Vías de victoria y de derrota** (donas): KO/TKO, Submission, Decision, Other (DQ y similares), contadas sobre sus peleas en la UFC desde 2010.
  - **Historial**: tabla de peleas en la UFC (fecha, rival enlazado a la comparación `?a=<peleador>&b=<rival>`, resultado, método, asalto y tiempo del asalto `m:ss`, cuota decimal o «—»), ordenada de la más reciente a la más antigua, en un panel desplegable.
  - **Rendimiento por pelea**: dispersión con una métrica seleccionable (golpes significativos conectados, precisión, derribos, intentos de sumisión) por pelea, con color según el resultado.
  - **Duración de las peleas**: distribución en minutos de la duración de sus peleas y porcentaje que llega a la decisión.
  - **Cuotas y ROI** (apuesta fija de 100 a favor del peleador en cada pelea con cuota):
    - Retorno por pelea: `100 × (odds − 1)` si gana, `−100` si pierde, `0` si D o NC.
    - `n` = peleas con `odds_decimal` no nulo (D y NC incluidas). `ROI % = Σ retorno / (100 × n) × 100`. Se muestra total y por tipo de cuota, con `n` y cobertura (`n` / peleas totales en la UFC).
    - Tipos de cuota (decimal, intervalos semiabiertos): Heavy favorite (1, 1,50); Favorite [1,50, 2,00); Pick'em [2,00, 2,50); Underdog [2,50, 4,00); Heavy underdog [4,00, ∞).
    - Categoría con `n` < 5: etiqueta «small sample». `n` = 0: «No data».
    - Victorias reales frente a esperadas: `Σ implied_prob_fair` sobre las peleas con probabilidad justa (sin D/NC), comparada con las victorias reales de esas mismas peleas.
  - Pie de página con fecha de la última actualización de datos, fuentes, licencias y enlace al repositorio.
- **Interfaz en inglés**; código, identificadores y README en inglés. Esta spec y `docs/session-context.md`, en español.
- **Actualización semanal automática** con GitHub Actions.
- **Despliegue** en Cloudflare Pages conectado al repositorio de GitHub.

### 3.1 Cambios v0.3 (2026-11-23, decididos por Piero tras el laboratorio de componentes)

Sustituyen lo que contradigan de la lista anterior.

- **Composición tipo dashboard en tres columnas**: a la izquierda los datos propios del peleador A, a la derecha los de B, pegados a los bordes; en el centro, los gráficos compartidos. Fondo gris carbón casi monocromo con un resplandor rojo desde el borde izquierdo y azul desde el derecho que se difumina hacia el centro. Sin bordes naranjas ni sombras en los paneles. Barra fija arriba con los dos buscadores y el intercambio.
- **Componentes elegidos** (códigos del laboratorio `/lab-components`):
  - K2 · tira de cifras con «edge» (tasa de victorias, tasa de finalización en la UFC, duración media sin «edge», ROI).
  - T2 · tale of the tape con barra de diferencia hacia quien tiene la ventaja y la diferencia escrita.
  - R1 (centro) · récord en barras en espejo; R3 (columnas propias) · récord grande y forma de las últimas 10 peleas en la UFC.
  - M2 (columnas propias) · barra de reparto por método de victorias, con derrotas debajo; M3 (centro) · victorias y derrotas por método en espejo. Sustituyen a las donas.
  - P1 (centro) · radar superpuesto; P3 (centro) · barras en espejo de los 8 percentiles.
- **Gráficos interactivos traídos de `ufc-fight-analytics/src/app.py`** (ECharts, con detalle al pasar el puntero o tocar): rendimiento por pelea con selector de métrica (golpes significativos por minuto, precisión, derribos, intentos de sumisión), retorno por pelea según el tipo de cuota (forma del punto según el resultado), distribución de la duración de las peleas. El historial de cada uno va en su columna (últimas peleas y desplegable con todas).
- **Perfil por peleador**: página estática `/fighters/<slug>/` por cada entrada del índice, con los componentes de un solo peleador (ficha, cifras, forma, métodos, radar frente a su división, percentiles, rendimiento, retorno, duración e historial completo) y un enlace para compararlo. Los nombres del comparador enlazan a su perfil.
- **Fotos** (decidido 2026-11-24): Wikimedia Commons vía Wikidata (~1 de cada 4 peleadores), en color natural, con crédito (autor, licencia, enlace) tras un © en el retrato; sin foto, monograma.

### 3.2 Módulos (v0.4, 2026-11-23)

Cada bloque es un módulo con nombre interno (`data-module`), una pregunta que responde y sus datos. Ningún dato se muestra en dos módulos de la misma vista. Se abandona el monocromatismo: color por esquina (rojo/azul) y color semántico por tipo de combate (ámbar = golpeo/KO, esmeralda = lucha/sumisión, lavanda = decisión/equilibrado), que también colorea los arquetipos.

| Módulo | Pregunta | Contenido |
|---|---|---|
| `corner.identity` | ¿Quién es? | Nombre (enlace al perfil), apodo, división, arquetipo, esquina. Datos físicos solo si no hay `duel.matchup` en la vista (perfil o un solo lado). |
| `corner.record` | ¿Cómo le va? | Récord profesional, racha actual y forma de toda la carrera (un cuadro por pelea; las UFC desde 2010 se abren en `fight.dialog`, salvo en móvil, donde se abren desde el historial). |
| `corner.finishes` | ¿Cómo terminan sus peleas? | Reparto por método de victorias y derrotas (M2). |
| `corner.history` | ¿Contra quién ha peleado? | Lista de peleas UFC; cada fila entera abre `fight.dialog` (en `/fighters/<slug>/`, desde v0.11, enlaza a la vista de pelea `/fights/<id>/`, §14). |
| `duel.matchup` | ¿Quién llega mejor? | Tasa de victorias y de finalización con flecha verde/roja (sin «Edge»; sin flecha si la cifra mostrada es igual); tale of the tape con flechas verde/roja en altura y alcance y neutras (gris) en edad y peso, (edad, altura, alcance, peso, guardia) con la diferencia escrita. |
| `duel.style` | ¿Cómo pelea cada uno? | Radar grande con selector de capa (los dos, A, B) y ficha técnica de 8 métricas (percentil y valor real). |
| `fights.performance` | ¿Cómo ha rendido pelea a pelea? | Dispersión por fecha con selector de métrica y de periodo. Fila completa. |
| `fights.returns` | ¿Ha dado dinero apostarle? | Dispersión de retorno por pelea, ROI por tipo de cuota de los dos y victorias reales frente a esperadas, todo según el periodo. Fila completa. Sustituye a la columna de apuestas. |
| `fights.length` | ¿Cuánto duran sus peleas? | Histograma de minutos, media y % a decisión según el periodo. Fila completa. |
| `fight.dialog` | ¿Qué pasó en esa pelea? | Diálogo con fecha, división, método, asalto y tiempo, cuotas y probabilidad justa, retorno de 100 y estadísticas de los dos peleadores; enlaces a la vista de pelea («Full fight view», §14), a la comparación y al perfil del rival. |

Se retiran de la comparación: el bloque central de récord y métodos en espejo (R1 + M3, repetía `corner.record` y `corner.finishes`), la duración media y el ROI de las cifras (viven en `fights.length` y `fights.returns`) y el título visible «A vs B» (queda como h1 para lectores de pantalla).

### 3.3 Arquetipo, especialidades y disciplina (v0.6, 2026-11-23)

- Arquetipo con icono: Striker = guante, Grappler = candado, Balanced = balanza (elegido por Piero).
- Disciplina de base desde el campo «fighting style» de UFC.com vía TidyTuesday 2026-07-07 / {fightr} (`pipeline/styles.py`, snapshot `data/raw/ufc_styles.csv`, 388 peleadores); licencia no declarada, se acredita en el pie. Se descartan etiquetas genéricas (MMA, Freestyle, Striker, Grappler, Brawler).
- Especialidades (`metrics.specialties`, percentiles de su división o globales; se muestran solo las que cumple):

| id | Etiqueta | Regla |
|---|---|---|
| ko_artist | Knockout artist | ≥ 3 victorias UFC por KO/TKO y ≥ 50 % de sus victorias |
| sub_specialist | Submission specialist | ≥ 3 por sumisión y ≥ 40 % |
| heavy_hands | Heavy hands | ≥ 0,5 derribos de golpeo (knockdowns) por pelea, con ≥ 5 peleas con estadísticas |
| fast_starter | Fast starter | ≥ 50 % de victorias en el asalto 1, con ≥ 4 victorias |
| volume_striker | Volume striker | golpes/min ≥ p80 |
| sniper | Sniper | precisión ≥ p80 |
| counter_striker | Counter striker | defensa ≥ p75, precisión ≥ p70 y volumen < p50 |
| brawler | Brawler | volumen ≥ p70 y golpes absorbidos (invertido) ≤ p30 |
| pressure_fighter | Pressure fighter | volumen ≥ p70 y derribos ≥ p60 |
| wrestler | Wrestler | derribos/15 ≥ p80 |
| takedown_wall | Takedown wall | defensa de derribo ≥ p85 |
| hard_to_hit | Hard to hit | defensa de golpeo ≥ p80 |
| iron_chin | Iron chin | ≥ 8 peleas UFC sin derrotas por KO/TKO |
| goes_distance | Goes the distance | ≥ 60 % a decisión, con ≥ 5 peleas |

### Fuera de alcance

- PCA, t-SNE, UMAP, clústeres, correlaciones con cuotas, gráficos globales por división (son del repositorio de análisis `ufc-fight-analytics`).
- Predicciones o modelos de quién ganará.
- Comparar más de dos peleadores.
- Peleas anteriores a 2010 en historial, donas y dispersión (la fuente base empieza en 2010). El récord total sí incluye toda la carrera.
- Cuentas de usuario, backend o base de datos.
- Interfaz en español o bilingüe.

## 4. Criterios de aceptación

- [x] CA1 · Dado el pipeline, cuando ejecuto `python -m pipeline.build`, entonces se generan `data/processed/fights.parquet`, `data/processed/fighters.parquet`, `data/processed/slugs.csv`, `web/public/data/index.json`, `web/public/data/meta.json` y un `web/public/data/fighters/<slug>.json` por entrada del índice, y las validaciones del contrato (sección 6.3) pasan.
- [x] CA2 · Dado `index.json`, cuando lo inspecciono, entonces contiene a todos los peleadores con al menos una pelea en la UFC desde 2010 y ningún `slug` se repite.
- [x] CA3 · Dada la web, cuando escribo «jose aldo» o «JOSÉ ALDO» en el buscador, entonces aparece José Aldo entre las 5 primeras sugerencias.
- [x] CA4 · Dados dos peleadores seleccionados, cuando copio la URL y la abro en otra pestaña, entonces veo la misma comparación.
- [x] CA5 · Dadas las URL `?a=<inexistente>`, `?a=<válido>` (sin `b`), `?a=x&b=x` y `?a=<inexistente>&b=<inexistente>`, cuando las abro, entonces se cumplen las reglas de estado en la URL de la sección 3, sin errores en la consola.
- [ ] CA6 · Dado un peleador sin cuotas, sin estadísticas por pelea, sin perfil de carrera o sin división, cuando lo comparo, entonces la ficha muestra «—» en los campos nulos, cada vista sin datos muestra «No data» con el motivo y el resto de la página funciona.
- [ ] CA6b · Dado cualquier enlace de rival del historial, cuando lo sigo, entonces abre una comparación válida (nunca «Fighter not found»).
- [ ] CA7 · Dado cualquier par, cuando miro la ficha, el récord, el radar, las donas, el historial, la dispersión, la duración y las cuotas, entonces todos se ven y las cifras coinciden con los JSON (comprobado con 3 pares fijos en `pipeline/tests/`).
- [ ] CA8 · Dada la vista de cuotas, cuando hay ROI, entonces se muestra con su `n` y la cobertura; si `n` < 5 en una categoría, se marca «small sample».
- [ ] CA9 · Dado un móvil de 360 px de ancho, cuando recorro la página, entonces no hay desplazamiento horizontal y los gráficos se leen.
- [ ] CA10 · Dada la demo publicada, cuando paso Lighthouse móvil, entonces LCP < 2,5 s, CLS < 0,1 y Accesibilidad ≥ 90.
- [ ] CA11 · Dado el workflow semanal, cuando se ejecuta y `fights.parquet` cambia, entonces hace commit de los datos regenerados y Cloudflare Pages vuelve a publicar; si no cambia, no hace commit; si las validaciones fallan, no hace commit y el workflow queda en rojo.
- [ ] CA12 · Dado el README, cuando lo abro en GitHub, entonces tiene captura, enlace a la demo, fuentes y licencias, método (cruce de fuentes, cuotas sin margen, percentiles), limitaciones y cómo ejecutarlo en local.
- [x] CA13 · Dadas las dependencias, entonces `pipeline/requirements.txt` fija versiones exactas (`==`) y `web/package-lock.json` está versionado.
- [x] CA14 · Dadas las métricas, entonces existen tests de `pytest` para el récord, las vías de victoria y derrota, el ROI, el tipo de cuota, la probabilidad implícita sin margen y el arquetipo.

## 5. Cortes verticales

| Corte | Qué se puede usar o enseñar al terminarlo | Criterios que cubre |
|---|---|---|
| 1. Datos | `python -m pipeline.build` genera el dataset limpio y los JSON; tests del contrato y de métricas en verde. | CA1, CA2, CA13 (Python), CA14 |
| 2. Esqueleto publicado | Web en Cloudflare Pages: buscador, selección de A y B, URL compartible, ficha y récord en barras. | CA3, CA4, CA5, CA13 (web) |
| 3. Estilo | Radar con percentiles, arquetipo y donas de victoria y derrota. | CA6 (parcial), CA7 (parcial) |
| 4. Historial | Panel de historial, dispersión de rendimiento y duración de las peleas. | CA6, CA7 |
| 5. Cuotas | Vista de ROI con `n`, cobertura, victorias reales frente a esperadas. | CA7, CA8 |
| 6. Pulido y cierre | Pase de diseño, móvil, Lighthouse, workflow semanal, README con captura; se elimina la app antigua de Streamlit Cloud. | CA9, CA10, CA11, CA12 |

Cada corte termina con: verificación → captura → commit → actualizar `docs/session-context.md` y la nota del vault `Proyectos/UFC/UFC.md`.

## 6. Decisiones técnicas

- **Stack:** Astro 7 + TypeScript (stack por defecto del método), CSS propio, gráficos con Apache ECharts 6 importando solo los módulos usados (`echarts/core`). La interactividad vive en un único script cliente de la página; sin framework de componentes.
- **Pipeline:** Python 3.12, pandas 3.1, pyarrow 26, kagglehub 1.0, pytest 9, ruff. Versiones exactas en `pipeline/requirements.txt`.
- **Objetivo Baseline:** Widely available.
- **Despliegue:** Cloudflare Pages con integración Git (build `npm ci && npm run build` en `web/`, salida `web/dist`). No hace falta ningún secreto: el workflow semanal solo hace commit en `main`.
- **Repositorio:** `p-poblete/ufc-fighter-compare`, público, licencia MIT para el código.

### 6.1 Estructura del código

```
pipeline/                 # Python: datos → métricas → JSON
  sources.py              # descarga de UFC-Almanac y lectura del snapshot de enriquecimiento
  data.py                 # limpieza, normalización de nombres, slugs, cruce de fuentes → fights / fighters
  metrics.py              # récord, vías de victoria/derrota, ROI, tipo de cuota, prob. implícita sin margen,
                          # percentiles y arquetipo (portado de ufc-fight-analytics/src/app.py)
  export.py               # index.json y fighters/<slug>.json
  build.py                # orquesta: sources → data → validate → export
  validate.py             # comprobaciones del contrato (6.3)
  refresh_enrichment.py   # regenera data/raw/enrichment.parquet desde Kaggle (manual)
  tests/
  requirements.txt
data/
  raw/enrichment.parquet  # snapshot versionado (pequeño) de división, género y cuotas
  processed/              # fights.parquet, fighters.parquet (versionados: el análisis los consume)
web/
  src/pages/index.astro
  src/lib/data.ts         # carga de index.json y fighters/<slug>.json, tipos
  src/lib/charts/         # radar.ts, record.ts, donuts.ts, scatter.ts, duration.ts, odds.ts
  src/lib/search.ts       # normalización y búsqueda
  src/lib/url-state.ts
  src/styles/
  src/config.ts           # par destacado por defecto
  public/data/            # JSON generados (versionados)
.github/workflows/update-data.yml
```

Funciones de `app.py` que se portan a `metrics.py` (lógica, no código Streamlit): `calcular_retorno` (pasa a cuota decimal: `stake * (odds - 1)` si gana, `-stake` si pierde, `0` en empate o sin resultado), `get_tipo_apuesta` (umbrales de la sección 3 en decimal), `get_historial_apuestas`, `get_historial_scatter`, `get_historial_tiempos`, la lógica de `generar_donas_finalizaciones`, `generar_donas_derrotas` y `generar_chart_record_barras`. `clasificar_arquetipo_base` se sustituye por percentiles.

### 6.2 Fuentes de datos

| Fuente | Qué aporta | Cobertura (2026-11-23) | Licencia |
|---|---|---|---|
| [UFC-Almanac](https://github.com/Sam-Armstrong/UFC-Almanac) `data/FightResults.csv`, `FightStats.csv`, `FighterData.csv` (raw de GitHub) | Base: peleas, estadísticas por pelea y perfil de carrera (UFCStats) | 2010-01-02 → 2026-11-14; 7.738 peleas, 2.682 peleadores; actualizada cada semana | MIT |
| Kaggle `jerzyszocik/ufc-fight-forecast-complete-gold-modeling-dataset` (`full_data_silver_plus.parquet`) | Enriquecimiento: división, género, cuotas decimales (`f_*_odds_legacy`), apodo, fecha de nacimiento | 1994-03-11 → 2026-05-16; cuotas en el 77 % | CC0 1.0 (página de Kaggle, 2026-11-23) |
| Kaggle `mdabbert/ultimate-ufc-dataset` (`ufc-master.csv`) | Reserva de cuotas donde jerzyszocik no tenga ninguna de las dos | 2010 → 2026-03-28 | CC BY 4.0 (página de Kaggle, 2026-11-23) |

- **Puerta de licencias (primer paso del corte 1):** leer la licencia de los dos datasets de Kaggle en su página.
  - **Variante A** (permite redistribuir con atribución): todo como está escrito y atribución en el pie de página y el README.
  - **Variante B** (no lo permite o no está clara): `data/raw/enrichment.parquet` no se versiona (va a `data/raw/cache/`, ignorado), los parquet públicos y los JSON no llevan `odds_decimal`, `opp_odds_decimal` ni `implied_prob_fair`, el historial no tiene columna de cuota y la vista de cuotas muestra solo agregados por peleador (ROI y `n` por tipo, victorias reales frente a esperadas). El workflow semanal descarga el enriquecimiento de Kaggle en cada ejecución.
  - La variante elegida se anota en esta sección antes de escribir código.
  - **Elegida: variante A** (2026-11-23). jerzyszocik es CC0 y mdabbert CC BY 4.0: se versiona `data/raw/enrichment.parquet` (≈ 390 KB) y los JSON llevan cuotas. Atribución obligatoria a mdabbert (Matt Dabbert, CC BY 4.0) en el pie y el README; las tres fuentes están en `meta.json.sources`.
- **Cuotas:** americanas → decimales: `1 + A/100` si `A > 0`; `1 + 100/|A|` si `A < 0`. `odds_decimal` y `opp_odds_decimal` de una pelea salen siempre de la misma fuente: jerzyszocik si tiene las dos; si no, mdabbert si tiene las dos; si no, la que tenga la del peleador. `odds_source` registra cuál. `implied_prob_fair = (1/odds) / (1/odds + 1/opp_odds)`, solo con las dos cuotas.

- Cruce Almanac ↔ jerzyszocik por `(fecha, nombre normalizado)` con tolerancia de ±1 día: 98,0 % de coincidencias sobre 7.436 peleas hasta 2026-05-16 (las no emparejadas son casi todas empates y sin resultado, que jerzyszocik no incluye). Normalización: NFKD → ASCII, minúsculas, guiones como espacio, sin el resto de puntuación, espacios colapsados.
- Homónimos (corte 1: solo Bruno Silva): se separan por la URL de UFCStats del enriquecimiento; las peleas sin URL van a la identidad con la pelea emparejada más cercana en el tiempo, y las filas repetidas de `FighterData` a la identidad cuya división se acerca más a su peso. Las peleas sin coincidencia se registran en `data/processed/unmatched.csv` para revisión; no se descartan.
- Peleas posteriores al enriquecimiento (302 a fecha de hoy) y no emparejadas: `weight_class` = la última división conocida del peleador antes de esa pelea; si no hay, se infiere del **peso actual del peleador** (`FighterData.Weight`, no el de la pelea) con los límites oficiales, y `weight_class_inferred = true`; `gender` = el último conocido o `null`; cuotas `null`.
- UFCStats no se scrapea directamente: tiene un reto anti-bots con JavaScript.
- Codificaciones de Almanac:
  - Comprobado: `FightResults.Date` es `DD/M/YYYY`. `FightStats.Time` es el tiempo total transcurrido en segundos (144 en un KO del primer asalto; 900 en una decisión a 3 asaltos; 1500 a 5).
  - Verificado en el corte 1: `Result` 1 = gana Fighter 1, 2 = gana Fighter 2, 3 = empate, 4 = sin resultado (Evans–Silva, Jones–Vera, Edgar–Maynard 2011, «Overturned»). En `FighterData`: `Height` en cm, `Reach` en pulgadas (se convierte a cm), `Weight` en libras (peso actual) y `Stance` 1 = Orthodox, 2 = Southpaw, 3 = Switch (McGregor y Poirier 2, Adesanya 3). Un perfil con las 8 métricas de carrera a 0 se trata como sin datos (`null`).
- Asalto y tiempo del asalto (todas las peleas de la UFC desde 2010 tienen asaltos de 5 min): `round = ceil(fight_time_s / 300)` y `round_time_s = fight_time_s − 300 × (round − 1)`. Si existe `finish_round`/`finish_time` de jerzyszocik y discrepa, se registra en `unmatched.csv` y manda Almanac.
- Rivales sin fila en `FighterData`: se crea su fila en `fighters.parquet` con nombre, slug y lo que se derive de `fights` (división, peleas); el resto de columnas, `null`. Así todo rival existe en el índice.

### 6.3 Contrato del dataset limpio

Lo genera este repositorio (`pipeline.build`); el repositorio de análisis `ufc-fight-analytics` lo consume más adelante copiando `data/processed/*.parquet` (o desde una release). Esto sustituye la decisión anterior de que el análisis generase el dataset.

`fights.parquet` — una fila por peleador y pelea (formato largo):

| Columna | Tipo | Nulos | Origen |
|---|---|---|---|
| `fight_id` | str | no | hash de fecha + nombres ordenados |
| `date` | date | no | Almanac |
| `fighter`, `fighter_slug` | str | no | Almanac; slug estable (ver «Slugs» abajo) |
| `opponent`, `opponent_slug` | str | no | Almanac |
| `result` | `W` / `L` / `D` / `NC` | no | Almanac `Result` |
| `method` | `KO/TKO` / `SUB` / `DEC` / `OTHER` | no | Almanac `Method` agrupado |
| `method_detail` | str | sí | Almanac `Method` |
| `fight_time_s` | int | sí | Almanac `FightStats.Time` (tiempo total) |
| `round`, `round_time_s` | int | sí | derivados de `fight_time_s` (6.2) |
| `odds_source` | `jerzyszocik` / `mdabbert` / null | sí | pipeline |
| `weight_class`, `gender` | str | sí (solo en no emparejadas) | jerzyszocik o inferido (6.2) |
| `weight_class_inferred` | bool | no | pipeline |
| `title_bout` | bool | no | mdabbert `title_bout` (hasta su último evento) o «Title» en la división de jerzyszocik; incluye títulos interinos si la fuente los marca |
| `odds_decimal`, `opp_odds_decimal` | float | sí | jerzyszocik / mdabbert |
| `implied_prob_fair` | float | sí | pipeline (solo si existen las dos cuotas) |
| `kd`, `kd_against`, `sig_landed`, `sig_attempted`, `sig_absorbed`, `str_landed`, `str_attempted`, `str_absorbed`, `td`, `td_attempted`, `taken_down`, `sub_att`, `clinch`, `clinch_taken`, `ground`, `ground_taken` | int | sí | Almanac `FightStats` |

`fighters.parquet` — una fila por peleador (incluidos los rivales sin perfil):
- No nulas: `fighter`, `fighter_slug`, `ufc_fights`, `last_fight_date`.
- Anulables: `nickname`, `dob`, `age` (la de Almanac; la edad mostrada se calcula en el cliente desde `dob`), `height_cm`, `reach_cm`, `weight_lbs`, `stance` (`Orthodox`/`Southpaw`/`Switch`), `wins`, `losses`, `draws` (carrera profesional completa), `slpm`, `str_acc`, `sapm`, `str_def`, `td_avg`, `td_acc`, `td_def`, `sub_avg`, `weight_class` (la más reciente), `gender`, `archetype`.
- Escalas: `str_acc`, `str_def`, `td_acc` y `td_def` en 0–100 (como en Almanac); `implied_prob_fair` en 0–1.

**Slugs:** `kebab-case` ASCII del nombre normalizado. Si dos peleadores distintos comparten slug, se queda sin sufijo el de primera pelea más antigua y los demás reciben `-2`, `-3` en ese orden. `data/processed/slugs.csv` (`fighter_key, slug`, versionado) congela las asignaciones: un slug ya asignado nunca cambia de peleador ni desaparece mientras el peleador exista en la fuente. `fighter_key` = nombre normalizado + fecha de la primera pelea.

Validaciones (`validate.py`; el build falla si no se cumplen):
- Claves únicas (`fight_id` + `fighter_slug`; `fighter_slug`).
- Cada `fight_id` aparece exactamente 2 veces con resultados complementarios (W/L, D/D, NC/NC).
- Integridad: todo `fighter_slug` y `opponent_slug` de `fights` existe en `fighters`; hay exactamente un `fighters/<slug>.json` por entrada de `index.json`; los slugs de `config.ts` existen.
- `slugs.csv`: ninguna asignación anterior cambia.
- Fechas entre 2010-01-01 y hoy; las columnas de porcentaje en [0, 100]; `implied_prob_fair` en [0, 1]; `odds_decimal` > 1.
- Volumen: número de peleas ≥ 99,5 % del `fights` de la `meta.json` versionada (si no hay `meta.json`, se omite). Una caída menor de 0,5 % solo avisa.

JSON para la web:
- `index.json` = `[{slug, name, nickname, weight_class, gender, record: "W-L-D", last_fight}]`.
- `meta.json` = `{data_through, sources, fights, fighters}`. `data_through` es la fecha de la última pelea (el pie de página la muestra como «Data through …»), así que no cambia si no hay peleas nuevas.
- `fighters/<slug>.json` = perfil, métricas, `percentiles: {division, global}` (cada uno con las 8 métricas o `null`), agregados (vías de victoria/derrota, ROI total y por tipo con `n`, duraciones) y la lista de peleas.
- El build es determinista: con las mismas fuentes produce archivos idénticos (sin marcas de tiempo del build).
- Objetivo de tamaño: `index.json` < 300 KB comprimido; cada `fighters/<slug>.json` < 50 KB.

### 6.4 Actualización semanal

> Sustituida por la §13 (v0.10); el texto de abajo se conserva como registro.

`.github/workflows/update-data.yml`: los martes a las 06:00 UTC (y a mano con `workflow_dispatch`) ejecuta `python -m pipeline.build`, corre `pytest` y, si `data/processed/fights.parquet` cambió, hace commit en `main` de `data/` y `web/public/data/` con el mensaje «Update data YYYY-MM-DD». Solo descarga Almanac; el snapshot de enriquecimiento se renueva a mano con `python -m pipeline.refresh_enrichment` cuando Kaggle publique una versión nueva.

- **Dependencias externas y su coste:** GitHub (gratis), Cloudflare Pages (gratis), Kaggle (gratis, sin credenciales para datasets públicos; solo en `refresh_enrichment`).

## 7. Datos, privacidad y seguridad

- Solo datos públicos de deportistas profesionales (nombres, estadísticas, edad). No hay datos de usuarios, formularios ni analítica con cookies.
- Sin secretos: Cloudflare se conecta al repositorio desde su panel; el workflow usa el `GITHUB_TOKEN` por defecto con permiso `contents: write`.
- La web no incrusta contenido de terceros salvo las fotos de Wikimedia Commons (miniaturas enlazadas desde upload.wikimedia.org, con crédito y licencia); todo lo demás se sirve desde Cloudflare Pages.

## 8. Riesgos y supuestos

| Riesgo o supuesto | Probabilidad | Plan si ocurre |
|---|---|---|
| Licencia de los datasets de Kaggle incompatible con redistribuir datos derivados | Media | Puerta de licencias del corte 1; variante B de la sección 6.2. |
| UFC-Almanac deja de actualizarse o cambia el formato | Media | `validate.py` falla y el workflow no publica; la web sigue con los últimos datos válidos. Fuente alternativa: `neelagiriaditya/ufc-scraper` (MIT). |
| Nombres que no cruzan (2,2 %) o peleadores homónimos | Media | `unmatched.csv` y slugs con sufijo; corrección manual en `pipeline/aliases.csv`. |
| El enriquecimiento envejece (cuotas paradas desde mayo de 2026) | Alta | Se muestra la cobertura de cuotas; ampliar fuentes de cuotas queda fuera de esta versión. |
| 10 h no alcanzan para los 6 cortes | Media | Los cortes 1–3 y el despliegue son el mínimo publicable; 4 y 5 pueden ir después sin bloquear la demo. |
| TypeScript 7 no es compatible con `@astrojs/check` | Media | Usar la versión de TypeScript que fije la plantilla de Astro 7. |

## 9. Preguntas abiertas

- [x] Dirección visual · Piero · 2026-11-23: fondo negro, bordes de los componentes en naranja (#f08c00), y los componentes propios de cada peleador llevan una sombra del color de su esquina (A rojo, B azul). Boceto en el vault: `Proyectos/UFC/UFC - Interfaz.md` y `UFC - Interfaz Descripcion.md`.
- [x] Par destacado por defecto en la portada · Piero · 2026-11-23: Islam Makhachev vs Ilia Topuria (`islam-makhachev`, `ilia-topuria`).
- [ ] Dominio propio o `*.pages.dev` · Piero · corte 6.

## 10. Revisiones (pez dorado)

| Fecha | Enfoque | Veredicto | Aplicados | Descartados (motivo) |
|---|---|---|---|---|
| 2026-11-23 | Funcionalidad, bordes y contrato de datos (1 revisor) | LISTO CON CAMBIOS | 12/12: asalto y tiempo derivados de `fight_time_s` (comprobado que es tiempo total); percentiles división + global, población, SApM invertido; slugs estables con `slugs.csv`; integridad referencial y filas para rivales sin perfil; nulos de `fighters` y «—» en la ficha (CA6, CA6b); tipos de cuota semiabiertos; fórmula de ROI, `n`, D/NC, fórmula americana→decimal y misma fuente para ambas cuotas; puerta de licencias con variante B definida; reglas de URL (CA5); build determinista (`data_through`, edad en cliente, commit solo si cambia `fights`); validación de volumen leída de `meta.json` con tolerancia 0,5 %; `meta.json` en CA1, escalas de porcentaje, inferencia por peso actual | — |
| 2026-11-24 | Interfaz y diseño visual, web en marcha a 1440/768/390 (1 revisor) | LISTO CON CAMBIOS | Orden bajo 1180 px: identidad y récord de A y B, comparación, métodos e historiales; flechas en tasas (sin «Edge»), neutras en edad y peso; badges con anillo de foco, tooltip anclado al borde de su esquina y cierre con Escape, arquetipo con su palabra, 3 especialidades y «+N», disciplina con tooltip; «No data» en el radar y capa desactivada; toques de 44 px en móvil (cuadros de forma como dibujo); capas: el bloque en uso sube sobre sus vecinos (tooltips tapados por el bloque central); forma = toda la carrera; fotos fuera de «Fuera de alcance» | Contraste de las barras de método y color semántico (Piero: colores de esquina, sin cambios); Tab en los cuadros de forma, espejo del nombre, barra a 768 px y tabla de /fighters/ (menores, no pedidos) |
| 2026-11-24 | Diseño (2 revisores: comparación; perfiles, directorio, Method y menús) y pruebas (1 revisor), cortados por tiempo | NO LISTO por poco (comparación); LISTO CON CAMBIOS (perfiles); LISTO CON CAMBIOS provisional (pruebas: suites, tsc y build OK; e2e sin terminar) | Pendiente de decisión de Piero. Ya arreglado antes del informe: récord «null-null-null» en 250 peleadores | — |
| 2026-11-25 | Funcionalidad de la ampliación §11 (1 revisor) | NO LISTO | 12/12: CA15–CA27 y cortes con criterios; reglas de URL, entrada y percentil de grupos; `directory.json` con esquema y límite; casos borde y opciones del índice compuesto; regla de excampeón e interino y validación del CSV; volteo solo en el perfil (§3.2); fotos de Commons reconocidas en §7 y CORS comprobado; salida del PNG, 0 bloques, móvil y carga diferida; validación de 50 KB y plan B; las 13 métricas exactas y «No data»; viewport ≥ 1181×720, color sin arquetipo, bloque de la etiqueta y renombre a v0.8 | — |
| 2026-11-25 | Funcionalidad de §11, ronda 2 (revisor nuevo) | LISTO CON CAMBIOS | 12/12: «mejor» de la tabla de grupos por percentil con SApM invertido; SApM invertido en el índice; casos límite de «Add to group», 4 y repetidos, y Ctrl+K «Compare as group»; contrato `belts`; la primera vista se desplaza si no cabe y CA16 con par de contenido máximo; foco e `inert` del volteo; «primera pelea UFC desde 2010» en lugar de debut; PNG remaquetado a 1200 px, nombres por vista y caída a descarga; percentil de grupos con peleadores sin división o sin datos; órdenes secundarios y desempates; fecha de corte de títulos; validación de `division` e `interim` | — |
| 2026-11-28 | Funcionalidad del borrador §12 (1 revisor) | NO LISTO (por las decisiones abiertas P1–P8) | 12/12: rango único del bloque con pestañas y adaptación de `drawCharts`; pestaña de la portada en la URL y tras cambiar de par; exportar solo la vista activa; rejilla del perfil (col--mid partido, función propia, sin `alignRadar`, sin peleas = radar a todo el ancho); CA35 para la barra; similares por percentil de división, mismo género y división, población del percentil y desempate por slug; «mismas filas» = mismo conjunto y orden con contador; récord profesional (no hay récord UFC en `directory.json`); `fights.length`; `?chart=` inválido y `replaceState`; Line con 0/1 puntos y formas; cadenas exactas de CA29, títulos del cliente y prefijo del PNG | — |
| 2026-11-28 | Funcionalidad de §12 con decisiones de Piero, ronda 2 (revisor nuevo) | LISTO CON CAMBIOS | 12/12: apodo `k` nuevo en `directory.json`; `pairQuery`, `groupQuery` y `popstate` conservan `chart`/`mode`; modo por defecto Line en el perfil (CA22) y Points en portada y grupos; diálogo de pelea en grupos con tono `solo` y color del peleador; `similar` sin percentil de división = «No data» y 0 candidatos = `[]` con mensaje; controles no usados ocultos con su valor; «Other» en Methods; sin tablas laterales en grupos; Returns/Line sin media y con break-even; Compare de la tabla `/?a=<slug>`; «todas las entradas» en lugar de 2.304; propuesta de barra copiada en §12.3 antes del corte 6 | — |
| 2026-11-29 | Funcionalidad de §13 (1 revisor) | LISTO CON CAMBIOS | 8/8: se mantiene `pipeline/requirements.txt` (+numpy) en lugar de duplicarlo; grupo `data-main` compartido y `pull --rebase` antes del push; umbral del 95 % de filas en fotos y enriquecimiento; `freshness` a 35 días por los parones del calendario; CA36 sin la caché de un clon limpio; `git add` solo de `data` y `web/public/data`; fecha UTC en «Update sources»; `meta.json` ausente o inválido | — |
| 2026-12-02 | Funcionalidad de §14 (1 revisor) | LISTO CON CAMBIOS | 9/9: «reverso alike» del perfil (no existe) aclarado; cuadros del récord y gráfico del perfil siguen con el diálogo; filas `<a>` sin `data-fight`; condición de «No data» con fixture; cuotas de un lado; orden fijo de divisiones en Same night; sitemap con el módulo común; cabecera común con nivel de título y cierre opcionales; «primera pelea registrada (desde 2010)» | — |
| 2026-12-18 | Funcionalidad de §15 (1 revisor) | LISTO CON CAMBIOS | 10/10: Fight length de categoría sin periodo y con `r1_pct`; Methods y Fight length en porcentajes si hay categoría; `min_n` parametrizable para el test; regla de ids (`slugify`) y tabla cerrada de iniciales; `division` en `GroupProfile` y miembro `Fighter \| GroupProfile`; caché de `loadGroups` corregida; carga antes de `parseGroup` y aviso si falla; `finish` sobre sumas y `duration` por lado; texto de la nota de división; pertenencia a cinturones y categoría retirada = «not found». Sin descartes. |

## 11. Ampliación v0.8 (revisión de Piero del 2026-11-24)

Origen: nota del vault `Proyectos/UFC/UFC - Revision 24_11_26.md`. Se llama v0.8 para no confundirla con la v0.3 de §3.1; continúa la v0.7 del código. Estado: **decisiones cerradas** (2026-11-25), revisada por el pez dorado en dos rondas (§10): LISTO CON CAMBIOS, cambios aplicados.

### 11.1 Entra en v0.8

| # | Cambio | Definición |
|---|---|---|
| 1 | Radar ↔ tale of the tape | Solo se intercambian sus posiciones en la portada (≥ 1181 px); el contenido no cambia. `alignRadar()` alinea el bloque que quede en cada sitio. |
| 2 | Primera vista | Con viewport ≥ 1181 × 900, todo cabe en la altura de la ventana (unidades `dvh`) salvo la fila de los tres gráficos (rendimiento por pelea, retorno y duración), que queda debajo. Si con un par concreto no cabe, la página se desplaza; nada se recorta. Los historiales tienen scroll interno. Por debajo de ese tamaño, la página se desplaza como ahora. |
| 3 | Grupos | Ventana aparte del cara a cara (`/groups/`) para comparar de 2 a 4 peleadores, cada uno contra los demás (no promedios). Vista: un radar superpuesto con un polígono por peleador, una leyenda con nombre, división y récord, y debajo la tabla de las 8 métricas (una columna por peleador, con el valor real y su percentil). Mejor de cada fila = percentil más alto, con SApM ya invertido; los empates se marcan todos y los «No data» no compiten. **Colores:** dinámicos según la posición en la lista, de una paleta de 4 colores distinguibles sobre negro; no se usan los de esquina. **Percentil:** de división si todos los peleadores con datos comparten división; si no, o si alguno no tiene división, global (los «No data» no cuentan para decidirlo). La leyenda dice cuál. Quien esté fuera de la población sale en la leyenda como «No data», sin polígono. **Entrada:** buscador «Add fighter» en `/groups/` (el mismo buscador de la portada, filtros incluidos), botón «Add to group» en la barra de la comparación (abre `/groups/?f=` con los lados válidos: `?f=a,b`, `?f=a` o `?f=`) y la opción «Compare as group» de la paleta Ctrl+K, que hace lo mismo. Con 4 en la lista, «Add fighter» queda deshabilitado con el aviso «Up to 4 fighters». Un peleador que ya está no se añade. Cada peleador de la lista tiene su botón de quitar. **URL** `?f=slug1,slug2,…`: se quitan duplicados; los slugs inexistentes se descartan con el aviso «Fighter not found: <slug>»; más de 4, se toman los 4 primeros con el aviso «Up to 4 fighters»; con 0–1 válidos, «Add at least 2 fighters» y el radar vacío. |
| 4 | Directorio en carrusel | Sustituye a la tabla de `/fighters/`. **Filtros:** género, división, arquetipo («especialidad general»), especialidades (varias, se combinan con Y) y disciplina («base de pelea»), con un buscador por nombre. Van en la URL (`?gender=&division=&archetype=&spec=a,b&discipline=&sort=&q=`). **Tarjeta (variante B):** retrato o monograma, nombre (enlace al perfil), división, récord, chip de arquetipo, cinturones, SLpM, TDAvg y % de finalización, iconos de especialidad y las últimas 5 peleas UFC en cuadros. **Carrusel:** horizontal con scroll-snap, unas 5 tarjetas visibles a 1440 px y 1,2 a 390 px, flechas anterior/siguiente y teclado. Carga de 24 en 24 al acercarse al final (IntersectionObserver), más un botón «Show more» de respaldo. **Orden por defecto (`sort=best`):** índice compuesto = media de los 8 percentiles de su división, con SApM invertido (100 − p, los mismos del radar); global si no tiene división. Grupos en este orden: (1) ≥ 5 peleas UFC con índice, (2) < 5 peleas con índice, (3) sin percentiles; dentro de cada grupo, índice descendente y desempate por nombre (el grupo 3, por nombre). **Otros órdenes:** victorias UFC desde 2010, % de victorias UFC desde 2010 (descendentes), pelea más reciente y nombre. Los nulos van al final y en todos los órdenes se desempata por nombre. **Sin resultados:** «No fighters match these filters» y botón para limpiar los filtros. **Datos:** `directory.json`, generado por el pipeline y cargado solo en `/fighters/`, con un objeto por peleador (slug, nombre, género, división, récord, arquetipo, especialidades, disciplina, foto, cinturones, las tres cifras, índice, número de peleas UFC, última pelea y las últimas 5 peleas). Límite: < 300 KB comprimido; `index.json` no cambia. |
| 7a | Cinturones de campeón | Un cinturón por división, junto al retrato. Colores: **oro** para el campeón vigente, **plata** para el interino vigente y **dorado viejo** (#b0905a) para el excampeón. El tooltip dice cuál y en qué división. **Fuentes:** vigentes e interinos vigentes de `data/raw/champions.csv` (`division, slug, interim, since`), mantenido a mano. Excampeón = ganó al menos un `title_bout` en esa división (desde 2010; datos de títulos completos hasta 2026-03-28, la fecha de corte que citan Método y el README, y solo los que marque jerzyszocik hasta 2026-05-16) y no figura como vigente en esa división en el CSV. `title_bout` no distingue los interinos, así que los exinterinos cuentan como excampeones. **Contrato:** `belts: [{division, kind: "champion"|"interim"|"former"}]` en `fighters/<slug>.json` y en `directory.json` (lista vacía si no tiene). **Validaciones:** todo slug del CSV existe; `division` pertenece a los valores de `weight_class`; `interim` es booleano; como máximo un vigente y un interino por división. Método y el README explican el corte de fechas. |
| 7b | Gráfico de carrera | En `/fighters/<slug>/`, sustituye al gráfico de rendimiento por pelea del perfil, así que no se duplica. Es una línea suave con área degradada, línea de media y punto activo al pasar el ratón, como la «Tendencia» de LifeOS (`LifeOS/src/modules/planner/components/habit-board.tsx`). Eje X: peleas UFC en orden cronológico; cada punto abre `fight.dialog`. **Selector con 13 métricas por pelea:** golpes significativos conectados, recibidos y su precisión (`sig_landed/sig_attempted`), golpes totales conectados y recibidos, knockdowns a favor y en contra, derribos, su precisión (`td/td_attempted`) y derribos sufridos, intentos de sumisión, golpes en clinch y en el suelo. Las peleas sin estadísticas o sin intentos (precisión) cortan la línea. Con menos de 2 peleas con dato: «No data». |
| 8 | Perfil que se voltea | En todo `corner.identity`: las dos esquinas de la portada y `/fighters/<slug>/` (decisión de Piero, 2026-11-25). **Duplicados (§3.2, Piero 2026-11-25):** en la comparación, el reverso omite lo que ya muestra el tale of the tape (edad, altura, alcance, peso y guardia); en el perfil sale todo. Un botón en `corner.identity` lo gira en 3D (fundido con `prefers-reduced-motion`) y el reverso ocupa el mismo espacio con el material de los demás bloques. **Reverso:** arquetipo y su regla, disciplina, todas las especialidades con su regla, cinturones por división y datos personales (edad y fecha de nacimiento, altura, alcance, peso, guardia, división, primera pelea UFC desde 2010 con esa etiqueta y última pelea UFC). Accesible: el botón queda fuera de las dos caras, tiene `aria-pressed` y conserva el foco al girar. Solo la cara visible está sin `inert`, y Escape vuelve a la cara con el foco en el botón. |
| 9 | Exportar por componentes | La herramienta «Export image» entra en un modo «seleccionar»: cada bloque muestra una casilla y aparece una barra con «Export» (deshabilitado con 0 bloques) y «Cancel». Cada bloque marcado se clona y se maqueta a 1200 px de ancho (los gráficos ECharts se redibujan a ese ancho), y se apilan en su orden de la página, con una cabecera (título de la vista) y un pie («ufc-fighter-compare · Data through …» y la URL). **Formato:** PNG a escala 2, ancho fijo de 1200 px **Vistas y nombre del archivo:** comparación `ufc-<a>-vs-<b>.png` (con un solo lado, `ufc-<slug>.png`), perfil `ufc-<slug>.png` y grupos `ufc-group-<slug1>-<slug2>….png`; `/fighters/` no exporta. En el móvil se comparte el archivo con `navigator.share` si se puede. Si `share` lanza un error que no sea `AbortError` (cancelar), se descarga. **Librería:** de captura del DOM, cargada solo al entrar en el modo seleccionar, para no afectar al LCP (CA10). Las fotos de Commons se piden con `crossorigin="anonymous"` (upload.wikimedia.org responde `Access-Control-Allow-Origin: *`); si alguna falla, se usa el monograma. `lib/card.ts` se retira. |
| 10a | Color de arquetipo en el perfil | `/fighters/<slug>/` usa el color de su arquetipo (Striker #d48a12, Grappler #1f9e6b, Balanced #7d63d8) donde ahora usa el naranja «solo». Sin arquetipo, gris neutro #b4b8bf (Piero, 2026-11-27). |
| 12 | Diálogo de pelea ampliado | Diálogo más grande con todo lo que hay en `fights.parquet` para esa pelea: las 16 columnas de estadísticas de ambos lados, cuotas de ambos, título, método y detalle, asalto y tiempo, y división. Los campos nulos muestran «—». **Tamaño:** `validate.py` hace fallar el build si algún `fighters/<slug>.json` pasa de 50 KB sin comprimir (hoy el mayor, `jim-miller`, pesa 18 KB). Si se supera, plan B: `fights/<fight_id>.json` cargado al abrir el diálogo. |
| — | Etiqueta de alcance | `corner.finishes` dice «UFC since 2010» bajo su título; ninguna fuente tiene el método de las peleas de fuera de la UFC. |

### 11.2 Para otro avance (definir antes)

- Vista de pelea (Piero, 2026-11-27): una página propia, no un diálogo, para ver una pelea concreta con todos sus datos en secciones con gráficos, junto a otras peleas (las de cada peleador cerca de esa fecha o del mismo evento). El diálogo actual se queda como resumen (tabla de v0.8, corte 1) con enlace a esa vista. → Definida en §14 (v0.11).
- Calculadora sobre el gráfico de ROI.
- Prime frente a momento actual.
- Victorias y derrotas por método en toda la carrera (no hay fuente).
- Mapa corporal de golpes (cabeza, cuerpo, piernas) y acciones por momento de la pelea: ninguna fuente actual tiene objetivos de golpe ni datos por asalto. Primero hay que investigar fuentes (UFCStats u otro dataset).

### 11.3 Criterios de aceptación v0.8

- [ ] CA15 · Dada la portada a ≥ 1181 px, cuando la abro, entonces el radar ocupa el sitio del tale of the tape y viceversa, y siguen alineados el inicio del bloque central con el récord y su final con el de los historiales.
- [ ] CA16 · Dados los viewports 1440×900 y 1920×1080 (por debajo de 900 px de alto la página se desplaza y el retrato sigue cuadrado), cuando abro la portada con el par destacado, entonces todos los bloques salvo la fila de los tres gráficos caben sin desplazar la página, y el historial se desplaza por dentro. Con un par de contenido máximo (apodos largos, «+N» especialidades, sin foto), nada se recorta ni se solapa.
- [ ] CA17 · Dadas las URL `/groups/?f=a,b,c`, `?f=a,a,b`, `?f=a,b,c,d,e`, `?f=a,<inexistente>,b` y `?f=a`, cuando las abro, entonces se cumplen las reglas de URL del punto 3, sin errores en la consola. Con divisiones mixtas, la leyenda dice «vs all fighters».
- [ ] CA18 · Dada una comparación A/B, cuando pulso «Add to group» y añado a un tercero desde el buscador, entonces la URL de `/groups/` refleja los 3 y al reabrirla veo el mismo grupo.
- [ ] CA19 · Dado `/fighters/`, cuando filtro por arquetipo Grappler y la especialidad de sumisión, entonces solo aparecen tarjetas que cumplen ambos filtros, en el orden por defecto del punto 4. Al recargar, los filtros se conservan desde la URL. Con filtros sin resultados se ve el estado vacío.
- [ ] CA20 · Dado `directory.json`, cuando lo inspecciono, entonces tiene una entrada por peleador de `index.json`, el índice coincide con la media de sus percentiles (test en `pipeline/tests/`) y pesa < 300 KB comprimido.
- [ ] CA21 · Dado `champions.csv` con un vigente y un interino, cuando miro su ficha y la de un excampeón de esa división, entonces ven oro, plata y dorado viejo respectivamente. Un slug inexistente en el CSV hace fallar el build.
- [ ] CA22 · Dado un perfil con ≥ 2 peleas con estadísticas, cuando cambio la métrica del gráfico de carrera, entonces la línea y la media se redibujan con los valores del JSON. Con < 2 peleas con dato, se ve «No data».
- [ ] CA23 · Dado un bloque de identidad (perfil o cualquier esquina de la comparación), cuando pulso el botón de volteo (o Escape con el reverso abierto), entonces gira y muestra los campos del reverso que tocan en esa vista (los mismos en el perfil y en la comparación; Piero, 2026-11-27), o vuelve a la cara, con el foco en el botón. Con `prefers-reduced-motion` funde en lugar de girar, y la cara oculta no recibe foco con Tab.
- [ ] CA24 · Dado el modo seleccionar con 2 bloques marcados, cuando exporto, entonces obtengo un PNG de 1200 px de ancho a escala 2 con esos bloques, la cabecera y el pie. Con 0 bloques, «Export» está deshabilitado. La librería no se descarga hasta entrar en el modo.
- [ ] CA25 · Dada cualquier pelea UFC del récord o del historial, cuando abro el diálogo, entonces muestra todos los campos del punto 12 de ambos lados, con «—» en los nulos. Ningún `fighters/<slug>.json` pasa de 50 KB.
- [ ] CA26 · Dado un perfil de cada arquetipo y uno sin arquetipo, cuando lo abro, entonces usa el color de su arquetipo o el gris neutro #b4b8bf.
- [ ] CA27 · Dadas las páginas nuevas o cambiadas a 360 px, entonces no hay desplazamiento horizontal (CA9), y Lighthouse móvil de `/fighters/` cumple CA10.

### 11.4 Cortes

| Corte | Qué se puede enseñar al terminarlo | Criterios |
|---|---|---|
| 1. Datos y diálogo | Diálogo ampliado, cinturones de tres colores y etiqueta «UFC since 2010». | CA21, CA25 |
| 2. Portada | Radar y tale of the tape intercambiados; primera vista en una pantalla. | CA15, CA16 |
| 3. Perfil | Color de arquetipo, volteo 3D (perfil y esquinas de la portada) y gráfico de carrera. | CA22, CA23, CA26 |
| 4. Directorio | `directory.json` y carrusel con filtros y orden. | CA19, CA20, CA27 (parcial) |
| 5. Grupos | `/groups/` con radar superpuesto, tabla y entradas. | CA17, CA18 |
| 6. Exportar | Modo seleccionar y PNG por componentes. | CA24, CA27 |

### 11.5 Decisiones v0.8

- [x] Grupos · Piero · 2026-11-25: radar superpuesto, hasta 4 peleadores, colores dinámicos (sin colores de esquina).
- [x] Tarjeta · Piero · 2026-11-25: variante B; orden de mejor a peor por índice compuesto.
- [x] Gráfico de carrera · Piero · 2026-11-25: todas las métricas compatibles, con selector.
- [x] Campeón · Piero · 2026-11-25: oro vigente, plata interino, gris excampeón.
- [x] Exportar · Piero · 2026-11-25: modo «seleccionar» con casillas.
- [x] Volteo · Piero · 2026-11-25: giro 3D.
- [x] Corte 1 · Piero · 2026-11-25: cinturones con el icono actual apilados en vertical arriba a la izquierda del retrato (oro #f2c14e, plata #c9d1d9, dorado viejo #b0905a (antes gris #7d8590, cambiado por Piero el 2026-11-25 por poco contraste)), tooltip «Champion / Interim champion / Former champion · División»; diálogo en tabla en espejo (A · estadística · B, cuotas, probabilidad justa y retorno de 100 primero), unos 720 px y scroll interno; `champions.csv` lo redacta el Elefante con búsqueda web y Piero lo revisa.
- [x] Corte 1 (ajustes) · Piero · 2026-11-25: `champions.csv` revisado y aprobado; aprobados también «UFC since 2010» como `.desc` sobre el módulo, el tooltip del cinturón a la derecha del icono, la cabecera sticky #15171b del diálogo y la indicación de pelea por el título.
- [x] Corte 2 · Piero · 2026-11-25: la primera vista en una pantalla exige alto ≥ 900 px (a 720 el retrato se deformaba); CA16 se prueba a 1440×900 y 1920×1080.
- [x] Corte 2 (retrato) · Piero · 2026-11-25: en la primera vista el retrato sigue cuadrado a la altura disponible (p. ej. 262×262 a 900 de alto), alineado hacia el borde exterior de su esquina; el hueco queda con el mismo fondo. La foto nunca se recorta por altura.
- [x] Corte 2 (sin datos) · Piero · 2026-11-25: si un peleador no tiene datos de radar, el bloque de estilo no se oculta ni se encoge; conserva el tamaño y la posición del radar y solo muestra «No data». La portada queda igual que con un par con datos.
- [x] Corte 2 (prioridad) · Piero · 2026-11-25: en la primera vista, el radar no baja de 280 px; el retrato (siempre cuadrado) se ajusta para mantener la alineación de CA15. Corrección del mismo día: como el récord va bajo el retrato, el retrato debe crecer, no encogerse (293² a 1440×900), con el ancho de la columna como tope.
- [x] Corte 3 · Piero · 2026-11-27: botón de volteo arriba a la derecha junto al ©; selector de métrica nativo sin periodo; sin arquetipo, gris neutro #b4b8bf. **Reverso sin desplazamiento vertical** (Piero, misma fecha; probada y descartada la ficha en lista): arriba, chips de estilo de tamaño fijo como en la cara (arquetipo, disciplina, cinturones con su división, especialidades como iconos con tooltip); tras un separador, cuadrícula de datos de 2 columnas con icono, etiqueta pequeña y valor, filas repartidas en el alto restante sin escalar el texto. Ajustes del mismo día: nombre y apodo arriba del reverso; estilo en una fila por grupo (arquetipo y disciplina, cinturones, especialidades); los mismos datos en el perfil y en la comparación (se deja la regla de duplicados de §3.2 para el reverso) (división, edad y nacimiento, altura, alcance, peso, guardia, primera y última pelea UFC; en la comparación sin los del tale of the tape).
- [ ] ~~Corte 3 (diálogo de pelea) · Piero · 2026-11-27~~ revertido el mismo día: el diálogo vuelve a la tabla del corte 1 y las tarjetas pasan a la «Vista de pelea» de §11.2. Propuesta descartada: la tabla única se sustituye por tarjetas en cuadrícula (2 columnas en escritorio, 1 en móvil): **Result** (método, asaltos como barra con el asalto y minuto del final, tiempo de pelea), **Betting** (cuotas, probabilidad justa como barra partida rojo/azul, retorno sobre 100), **Striking** (dona por peleador de dónde conectaron los golpes significativos: distancia = significativos − clinch − suelo; conectados y precisión; derribos) y **Grappling** (derribos conectados/intentados, veces derribado, intentos de sumisión). Sin estadísticas: «No data» en Striking y Grappling. No se inventan datos que no hay (tiempo de control).
- [x] Flechas del carrusel · Piero · 2026-11-27: botones ‹ › a los lados de las tarjetas y barra de progreso del scroll bajo ellas (antes: flechas abajo junto a la barra).
- [x] Tarjeta del directorio · Piero · 2026-11-27: acento del color de su arquetipo (gris #b4b8bf sin arquetipo); muestra la disciplina; sin cuadros de forma (sustituye a «las últimas 5 peleas» de la fila 4); la foto se funde hacia el color del cuerpo de la tarjeta y los datos suben sobre su parte baja; toda la tarjeta enlaza al perfil; 5/3/2,2/1,2 tarjetas visibles a ≥1100/760/480/<480 px. Filtros: todos los útiles (además de los de la fila 4: activo en los últimos 2 años, cinturón y mínimo de peleas UFC); especialidades y disciplina como botones con icono y etiqueta; orden en select nativo.
- [x] Paleta de grupos · Piero · 2026-11-27: Okabe-Ito por posición: ámbar #E69F00, celeste #56B4E9, verde #00B98A, rosa #CC79A7.
- [x] Tabla de grupos · Piero · 2026-11-27: cada celda con el valor real y una barra fina del percentil en el color del peleador; el mejor de la fila en negrita con un punto de su color.
- [x] Librería de captura · Piero · 2026-11-27: modern-screenshot 4.7.0 (MIT), import dinámico al entrar en el modo seleccionar.
- [x] CA15 · Piero · 2026-11-27: acepta el desfase de 13 px entre tape y récord a 1181–1200×900. Directorio sin JS: `sitemap.xml` con todos los perfiles, `robots.txt` y aviso noscript.
- [ ] Por aprobar en su corte (lo propone el Elefante antes de aplicarlo): paleta exacta de los 4 colores de grupos, librería de captura, aspecto de los tres cinturones y diseño de la tabla de grupos y de las flechas del carrusel.
- Supuestos del Elefante tras el pez dorado (Piero puede cambiarlos): grupos desde 2 peleadores (no 3) con tabla de métricas bajo el radar; entrada por buscador, «Add to group» y Ctrl+K; filtros del directorio en la URL; carga automática con «Show more»; PNG 1200 px ×2 con cabecera y pie; volteo en la comparación y en el perfil (Piero); el gráfico de carrera sustituye al de rendimiento del perfil.

## 12. Ampliación v0.9 (pendientes de Piero del 2026-11-28)

Origen: nota del vault `Proyectos/UFC/UFC - Pendientes.md`. Estado: **decisiones de Piero recibidas el 2026-11-28** (§12.3); pez dorado ronda 1 NO LISTO y ronda 2 LISTO CON CAMBIOS, ambas aplicadas (§10). **Lista para `/minerva`.** Regla vigente: toda decisión de diseño (forma, color, icono, tipografía, disposición) se pregunta a Piero antes de aplicarla; lo que aquí figura como «propuesta» se le enseña en su corte antes de darlo por bueno.

### 12.1 Qué entra

| # | Pendiente (texto de Piero) | Definición | Afecta |
|---|---|---|---|
| 1 | «Perfeccionar interfaz de groups/» | `/groups/` gana un bloque de gráficos con pestañas (mismo componente que #5/#7) con los gráficos de las otras páginas generalizados a 2–4 peleadores en sus colores Okabe-Ito (§11.5), y un gráfico nuevo pensado para grupos. Vistas (propuesta del Elefante tras analizar qué sirve para comparar un grupo; Piero la aprueba en el corte): **Performance** (puntos/línea, una serie por peleador), **Betting returns** (puntos/línea), **Fight length** (barras/línea) y **Methods** (nuevo: victorias y derrotas por método — KO/TKO, sumisión, decisión — en barras apiladas horizontales, una fila por peleador, con los datos de `finishes`). `roi()` y los demás dibujos dejan de asumir 1–2 peleadores (hoy `offsets` de `charts.ts:426` solo cubre 2). Además, arreglo del vacío alrededor del radar de grupos (visto en la pasada estética). Con < 2 peleadores el bloque no se muestra (como la tabla, `#g-table-panel`). Methods incluye «Other» como cuarto segmento (`METHODS`, `render.ts:11-16`), para que las barras sumen el total. Las tablas laterales de Returns y Length (`roi-table`, `dur-table`, `render.ts:434-447`) no van a grupos (la tabla de métricas de grupos ya existe y con 4 peleadores desbordarían). URL: `?f=…&chart=performance|returns|length|methods&mode=…`, por defecto Performance; `groupQuery` (`groups.ts:37`) y la limpieza de `groups-page.ts:28` conservan `chart` y `mode`. Clic en un punto: abre el diálogo de pelea (`setupFightDialog`, `dialog.ts:5`) con el tono `solo` y el color del peleador en el grupo (`--gc`) como acento; `drawCharts` recibe los tonos/colores por peleador en lugar de asumir `["a","b"]` (`charts.ts:588`). | `pages/groups.astro`, `lib/groups-page.ts`, `lib/charts.ts`, `app.css` |
| 2 | «Cambiar nombre de la app» → Piero: **mismo nombre, logo nuevo** | El nombre «Fighter Compare» / «UFC Fighter Compare» no cambia. Se diseña un logo nuevo con la skill `logo-design` siguiendo su proceso (brief → conceptos → elección de Piero → SVG limpio → pruebas a 16 px, una tinta e invertido → variantes). Sustituye a la marca actual (`brand__mark` de `Base.astro`, dos barras roja/azul) en la barra, `public/favicon.svg` y la cabecera del PNG exportado (`lib/export.ts:205`). No usa elementos del logo oficial de la UFC (marca de Zuffa); un octógono geométrico propio sí (decisión de Piero, P1). Repo, subdominio y Search Console no cambian. | `Base.astro`, `public/favicon.svg`, `lib/export.ts`, `app.css` |
| 3 | «Mejorar la barra superior» → Piero: **compite con los elementos de la página y se ve sosa** | Objetivo: que la barra se distinga del contenido (jerarquía y material propios, no los de los bloques) y tenga más carácter, con el logo nuevo como ancla. Se entregan 2 propuestas con boceto; Piero elige. Contenido fijo: navegación (Compare, Fighters, Groups, Method, Source) y herramientas (Ctrl+K, recientes, compartir, exportar, View). Va después del logo. | `Base.astro`, `lib/tools.ts`, `app.css` |
| 4 | «En fighters/ devolver el resultado en tabla debajo del carrusel» → Piero: **como estaba antes, info más completa: el contenido del carrusel, un poco más resumido** | Bajo el carrusel, la tabla de la v0.5 (`Fighter` con apodo, `Division`, `Record`, `Last UFC fight`, botón `Compare`) ampliada con lo de la tarjeta, resumido: arquetipo (palabra con su color), disciplina, cinturón (icono) y índice compuesto. Fuente: `directory.json` ya cargado; el récord es el profesional `r`. El apodo no está en `directory.json`: se añade un campo `k` (apodo o ausente) en `build_directory` (`pipeline/export.py`), en `DirectoryEntry` (`lib/data.ts`) y su docstring; `directory.json` sigue < 300 KB comprimido (CA20). Botón Compare → `/?a=<slug>`. Mismo conjunto filtrado y mismo orden que el carrusel (sigue el select de orden, sin ordenar por columna), con el mismo contador. Como antes, una sola tabla con todas las filas filtradas, sin paginación visible; se pinta por tramos (p. ej. 200 filas por fotograma) para no romper el INP. | `pages/fighters/index.astro`, `lib/directory.ts`, `app.css` |
| 5 | «En fighters/x/ colocar Career Chart, Betting Returns y Fight Length en el mismo espacio con controladores» → Piero: **pestañas** | En el perfil, `fights.career`, `fights.returns` y `fights.length` pasan a **un solo bloque con pestañas** (patrón ARIA tabs); solo se dibuja la vista visible, y al mostrarse una vista se llama `resize()`. La tabla por tipo de cuota de `fights.returns` va dentro de su vista. Pestaña por defecto: la primera (Career). URL `?chart=career|returns|length`; valor ausente o inválido → por defecto, sin aviso; el cambio usa `replaceState`. **Controles del bloque:** en una vista que no usa un control (Time span en Career y Methods; Points/Line en Methods), ese control se oculta y conserva su valor. **Rango:** un único control «Time span» para todo el bloque, compartido por las vistas que lo usan (hoy cada módulo trae el suyo, `render.ts:433,443`, y `drawCharts` lee el rango del `.panel`, `charts.ts:593-609`; hay que adaptarlo). **Exportar:** el bloque cuenta como uno en el modo seleccionar (`export.ts:14`) y exporta solo la vista activa, con el nombre de la pestaña en su título; las vistas ocultas no se copian (`redrawCharts`, `export.ts:137-140`). | `pages/fighters/[slug].astro`, `lib/render.ts`, `lib/charts.ts`, `lib/export.ts` |
| 6 | «Colocar el bloque de peleas anteriores a la derecha del radar» → Piero: **todo lo demás queda en la columna izquierda** | A ≥ 1181 px, el historial (`history(f, "solo")`, hoy en `aside.col--solo`) pasa a la derecha del radar dentro de `col--mid`, que se parte en dos columnas (radar | historial), con el bloque de pestañas a todo el ancho debajo. La columna izquierda conserva todo lo demás (Compare, identidad, récord, tasas, métodos). Radar e historial tienen el mismo alto: lo marca el radar y el historial se desplaza por dentro. Alineación con una función propia del perfil (su script no carga `app.ts`; `alignRadar()` de `app.ts:94-98` no se toca). Sin peleas (`history()` devuelve `""`, `render.ts:271`), el radar ocupa todo el ancho. Bajo 1181 px (supuesto): columna izquierda, radar, historial, gráficos. | `pages/fighters/[slug].astro`, `app.css`, script del perfil |
| 7 | «En compare hacer lo mismo con los gráficos de abajo y añadirles opción de línea» → Piero: **línea en todos** | En la portada, `fights.performance`, `fights.returns` y `fights.length` pasan al bloque con pestañas del #5 (`?chart=performance|returns|length` junto a `a` y `b`, mismas reglas; sobrevive al cambio de par, que hoy redibuja el centro con `fightCharts`, `render.ts:454`, y la URL: `pairQuery` (`url-state.ts:39-45`, usado por `pushState` en `app.ts:170-171`) conserva `chart` y `mode`, y `popstate` (`app.ts:199`) restaura pestaña y modo). **Conmutador «Points / Line» en todos los gráficos por pelea, en las tres páginas** (perfil, portada, grupos), un único conmutador por bloque que vale para todas sus vistas. Qué es la línea en cada uno (propuesta del Elefante, Piero la aprueba en el corte 1): **Performance** — una serie por peleador ordenada por fecha, con huecos sin dato (dejar de descartar nulos, `charts.ts:293`), media discontinua y formas por resultado (relleno, anillo, rombo; la leyenda de `render.ts:428` sigue valiendo). **Career** (perfil) — ya es línea; «Points» la quita y deja los puntos. **Betting returns** — retorno neto acumulado sobre 100 por pelea, por fecha, con la línea de break-even en 0 y sin la media por pelea (que no encaja en un eje acumulado) (en «Points» sigue el gráfico actual por tipo de cuota). **Fight length** — polígono de frecuencias sobre los mismos tramos del histograma (en «Points», las barras actuales). 1 punto → se ve el punto; 0 → sin serie. El modo va en la URL (`?mode=points|line`); ausente o inválido = el modo por defecto de la página: **Line en el perfil** (Career ya es línea, CA22), **Points en la portada y en grupos** (lo que hay hoy). | `lib/render.ts`, `lib/charts.ts` |
| 8 | «Fighters A like» → Piero: **sí, «Fighters alike»** | Módulo en el perfil con los **5** peleadores de estilo más parecido. Parecido = distancia euclídea entre los vectores de **percentiles de división** del radar (las 8 métricas, SApM invertido). Candidatos: mismo género y misma división, dentro de la población del percentil (≥ 3 peleas y las 8 métricas no nulas, `metrics.py:27,146`). Orden: distancia ascendente, luego nº de peleas UFC descendente, luego slug (build determinista, §6.3). Se calcula en el pipeline (`similar: [{slug, name}, …]` en `fighters/<slug>.json`). Sin percentil de división (división nula o fuera de `DIVISIONS`, `metrics.py:154-160`; no se usa el global de reserva), no hay `similar` y el módulo muestra «No data». Con 0 candidatos en su división, `similar: []` y el módulo dice «No similar fighters in this division». Cada fila enlaza al perfil y a «Compare» (`/?a=<este>&b=<otro>`). Supuesto: va en la columna izquierda bajo los métodos; solo en el perfil. | `pipeline/metrics.py`, `export.py`, tests, perfil |

### 12.2 Criterios de aceptación v0.9

- [ ] CA28 · Dado `/groups/?f=a,b,c`, cuando lo abro, entonces veo el bloque de pestañas con Performance, Betting returns, Fight length y Methods, cada una con una serie por peleador en su color Okabe-Ito; con 4 peleadores nada se solapa; con `?f=a` el bloque no aparece; siguen CA17, CA18 y CA9 a 360 px.
- [ ] CA29 · Dada cualquier página, cuando la abro, entonces el logo nuevo aparece en la barra, el favicon y la cabecera del PNG exportado; a 16 px el favicon se reconoce (prueba de la skill); el logo antiguo (`M9 7v18`… de `Base.astro`) ya no está en `web/src` ni en `public/`.
- [ ] CA35 · Dada la barra superior tras el corte 6, entonces se cumple la propuesta elegida por Piero, que se copia en §12.3 al aprobarse (sin ella el corte no empieza); Ctrl+K, recientes, compartir, exportar y View siguen funcionando; a 360 px no hay desplazamiento horizontal (CA9).
- [ ] CA30 · Dado `/fighters/` con filtros Grappler + sumisión, cuando miro la tabla, entonces tiene el mismo conjunto de peleadores, en el mismo orden, que el carrusel, y el mismo contador; cada fila muestra nombre y apodo (campo `k`), división, récord, última pelea UFC, arquetipo, disciplina, cinturón e índice, y enlaza al perfil y a Compare; al cambiar filtros u orden, ambos se actualizan juntos; con 0 resultados, el mismo estado vacío. Sin filtros, todas las entradas de `directory.json` aparecen sin bloquear la página (ninguna tarea > 200 ms en el perfil de rendimiento). A 360 px la tabla se desplaza dentro de su contenedor.
- [ ] CA31 · Dado un perfil, cuando cambio de pestaña, entonces se ve un solo gráfico, dibujado al ancho completo del bloque, sin errores en consola; `?chart=returns` abre esa pestaña y `?chart=xyz` la de por defecto; el rango único se aplica a las vistas que lo usan; el modo seleccionar exporta solo la vista activa; con teclado, las pestañas siguen el patrón ARIA tabs (flechas, Home/End). CA22 sigue cumpliéndose en Career.
- [ ] CA32 · Dado un perfil a ≥ 1181 px, cuando lo abro, entonces el historial está a la derecha del radar, empieza y termina a la misma altura que el bloque del radar y se desplaza por dentro; a 1181–1920 px no se solapan; la columna izquierda conserva sus bloques; Fighters alike va bajo el historial, a la derecha del radar (Piero, 2026-11-28). Un perfil sin peleas muestra el radar a todo el ancho.
- [ ] CA33 · Dada la portada con el par destacado, cuando paso el bloque a «Line», entonces cada vista muestra su versión en línea (§12.1 #7), en los colores de esquina, con huecos en peleas sin dato y su media discontinua donde la había; el clic en un punto sigue abriendo el diálogo de la pelea; modo y pestaña sobreviven al cambio de métrica, de rango y de par, a Atrás/Adelante (`popstate`) y se reabren desde la URL; con 1 punto se ve el punto. Lo mismo en el perfil (por defecto Line, CA22 se cumple sin parámetros) y en `/groups/` (donde el clic abre el diálogo con el color del peleador y añadir o quitar peleadores conserva `chart` y `mode`). En Methods el conmutador está oculto.
- [ ] CA34 · Dado `fighters/<slug>.json` de un peleador de la población, entonces `similar` tiene ≤ 5 slugs de su mismo género y división, existentes en `index.json`, ninguno él mismo, en el orden de #8 (test con un caso sintético que incluye empates); fuera de la población o sin percentil de división no hay `similar` y el módulo muestra «No data»; con 0 candidatos, `similar: []` y su mensaje (un test para cada caso). Ninguna ficha supera 50 KB (CA25).

### 12.3 Decisiones v0.9

- [x] P1 Nombre · Piero · 2026-11-28: mismo nombre; logo nuevo con la skill `logo-design` y su proceso. Elegido D1, octógono partido rojo/azul (`design/logo/d1-favicon.svg`); Piero asume el riesgo de marca de que evoque la jaula, sin letras ni diseño oficial.
- [x] P2 Barra · Piero · 2026-11-28: hoy compite con los elementos de la página y se ve sosa. Groups ya está en la navegación. Corrección (Piero, 2026-11-28): el problema es que está muy sosa. Propuesta elegida: **B · Cartelera** — fondo #08090b opaco con línea inferior; marca de 28 px con wordmark en Archivo condensado y mayúsculas; navegación en mayúsculas de 12 px (+0,12 em) separada por «·», activa con subrayado rojo; búsqueda como campo ancho (hasta 420 px) centrado en el hueco; resto de herramientas como iconos sin fondo a la derecha.
- [x] P3 Tabla · Piero · 2026-11-28: como la de antes (v0.5), con más información: el contenido de la tarjeta, resumido.
- [x] P4 Selector de gráficos · Piero · 2026-11-28: pestañas.
- [x] P5 Línea · Piero · 2026-11-28: en todos los gráficos.
- [x] P6 Columna izquierda del perfil · Piero · 2026-11-28: todo lo demás se queda en ella.
- [x] P7 Parecidos · Piero · 2026-11-28: sí, «Fighters alike»; 5, mismo género y división.
- [x] P8 Groups · Piero · 2026-11-28: faltan gráficos; reutilizar los de otras páginas y completar la vista con lo conveniente para comparar un grupo.
- [ ] Por aprobar en su corte (propuestas del Elefante): qué es la línea en Returns y Length (#7); la vista Methods de grupos (#1); posición de «Fighters alike» (#8); orden bajo 1181 px del perfil (#6); aspecto de pestañas, conmutador y columnas nuevas de la tabla; conceptos del logo y propuestas de barra.

### 12.4 Riesgos

- Pestañas con ECharts: un gráfico iniciado en un contenedor oculto mide 0 px; se dibuja al mostrarse o se llama `resize()` al cambiar.
- Generalizar los gráficos a 4 series (`roi` con desplazamientos para 2, leyendas, colores por tono `a/b/solo`) puede romper la portada; se prueba la portada tras el corte de grupos.
- La línea de Returns acumulada cambia el significado del gráfico respecto a «Points»; el título y la descripción de la vista deben decirlo.
- La tabla de 2.304 filas no debe romper el INP; se pinta por tramos.
- Similares: peleadores con pocos datos darían parecidos espurios; el umbral es la población del percentil y fuera de ella no hay `similar`.
- Logo: no debe parecerse al logo de la UFC ni a su octágono.

### 12.5 Cortes

| Corte | Qué se puede enseñar | Criterios | Depende de |
|---|---|---|---|
| 1. Gráficos en pestañas y línea | Perfil y portada con el bloque de pestañas y el conmutador Points/Line en todas las vistas. | CA31, CA33 | — |
| 2. Perfil: historial junto al radar | Nueva disposición del perfil. | CA32 | corte 1 |
| 3. Groups | Bloque de pestañas generalizado a 2–4, vista Methods y radar sin vacío. | CA28 | corte 1 |
| 4. Tabla del directorio | Campo `k` en `directory.json` y tabla sincronizada bajo el carrusel. | CA20, CA30 | — |
| 5. Parecidos | `similar` en el pipeline y módulo en el perfil. | CA34 | corte 2 (sitio en el perfil) |
| 6. Logo y barra | Logo con `logo-design` y barra revisada con él. | CA29, CA35 | — |

Orden: 1 → 2 → 3, luego 4, 5 y 6. Cada corte con commit propio y revisión censor; minos al final.

## 13. Ampliación v0.10: actualización automática y continuidad entre módulos (2026-11-29)

Origen: Piero, 2026-11-29: «un proyecto serio que se debe actualizar solo, independientemente de mí». Estado: **P2–P4 decididas por Piero (2026-11-29); P1 se resuelve en el corte 3; pez dorado LISTO CON CAMBIOS, aplicados (§10). Lista para `/minerva`.** La §6.4 ya describía el workflow semanal, pero nunca se construyó: no hay `.github/` en el repositorio. Esta sección la sustituye.

**Decisión de enfoque:** no se usan polling ni WebSockets. Los datos cambian una vez por semana como mucho, al ritmo de los eventos. La web es estática y no tiene servidor que mantenga conexiones. Lo automático es *producir y publicar* los datos (GitHub Actions + el despliegue de Cloudflare Pages en cada push), no *empujarlos* al navegador.

### 13.1 Qué entra

| # | Pieza | Definición |
|---|---|---|
| 1 | Dependencias fijadas | Se mantiene `pipeline/requirements.txt` (el que citan §6, §6.1 y el README) y se le añade `numpy==2.5.5`, la única que falta respecto al `.venv` (las demás ya coinciden: pandas 3.1.1, pyarrow 26.0.1, kagglehub 1.0.3, pytest 9.2.0, ruff 0.17.6). Los workflows instalan con `pip install -r pipeline/requirements.txt`. No se crea un segundo archivo. |
| 2 | Workflow semanal | `.github/workflows/update-data.yml`. Se ejecuta los martes a las 06:00 UTC (`cron: "0 6 * * 2"`) y a mano (`workflow_dispatch`). Pasos: checkout → Python 3.12 con caché de pip → `pip install -r pipeline/requirements.txt` → `ruff check pipeline` → `pytest` → `python -m pipeline.build` (sale con 1 si `validate` falla y no escribe nada) → Node 22 y `npm ci && npm run check && npm run build` en `web/` (para no publicar una web rota) → si `git status --porcelain data web/public/data` no está vacío: `git add data web/public/data` (solo esas rutas, nunca `-A`), commit como `github-actions[bot]` con el mensaje «Update data YYYY-MM-DD» (fecha = `data_through` de `meta.json`), `git pull --rebase origin main` y `git push origin HEAD:main`. Si el rebase da conflicto (solo posible en esas rutas), la ejecución falla sin publicar y la siguiente lo regenera. Si no hay cambios, termina sin commit. `permissions: contents: write`, `concurrency: { group: data-main, cancel-in-progress: false }` (compartido con #4: nunca corren dos a la vez), `timeout-minutes: 20`. |
| 3 | Aviso de datos parados | `pipeline/freshness.py` (`python -m pipeline.freshness`): lee `web/public/data/meta.json`, sale con 1 y el mensaje `STALE: data through <fecha>, <n> days old` si `data_through` tiene más de `MAX_AGE_DAYS = 35` días respecto a la fecha UTC de la ejecución; si no, sale con 0. Si `meta.json` falta, no es JSON o `data_through` no es una fecha `YYYY-MM-DD`, sale con 1 y `STALE: meta.json missing or invalid`. Umbral de 35 y no 21: `data_through` es la fecha de la última pelea (§6.3) y no avanza en los parones del calendario (habitualmente 3–4 semanas entre diciembre y enero); con 35 días esos parones no dan falsas alarmas y una fuente parada se detecta en unas 5 semanas. El README avisa de que un parón excepcional más largo puede ponerlo en rojo sin que sea un fallo. Es el último paso del workflow semanal y se ejecuta también cuando no hay cambios. Un fallo marca la ejecución en rojo y GitHub envía su correo de fallo. Así, que Almanac deje de actualizarse no pasa en silencio. |
| 4 | Workflow mensual de enriquecimiento | `.github/workflows/refresh-sources.yml`: el día 1 de cada mes a las 07:00 UTC y a mano. Ejecuta `python -m pipeline.refresh_enrichment` (Kaggle) y `python -m pipeline.photos` (Wikidata/Commons, para fotos de peleadores nuevos), luego `pipeline.build`, `pytest` y el build web como en #2. **Protección contra respuestas parciales:** `refresh_enrichment.main()` y `photos.refresh()` cuentan las filas del archivo existente antes de sobrescribirlo; si el resultado nuevo tiene menos del 95 % (`MIN_KEEP = 0.95`), no escriben nada y salen con 1 (`ERROR: <archivo>: <nuevas> rows < 95% of <anteriores>`). Sin archivo previo, escriben. Si hay cambios, commit directo en `main` «Update sources YYYY-MM-DD» (fecha UTC de la ejecución; P2), con las mismas rutas, rebase, push y grupo `data-main` que #2. `styles.py` no entra: su fuente es una instantánea fija de TidyTuesday (2026-07-07). |
| 5 | Caché HTTP de los JSON | Comprobar con `curl -sI https://ufc-fighter-compare.pages.dev/data/meta.json` qué `Cache-Control` envía Cloudflare. Si es `max-age=0, must-revalidate` (lo habitual en Pages), no se toca nada y se anota aquí. Si es más largo, se añade `web/public/_headers` con `/data/*` → `Cache-Control: public, max-age=0, must-revalidate`. La caché en memoria de `loadFighter` (`data.ts:171`) dura lo que dura la pestaña y no cambia. **Resultado (2026-11-29):** `meta.json`, `index.json` y `fighters/islam-makhachev.json` responden `cache-control: public, max-age=0, must-revalidate` con `etag`; no se añade `_headers`. |
| 7 | Continuidad entre módulos | Piero, 2026-11-29: «si cambio de módulo se borra lo que estaba viendo en la comparación». Hoy el estado de cada módulo vive solo en su URL (`?a=&b=&chart=&mode=` en `/`, `?f=…` en `/groups/` y los filtros en `/fighters/`), pero la barra (`Base.astro:21-26`) y el logo (`Base.astro:55`) enlazan a rutas sin query: al volver, `/` cae en el par destacado. Nuevo `web/src/lib/last-view.ts`, cargado desde `Base.astro` en todas las páginas: (a) en `pagehide` guarda `location.search` de la página actual en `sessionStorage` con la clave `fc-last:/`, `fc-last:/fighters/` o `fc-last:/groups/` según `location.pathname` (los perfiles `/fighters/<slug>/` y `/method/` no guardan nada); (b) al cargar y al volver desde la caché de ida y vuelta (`pageshow` con `persisted`), reescribe el `href` de los enlaces de la barra a esos tres módulos, y el del logo (que lleva a Compare), como `<ruta><query guardada>` si hay una query guardada no vacía; el enlace del módulo en el que se está conserva su ruta sin query (su query guardada puede ser más vieja que la URL actual). Así, salir de la comparación A vs B hacia Groups, un perfil o Fighters y volver con «Compare» o el logo restaura A vs B con su pestaña y modo; igual con el grupo y los filtros del directorio. `/` sin parámetros, abierto desde fuera, una pestaña nueva o un enlace compartido, sigue mostrando el par destacado: solo los enlaces internos llevan el estado. `sessionStorage` (por pestaña y hasta cerrarla), no `localStorage`: una visita nueva empieza limpia, como hoy. Todo acceso a `sessionStorage` va en `try/catch`; si falla, los enlaces quedan como hoy. La validación del contenido la hace cada módulo con sus reglas de URL (slugs inexistentes, etc.). |
| 6 | Documentación | README: sección «Actualización de datos» (qué corre, cuándo, cómo lanzarlo a mano y qué hacer si falla). §6.4 pasa a remitir aquí. §7 añade el secreto de Kaggle si P1 lo exige. |

### 13.2 Fuera de alcance

- Polling, SSE o WebSockets en el cliente; avisar en una pestaña abierta de que hay datos nuevos.
- Resultados en vivo durante los eventos.
- Actualizar `data/raw/champions.csv` (títulos) automáticamente: no hay una fuente fiable y abierta. Sigue siendo manual (riesgo en §13.5).
- Fuentes de cuotas nuevas.
- Dependabot y actualización automática de dependencias.
- Recordar la vista entre visitas (`localStorage`), service worker o modo sin conexión.

### 13.3 Criterios de aceptación v0.10

- [x] CA36. Dado un clon limpio con Python 3.12, cuando se ejecuta `pip install -r pipeline/requirements.txt && pytest && python -m pipeline.build` (descarga Almanac; con `--offline` reutiliza la caché si existe), entonces todo pasa sin instalar nada más.
- [ ] CA37 (pendiente de la primera semana con peleas nuevas; rebase y push del bot ya comprobados con CA41). Dado `update-data.yml`, cuando se lanza con `workflow_dispatch` y Almanac tiene peleas nuevas, entonces aparece en `main` un commit «Update data YYYY-MM-DD» de `github-actions[bot]` que solo toca `data/` y `web/public/data/`, y Cloudflare Pages despliega ese commit (la fecha de datos de la demo cambia).
- [x] CA38 (ejecución manual 2026-11-30: «No data changes», freshness OK a 9 días). Dado que no hay datos nuevos, cuando corre el workflow, entonces termina en verde sin commit.
- [x] CA39. Dado un fallo de `pytest`, `validate`, `tsc` o `astro build`, cuando corre el workflow, entonces no hay commit ni push, la ejecución queda en rojo y la demo sigue con los datos anteriores. Si `main` avanzó durante la ejecución, el commit del bot se rebasa sobre él y se publica; si el rebase da conflicto, la ejecución falla sin publicar.
- [x] CA40. Dado un `meta.json` con `data_through` de hace 36 días, `python -m pipeline.freshness` sale con 1 y el mensaje `STALE…`; con 35 días o menos sale con 0; sin `meta.json` o con `data_through` ausente o mal formado sale con 1 y `STALE: meta.json missing or invalid`. Tiene tests con la fecha inyectada.
- [x] CA41 (ejecución manual 2026-11-30: commit «Update sources 2026-11-30» del bot; Kaggle sin credenciales, P1 confirmada; el commit solo cambiaba bytes del parquet con contenido idéntico, corregido: `refresh_enrichment` no reescribe si el contenido es igual). Dado `refresh-sources.yml` lanzado a mano, cuando Kaggle o Wikidata traen cambios, entonces se publican con un commit directo en `main` «Update sources YYYY-MM-DD» (P2). Si `photos.csv` o `enrichment.parquet` saldrían con menos del 95 % de sus filas anteriores, no se escribe ni se publica nada y la ejecución queda en rojo (con tests de ese umbral); sin cambios, termina en verde sin hacer nada.
- [x] CA42. Las cabeceras de `/data/*` en la demo obligan a revalidar (`max-age=0` o equivalente); el resultado de `curl -sI` queda anotado en §13.1 #5.
- [x] CA43. El README explica la actualización y cómo lanzarla a mano.
- [x] CA44. Dado `/?a=islam-makhachev&b=alex-pereira&chart=returns&mode=line`, cuando se va a Groups, a Fighters o a un perfil y se vuelve con «Compare» o con el logo, entonces se ve ese mismo par con la pestaña Returns en Line (la URL es la misma). Igual para `/groups/?f=…` al volver con «Groups» y para los filtros de `/fighters/` al volver con «Fighters».
- [x] CA45. Dado una pestaña nueva o un enlace externo a `/` sin parámetros, entonces se ve el par destacado aunque otra pestaña tenga una comparación guardada.
- [x] CA46. Con `sessionStorage` bloqueado (lanza al acceder), las páginas cargan sin errores en consola y los enlaces apuntan a las rutas sin query, como hoy.

### 13.4 Cortes

| Corte | Qué se puede enseñar | Criterios | Depende de |
|---|---|---|---|
| 1. Dependencias y workflow semanal | Una ejecución manual en Actions en verde y, si hay datos, su commit desplegado. | CA36–CA39 | — |
| 2. Aviso de datos parados | `freshness.py` con tests y como último paso del workflow. | CA40 | corte 1 |
| 3. Enriquecimiento mensual | Ejecución manual de `refresh-sources.yml`. | CA41 | corte 1, P1, P2 |
| 4. Caché y documentación | `curl -sI` anotado, `_headers` si hace falta, README. | CA42, CA43 | — |
| 5. Continuidad entre módulos | `last-view.ts` y enlaces de la barra y el logo que restauran la última vista; comprobado en el navegador (Playwright) en local. | CA44–CA46 | — |

Cada corte con commit propio y revisión de censor; minos al final. CA37 y CA41 solo se pueden comprobar en GitHub después del push, así que la verificación final de esos cortes es la ejecución manual del workflow tras subirlo.

### 13.5 Riesgos

| Riesgo | Probabilidad | Plan |
|---|---|---|
| GitHub desactiva los workflows programados de un repo público tras 60 días sin actividad | Media (si hay pausa entre temporadas o Almanac se para) | Los commits del bot cuentan como actividad. Si llega el aviso de desactivación por correo, se reactiva con un clic. Se anota en el README. |
| Un push hecho con `GITHUB_TOKEN` no dispara otros workflows | Baja | Cloudflare Pages despliega con su app de GitHub, no con un workflow, así que no le afecta. Se comprueba en CA37. |
| UFC-Almanac deja de actualizarse o cambia su formato | Media | `validate` impide publicar (CA39) y `freshness` avisa a las 5 semanas (CA40). Alternativa ya anotada en §8: `neelagiriaditya/ufc-scraper`. |
| `kagglehub` exige credenciales en CI aunque los datasets sean públicos | Media | P1: secrets `KAGGLE_USERNAME` y `KAGGLE_KEY` en el repositorio, nunca en archivos. |
| Los parquet no son idénticos byte a byte entre versiones de pyarrow y generan commits sin cambios reales | Baja (versiones fijadas) | La condición de commit mira `web/public/data` y `data/`. Si aparecen commits vacíos de contenido, se compara solo `web/public/data/meta.json` + `index.json`. |
| `champions.csv` se queda desfasado tras un cambio de título | Alta con el tiempo | Manual, fuera de alcance (§13.2). P4 decide si `freshness` avisa también por su antigüedad. |

### 13.6 Preguntas abiertas

- [x] P1. ¿Funciona `kagglehub` sin credenciales en Actions? · se comprueba en el corte 3; si no, Piero crea el token de Kaggle y los secrets · Piero. Resultado 2026-11-29: en local `kagglehub` descarga los dos datasets públicos sin credenciales (no hay `~/.kaggle`); el workflow no pasa secrets. Se confirma en la primera ejecución de `refresh-sources.yml`.
- [x] P2. Enriquecimiento mensual: ¿commit directo en `main` si todo pasa (propuesta: sí, mismo criterio que el semanal, porque así no depende de Piero) o pull request para revisarlo a mano? · Piero, 2026-11-29: **commit directo** en `main`.
- [x] P3. ¿Martes 06:00 UTC (01:00 del martes en Perú) sigue valiendo para la semanal, sabiendo que Almanac suele actualizarse tras el evento del sábado? · Piero, 2026-11-29: **sí**, martes 06:00 UTC.
- [x] P4. ¿Avisar también si `champions.csv` lleva más de N días sin tocarse? Propuesta: no; los títulos cambian pocas veces al año y el aviso se volvería ruido · Piero, 2026-11-29: **no**.

## 14. Ampliación v0.11: Vista de pelea (2026-12-02)

Origen: §11.2, «Vista de pelea» (Piero, 2026-11-27). Decisiones de Piero del 2026-12-02: página estática por pelea, las cuatro secciones, y entrada desde el diálogo y desde el historial del perfil. El diálogo de pelea (rediseñado el 2026-12-02, commit `4adbd78`: cara a cara, Betting/Striking/Grappling con barras, 640 px, hoja inferior en móvil) se queda como resumen. Estado: **construida con `/minerva` (2026-12-02), 5 cortes; minos SIN BLOQUEANTES.**

**Datos disponibles por pelea** (`data/processed/fights.parquet`, una fila por lado, 7.750 `fight_id` con exactamente 2 filas, todas desde 2010-01-02): fecha, división, resultado, método y detalle, asalto, tiempo del asalto, tiempo de pelea, cuotas de ambos, probabilidad justa, título y las 16 estadísticas por lado. **No hay:** nombre del evento ni lugar, asaltos programados (3 o 5), estadísticas por asalto, zona del golpe ni tiempo de control. No se inventan.

### 14.1 Qué entra

| # | Pieza | Definición |
|---|---|---|
| 1 | Id de pelea en los JSON | `pipeline/export.py` añade `id` (el `fight_id` de 12 hex) a cada pelea de `fighters/<slug>.json`; `Fight` en `web/src/lib/data.ts` gana `id: string`. Los dos lados de una pelea comparten `id`. El límite de 50 KB de `validate.py` sigue (hoy el mayor, `jim-miller`, pesa 27 KB). Tests: cada `id` aparece en exactamente dos fichas, con `opponent_slug` cruzados y la misma fecha. |
| 2 | Página `/fights/<id>/` | `web/src/pages/fights/[id].astro`, estática. `getStaticPaths` lee una vez todas las fichas de `public/data/fighters/` y agrupa por `id` (dos lados: `a` = el lado con `result` W, o el de slug menor si D/NC, para que la URL y el orden no dependan de desde dónde se llega). Unas 7.750 páginas más; build objetivo < 60 s. `<title>`: «A vs B · 12 Mar 2024 · UFC Fighter Compare»; meta description con resultado, método y división. Se añaden al `sitemap.xml.ts` (hoy solo lee `index.json`), que reutiliza el mismo módulo con caché que agrupa las fichas para `getStaticPaths` (`web/src/lib/fights-build.ts`, solo build). |
| 3 | Cabecera | El cara a cara del diálogo (meta, nombres en sus colores con A rojo y B azul, resultado y método en el centro, chips) como `<h1>`, con enlaces a los dos perfiles y a la comparación `/?a=&b=`. Se extrae de `fightDetail` una función común que recibe el nivel del título (`h1` en la página, `h2` con `id="dlg-title"` en el diálogo) y si lleva botón de cierre (solo el diálogo). |
| 4 | Result | Método y detalle; barra de asaltos con el asalto y el minuto del final marcados; tiempo de pelea. **Asaltos programados** (no hay dato): 5 si es pelea por el título o si `round > 3`; si no, 3. Con `round` nulo, sin barra. |
| 5 | Betting | Cuotas de ambos, probabilidad justa como barra partida rojo/azul, retorno sobre 100 de cada lado. Cada cuota y su retorno se muestran si existen («—» si no); sin `implied_prob_fair` no hay barra; «No odds» solo si faltan las dos cuotas (hoy 13 peleas tienen una sola). |
| 6 | Striking | Por peleador, una dona de dónde conectó los golpes significativos: distancia (= `sig_landed − clinch − ground`), clinch y suelo; debajo conectados, intentados, precisión y knockdowns. «No data» si `stats` es nulo o son nulas `sig_landed`, `clinch` o `ground` (hoy no ocurre en el parquet: se comprueba con un fixture en los tests). |
| 7 | Grappling | Derribos conectados/intentados y su precisión, veces derribado e intentos de sumisión, en espejo. «No data» si `stats` es nulo o son nulas `td`, `td_attempted`, `taken_down` y `sub_att` en los dos lados; si falta solo un lado, ese lado muestra «—» (fixture como en #6). |
| 8 | Contexto de carrera | Por peleador, sus 2 peleas UFC anteriores y 2 posteriores a esta (menos si no existen), con resultado, rival, método y fecha; cada fila enlaza a su `/fights/<id>/`. Si no hay anteriores o posteriores, la columna lo dice con «First fight on record (since 2010)» o «Latest fight». |
| 9 | Misma cartelera | Las otras peleas de la misma fecha («Same night», no «evento»: se deduce por fecha; mediana 12 peleas por fecha, máximo 25), primero las de título y luego por división en este orden fijo: Heavyweight, Light Heavyweight, Middleweight, Welterweight, Lightweight, Featherweight, Bantamweight, Flyweight, Women's Featherweight, Women's Bantamweight, Women's Flyweight, Women's Strawweight, Catch Weight y sin división; desempate por `id` (no hay orden de cartelera en los datos); cada una enlaza a su vista. |
| 10 | Entradas | El diálogo añade el botón «Full fight view» → `/fights/<id>/`. En `/fighters/<slug>/`, cada fila de `corner.history` pasa a ser un enlace `<a href>` a la vista, **sin** `data-fight` ni `aria-haspopup` (si los conservara, `dialog.ts:17` abriría también el diálogo). En el perfil, los cuadros de `corner.record` y los puntos del gráfico de carrera siguen abriendo el diálogo (que ofrece «Full fight view»). En la comparación (historial, también su cara trasera «alike», cuadros y gráficos) y en grupos, todo sigue abriendo el diálogo (P2). §3.2 (`corner.history`, `fight.dialog`) se actualiza. |
| 11 | Gráficos sin ECharts | Dona y barras con SVG o CSS generados en el build: la página no carga ECharts ni JS de gráficos. |

### 14.2 Fuera de alcance

- Estadísticas por asalto, mapa de golpes, tiempo de control, nombre o lugar del evento (no hay fuente; §11.2).
- Exportar imagen desde la vista de pelea.
- Peleas anteriores a 2010 o fuera de la UFC.
- Comparar los perfiles «tal como estaban» en la fecha de la pelea.

### 14.3 Criterios de aceptación v0.11

- [x] CA47. Dado `python -m pipeline.build`, cada pelea de cada `fighters/<slug>.json` tiene `id`; cada `id` aparece en exactamente dos fichas con fechas iguales y slugs cruzados; ninguna ficha pasa de 50 KB; el build sigue siendo determinista.
- [x] CA48. Dado `npm run build`, existe `/fights/<id>/` para los 7.750 ids, y `sitemap.xml` los incluye; el build termina en menos de 60 s en la máquina de Piero.
- [x] CA49. Dada una pelea con estadísticas y cuotas, la vista muestra las cabeceras y secciones #3–#9 con los valores del parquet (comprobado a mano contra el parquet en 2 peleas: una por título a 5 asaltos y una decisión a 3). Dada una pelea sin cuotas, Betting dice «No odds»; con una sola cuota, se ve esa y «—» en la otra, sin barra. Con un fixture sin estadísticas, Striking y Grappling dicen «No data».
- [x] CA50. Llegando a la misma pelea desde el perfil de cada peleador, la URL y la disposición (A a la izquierda) son las mismas.
- [x] CA51. Contexto: las peleas anteriores/posteriores son las del peleador en orden de fecha alrededor de esta; con su primera pelea registrada (desde 2010) o su última, la lista lo refleja sin huecos y con el texto de #8. Same night sigue el orden fijo de #9. Misma cartelera: lista todas las otras peleas de la fecha y ninguna de otra.
- [x] CA52. El diálogo tiene «Full fight view»; en el perfil, el historial enlaza a la vista (navegable con teclado, abre en pestaña nueva con clic medio); sin abrir también el diálogo; en el perfil, los cuadros del récord y el gráfico de carrera, y en la comparación y en grupos el historial, los cuadros y los gráficos siguen abriendo el diálogo.
- [x] CA53. La vista se ve bien a 1280 y 390 px (sin desbordes ni solapes; revisión de linceo) y no carga ECharts.

### 14.4 Cortes

| Corte | Qué se puede enseñar | Criterios | Depende de |
|---|---|---|---|
| 1. Id en los datos | `id` en las fichas, tests del pipeline. | CA47 | — |
| 2. Página y cabecera | `/fights/<id>/` con cabecera, Result y Betting; sitemap. | CA48, CA50, parte de CA49 | corte 1, P1 |
| 3. Striking y Grappling | Donas y espejo. | CA49 | corte 2 |
| 4. Contexto y cartelera | Listas enlazadas. | CA51 | corte 2 |
| 5. Entradas | Botón del diálogo y enlaces del historial del perfil. | CA52, CA53 | cortes 2–4 |

Cada corte con commit propio y revisión de censor; minos al final. Toda decisión visual (disposición, colores de la dona, tamaños) se enseña a Piero antes de aplicarla.

### 14.5 Riesgos

| Riesgo | Probabilidad | Plan |
|---|---|---|
| Asaltos programados mal deducidos: una estelar sin título a 5 asaltos que acabó antes del 4.º se pinta con 3 | Media (418 peleas sin título pasaron del 3.er asalto; las que acabaron antes no se distinguen) | Regla de #4 y nota «Scheduled rounds inferred» bajo la barra. |
| El build crece de ~2.300 a ~10.000 páginas y se alarga | Ocurrió (57–66 s en el corte 5) | Leer las fichas una vez (caché en el módulo). Causa principal: `inlineStylesheets: "always"` metía 68 KB de CSS en cada página (87 KB por pelea, ~900 MB desplegados). **Decisión de Piero (2026-12-02): CSS externo** (`inlineStylesheets: "never"`): 44 s, 18 KB por pelea; la exportación de imagen sigue leyendo las fuentes de la hoja externa. |
| «Misma cartelera» mezcla dos eventos el mismo día | Baja | Se titula «Same night», no «evento». |
| Las URL `/fights/<id>/` cambian si cambia el `fight_id` | Media: es un hash de fecha y nombres (`pipeline/data.py:91`), así que una corrección del nombre en la fuente cambia la URL | Se acepta (la pelea sigue enlazada desde los perfiles); un test fija el id de una pelea conocida para detectar cambios del algoritmo. |

### 14.6 Preguntas abiertas

- [x] P1. Disposición de la página (Piero, 2026-12-02: **sí**, se enseña boceto en el corte 2): propuesta, cabecera a todo el ancho; debajo dos columnas en escritorio (izquierda Result y Betting; derecha Striking y Grappling), luego Contexto de carrera en dos columnas espejo (A | B) y Same night a todo el ancho; en móvil, una columna en ese orden. Se enseña con boceto en el corte 2 · Piero.
- [x] P2. ¿El historial de la comparación (`/`) también enlaza a la vista, o sigue con el diálogo? · Piero, 2026-12-02: **diálogo** (se sigue comparando; «Full fight view» lleva a la vista).

## 15. Ampliación v0.12: categorías en Groups (2026-12-18)

Origen: Piero, 2026-12-18. Aprobado: **opción A** (perfiles promedio como miembros del grupo, no «añadir en bloque»); categorías división, arquetipo, disciplina y campeones; **subir el límite** de miembros; categoría con monograma o icono en lugar de la foto y borde punteado. Estado: **construida con `/minerva` (2026-12-18), cortes 1, 2, 3, 4a y 4b; minos SIN BLOQUEANTES.** Previo (commit 5f481b5): tarjetas del directorio al final de Groups, esqueleto por debajo de 2 miembros y cabeceras de Fighters y Groups retiradas.

**Datos disponibles:** el cliente solo tiene por peleador `directory.json` (SLpM, TDAvg, Finish, índice) y su ficha completa bajo demanda. Un promedio de las 8 métricas, sus percentiles, métodos o duración no se puede calcular en el cliente sin descargar ~2.300 fichas: se precalcula en el pipeline.

### 15.1 Qué entra

| # | Pieza | Definición |
|---|---|---|
| 1 | `groups.json` | `pipeline/export.py` escribe `web/public/data/groups.json`: un perfil por categoría con `id`, `kind` (`division`, `archetype`, `discipline`, `belt`), `label`, `n` (peleadores que cuentan), `career` (media de las 8 métricas), `percentiles` `{global, division}` (media de los percentiles de los miembros; `division` solo en categorías de división), `wins_by`/`losses_by` (sumas), `duration` (misma forma que la ficha, sobre las peleas de los miembros), `finish` = (KO/TKO + SUB) / victorias **sobre las sumas** (no media de los `finish` individuales), `sl`/`td` para la tarjeta, `division` (la división en `div:`; `null` en el resto) e `initials`. `duration` cuenta cada pelea **una vez por miembro** (una pelea entre dos lightweights entra dos veces en `div:lightweight`), siempre sobre todas las peleas desde 2010 (sin periodo), y añade `r1_pct` (% terminadas en el 1.er asalto). Miembros: la población de percentiles (`percentile_population`, ≥ 3 peleas UFC y métricas). Cinturones: miembro de `belt:<tipo>` = tiene al menos un cinturón de ese tipo (un peleador puede estar en `belt:champion` y `belt:former`). Solo se publican categorías con `n ≥ min_n` (parámetro, 5 en el build). **Ids:** `<prefijo>:` + `slugify(label)` de `pipeline/data.py` (`div:womens-strawweight`, `disc:bjj`, `belt:interim`); un test fija los ids de hoy para que no cambien entre builds. **Iniciales** (tabla cerrada; un test comprueba que no se repiten): divisiones FLY, BW, FW, LW, WW, MW, LHW, HW, CW y W-SW, W-FLY, W-BW, W-FW; arquetipos STR, GRP, BAL; disciplinas BJJ, BOX, MT, WR, KB, KAR, JUD, SAM, KF, TKD; cinturones CH, INT, FMR. `members`: los miembros como posiciones en `index.json` (mismo build, enteros), ordenados por índice compuesto descendente y desempate por nombre; `len(members) == n`. Determinista; tamaño objetivo < 60 KB. |
| 2 | Tipos y carga | `GroupProfile` en `web/src/lib/data.ts` y `loadGroups()` con una promesa memorizada (caché en memoria como `loadFighter`). Se carga en `/groups/` solo al abrir la pestaña Categories o si la URL trae una categoría: un elemento de `?f=` con prefijo `div:`, `arch:`, `disc:` o `belt:` es una categoría, y si hay alguno se espera a `loadGroups()` antes de `parseGroup`. Si la carga falla: aviso «Categories could not load» y las categorías se quitan de la lista. Un miembro es `Fighter | GroupProfile` (discriminado por `kind`); `groupPopulation`, `groupPcts`, la tarjeta y `drawCharts` (Methods y Fight length) aceptan los dos. |
| 3 | URL | `?f=` admite slugs e ids de categoría mezclados (`?f=islam-makhachev,div:lightweight`). `parseGroup` valida ambos; un id desconocido (o una categoría que dejó de publicarse por `n < min_n`) da «Category not found: …». Sin duplicados. |
| 4 | Límite | ~~`MAX_GROUP` = 15~~ → **sin límite** (P7, ver #12); se retira «Up to …». Paleta: `GROUP_COLORS` pasa a 15 colores distintos entre sí y de los de las esquinas (P2): los 4 actuales primero, para que los grupos existentes no cambien de color; textos «Up to 15». |
| 5 | Selector | El selector «Add fighter» gana dos pestañas, **Fighters** y **Categories**. Categories lista las categorías por tipo (Division, Archetype, Discipline, Belt) con su `n`; filtro por texto; teclado igual que el de peleadores. |
| 6 | Tarjeta de categoría | Misma tarjeta `.grp__card` con borde punteado; en lugar de la foto, las iniciales de la categoría (P3: «LW», «GRP», «CH»); nombre, «N fighters» y los 3 stats (`sl`, `td`, `finish`). Botón × igual. Sin enlace (no hay página de categoría). `document.title` usa la etiqueta de la categoría como un nombre más. |
| 7 | Radar y tabla | La categoría es un polígono y una columna más con sus percentiles medios; la tabla muestra el valor medio y «avg» en la cabecera. Compite en «best per row». Población: si todos los miembros con datos son de la misma división (una categoría cuenta como su `division`; arquetipo, disciplina y cinturón, con `division` nulo, fuerzan globales), percentiles de división; si no, globales (regla actual de `groupPopulation`). Si se usan percentiles de división y hay una categoría de división, bajo la tabla: «Division average: its percentiles sit near 50 by definition». |
| 9 | Miembros de la categoría | *(v0.12.1: filas sustituidas por tarjetas en el carrusel, ver #13.)* La tarjeta de categoría lleva «See N fighters», que abre la lista de sus miembros (P5) en el orden de `members`: nombre, división, récord (de `index.json`, ya cargado) y dos acciones por fila: añadir al grupo (misma lógica y avisos que el selector) y abrir el perfil. Filtro por texto; con muchas filas se pinta por tandas para no bloquear. Teclado: la lista se recorre con Tab y se cierra con Escape o con el mismo botón, devolviendo el foco al botón. |
| 10 | Categoría sola = sus peleadores | Si el grupo tiene **una sola categoría y ningún otro miembro**, radar, tabla y gráficos comparan a sus miembros como peleadores individuales (en el orden de `members`); la tarjeta de la categoría sigue siendo una sola y una nota encima del radar lo dice: «Showing the N fighters of <label>». La URL no cambia (`?f=belt:champion`). Con otro miembro cualquiera, la categoría vuelve a ser su promedio (#7, #8). |
| 11 | «Add all N» | En la banda de miembros del carrusel (#13; antes, el panel de #9), botón «Add all N fighters»: añade al grupo, como peleadores individuales y en el orden de `members`, los que no estén ya; anuncia en `#live` cuántos entraron. |
| 13 | Miembros como tarjetas (v0.12.1) | Piero, 2026-12-18: el desplegable «See N fighters» abre los miembros **como tarjetas del directorio dentro del mismo módulo Fighters** (sustituye a las filas del panel de #9; se mantienen filtro por texto, orden de `members`, un desplegable abierto a la vez, Escape y foco, y «Add all»). La tarjeta es la del directorio (`/fighters/`: foto fundida, nombre, división, récord, badges, SLpM/TDAvg/Finish), con la función de tarjeta compartida entre las dos páginas en lugar de duplicarla, más dos acciones: «Add» (misma lógica y avisos) y el enlace al perfil en el nombre; un miembro ya en el grupo muestra «In group» desactivado. Datos de `directory.json` (`loadDirectory()`, al abrir el desplegable). 24 tarjetas por tanda y «Show more» al final. **Carrusel** (Piero, 2026-12-18): el módulo Fighters pasa a ser el carrusel del directorio (flechas y barra de progreso); en él conviven los peleadores sueltos, las tarjetas de categoría y, al desplegar una, sus miembros justo después de ella dentro de una banda común con el color y la etiqueta de la categoría; se retiran las tarjetas compactas de #12. |
| 12 | Grupos grandes | Sin límite de miembros (P7). Las fichas se cargan con concurrencia limitada (8 a la vez) y un aviso de progreso «Loading 37 / 259 fighters» si son más de 15; un render más nuevo cancela el anterior (patrón `renderId`). Colores: los 15 de la paleta y, desde el 16.º, tonos generados (ángulo áureo en OKLCH, misma luminosidad); se acepta que no todos se distingan y por eso: radar sin relleno y con línea fina a partir de 16 miembros, y el polígono se resalta al pasar por su tarjeta, su columna de la tabla o su fila del panel. La tabla mantiene una columna por miembro con scroll lateral y la primera columna fija. Las líneas de media de Performance, Betting returns y Fight length solo se dibujan con hasta 4 miembros (con más se apilan las etiquetas; la media sigue en el tooltip). ~~Las tarjetas a partir de 16 miembros pasan a una rejilla compacta~~ (v0.12.1: retirada; el carrusel de #13 aguanta cualquier número). |
| 8 | Gráficos | Methods y Fight length incluyen la categoría. Con al menos una categoría en el grupo, **los dos pasan a porcentajes** para todos los miembros (Methods: % de victorias y de derrotas por método; Fight length: % de peleas por tramo), porque una división suma miles de peleas frente a decenas de un peleador; sin categorías siguen en conteos como hoy. La categoría ignora el periodo del bloque (siempre todas sus peleas) y lo dice una nota cuando el periodo no es «todo»: «Categories always use all fights since 2010». En la tabla de Fight length, «Finished in round 1» de la categoría sale de `r1_pct`. Performance y Betting returns son pelea a pelea: la categoría no se dibuja y el bloque lo indica con una nota («Categories are averages: not shown in per-fight charts»). |

### 15.2 Fuera de alcance

- Añadir en bloque los N mejores de una categoría (opción B).
- Categorías combinadas (p. ej. «Grapplers de Lightweight») y top N por índice.
- ROI agregado de una categoría.
- Categorías en la comparación `/` o en el directorio.

### 15.3 Criterios de aceptación v0.12

- [x] CA54. Dado `python -m pipeline.build`, `groups.json` existe, es determinista, pesa < 60 KB y cada perfil cumple: `len(members) == n`, cada posición existe en `index.json` y el orden es el de #1; `n` = número de miembros de la población en esa categoría; `career` y `percentiles` son la media de los miembros (test con fixture de 3 peleadores y `min_n=1`); `wins_by` es la suma; `finish` sale de las sumas; con `min_n=5` esa categoría no se publica; los ids y las iniciales son los de #1 y no se repiten.
- [x] CA55. `?f=islam-makhachev,div:lightweight,arch:grappler` se abre con los tres miembros; un id de categoría inválido muestra el aviso y se quita de la URL; no hay recorte por número de miembros.
- [x] CA56. Desde la pestaña Categories se añade y quita una categoría con ratón y con teclado; la tarjeta se distingue de un peleador (borde punteado, sin foto).
- [x] CA59. Desde una tarjeta de categoría, «See N fighters» lista exactamente sus `n` miembros en orden de índice; desde la lista se añade un peleador al grupo (con aviso si ya está) y se abre su perfil, con ratón y con teclado; Escape cierra y devuelve el foco.
- [x] CA57. Radar, tabla, Methods y Fight length dibujan la categoría (Methods y Fight length en porcentajes cuando hay alguna, con la nota de periodo si aplica); Performance y Betting returns la omiten con la nota; con solo categorías (≥ 2) el bloque funciona y los gráficos pelea a pelea quedan como esqueleto.
- [x] CA60. `?f=belt:champion` sola muestra a sus 11 campeones en radar, tabla y gráficos, con la nota de #10; añadir otro miembro la devuelve a promedio. «Add all» añade a todos los que faltan (sin duplicados) y el grupo resultante (p. ej. 113 de `belt:former`) carga con el aviso de progreso, sin bloquear la página ni errores de consola.
- [x] CA58. Con 15 miembros, el radar sigue legible y las tarjetas no se desbordan a 1280 y 390 px (linceo); sin errores de consola; pytest, ruff, tsc y build pasan.

### 15.4 Cortes

| Corte | Qué se puede enseñar | Criterios | Depende de |
|---|---|---|---|
| 1. Datos | `groups.json` y tests del pipeline. | CA54 | — |
| 2. URL y límite | `?f=` con categorías, 15 miembros y colores. | CA55 | corte 1, P1, P2 |
| 3. Selector y miembros | Pestaña Categories (#5); `members` en `groups.json` (#1) y lista «See N fighters» (#9). | CA56, CA59 | corte 2, P3, P5 |
| 4a. Grupos grandes | Sin límite, carga por tandas con progreso, colores generados, radar fino, tarjetas compactas, «Add all» (#11, #12). | CA55, CA60 (parte «Add all») | corte 3, P7 |
| 4b. Radar, tabla y gráficos | Categoría en radar, tabla, Methods y Fight length; nota en los pelea a pelea; categoría sola = sus peleadores (#10). | CA57, CA58 | corte 3 |

Cada corte con commit propio y revisión de censor; minos al final. Las decisiones visuales se enseñan a Piero antes de aplicarlas.

### 15.5 Riesgos

| Riesgo | Probabilidad | Plan |
|---|---|---|
| Los percentiles de división de una categoría de división son ~50 por construcción | Segura | En una categoría de división se usan los percentiles **globales** salvo que todo el grupo sea de esa división; entonces, la nota de #7. |
| Una media esconde la dispersión (una división tiene estilos opuestos) | Media | La tarjeta y la tabla dicen «avg» y `n`; la dispersión queda fuera de alcance. |
| Grupos de cientos (`arch:balanced` = 860): cientos de fichas (~10–20 MB) y un radar ilegible | Alta | #12: carga por tandas con progreso y cancelación, radar fino con resaltado, tarjetas compactas. Si aun así no se usa bien, Piero decide un tope. |
| Con 10–15 polígonos el radar se vuelve ilegible y la tabla, ancha | Alta | Relleno tenue y resaltado al pasar a partir de 16 miembros (#12); la tabla ya hace scroll lateral; se valida en CA58. Si no basta, Piero decide bajar el límite a 10. |
| Disciplinas con muy pocos peleadores | Media | Solo se publican categorías con `n ≥ 5`. |

### 15.6 Preguntas abiertas

- [x] P1. Límite de miembros · Piero, 2026-12-18: «hasta 10/15» → 15; **sustituida por P7**.
- [x] P7. Piero, 2026-12-18 (tras ver que `belt:champion` sola no mostraba nada): **C** (categoría sola = sus peleadores, y «Add all») y **sin límite** de miembros. Mitigaciones en #12.
- [x] P2. Colores · Piero: «solamente que difieran» → paleta de 15 distinguibles entre sí sobre fondo oscuro, sin acercarse al rojo y azul de las esquinas; se comprueba con el validador del skill `dataviz`.
- [x] P3. Tarjeta de categoría · Piero: **iniciales**.
- [x] P6. Piero, 2026-12-18: quería ver a los peleadores de la categoría, no solo la media → se mantiene A (promedio) y se añade la lista de miembros (#9); «añadir en bloque» sigue fuera de alcance.
- [x] P5. Lista de miembros · Piero, 2026-12-18: **panel desplegado bajo las tarjetas** (uno abierto a la vez; el botón alterna «See N fighters» / «Hide fighters» con `aria-expanded`; altura máxima con scroll interno para no empujar la página sin límite).
- [x] P4. Methods y Fight length en porcentajes cuando hay alguna categoría (hallazgo del pez dorado) · Piero, 2026-12-18: **sí**.

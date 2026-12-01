# Orden «Actualizar todo»: revisión completa de una compañía

Estas instrucciones las sigue la orden **«Actualizar todo»** (por ejemplo: «Actualiza todo de AMZN» o «Actualiza todo de todas las compañías»).
A diferencia de la «Revisión tras resultados» (`INSTRUCCIONES.md`), que solo mira la última nota de resultados, esta orden repasa **las 10 pestañas** con todo lo publicado desde la última revisión: 10-K, 10-Q, 8-K, presentaciones, prensa financiera y sectorial, y redes sociales.

El resultado es siempre una **propuesta** en `propuestas/<T>.json`; tú **nunca** escribes en `analysis/` ni en `data/`. Después se sigue `INSTRUCCIONES.md`, apartado 8: cada cambio lleva `tipo` (`"hecho"` o `"criterio"`), un segundo agente verifica los hechos y `scripts/aplicar_cambios.py` aplica solo los verificados. En la orden «Actualizar todo», pedida por el usuario, la propuesta es `urgente: true`: el criterio le llega en el momento, sin esperar al sábado.

## 0. Alcance y punto de partida

- Compañías: las que pida el usuario; «todas» = todas las **activas** de `companies.json` (las que no tienen `archivada`), una detrás de otra, con un commit por compañía (así el avance no se pierde si algo falla).
- Ventana de revisión: desde `analysis/<T>.json → meta.asOf` hasta hoy. Si `asOf` falta o tiene más de 6 meses, usa los últimos 6 meses.
- Si ya existe `propuestas/<T>.json` (por ejemplo, una revisión tras resultados sin aplicar), **intégrala**: conserva sus cambios salvo los que mejores con información más reciente, y une sus `fuentes`.

## 0 bis. Compañías nuevas o reactivadas: el mismo nivel desde el primer día

Una compañía que entra en la lista (`companies.json → alta`, puesta por el workflow «Añadir compañía») o que vuelve tras estar archivada (`reactivada`) tiene que quedar **con la misma calidad que las que ya se siguen**. Si su fecha de `alta` o `reactivada` es posterior a `propuestas/_estado.json → repaso_completo.<T>` (o no hay), la revisión de la mañana le hace, ese mismo día y antes que nada:

1. **Configuración** (en `companies.json`, solo estos campos de esa compañía; fuera del alta o la reactivación, la tarea solo toca `webs_oficiales`, en el repaso semanal: apartado 7.3): `webs_oficiales` (productos, relación con inversores, día del inversor, blog técnico, casos de clientes, pipeline; compruébalas con WebSearch y WebFetch, y al día siguiente mira en `lecturas/_estado.json` que el robot las descarga; si una sigue fallando, añádele `"alternativas": [<otras páginas oficiales con el mismo contenido>]`), `newsroom` (feed RSS de la sala de prensa, o `gnews:site:<dominio>` si no tiene), `medios` sectoriales (ids de `fetcher/news.py`), `alias` si se la conoce por otros nombres, y `repaso` si falta (el día con menos compañías activas). Conserva el formato de una compañía por línea (`fetcher/add_company.py → dump_companies`).
2. **Repaso completo de las 10 pestañas** con este documento (apartados 1 a 4) y el apartado 7.1 (fuentes del repaso): ventana de 6 meses en una compañía nueva; desde `archivada.desde` (o `meta.asOf`) en una reactivada, revisando todo lo publicado mientras estuvo archivada. En una reactivada, conserva el análisis y los supuestos del usuario y actualiza lo que haya cambiado.
3. **Auditoría oficial** (`INSTRUCCIONES.md`, 8.7), calidad del dato (8.2) con todos sus avisos, y la verificación independiente de todo (8.5).
4. **Consenso de analistas** en `manual/<T>.json` (5 bis) y, si hay resultados recientes, la traducción de la nota (5).
5. Los supuestos del DCF los pone el usuario: deja el punto de partida automático y, en el `resumen`, una línea con los datos que necesita para fijarlos (ingresos, márgenes, crecimiento guiado, consenso).

La propuesta es `urgente: true` (le llega ese día), `alcance: "completa"`, `motivo` «Alta de <nombre>» o «Reactivación de <nombre>». Al terminar, anota `propuestas/_estado.json → repaso_completo.<T> = {fecha, motivo: "alta" | "reactivada"}`. Commit: `Alta completa: <T>` o `Reactivación completa: <T>`.

**Compañías archivadas** (`archivada: {desde, motivo}`): no se revisan, no se proponen cambios ni se aplican; su propuesta y su cola se quedan como estaban hasta que vuelva.

Lee antes de buscar nada fuera:

| Archivo | Qué te da |
|---|---|
| `analysis/<T>.json` | El análisis actual: lo que hay que revisar campo a campo |
| `data/<T>.json` | Cifras oficiales ya calculadas (`resultados`, `balance`, `segmentos`, `vencimientos_deuda`), `ultimo_informe` y `ultimo_8k_resultados` (con enlaces), `riesgos_10k` (riesgos nuevos o eliminados entre 10-K), `directivos` (formularios 4), `precio`, `consenso_automatico`, `resultados_previstos`, `noticias` (hasta 30 titulares con sentimiento: Finnhub, Marketaux, Google News —titulares de Reuters, Bloomberg, FT, WSJ, Expansión, Cinco Días…—, Seeking Alpha, medios sectoriales y agencias), `redes.stocktwits` (porcentaje de mensajes alcistas), `peers` y `avisos` |
| `manual/<T>.json` | Precios objetivo (media, rango e historial) y estimaciones introducidos a mano |
| `companies.json` | `medios` sectoriales y `alias` de la compañía |
| `seguimientos.json` | Hechos que el usuario vigila (p. ej. préstamo del DOE a Vistra) |
| Doc del proyecto `claude/fuentes-de-prensa.md` | Qué webs se leen bien, en parte o no se pueden leer |

## 1. Fuentes, por orden de autoridad

1. **SEC (oficial).** Último 10-K: Item 1 (negocio, clientes de más del 10%, competencia, empleados), Item 1A (riesgos), Item 7 (MD&A). Último 10-Q: MD&A y Part II Item 1A (riesgos nuevos). Todos los 8-K de la ventana: 2.02 (resultados), 5.02 (cambios en la dirección), 1.01 (contratos relevantes), 7.01/8.01 (otros hechos). Último DEF 14A (proxy): retribución, voto, consejo. Si sec.gov no es accesible desde tu entorno, usa el mismo documento en la web de relación con inversores de la compañía y las cifras de `data/<T>.json`.
2. **La compañía.** Web de relación con inversores (`sources.ir`): nota de resultados, presentación, día del inversor. Transcripción de la llamada (The Motley Fool u otra fuente fiable).
3. **Prensa financiera.** Los titulares de `data/<T>.json → noticias` y búsqueda web: Investing (también para los teletipos de Reuters), Yahoo Finance, Seeking Alpha, Barron's, CNBC. Para medios de pago o bloqueados (Reuters, FT, Bloomberg, WSJ, Investing Premium, Expansión, Cinco Días): solo si están disponibles las herramientas del navegador de la app de escritorio con la sesión del usuario iniciada; si no, dilo en el resumen y no los cites.
4. **Prensa sectorial.** Los medios de `companies.json → medios` (Utility Dive, The Next Platform, AdExchanger, Data Center Dynamics…) y datos oficiales del sector cuando aplique (EIA, ERCOT, FERC…).
5. **Redes sociales.** Reddit (subforo de la compañía, r/stocks, r/investing, r/wallstreetbets), X, StockTwits y YouTube (vídeos de los últimos 30 días con muchas visualizaciones). Solo sirven para medir **el tono y los temas de conversación**: nunca salen de aquí cifras, hechos ni cambios en la tesis.

Reglas:

- **No inventes nada.** Toda cifra sale de las fuentes 1–2 o de `data/<T>.json`; la prensa sirve para hechos (contratos, demandas, cambios de directivos) que se puedan citar con enlace y fecha. Si algo no se puede confirmar, no lo incluyas.
- Las cifras de la propuesta deben **coincidir con `data/<T>.json`** cuando existan allí (ingresos, márgenes, caja, deuda). Si la SEC y la prensa discrepan, gana la SEC.
- Estilo de siempre: español claro, frases cortas, cifras en M$ con punto de miles («25.274 M$»), porcentajes con coma («+5,6%»), trimestres como «3T26», fechas como «29-oct-2026».

## 2. Qué revisar en cada pestaña

Propón solo lo que **cambia**. Si un campo sigue siendo correcto, no lo incluyas. Los listados se proponen completos (sustituyen al actual).

| Pestaña | Campos (`analysis/<T>.json`) | Qué comprobar | Fuente principal |
|---|---|---|---|
| **Resumen** | `overview.thesis`, `overview.summary`, `overview.keyFacts`, `overview.catalysts`, `meta.nextEarnings`, `meta.employees`, `meta.asOf` | Tesis con el precio actual; datos clave con las últimas cifras; quita catalizadores ya pasados y añade los nuevos con fecha; próxima fecha de resultados (`data → resultados_previstos.proximos`) | 10-Q/8-K, `data/<T>.json`, IR |
| **Negocio** | `business.model`, `business.customers`, `business.clients` (`nota`, `kpis`…), `business.customerTypes`, `business.segments`, `business.segNote`, `business.quality`, `business.phase`, `business.phaseNote` | Nuevos productos o líneas de negocio, clientes y contratos firmados, cartera de pedidos, concentración de clientes, peso de cada segmento (`data → segmentos`), puntuaciones de calidad (márgenes, conversión en caja) | 10-K Item 1, 10-Q MD&A, 8-K 1.01, notas de prensa |
| **Finanzas** | `fin_manual.q` (solo series que la SEC no publica, p. ej. crecimiento de AWS) | El resto lo pone el robot: no lo toques. Añade el último trimestre a las series manuales con las mismas etiquetas que la SEC | Nota de resultados, presentación |
| **Ventaja competitiva** | `moat.width`, `moat.trend`, `moat.note`, `moat.sources`, `moat.comps` | Cambios en cuota, precios, entrada de competidores, cifras de crecimiento de rivales, amenaza de cada competidor | 10-K (competencia), prensa sectorial, resultados de los rivales |
| **Crecimiento** | `growth.score`, `growth.scoreNote`, `growth.tam`, `growth.guidance`, `growth.drivers` | Guía nueva frente a la anterior; estado de cada motor (`st`, `k`, `impact`); motores nuevos o agotados; tamaño del mercado actualizado | Nota y llamada de resultados, prensa sectorial |
| **Directiva** | `mgmt.people`, `mgmt.note`, `mgmt.scores`, `mgmt.alloc`, `mgmt.vote`, `mgmt.call` | Altas y bajas (8-K 5.02), retribución y voto (DEF 14A), compras y ventas de directivos (`data → directivos`), uso de la caja (recompras, dividendos, capex, M&A), resumen de la última llamada (`{periodEnd, q, date, doc, url, nota, dir, ret, guia, cap}`) | 8-K, DEF 14A, formularios 4, transcripción |
| **Riesgos** | `risks` (`[{n, cat, p, i, note}]`, p e i de 1 a 5) | Riesgos nuevos o eliminados del 10-K/10-Q (`data → riesgos_10k`), demandas, regulación, deuda, concentración; ajusta probabilidad e impacto con hechos | 10-K/10-Q Item 1A, 8-K, prensa |
| **Valoración** | `v.*` (`rev0`, `year0`, `g`, `m1`, `m5`, `capex`, `capex5`, `sbc`, `da`, `tax`, `wacc`, `tg`, `exit`, `eps`, `pe`, `evm`, `scn`), `peers` | Año base y ventas con el último anual o los últimos 12 meses; crecimiento y márgenes según la guía; capex según lo anunciado. Explica cada supuesto. Si los precios objetivo de `manual/<T>.json` están desfasados, actualízalos como indica `INSTRUCCIONES.md`, apartado 5 bis | `data/<T>.json`, guía de la compañía |
| **Veredicto** | `verdict.summary`, `verdict.bull`, `verdict.bear`, `verdict.watch`, y solo si está claramente justificado `verdict.rating`, `verdict.conviction`, `verdict.buyBelow`, `verdict.horizon` | Que encaje con todo lo anterior: los riesgos principales aparecen en «En contra», los motores en «A favor», y el precio de compra es coherente con el DCF | Todo lo anterior |
| **Fuentes** | `sources.docs`, `sources.news`, `social.pulse`, `social.videos`, `social.pulseFuente`, `notes` | Añade los nuevos 10-K, 10-Q, 8-K, presentaciones y transcripciones (`{cat, t, d, u}`); 5–8 noticias de calidad de la ventana (`{t, src, u}`); pulso por red `[{p, s, note}]` con `s` = −1 negativo, 0 neutral, 1 positivo; 3–5 vídeos recientes `{t, u}` | SEC, IR, prensa, redes |

Cierra siempre con `meta.asOf` = fecha de hoy («7-nov-2026»).

## 3. Repaso de coherencia antes de guardar

- Las cifras de `overview.keyFacts`, `business` y `growth` coinciden con `data/<T>.json`.
- Ningún catalizador tiene fecha pasada.
- No propones `v.shares`, `v.cash` ni `v.debt`: salen de la SEC. Los hechos posteriores al último informe van en `ajustes_posteriores` (`INSTRUCCIONES.md`, apartado 8.4).
- Cada riesgo con P×I ≥ 12 aparece en `verdict.bear` o `verdict.watch`.
- `verdict.buyBelow` y `verdict.rating` son coherentes con el valor del DCF y el precio actual (`data → precio.valor`).
- Los seguimientos de `seguimientos.json` de esa compañía están reflejados en riesgos o en «Qué vigilar».

## 4. Formato de `propuestas/<T>.json`

El mismo que la revisión tras resultados, con `alcance: "completa"` y una `fuente` por cambio (la web la enseña junto al «por qué»):

```json
{
  "ticker": "AMZN",
  "creada": "2026-11-07",
  "alcance": "completa",
  "motivo": "Actualización completa (desde el 29-oct-2026)",
  "informe_accn": "0001018724-26-000038",
  "resumen": "Cuatro o cinco frases: qué ha pasado en la ventana, qué cambia en la tesis, qué no se pudo leer y el consenso manual si está desfasado.",
  "fuentes": [{"t": "10-Q 3T26", "u": "https://www.sec.gov/..."}],
  "cambios": [
    {"campo": "growth.drivers", "valor": [], "porque": "AWS acelera al +39%; nuevo motor: Amazon Leo", "fuente": {"t": "Nota de resultados 3T26", "u": "https://…", "d": "29-oct-2026"}}
  ]
}
```

- `informe_accn`: el de `data/<T>.json → ultimo_8k_resultados.accn`.
- Ordena `cambios` por pestaña, en el orden de la tabla del apartado 2.

## 5. Revisión de internet (dentro del repaso semanal de cada compañía)

Desde el 13-nov-2026, para no gastar de más, la tarea programada (martes a viernes; estructura en `TAREA.md`) se reparte así:

- **Lo oficial** (SEC y la compañía), **cada día** de martes a viernes: 8-K de resultados, 10-Q y 10-K, otros 8-K, presentaciones a la SEC, notas de prensa, llamadas con analistas. Es barato. Se hace con `INSTRUCCIONES.md` (apartados 1–7).
- **Lo que se dice en internet** (prensa financiera y sectorial, alertas de Gmail, redes: fuentes 3–5 del apartado 1) va **dentro del repaso semanal a fondo de cada compañía** (apartado 7), una vez por semana, con la ventana desde su repaso anterior (unos 7 días).
- **Alarma diaria** (barata, sin leer internet): `python scripts/senales.py --alarma --json` mira solo `data/<T>.json`. Si una compañía activa tiene una **novedad grave** (movimiento de un día del 10% o más, o un seguimiento con cierre, cancelación o riesgo), ese día tiene una revisión de internet **corta y solo de esa compañía**: la causa del movimiento o del seguimiento (una o dos búsquedas, alertas de Gmail que la nombren y su sala de prensa), y lo que cambie en las pestañas como en el punto 8. Al terminar, `python scripts/senales.py --marcar-alarma <T>` para no repetirla. Unos resultados no son alarma: ya tienen su revisión completa (`INSTRUCCIONES.md`, apartados 1 y 7).

Cómo se hace la revisión de internet:

1. **Qué compañías:** las del repaso semanal de hoy: `python scripts/senales.py --repaso --json` (las activas cuyo `companies.json → repaso` es hoy). Sus `senales` dicen por dónde empezar (movimientos de la cotización ≥ 6 %, titulares con sentimiento muy marcado, notas de prensa y noticias sectoriales, sala de prensa, presentaciones a la SEC, seguimientos, resultados próximos o recientes), pero **todas** se revisan, tengan señales o no.
2. **Ventana:** desde la revisión de internet anterior de cada compañía (la columna «desde»; sin revisión anterior, 7 días).
3. **Alertas de la prensa de pago en Gmail:** busca en el Gmail del usuario (conector de Gmail) los correos de la ventana con `from:(ft.com OR cnbc.com OR marketwatch.com OR marketwatchmail.com OR morningstar.com OR wsj.com OR dowjones.com OR reuters.com OR thomsonreuters.com OR bloomberg.com OR bloombergbusiness.com OR expansion.com OR cincodias.elpais.com OR investing.com OR investingmail.com OR elconfidencial.com) newer_than:8d` (o los días de la ventana). Quédate con los que nombran a la compañía que repasas (nombre, alias o ticker). Si al buscar aparece una alerta grave de **otra** compañía (un cambio de guía, una compra, la salida del consejero delegado), trátala como una alarma (arriba) en vez de esperar a su repaso. Usa titular y resumen de la alerta como fuente («FT, alerta myFT del 13-nov-2026: <titular>» con el enlace del artículo); si la alerta trae el texto completo, mejor. Nunca copies párrafos: resume con tus palabras.
4. **Lista de comprobación por compañía (obligatoria, en este orden; apúntala en el resumen):**
   1. Causa de la señal y de cualquier movimiento de la cotización de un día del 5% o más en la ventana (`historico_precio`).
   2. Sala de prensa o blog de la compañía: titulares de `noticias` con `via` «Sala de prensa de la compañía» (lanzamientos, pruebas de producto, acuerdos, nombramientos). Si la compañía no tiene `newsroom` en `companies.json` o falla en `data/_noticias_estado.json`, busca «<compañía> newsroom» en la web y dilo en el resumen para añadirla.
   3. Todas las presentaciones a la SEC de la ventana: 8-K (`noticias` oficiales), `presentaciones_sec` (formulario 3 de directivos nuevos, 13D, junta, emisiones, OPA, correcciones) y `directivos` (formularios 4: ventas o compras relevantes, sobre todo fuera de plan 10b5-1).
   4. Analistas: titulares de `precio_objetivo` de `senales.py` → `manual/<T>.json` (apartado 5 bis de INSTRUCCIONES.md).
   5. Productos y negocio: lanzamientos, pruebas, precios, clientes y contratos en los titulares de `noticias` (todas las vías: Finnhub, Google News, Seeking Alpha, medios sectoriales).
   6. Competidores y regulación que afecten al MOAT o a los riesgos.
   Si tras la lista no hay novedad material, escribe en el resumen «<T>: sin novedad material (mirado: …)». Cita con el enlace real del artículo: las noticias de Finnhub ya traen `url` resuelta (el de Finnhub queda en `url_finnhub`); si solo hay enlace de Finnhub, busca el artículo en la web y cita ese.
5. **Criba primero, barata:** por compañía, mira `data/<T>.json → noticias` (titulares de la ventana, con sentimiento), `seguimientos.json` y una o dos búsquedas web de noticias de la compañía; añade los medios sectoriales de `companies.json → medios` si los titulares no bastan. Empieza por la causa de la señal (por qué se movió la cotización, qué dice la nota de prensa).
6. **¿Hay una novedad material?** Cuenta como material: un contrato o cliente relevante, un cambio de guía, una compra o venta de negocio, una alta o baja en la dirección, una demanda o decisión regulatoria, un producto importante o una prueba de producto que abra una nueva fuente de ingresos, un movimiento de un competidor que cambie el MOAT, un cambio de recomendación o de precio objetivo de varios analistas, o un movimiento del precio de más del 8% en un día con causa conocida. Si la novedad ya está recogida en `analysis/<T>.json` o en la propuesta pendiente, no cuenta. Si el hecho es oficial (8-K, nota de prensa de la compañía), cítalo con su fuente oficial.
7. **Sin novedad material, no se hace nada** con esa compañía en esta parte (salvo el pulso en redes del punto 9, el precio objetivo del punto 10 y la fecha de revisión: si recorriste la lista de comprobación completa, propón `meta.asOf` con la fecha de hoy como `hecho`, para que la columna «Análisis» de la web enseñe que está revisada).
8. **Con novedad material:** actualiza todo lo que la novedad afecta en las pestañas, no solo los datos: `overview.thesis` (tesis en una línea), `overview.keyFacts` y `catalysts`, `business.*`, `moat.*` (fuentes, competidores, anchura y tendencia), `growth.*` (motores, guía, puntuación), `mgmt.*`, `risks` (añadir, quitar o recalificar), `sources.news`. Cada cambio con `tipo` «hecho» o «texto» según `INSTRUCCIONES.md` 8.1: se aplican solos si pasan la verificación. Los supuestos del DCF y el veredicto se proponen (`tipo` «criterio») y los decide el usuario. `motivo`: «Novedades del <fecha>: <titular corto>».
9. **Pulso en redes y vídeos** (`social.pulse`, `social.videos`, `social.pulseFuente`): para las compañías revisadas, proponlo solo si el tono o los temas han cambiado frente a lo que hay. Las redes solo sirven para el tono: nunca para cifras ni hechos.
10. **Consenso de analistas:** en el repaso de cada compañía (y tras sus resultados), actualiza `manual/<T>.json` como indica `INSTRUCCIONES.md`, apartado 5 bis, si hay titulares en `precio_objetivo` o la cifra tiene más de 7 días.
11. **Propuesta pendiente:** si ya existe `propuestas/<T>.json` (también la creada esa misma mañana con lo oficial), añade los cambios nuevos sin quitar los que ya había (si un campo se repite, gana el más reciente), une las `fuentes`, amplía el `resumen` y pon `creada` con la fecha de hoy.
12. **Marca la revisión:** al terminar, `python scripts/senales.py --marcar <T1> <T2> …` con las compañías repasadas, para que su próxima ventana empiece hoy.
13. El commit va con el del repaso semanal (`Repaso semanal: <T1>, <T2>, <T3>`, apartado 7), incluido `propuestas/_estado.json`. Una alarma: `Alarma: <T> (<causa corta>)`.

## 6. Guardar

1. Si la ventana incluye unos resultados nuevos, traduce también la nota al español (apartado 5 de `INSTRUCCIONES.md`) y actualiza `propuestas/_estado.json → revisado.<T> = {accn, fecha}` para que la revisión de la mañana no repita el trabajo.
2. Valida los JSON (`python -m json.tool propuestas/<T>.json`).
3. Commit en `main`: `Propuesta: <T> actualización completa <fecha>` (en la revisión de internet, el del apartado 5) y push. La web muestra el aviso «Propuesta de actualización» y llega el email.
4. Al terminar, informa al usuario por compañía: número de cambios por pestaña, lo más importante que cambia en la tesis y qué fuentes no se pudieron leer.

## 7. Repaso semanal a fondo por sector (tarea programada: martes a viernes)

Cada compañía **activa** se repasa **a fondo una vez por semana**, el día que marca `companies.json → repaso` (martes a viernes), agrupadas por sector para aprovechar las mismas fuentes sectoriales. Es el momento de mejorar las pestañas más valiosas (**Negocio, MOAT y Crecimiento**) y de poner al día la tesis y los textos del veredicto, aunque no haya noticias.

Reparto actual (1-dic-2026; manda siempre `companies.json`): martes AMZN, GOOGL, AVGO, MRVL (nube, semis e IA); miércoles ORCL, PATH, APP, META (software y publicidad); jueves RDDT, PEP, MRNA, BE (consumo, salud y pilas de combustible); viernes VST, AGX, MLM, AMD (energía, construcción y chips). Las archivadas no se repasan. Las nuevas reciben el día con menos compañías (lo pone el alta; si falta, la tarea, apartado 0 bis). **Tras unos resultados**, la compañía tiene además este repaso completo al día siguiente, sea el día que sea (con los apartados 1–7 de `INSTRUCCIONES.md`). Si el día que toca ya hubo repaso tras resultados en los últimos 3 días, se salta.

El repaso incluye la **revisión de internet de la semana** de esas compañías (apartado 5, puntos 1 a 13) y su consenso de analistas: no hay otra revisión de internet ese día ni el resto de la semana, salvo alarma.

### 7.1 Fuentes del repaso, por orden

1. **Documentos de la SEC** (copias en `lecturas/<T>/sec_*.txt`; último 10-K: Item 1 negocio, clientes, competencia; Item 1A riesgos; último 10-Q y nota de resultados): la auditoría oficial del apartado 8.7 de `INSTRUCCIONES.md`.
2. **Webs oficiales de la compañía** (`companies.json → webs_oficiales`; se leen en `lecturas/<T>/web_*.txt`, que descarga el robot cada noche, y solo si fallan o se quedan cortas, WebSearch del dominio y después WebFetch: `INSTRUCCIONES.md`, 7.5): catálogo de productos y precios publicados, presentación a inversores y día del inversor, cartas a accionistas, blog técnico y de producto, casos de clientes, cartera de productos (pipeline), mapa de activos. Es la mejor fuente para explicar **qué vende, a quién y por qué le compran**: úsala para `business.model`, `business.customers`, `business.customerTypes`, `business.clients`, `business.segNote`, `moat.sources`, `moat.note`, `growth.drivers` y `growth.tam`. Lo que diga la web de marketing («líder», «el mejor») no es un hecho: cita solo productos, funciones, clientes con nombre, cifras publicadas y fechas.
3. **Prensa sectorial y especializada** (`companies.json → medios`, fuentes 3–4 del apartado 1) y los resultados oficiales de los **competidores** (para `moat.comps` y la amenaza de cada uno).
4. **Prensa financiera y alertas de Gmail de la semana** (apartado 5): reacción del mercado, analistas, contratos y novedades que luego se confirman en la fuente oficial.
5. **Redes** (StockTwits, Reddit, X, YouTube): solo el tono, para `social.*`.

### 7.2 Qué se revisa y cómo

- **Negocio:** que el modelo, los productos, los tipos de cliente, los clientes con nombre y los segmentos estén completos y al día con la web oficial y el 10-K. Productos nuevos, retirados o rebautizados; clientes nuevos con nombre; cambios de precios publicados.
- **MOAT:** cada fuente de ventaja con su prueba (dato oficial o hecho citado); cambios en competidores (lanzamientos, precios, cuota publicada); `moat.width` y `moat.trend` se mueven como mucho un punto y solo con un hecho que lo justifique.
- **Crecimiento:** cada motor (`growth.drivers`) con su estado (`st`), su indicador (`k`) y su peso, a partir de la guía, la web oficial (lanzamientos, pipeline, capacidad nueva) y la prensa sectorial; motores nuevos o agotados; `growth.tam` con la cifra oficial más reciente.
- **Tesis en una línea** (`overview.thesis`): reescríbela si ya no refleja lo que dicen las pestañas. **Sin precio de la acción** (`INSTRUCCIONES.md`, 8.1).
- **Veredicto, textos** (`verdict.summary`, `bull`, `bear`, `watch`): que recojan los motores y riesgos actuales; cada riesgo con P×I ≥ 12 en «En contra» o «Qué vigilar». Sin precio salvo para comparar con el precio de compra del usuario.
- **Veredicto, criterio** (`verdict.rating`, `buyBelow`, `conviction`): no se tocan. Si lo que encuentras los pone en duda, dilo en el `resumen` de la propuesta con el dato que lo justifica; el sábado le llega al usuario junto a su DCF y al consenso.

Todo con `tipo` `hecho` o `texto` (apartado 8.1 de `INSTRUCCIONES.md`), fuente con enlace y fecha, y la verificación independiente del 8.5.

**Enlace por elemento (desde el 20-nov-2026).** Cada elemento de `business.customerTypes` y `moat.sources` que propongas lleva su fuente oficial a la vista: `u` (dirección de la SEC o de la web oficial), `f` (mes y año, «nov-2026») y `fu` (texto corto del enlace, «vistracorp.com · Minorista» o «10-K 2025 · Item 1»). Cuando toques una de esas listas, añade también `u`, `f` y `fu` a los elementos que aún no los tengan si encuentras su respaldo oficial (sin cambiar su texto ni su puntuación); si no lo encuentras, déjalo sin enlace y anótalo en el resumen como «sin respaldo oficial». El verificador comprueba que cada `u` respalda el texto de su elemento. Conserva lo que sigue siendo válido: no reescribas una pestaña entera si basta con corregir un elemento. Cierra siempre con `meta.asOf` y `meta.repasoFondo` = hoy (`tipo` `hecho`): la web enseña la fecha del repaso a fondo en la lista y en la cabecera de la compañía.

`motivo`: «Repaso semanal a fondo (<grupo>)». Commit: `Repaso semanal: <T1>, <T2>, <T3>`.

### 7.3 Completar las webs oficiales (desde el 20-nov-2026)

En el repaso semanal de cada compañía, después de leer `lecturas/<T>/web_*.txt`, comprueba si a `companies.json → webs_oficiales` le falta alguna página oficial útil para Negocio, MOAT o Crecimiento: productos o servicios, generación o mapa de activos, marcas, casos de clientes, pipeline, blog técnico, notas de prensa, eventos y presentaciones, día del inversor. Pistas: la lista de enlaces al final de cada `web_*.txt` y una WebSearch acotada al dominio de la compañía.

- Añade como mucho **cinco páginas por compañía y semana**, solo del dominio de la compañía o de sus subdominios oficiales, con `{"t": "<qué es, en español>", "u": "<dirección>"}`. Comprueba antes que existen (que salgan en una WebSearch del dominio). Si la dirección sale con y sin «www», pon la otra en `"alternativas"`.
- No añadas PDF (el robot solo copia HTML), páginas legales, de empleo, de privacidad ni de sostenibilidad genérica, ni webs que no sean de la compañía.
- No quites ninguna web existente. Si una lleva dos semanas fallando en `lecturas/_estado.json` (`ok: false`) o con `poco_texto: true`, añádele `alternativas` con otra página oficial del mismo contenido y dilo en el resumen.
- Solo se toca `webs_oficiales` de esa compañía, conservando el formato de una compañía por línea (`fetcher/add_company.py → dump_companies`), y se valida con `python -m json.tool companies.json`.
- Commit aparte: `Webs oficiales: <T> (+<n>)`. En el resumen, qué páginas se añadieron; el día siguiente el robot las descarga y el próximo repaso ya las lee.

## 8. Cierre semanal (viernes, al final)

El viernes, después del repaso de ese día, se hace:

1. **Coherencia de cada compañía** (apartado 3): que la tesis, los riesgos, los motores y los textos del veredicto encajan entre sí y con `data/<T>.json`. Corrige como `texto` lo que no encaje.
2. **Consenso de analistas** (`manual/<T>.json`, apartado 5 bis de `INSTRUCCIONES.md`): ya lo pone al día el repaso de cada compañía; el viernes solo se busca para las que lo tengan con más de 10 días (sin más lectura de internet).
3. **Para el usuario**: `python scripts/aplicar_cambios.py --todas --cierre` publica la cola semanal en una sola propuesta por compañía. En su `resumen`, añade para cada compañía una línea de comparación: valor de su DCF (`node scripts/impacto_dcf.mjs <T>` → `antes`), precio actual, su precio de compra y el precio objetivo medio de los analistas, y si algún hecho de la semana pone en duda sus supuestos (`v.*`), la recomendación o el precio de compra.


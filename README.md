# Valorador de compañías

Web estática (GitHub Pages) que valora compañías cotizadas con **datos oficiales de la SEC** y se actualiza sola cada noche laborable. No hay servidor propio: un GitHub Action descarga los datos, los valida, escribe JSON en `/data` y hace commit solo si algo cambió.

> Estado: **fases 1 y 2**. Descarga, validación y Action verificados con datos reales de la SEC el 30-oct-2026; la web lee `/data`, `/analysis` y `/manual`.

## Puesta en marcha (una sola vez)

Necesitas permisos de administrador en el repositorio. Todo se hace desde la web de GitHub.

**1. Sube el código** a la rama `main` del repositorio.

**2. Identifícate ante la SEC.** La SEC exige una cabecera User-Agent con tu nombre y un email.
- *Settings → Secrets and variables → Actions → pestaña **Variables** → **New repository variable***
- Nombre: `SEC_USER_AGENT`
- Valor: tu nombre y tu email separados por un espacio, por ejemplo `Ana Pérez ana@ejemplo.com`
- (Si prefieres que no sea visible, créalo en la pestaña *Secrets* con el mismo nombre; funciona igual.)

**3. Crea las claves de precios (gratuitas).**
- **Histórico de cotizaciones (Twelve Data):** regístrate en <https://twelvedata.com> (plan *Basic*), copia tu *API key* y créala como secret `TWELVEDATA_API_KEY`. Sin ella, la web funciona pero no muestra la evolución del precio ni los múltiplos históricos.
- **Cotización y recomendaciones (Finnhub):**
- Regístrate en <https://finnhub.io/register> y copia la *API key* de tu panel.
- *Settings → Secrets and variables → Actions → pestaña **Secrets** → **New repository secret***
- Nombre: `FINNHUB_API_KEY`, valor: la clave.
- Sin esta clave todo funciona salvo el precio, y la web lo avisa.
- **Reacción en after-hours y premercado (Alpaca, opcional):** abre una cuenta gratuita en <https://app.alpaca.markets/signup> (no hace falta depositar dinero; vale la cuenta de prueba, *Paper*). En el panel, *API Keys → Generate New Keys*, y crea dos secrets: `ALPACA_API_KEY_ID` (la *Key ID*) y `ALPACA_API_SECRET_KEY` (la *Secret Key*). Con ellas, el informe de resultados muestra la reacción de la acción fuera de horario (después del cierre y antes de la apertura, con 15 minutos de retraso) en lugar de «pendiente». Sin ellas, la reacción aparece al día siguiente con el cierre.
- **Noticias con sentimiento (Marketaux, opcional):** amplían la prensa financiera más allá de Finnhub (Benzinga, Motley Fool, Zacks, CNBC…).
  - Marketaux: regístrate en <https://www.marketaux.com/register>, copia tu *API token* y créalo como secret `MARKETAUX_API_KEY` (plan gratuito: 100 consultas al día).
  - Alpha Vantage: su API de noticias pasó a los planes de pago (comprobado el 5-nov-2026). El código queda preparado: con una suscripción, crea el secret `ALPHAVANTAGE_API_KEY` y la variable `ALPHAVANTAGE_NOTICIAS` = `1`.
  - Sin ellas todo funciona igual, con Finnhub, los medios del sector y los 8-K. Para comprobarlas, lanza el workflow **Probar fuentes de noticias**.
- **Sin clave, automático:** titulares de Google News (Reuters, Bloomberg, FT, WSJ, Expansión, Cinco Días…), Seeking Alpha y el pulso de StockTwits.
- **Reddit (opcional, gratis):** entra con tu cuenta en <https://www.reddit.com/prefs/apps>, pulsa *create another app…*, elige el tipo **script**, pon de nombre `valorador-companias` y en *redirect uri* `http://localhost:8080` (no se usa). Copia el código que aparece bajo el nombre (*client id*) y el *secret*, y crea los secrets `REDDIT_CLIENT_ID` y `REDDIT_CLIENT_SECRET` (el usuario de Reddit del User-Agent es Infomercadosgbx; se cambia con el secret `REDDIT_USUARIO`). Desde 2025 Reddit pide antes una solicitud de acceso a su API (formulario de soporte → Data Access Request → «I'm a developer»). Solo lee: publicaciones de la última semana en r/stocks, r/investing, r/wallstreetbets y otros foros de inversión.

**4. Activa GitHub Pages.**
- *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.

**5. Comprueba los permisos de los Actions.**
- *Settings → Actions → General*: «Allow all actions and reusable workflows».
- En la misma página, *Workflow permissions*: **Read and write permissions** (los workflows piden `contents: write` e `issues: write`).

**6. Captura las fixtures reales de la SEC** (para los tests de aceptación).
- *Actions → **Capturar fixtures SEC** → Run workflow → Run workflow*.
- Descarga los datos de AppLovin, Alphabet, Broadcom, Reddit y Amazon, los guarda en `tests/fixtures/` y ejecuta los criterios de aceptación. Si alguno falla, la ejecución sale en rojo y el log dice qué cifra no cuadra.

**7. Lanza el primer Action.**
- *Actions → **Actualizar datos** → Run workflow* (deja «Tickers» vacío para todas).
- Al terminar verás un commit `datos: actualización AAAA-MM-DD` con `data/*.json`, y después el workflow **Publicar web** desplegará la página en `https://<tu-usuario>.github.io/<repositorio>/`.

A partir de ahí se ejecuta solo de lunes a viernes a las 23:17 UTC (00:17 en Madrid en invierno, 01:17 en verano).

## Añadir una compañía

1. En GitHub, pestaña **Actions** → **Añadir compañía** (columna izquierda) → botón **Run workflow**. También puedes llegar desde la web: selector de compañías → **＋ Añadir compañía**.
2. Escribe el **ticker** (por ejemplo `MSFT`; para clases con punto vale `BRK.B`). *Nombre* y *color* son opcionales: si los dejas vacíos, el nombre se toma de la SEC (sin «Inc.», «Corp.»…) y el color de marca se saca del logo.
3. Pulsa **Run workflow**. En unos 3 minutos el círculo se pone verde y, tras la publicación automática, la compañía aparece en la web.

Qué hace el robot (`fetcher/add_company.py`):

- Resuelve el CIK con <https://www.sec.gov/files/company_tickers.json>. Si el ticker no existe, o la compañía presenta 20-F/40-F (emisor extranjero, normalmente IFRS), **no añade nada**: la ejecución termina en rojo, el resumen explica el motivo y se abre un Issue.
- Añade la compañía al final de `companies.json` (ticker, nombre, CIK, color y monograma).
- Descarga sus datos como cada noche (SEC, precio, histórico, logo, segmentos, directivos, riesgos del 10-K) y crea `analysis/<TICKER>.json` y `manual/<TICKER>.json`.
- Prepara el punto de partida del DCF con las cifras reales de los últimos 12 meses: ingresos base, crecimiento a partir del CAGR de 3 años moderándose, margen EBITDA, amortizaciones, capex, pago en acciones, tipo impositivo efectivo (entre 15% y 25%) y BPA. WACC 9%, crecimiento perpetuo 3% y múltiplos estándar. Acciones, caja y deuda siguen a la SEC. La web marca la compañía como «recién añadida» hasta que rellenes «Análisis a».
- Le asigna su día de **repaso semanal a fondo** (`repaso`: el día de martes a viernes con menos compañías) y anota la fecha de `alta`.
- Hace un commit `Alta de compañía: <TICKER>`. Si el ticker ya estaba en la lista, solo actualiza sus datos; si estaba **archivada**, la reactiva.

A la mañana siguiente, la revisión programada le hace el **repaso completo** con el mismo nivel que al resto: configura sus webs oficiales, sala de prensa y medios sectoriales, revisa las 10 pestañas con la SEC, la web de la compañía y la prensa sectorial, audita los datos y lo verifica todo con un segundo agente (`propuestas/ACTUALIZACION_COMPLETA.md`, apartado 0 bis). Tú pones los supuestos del DCF.

## Archivar una compañía (sin borrarla)

La lista es dinámica: las compañías que dejas de seguir se **archivan**, no se borran, por si vuelven.

- **Desde la web:** Ajustes → **Compañías** → «Archivar» (pide un motivo opcional) o «Reactivar». Necesita GitHub conectado en Ajustes (para reactivar, con permiso de *Actions*).
- **Desde GitHub:** Actions → **Archivar o reactivar compañía** → ticker y acción.

Una compañía archivada queda en `companies.json` con `"archivada": {"desde", "motivo"}`. El robot nocturno no la descarga, la revisión de la mañana no la revisa y desaparece de las listas de la web, así que no gasta nada; sus archivos de `data/`, `analysis/`, `manual/` y sus propuestas se conservan tal cual. Al reactivarla se descargan sus datos al momento y la mañana siguiente recibe el repaso completo, revisando todo lo publicado mientras estuvo archivada y conservando tus supuestos.

## Comparativa con competidores e informe PDF

- **Comparativa con competidores** (pestaña *Valoración*): capitalización, crecimiento de ingresos, márgenes bruto, operativo y de FCF, PER, precio/ventas, EV/EBITDA, rentabilidad por FCF y deuda neta/EBITDA de la compañía frente a cada competidor y a su mediana, con colores (mejor o peor en más de un 15%), un gráfico de crecimiento frente a múltiplo y lo que valdría con el EV/EBITDA de la mediana. Las cifras de los competidores salen de la SEC con las mismas reglas (se recalculan una vez por semana) y el precio de Finnhub cada noche. Los que presentan 20-F no se comparan.
- **Lista de competidores:** la de `analysis/<TICKER>.json` → `"peers"` (tu criterio; se edita en la web con «Editar», un ticker por línea) o, si está vacía, la de Finnhub (misma industria). Los cambios se aplican en la siguiente actualización nocturna.
- **Informe PDF:** botón «Informe PDF» en la barra superior. Muestra una vista de informe (portada con cifras clave, tesis y conclusión, y después todas las secciones con sus gráficos, cada una en página nueva) y «Imprimir / Guardar PDF» abre el diálogo del navegador: elige «Guardar como PDF». Los controles, las listas largas plegadas, las redes sociales y el glosario no se imprimen.

## Seguimiento, avisos y guardar desde la web

- **Seguimiento** (pestaña en Inicio o ⋯ Más, o `valorador.html#seguimiento`; cada compañía y pestaña tiene su dirección, p. ej. `valorador.html#AVGO/valoracion`): todas las compañías en una tabla ordenable con precio y variación del día, valor razonable, potencial, distancia a tu precio de compra, recomendación, puntuación, PER, crecimiento, próximos resultados, antigüedad del análisis y avisos. Arriba, cuántas están en zona de compra, cuántas presentan resultados en 14 días y qué análisis toca revisar. Pulsa una fila para abrir la compañía.
- **Avisos por email.** Tras cada actualización nocturna, `fetcher/alerts.py` compara los datos nuevos con los del día anterior y, si hay algo, abre un Issue con la etiqueta `aviso` que GitHub te envía por correo: cotización que entra en tu zona de compra («comprar por debajo de» del Veredicto), 10-Q/10-K u 8-K de resultados nuevos, compras de directivos en mercado, movimientos de más del 8% en el día, resultados en los próximos 2 días y análisis de más de 90 días. Cada aviso se envía una sola vez (estado en `data/_avisos_estado.json`). Si no te llegan, revisa en GitHub *Settings → Notifications* que el email esté activado para *Issues* y que sigues el repositorio (*Watch*). Cierra los Issues cuando los leas.
- **Guardar desde la web.** En «Mi análisis» → *Guardar directamente en GitHub*, pega una vez un token fine-grained con acceso solo a este repositorio y permiso *Contents: Read and write* (los pasos están en la propia web). Se guarda solo en ese navegador. Desde entonces la franja de cambios muestra «Guardar en GitHub», que hace el commit de `analysis/<TICKER>.json` (opcionalmente con «Análisis a» = hoy); la web publicada se actualiza en 1–2 minutos. Guardar no crea filas en el historial de veredictos: para eso está «Registrar veredicto de hoy» en la pestaña Veredicto (se guarda en `analysis/<TICKER>.json` → `veredictos`, y cada fila se puede corregir en modo edición o borrar con la ×). Si caduca o lo pierdes, se crea otro igual; «Olvidar el token» lo borra del navegador.
- **Seguimientos de un asunto concreto** (`seguimientos.json`). Para vigilar algo puntual de una compañía (por ejemplo, si el préstamo del Departamento de Energía a Vistra se firma o se cancela), añade una entrada con `id`, `titulo`, `descripcion`, `desde` (primera fecha de presentación que se revisa), `terminos` (lo que identifica el asunto, admite expresiones regulares) y `contexto` (alguna de estas palabras debe aparecer cerca). Cada noche el robot lee los 8-K, 10-Q y 10-K nuevos (documento principal y anexos 99 de los 8-K; los ya leídos no se vuelven a descargar) y las noticias de la compañía, guarda las menciones en `data/<TICKER>.json` → `seguimientos` y las clasifica: posible cierre (firma o desembolso), posible cancelación, señal de riesgo (investigación, supervisión, pausa) o simple mención. Las frases hipotéticas de los apartados de riesgos («could be terminated», «no assurance») cuentan como mención. Se ven en **Riesgos → Seguimiento**; las señales de los últimos 60 días salen como aviso en la cabecera y cada mención nueva en un documento oficial (o noticia con señal) llega por email. La clasificación es orientativa: confirma siempre en el documento.

## Revisión tras resultados (propuestas)

Cuando una compañía presenta resultados, una tarea programada de Claude (cada mañana laborable) lee la nota de resultados y la llamada con analistas y deja una **propuesta** en `propuestas/<TICKER>.json`, siguiendo `propuestas/INSTRUCCIONES.md`.

- La web muestra un aviso «Propuesta de actualización» en la compañía. «Revisar la propuesta» enseña cada cambio con lo que hay ahora, lo propuesto y por qué; marca los que quieras y «Aplicar los marcados como borrador». Revisa en la web, retoca con «Editar» y guarda con «Guardar en GitHub»: al guardar, la propuesta se borra sola. «Descartar la propuesta» la elimina sin aplicar nada.
- Te llega también un aviso por email («Propuesta de actualización de …»).
- `propuestas/_estado.json` guarda el último 8-K de resultados revisado por compañía, para no repetir propuestas.

### Actualización completa (orden «Actualizar todo»)

Pídele a Claude «Actualiza todo de AMZN» (o «de todas las compañías»). Repasa las 10 pestañas con todo lo publicado desde «Análisis a»: 10-K, 10-Q, 8-K, proxy, llamada de resultados, prensa financiera y sectorial, y redes sociales (estas solo para el tono). Deja una propuesta igual que la revisión tras resultados, pero agrupada por pestañas y con la fuente de cada cambio. El procedimiento está en `propuestas/ACTUALIZACION_COMPLETA.md`.

La tarea programada de Claude (7:41 h, **de martes a viernes**) tiene tres partes (`propuestas/TAREA.md`): **A · lo oficial**, cada día: detecta y lee lo nuevo de la SEC y de la compañía (resultados, 10-Q/10-K, otros 8-K, presentaciones, directivos, sala de prensa) y actualiza las pestañas que afecte; **B · auditoría**, cada día: un segundo agente comprueba todo y solo se aplica lo verificado; **C · repaso a fondo**, una vez por semana por compañía (su día está en Ajustes → Compañías): webs oficiales, prensa financiera y sectorial, alertas de Gmail, analistas y redes, y todas las pestañas al día. El viernes, al final, el cierre semanal te deja tus decisiones pendientes con la comparación entre tu DCF y los analistas. La lista enseña en «Análisis» la fecha del repaso a fondo de cada compañía.

### Qué se aplica solo y qué te llega a ti

Al final de cada revisión (apartado 8 de `propuestas/INSTRUCCIONES.md`):

- **Hechos verificados, aplicados solos.** Cifras, fechas, guía, datos clave, catalizadores, directiva, clientes, segmentos, fuentes y ajustes por hechos posteriores. Un segundo agente, que no ha redactado la propuesta, comprueba cada número y cada frase contra la fuente citada; `scripts/aplicar_cambios.py` aplica solo lo comprobado y lo anota en `analysis/<T>.json → cambios_auto`. La web los enseña en un aviso «🤖 cambios aplicados automáticamente» y en **Fuentes → Cambios aplicados automáticamente**, donde puedes **deshacer** cualquiera (queda como borrador; publícalo). El email de la noche también los resume.
- **Avisos de calidad del dato explicados por el robot.** Si cuadra la cifra con la nota de resultados o encuentra la causa en el 10-Q/10-K (coberturas, compras, reexpresiones), los aprueba él y deja la comprobación en Fuentes. En la cabecera solo te queda lo que no ha podido explicar. Las notas técnicas ya no salen en la cabecera.
- **Tu criterio, nunca solo.** Supuestos del DCF, scorecard, veredicto, MOAT, tesis y riesgos siguen siendo propuestas. Los supuestos del DCF solo se proponen si mueven el valor por acción un 5% o más (`node scripts/impacto_dcf.mjs <T>` lo mide con el mismo motor que la web). Con resultados, un 10-Q/10-K nuevo o una novedad grave (o un impacto del 10% o más) te llegan ese día; el resto se acumula en `propuestas/_cola/` y te llega el sábado en una sola propuesta por compañía.
- **Lo que falla la verificación** te llega ese mismo día en la propuesta, marcado «No ha superado la verificación automática».

**Acciones, caja y deuda del modelo** salen siempre del último informe de la SEC. Lo que pase después del cierre (una compra, una emisión o amortización de deuda) va en `analysis/<T>.json → ajustes_posteriores` con su fuente; la web lo suma al dato de la SEC y deja de aplicarlo cuando llega el siguiente 10-Q/10-K. Si fijas tú una cifra a mano en Valoración, manda la tuya y la web avisa si se aleja más de un 20% de la SEC.

**Participaciones y preferentes.** El DCF solo valora el negocio, así que el valor del accionista es: valor de empresa + caja − deuda + participaciones − preferentes. Las **participaciones en no cotizadas** (Anthropic en Alphabet y Amazon) salen de la SEC (`EquitySecuritiesWithoutReadilyDeterminableFairValueAmount`, más inversiones por el método de la participación) y se les resta el impuesto latente de su revalorización acumulada al 21% federal, cuando la compañía la publica (subidas menos deterioros acumulados). Las **acciones preferentes** (convertibles obligatorias de Alphabet, preferentes de Vistra u Oracle) se restan como la deuda. Las acciones **cotizadas** en cartera (SpaceX en Alphabet) ya están dentro de la caja como valores negociables. Las cinco cifras siguen a la SEC, se pueden ajustar a mano y avisan igual si se alejan más de un 20%.

En *Valoración → Datos de mercado y balance* está el desglose de los últimos cinco cierres trimestrales: efectivo, inversiones a corto (y de ellas, acciones cotizadas), participaciones no cotizadas con su coste, revalorización y deterioros, ganancias o pérdidas de la cartera, deuda a corto y total, preferentes, caja o deuda neta y fondo de maniobra con su ratio de liquidez. Las acciones cotizadas y las participaciones que la compañía identifica por nombre (SpaceX en Alphabet) se leen del XBRL completo del último 10-K y los 10-Q posteriores (`data/<T>.json → cartera`), con una línea por compañía y el resto «sin nombre». Si una participada sale a bolsa y la compañía la pasa a acciones cotizadas a largo plazo (`EquitySecuritiesFvNiNoncurrent`), sigue sumando en «Participaciones fuera de la caja»; si las participaciones caen más de la mitad en un trimestre, el robot avisa para revisar dónde han ido.

## Informe de resultados (PDF por presentación)

Cada vez que una compañía presenta resultados se genera un informe de 3 páginas A4 en `resultados.html` y su PDF en `data/resultados/<TICKER>/<periodo>.pdf`:

1. **Resultados frente a estimaciones.** Ingresos, segmento clave, beneficio operativo, beneficio neto y BPA: reportado, estimado, diferencia, *Beat/Miss* e interanual. Debajo, la guía para el siguiente periodo frente a lo esperado, cuatro claves del trimestre, la cotización de 12 meses (capitalización, mínimo, máximo), la cita de la dirección y la reacción en bolsa.
2. **El trimestre por dentro.** Crecimiento por línea de negocio (si la compañía lo publica), margen operativo, *run-rate* del segmento que más crece, ingresos trimestrales con su crecimiento interanual, **calidad del beneficio** (beneficio neto frente a caja operativa, capex y flujo de caja libre de los últimos 5 trimestres), **estructura de costes** en % de los ingresos frente al año anterior y **retribución al accionista** (recompras, dividendos, dilución y pago en acciones). Todo del XBRL de la SEC; si algo no cabe en el A4, se omite el bloque menos importante.
3. **Lectura del trimestre y guía.** Tu resumen de la presentación (Directiva → `mgmt.call`) o, si aún no lo has revisado, la propuesta pendiente; lo destacado (frases y tabla de cifras) y la guía de la nota **traducidos al español**; fuentes con enlace.

**El día de resultados**, en la web: *Más → Informe de resultados* (o el enlace «Informe de resultados (PDF)» del resumen del último trimestre) → **⟳ Actualizar resultados**. Lanza el Action solo para esa compañía (SEC, precio, informe y PDF) y avisa cuando termina (3–5 minutos). El token guardado en el navegador necesita, además de *Contents*, el permiso **Actions: Read and write**. Sin token, el botón explica cómo lanzarlo a mano: *Actions → Actualizar datos → Run workflow* con el ticker en «Tickers». Si no pulsas nada, la actualización nocturna lo genera igualmente.

De dónde sale cada cifra:

| Bloque | Fuente |
|---|---|
| Cifras del trimestre | XBRL del 10-Q/10-K. El día de resultados aún no hay 10-Q: se leen las tablas de la nota (8-K, Exhibit 99.1) y el informe sale marcado **provisional**. Cuando llega el 10-Q (Amazon al día siguiente; Broadcom, 1–2 semanas después), la actualización nocturna lo sustituye por las cifras definitivas y rehace el PDF. |
| Segmentos y *run-rate* | XBRL con dimensiones. La primera vez se leen unos 14 informes (≈4 años) y se guardan en `data/resultados/<T>/_segmentos.json`; después se añade cada trimestre nuevo. |
| Estimaciones de ingresos y BPA | Finnhub (gratis). Como Finnhub solo enseña el próximo trimestre, cada noche de los 30 días previos se guarda una foto del consenso en `data/estimaciones/<T>/<fecha>.json` (con sus revisiones). |
| Estimaciones de EBIT, segmentos y guía | No hay fuente gratuita: se escriben a mano en `manual/<T>.json` → `estimaciones_resultados` (desde la propia página del informe, panel «Estimaciones para el próximo informe», con *Guardar en GitHub*). Lo manual manda sobre Finnhub. |
| BPA ajustado | Si el consenso de Finnhub está en BPA ajustado (non-GAAP) y difiere del contable, el *Beat/Miss* se calcula en la base del consenso y la tabla muestra los dos. |
| Guía | Horquillas leídas del texto de la nota; se compara su punto medio con tu estimación o, para las ventas, con el consenso del trimestre siguiente guardado la primera vez que se genera el informe. |
| Reacción en bolsa | Cierre del día de resultados frente al siguiente (si presentan tras el cierre) o del día anterior frente al de resultados (antes de la apertura), con el histórico de Twelve Data. Hasta que existe ese cierre, se usa la cotización fuera de horario de Alpaca (after-hours y premercado, SIP con 15 min de retraso; secrets `ALPACA_API_KEY_ID` y `ALPACA_API_SECRET_KEY`) o la de Finnhub, y se marca provisional. |
| Traducción de la nota | Las filas de tablas y las horquillas de la guía se traducen solas con un glosario (`fetcher/traduccion.py`). Las frases, con `i18n/notas_es.json`, que rellena la tarea «Revisión tras resultados» (o tú a mano); lo pendiente se ve en inglés con la marca «sin traducir». `python -m fetcher.traduccion` lista lo que falta. |

Formato de `estimaciones_resultados` (cifras en millones de dólares; BPA en $/acción; lo que no tengas, `null`):

```json
"estimaciones_resultados": [
  {"periodo": "4T26", "fuente": "Investing", "fecha": "1-feb-2027",
   "ingresos_M": null, "bpa": null, "beneficio_operativo_M": 33100,
   "segmentos_M": {"Amazon Web Services Segment": 49800},
   "guia_ingresos_M": 262000, "guia_beneficio_operativo_M": null,
   "segmento_clave": ""}
]
```

El PDF solo se regenera si el informe cambia (huella en `data/resultados/<T>/index.json`), así que no se acumulan PDF repetidos.

**Cambios que no vienen de la SEC.** Cuando guardas tu resumen de la presentación (`analysis/`), tus estimaciones (`manual/`) o una traducción (`i18n/notas_es.json`), el workflow **Rehacer informes** regenera en un par de minutos el informe y el PDF de esa compañía, sin descargar de nuevo la SEC. También se puede lanzar a mano (*Actions → Rehacer informes → Run workflow*).

## La web

`valorador.html` carga `companies.json` y, para cada compañía, `data/<TICKER>.json` (cifras de la SEC y cotización), `analysis/<TICKER>.json` (tu criterio) y `manual/<TICKER>.json` (precios objetivo). No guarda nada en ningún servidor.

- **Fuente y fecha de cada cifra.** Junto a cada cifra importante aparece su origen («SEC 10-Q · 29-oct-26», «Finnhub · 30-oct-26» o «manual»). Al pasar el ratón se ve la etiqueta XBRL y el periodo; al hacer clic se abre el filing en EDGAR. La pestaña *Fuentes* tiene la tabla completa, el último 10-Q/10-K, el 8-K de resultados y su Exhibit 99.1.
- **Finanzas.** Tabla con conmutador *Cifras / % de ingresos / Crecimiento*, evolución de márgenes (bruto, EBITDA, operativo, neto y FCF), sección *Deuda y solvencia* (deuda al cierre de cada ejercicio, deuda neta, deuda neta/EBITDA, cobertura de intereses, liquidez y calendario de vencimientos del último informe) y *Ratios* (ROE, ROA, ROIC, ROCE, CROIC, deuda/capital, liquidez corriente, prueba ácida, BPA, valor contable por acción y múltiplos al precio actual). EBITDA = beneficio operativo + amortizaciones; el bruto, si la compañía no lo etiqueta, = ingresos − coste de ventas. La deuda no incluye arrendamientos.
- **Bonos y tipo de deuda.** El robot lee además el XBRL completo (con dimensiones) del último 10-K y de los 10-Q posteriores (`fetcher/bonds.py`) y guarda cada emisión vigente en `data/<TICKER>.json` → `bonos`: nombre, tipo (bono senior, convertible, garantizada, préstamo, línea de crédito, papel comercial…), cupón o diferencial si es variable, vencimiento, nominal en su divisa e importe en libros. La web muestra el coste efectivo de la deuda (intereses / deuda media), el cupón y el vencimiento medios ponderados, la deuda en otras divisas, la composición por tipo y, si las emisiones cubren al menos el 70% de la deuda, un calendario de vencimientos reconstruido que incluye la deuda emitida después del 10-K. Cada empresa etiqueta a su manera: unas por bono (AppLovin, Broadcom, Vistra) y otras por emisión en varios tramos sin cupón ni vencimiento (Amazon, Alphabet); en ese caso la web lo indica.
- **Calendario de vencimientos del 10-K.** Si sus tramos suman menos del 85% de la deuda actual, la web avisa de que la deuda emitida después no aparece hasta el siguiente informe anual.
- **Métricas y su construcción.** Cada métrica lleva un botón *i* que abre su ficha: qué mide, fórmula, cálculo con las cifras de la compañía (numerador y denominador con su enlace a la SEC), cómo leerla y en qué se diferencia de otras fuentes. La pestaña *Fuentes* tiene el glosario completo. Están repartidas por la pregunta que responden: márgenes, caja y ratios históricos en *Finanzas*; CAGR de ingresos, BPA y FCF frente a tu modelo y al precio en *Crecimiento*; ROIC, ROCE y ROE frente al WACC en *MOAT*; retribución al accionista (recompras, dividendos, pago en acciones, dilución) en *Directiva*; semáforo de riesgo financiero en *Riesgos*; y múltiplos de precio (real frente a tu modelo) en *Valoración*. Los splits que los informes antiguos no reexpresan se detectan y ajustan (Broadcom 10×1), y el capex que una empresa deja de etiquetar por inmaterial se asume 0 con aviso (AppLovin).
- **Valoración.** Arriba, a todo el ancho: *Precio: de dónde viene y hacia dónde puede ir* (cotización de 1, 3 o 5 años y, a la derecha, el precio de cada escenario de tu modelo, el valor ponderado y el consenso a tu horizonte de inversión, con la zona de compra sombreada) y *Múltiplos al precio actual* (hoy, media, mínimo y máximo históricos, percentil y tu modelo, con la gráfica del PER o del precio/ventas en el tiempo). Debajo de los resultados del DCF, *Supuestos del modelo: qué supones y qué implica*: crecimiento, margen EBITDA, WACC y valor terminal, cada uno con qué significa, con qué compararlo (datos reales de la compañía), una valoración automática (conservador / en línea / ambicioso) y el efecto de cambiarlo en el valor; el resto, plegado en *Supuestos detallados*. Al final, la *Sensibilidad del DCF* en dos versiones: WACC × crecimiento perpetuo y crecimiento × margen, con el potencial de cada casilla y una lectura con tus cifras.
- **Avisos.** Bajo la cabecera de cada compañía hay una franja con los avisos del Action y los que calcula la web: si la deuda, la caja o las acciones de tu modelo difieren más de un 20% del dato de la SEC, aparece un aviso y, en *Valoración*, el botón «Usar dato SEC».
- **Supuestos que siguen a la SEC.** Si en `analysis/<TICKER>.json` no pones `v.shares`, `v.cash` o `v.debt`, el DCF usa el último dato de la SEC y se actualiza solo cada noche.
- **Editar tu análisis.** «Editar» funciona como antes, pero los cambios se guardan como borrador en tu navegador. Para publicarlos, pulsa «Descargar <TICKER>.json» y súbelo a la carpeta `analysis/` del repositorio (*Add file → Upload files*, sustituyendo el archivo). La web te lleva a esa página de GitHub.
- **Cambios del valorador antiguo.** Si editaste algo en la versión anterior, en ella pulsa «Datos → Copiar JSON» y pégalo en «Mi análisis → Importar como borradores».
- **En local**, abre la carpeta con `python -m http.server` y entra en `http://localhost:8000/valorador.html` (abriendo el archivo con doble clic el navegador bloquea la lectura de los JSON).

## Precio en vivo durante la sesión (opcional)

El cierre de cada noche sigue siendo el dato guardado en `data/`. Además, mientras Wall Street está abierto (9:30–16:00 en Nueva York; 15:30–22:00 en España, salvo las semanas de cambio de hora), la web pide la cotización cada minuto a un **Cloudflare Worker** tuyo, que consulta Finnhub con la clave guardada como secreto. La clave nunca llega al navegador.

- La cabecera muestra «● en vivo · 16:42» y la variación de la sesión; la lista de seguimiento, la cartera, la capitalización, los múltiplos y el potencial del DCF se recalculan con ese precio. Las cifras de la SEC no cambian.
- Fuera de sesión deja de preguntar. Si el último cierre de Finnhub es más reciente que el de `data/` (entre las 22:00 y la ejecución nocturna), la web lo usa y lo marca «Finnhub · cierre».
- Si el Worker no responde, la etiqueta pasa a «sin conexión» y la web vuelve al cierre de `data/`. Reintenta cada 2 minutos.
- Si la pestaña está en segundo plano no hace peticiones.
- El Worker guarda cada cotización 30 s en memoria: con 10 compañías son unas 10 llamadas por minuto a Finnhub aunque tengas la web abierta en varios dispositivos (el plan gratuito permite 60).
- Solo responde a peticiones de tu web (`https://infomercadosgbx.github.io`). Es una protección básica: si la clave se agotara por un uso ajeno, cámbiala en Finnhub y en el secreto del Worker.

### Puesta en marcha (unos 5 minutos)

1. En el panel de Cloudflare: *Workers & Pages → Create → Create Worker*. Nombre: `valorador-precio`. Pulsa *Deploy*.
2. *Edit code*: borra el contenido, pega el de [`worker/precio.js`](worker/precio.js) y pulsa *Deploy*.
3. En el Worker, *Settings → Variables and Secrets → Add*: tipo **Secret**, nombre `FINNHUB_API_KEY`, valor tu clave de Finnhub (la misma del secret de GitHub). Guarda con *Deploy*.
4. Copia la dirección del Worker, del tipo `https://valorador-precio.<tu-subdominio>.workers.dev`. Si la abres en el navegador verás «Origen no permitido»: es lo esperado.
5. En GitHub edita [`ajustes.json`](ajustes.json) y pon esa dirección en `precio_vivo_url`. Al hacer commit se vuelve a publicar la web.

Si sirves la web desde otro dominio, añádelo en el Worker como variable de texto `ORIGENES` (varios separados por comas). Para desactivarlo, deja `precio_vivo_url` vacío.

### Comprobación de la web antes de publicar

Cada publicación abre antes la web en un navegador real (Chromium) con los archivos del commit y recorre las 10 pestañas de cada compañía activa (`scripts/comprobar_web.py`). Comprueba:

- Que ninguna pestaña da error ni sale vacía, y que el Inicio carga.
- Que lo que se ve en pantalla es lo que hay en los archivos: última actualización y último informe de la SEC de `data/`, precio de la cabecera, «Cifras SEC hasta…», tus supuestos del DCF, tu recomendación y tus veredictos de `analysis/`, y los cambios aplicados automáticamente en el registro de Fuentes.
- Que el valor del DCF de la web coincide con el que calcula `scripts/impacto_dcf.mjs` desde los mismos archivos.

Si algo falla, **no se publica** (sigue la versión anterior) y se abre un Issue «La web no se ha publicado: falla la comprobación» con la lista de fallos; la siguiente publicación correcta lo cierra. En local: `python scripts/comprobar_web.py --solo VST --capturas /tmp/capturas`.

### El mismo Worker como puente a Google News

Google News bloquea a menudo las consultas que salen de GitHub (responde 429 o 503). El Worker tiene una segunda ruta, `/noticias`, por la que el robot nocturno hace esas búsquedas desde Cloudflare:

- Solo acepta búsquedas RSS de Google News (`https://news.google.com/rss/search?...`); no sirve para otra cosa ni usa la clave de Finnhub.
- Guarda cada respuesta 1 hora en la caché de Cloudflare.
- **Apagada desde el 24-nov-2026**: probada en real, Google News también responde 503 a Cloudflare (bloquea las IP de centros de datos en general). Se activa poniendo `"puente_google_news": true` en `ajustes.json`, por si Google cambia de criterio.
- Si está activada y `precio_vivo_url` está relleno, el robot la usa. Si el Worker falla dos veces, esa noche vuelve a la consulta directa, y además tiene los RSS propios de CNBC, WSJ, MarketWatch, Expansión, Cinco Días y Yahoo Finance.
- Cuántas consultas pasaron por el Worker y el último error: `data/_noticias_estado.json → puente_google`.

Para activarla basta con volver a pegar [`worker/precio.js`](worker/precio.js) en el Worker (*Edit code → Deploy*). Comprobación: abre `<url-del-worker>/noticias?u=https://news.google.com/rss/search?q=Vistra` y debe salir un RSS.

## Mercado hoy (menú principal)

El menú principal es un termómetro diario del mercado: titular automático, miedo y codicia (evolución o velocímetro), franja de cotizaciones, pulso del mercado, cuatro temas de mercados (Bolsa · Volatilidad y divisas · Bonos y crédito · Materias primas y cripto; «Ver los N indicadores» abre todos), tipos e inflación y la agenda macro con gráficos. Lo escribe el workflow **Mercado hoy** (`.github/workflows/mercado-hoy.yml`) en `data/_mercado_hoy.json` **cada hora de 7:07 a 22:07 UTC** los días laborables, más una pasada a las 23:47 UTC tras el cierre. Cada ejecución gasta 8 créditos de Twelve Data (de 800 al día) y unas 45 consultas de Finnhub. Va aparte de la actualización de compañías: si una de estas fuentes falla, los datos de la SEC no se ven afectados, y la web muestra el último dato marcado como «sin actualizar» y un aviso.

| Indicador | Fuente | Frecuencia |
|---|---|---|
| VIX, VIX a 3 meses, VXN, OVX, GVZ | Cboe (históricos diarios oficiales) | Cierre diario, el mismo día |
| Curva del Tesoro (3 meses a 30 años) | Departamento del Tesoro | Cierre diario |
| Bono AAA de la zona euro a 10 años | BCE (API de datos) | Cierre diario |
| Diferenciales high yield y grado de inversión, índice dólar de la Fed, hipoteca a 30 años, WTI, Brent y gas natural | FRED (ICE BofA, Reserva Federal, Freddie Mac, EIA) | De uno a siete días de retraso según la serie |
| Índices de bolsa vía ETF (SPY, QQQ, DIA, IWM, URTH, VGK, EWP, EWJ, MCHI, EWY, EEM, SOXX, KRE), HYG, LQD, TLT, plata (SLV), cobre (CPER), uranio (URA) | Finnhub | Cada hora y **en vivo** durante la sesión con el Worker |
| EUR/USD, USD/JPY, GBP/USD, USD/CNY, oro, bitcoin, ethereum | Twelve Data (un solo lote) | Cada hora |
| Estrés financiero | OFR (Oficina de Investigación Financiera del Tesoro) | Diario, con dos días hábiles de retraso |
| Encuesta AAII | aaii.com (el propio emisor) | Semanal (jueves); aaii.com suele bloquear a GitHub, así que normalmente se apunta a mano |
| Miedo y codicia (índice propio) | Serie diaria del SPY (Twelve Data), VIX del Cboe, ICE BofA y Tesoro; FRED como respaldo | Cada hora |
| NAAIM, miedo y codicia de CNN, MOVE, CME FedWatch | **Manual** (no tienen fuente gratuita) | Cuando los apuntes |

Plata, WTI, Brent, cobre y el índice del dólar al contado no están en el plan gratuito de Twelve Data: el WTI y el Brent son el precio oficial de la EIA (con unos días de retraso) y durante la sesión se muestra al lado la variación del ETF USO; el índice dólar es el amplio de la Fed y en sesión se muestra el ETF UUP. El IPC de octubre de 2025 no se publicó (cierre del Gobierno de EE. UU.): la tasa interanual que depende de ese mes se calcula con la media de septiembre y noviembre y se marca como «estimado».

El S&P 500 y el Nasdaq se muestran con sus ETF (SPY y QQQ) porque FRED publica los índices con uno o dos días de retraso; el ETF da el cierre del mismo día y, durante la sesión, el precio en vivo con el Worker. El índice de miedo y codicia sigue usando la serie oficial SP500 de FRED.

**Miedo y codicia propio.** Sigue la receta del índice de CNN con los componentes que tienen fuente oficial: impulso (S&P 500 frente a su media de 125 sesiones), volatilidad (VIX frente a su media de 50), demanda de bonos basura (diferencial high yield menos el de grado de inversión), demanda de refugio (bolsa frente al bono a 10 años en 20 sesiones) y ratio put/call del Cboe (media de 5 sesiones). Cada componente se puntúa de 0 a 100 según su percentil en los dos últimos años (el put/call, por tramos fijos: 1,15 o más = 0; 0,75 o menos = 100) y el índice es la media. Faltan los dos componentes de amplitud de la NYSE, que no tienen fuente gratuita, así que el número no coincide exactamente con el de CNN. Tramos: menos de 25 miedo extremo, 25–45 miedo, 45–55 neutral, 55–75 codicia, más de 75 codicia extrema.

**Valores manuales.** El dato actual de la NAAIM es de pago (la web pública lo da con tres meses de retraso), CNN no tiene API y el MOVE es de ICE. Se apuntan con el botón **✎ Apuntar valores** de la franja (guarda en `manual/_mercado.json` si tienes GitHub conectado en ⚙ Ajustes) o editando ese archivo. Si un día no se puede leer la AAII, también se apunta ahí y la web usa el dato más reciente.

**Tipos de interés · Reserva Federal.** Debajo del mapa: rango oficial de la Fed y tipo efectivo (FRED), qué decidió en la última reunión y cuándo es la siguiente (calendario oficial del FOMC en `fetcher/tipos.py`, con la hora de la decisión en Madrid y enlaces al comunicado, la rueda de prensa, las proyecciones y las actas), lo que descuentan las letras del Tesoro a 3 y 6 meses, 1 y 2 años frente al tipo efectivo, la mediana del diagrama de puntos de la Fed (FRED) y la pendiente de la curva (10a−2a y 10a−3m). Incluye también la inflación (IPC y PCE, general y subyacente), el tipo real (tipo de la Fed menos PCE subyacente, y TIPS a 10 años), la inflación esperada (T10YIE y T5YIFR) y una agenda con las próximas fechas oficiales del IPC, el empleo, el PCE, el IPP y el PIB (API de FRED, necesita `FRED_API_KEY`). Las probabilidades de CME FedWatch no tienen fuente gratuita: se apuntan con «✎ Apuntar valores». Cuando la Fed publique el calendario de 2028, hay que añadirlo a la lista `FOMC` (la web avisa cuando quedan menos de dos reuniones).

**Calendario de resultados.** Encima del mapa, la semana de lunes a viernes con quién presenta cada día, separado en «antes de la apertura» y «tras el cierre». Tus compañías salen con su color y monograma y abren su ficha; el filtro elige *Mis compañías*, *Grandes* (las tuyas y las que esperan al menos 1.000 M$ de ingresos en el trimestre) o *Todas*, y las flechas recorren desde la semana anterior hasta cinco por delante. Lo escribe `fetcher/calendario_resultados.py` en `data/_calendario_resultados.json` dentro del workflow **Mercado hoy** (cada hora; solo hace commit si cambia). Fuente: calendario de resultados de Finnhub (plan gratuito, unas 7 consultas por pasada); si falla, Alpha Vantage como respaldo (sin ingresos estimados, así que desaparece el filtro *Grandes*). No son datos oficiales: en tus compañías manda la fecha de `analysis/<T>.json` → `meta.nextEarnings`, y si ese texto dice «confirmada», la fecha se marca con ●. Del resto solo se guardan las que esperan al menos 100 M$ de ingresos.

**Mapa del mercado.** Debajo de «Mercado hoy» hay un mapa de calor plegado (S&P 500, Nasdaq 100, Dow Jones o todo EE. UU., por sectores). Es el widget gratuito oficial de TradingView: solo se muestra, no entra en `/data` ni se mezcla con las cifras oficiales, y se carga únicamente al abrirlo. El botón «↻ Actualizar» lo vuelve a cargar con los datos de ese momento (conserva el índice elegido y muestra la hora de carga); con la sesión de EE. UU. abierta (15:30–22:00 en Madrid) se recarga solo cada 5 minutos si está abierto y la pestaña está a la vista. Finviz no permite incrustar su mapa, así que queda como enlace. Si un bloqueador de anuncios impide cargarlo, la web lo indica y ofrece el enlace a Finviz.

### Puesta en marcha (2 minutos)

1. Crea una clave gratuita de FRED en [fredaccount.stlouisfed.org/apikeys](https://fredaccount.stlouisfed.org/apikeys) (pide registrarse con un email).
2. En GitHub: *Settings → Secrets and variables → Actions → New repository secret*. Nombre `FRED_API_KEY`, valor la clave. Sin ella también funciona (usa la descarga CSV oficial de FRED), pero la API es más estable.
3. *Actions → Mercado hoy → Run workflow*. Al terminar, recarga la web.

Las fuentes que no respondan aparecen en un aviso plegable al pie de la franja y en el log del Action; se mantiene el último dato que sí se leyó, marcado «sin actualizar».

## Qué hace cada noche

1. Ejecuta los tests. Si fallan, no se toca ningún dato.
2. Para cada compañía de `companies.json`: descarga `companyfacts` y `submissions` de data.sec.gov, aplica las reglas de extracción, valida y escribe `data/<TICKER>.json`.
3. Pide precio y recomendaciones de analistas a Finnhub.
4. Copia en texto, en `lecturas/<TICKER>/`, los documentos oficiales que lee la revisión de la mañana: la última nota de resultados (Exhibit 99.1), el último 10-Q/10-K, los 8-K y otras presentaciones de los últimos 10 días y las webs de `companies.json → webs_oficiales`. La tarea de análisis no puede abrir sec.gov ni muchas webs de compañías por sí sola; así las lee sin red. `lecturas/_estado.json` dice qué fuente falla.
5. Hace commit solo si cambió algún archivo (el sello de hora no cuenta como cambio).
6. Si la SEC no devuelve nada para alguna compañía, el Action termina en rojo y abre un Issue (o comenta en el que ya esté abierto) con el error. Las demás compañías se actualizan igualmente.

**Días de resultados.** Además, el mismo workflow se ejecuta de lunes a viernes a las 7:37 y 9:22 h de Nueva York (antes de la apertura) y a las 16:41 h (tras el cierre), pero solo actualiza las compañías que presentan ese día según el calendario de Finnhub (o las que presentaron el día anterior tras el cierre, para recoger el premercado). Si no presenta ninguna, termina sin hacer nada. Así el informe, su PDF y la reacción fuera de horario se generan solos; el botón «⟳ Actualizar resultados» sigue sirviendo para adelantarlo.

## Estructura

| Ruta | Qué es | ¿Quién lo edita? |
|---|---|---|
| `companies.json` | Única lista de compañías: ticker, nombre, CIK, color, monograma | Tú (o el alta automática, fase 3) |
| `data/<TICKER>.json` | Datos automáticos con fuente de cada cifra | **Solo el Action. Nunca a mano.** |
| `data/index.json` | Resumen de todas las compañías para la web | Solo el Action |
| `analysis/<TICKER>.json` | Tus supuestos y textos: DCF, scorecard, veredicto, directiva, MOAT, riesgos, última presentación de resultados (`mgmt.call`) y series por segmento que la SEC no publica (`fin_manual`) | Tú, versionado en git |
| `analysis/_plantilla.json` | Análisis en blanco para compañías nuevas | — |
| `manual/<TICKER>.json` | Precios objetivo de los analistas (media, rango e historial) y estimaciones de resultados introducidos a mano (la web lo marca «manual») | Tú o la revisión tras resultados |
| `lecturas/<TICKER>/` | Copia en texto de la última nota de resultados, el último 10-Q/10-K, los 8-K recientes y las webs oficiales (con su dirección original en la cabecera) | Solo el Action |
| `data/resultados/<TICKER>/` | Informe de resultados de cada presentación (JSON y PDF) e histórico de segmentos | Solo el Action |
| `data/estimaciones/<TICKER>/` | Foto del consenso de Finnhub antes de cada presentación | Solo el Action |
| `resultados.html` | El informe de resultados (pantalla, impresión y PDF) | — |
| `fetcher/` | Código Python (solo biblioteca estándar) | — |
| `tests/` | Tests sintéticos de cada regla y tests de aceptación con fixtures reales | — |
| `valorador.html` | La web (solo la estructura de la página) | — |
| `css/valorador.css` | Estilos de la web | — |
| `js/valorador.js` | Interfaz, carga de datos y gráficos de la web | — |
| `js/motor-dcf.js` | Motor del DCF y escenarios (lo usan la web y `scripts/impacto_dcf.mjs`) | — |
| `ajustes.json` | Ajustes de la web: dirección del Worker de precio en vivo | Tú |
| `data/_mercado_hoy.json` | Indicadores de «Mercado hoy» | Solo el Action |
| `data/_calendario_resultados.json` | Calendario semanal de resultados (Finnhub) | Solo el Action |
| `manual/_mercado.json` | Prima de riesgo del WACC y valores manuales de «Mercado hoy» (NAAIM, CNN, MOVE) | Tú (o el botón «Apuntar valores») |
| `worker/` | Cloudflare Worker del precio en vivo (se pega en Cloudflare, no se publica en Pages) | — |

## Fuentes de datos

- **Cifras financieras:** solo SEC EDGAR (`data.sec.gov/api/xbrl/companyfacts` y `data.sec.gov/submissions`), con User-Agent identificado, como máximo 5 peticiones por segundo y reintentos con espera creciente.
- **Precio:** Finnhub, endpoints `/quote` y `/stock/metric` (rango de 52 semanas) (API oficial, plan gratuito de 60 llamadas por minuto). Proveedor abstraído en `fetcher/prices.py`; para cambiarlo basta con otra clase `PriceProvider`.
- **Consenso:** las recomendaciones (compra/mantener/venta) llegan de Finnhub `/stock/recommendation`, gratuito. Los **precios objetivo** (media, mínimo y máximo) no están en ninguna API gratuita (Finnhub y Alpha Vantage los cobran; comprobado el 12-nov-2026). Van en `manual/<TICKER>.json` y los actualiza la revisión tras resultados con su fuente y fecha; cada cambio de la media se añade a `historial_objetivo`, que la web compara con tu valor. La web avisa si el dato tiene más de 30 días o es anterior a los últimos resultados.
- **Mercado hoy:** FRED, Tesoro, OFR, Cboe, Finnhub y Twelve Data por sus API o descargas oficiales. La única lectura de una página web es la encuesta de la AAII en aaii.com, que es quien publica el dato; si falla, se apunta a mano.
- No se hace scraping de webs de terceros.

## Reglas de extracción

1. **Varias etiquetas por concepto.** Ingresos: `RevenueFromContractWithCustomerExcludingAssessedTax`, `Revenues`, `SalesRevenueNet` (y la variante *IncludingAssessedTax*), combinadas por periodo: en cada año manda la etiqueta con datos más recientes. **Ajuste por compañía:** `"etiqueta_ingresos": "Revenues"` en `companies.json` hace que mande esa etiqueta mientras esté al día. Se usa en Vistra, donde `RevenueFromContract...` excluye el resultado de sus coberturas de energía y no es el total de «Operating revenues» de su cuenta de resultados (2023: 13.804 M frente a 14.779 M). No se aplica de forma general: en Chevron `Revenues` es «Total revenues and other income» e incluye resultados de participadas. Beneficio neto: `NetIncomeLoss`, con `ProfitLoss` como alternativa. Deuda: `LongTermDebtNoncurrent` + `LongTermDebtCurrent` (o `DebtCurrent`) y, si no, `LongTermDebt`, `LongTermDebtAndCapitalLeaseObligations`, notas convertibles o senior. El catálogo completo está en `fetcher/concepts.py`.
2. **Etiqueta obsoleta.** Se descarta si su último dato va más de 60 días por detrás de los ingresos (queda un aviso informativo).
3. **Duplicados.** Un mismo periodo aparece en varios informes: queda el presentado más recientemente (así entran las reexpresiones).
4. **Anual** = periodo de 350–380 días en un 10-K. **Trimestre** = 80–100 días. Los flujos de caja, que la SEC da acumulados (6 y 9 meses), se convierten en trimestres restando.
5. **4T** = año − 1T − 2T − 3T. El 4T de **ingresos** se acepta solo si encaja con el 3T y el 1T siguiente (ratio 0,6–1,9); si no, se descarta y se avisa. El resto de conceptos sigue la decisión de los ingresos de ese año: con datos reales, aplicar el ratio a cada concepto tiraba trimestres legítimos (caja operativa estacional de Amazon, beneficio neto con extraordinarios de Broadcom o Alphabet). **Compañías estacionales** (`"estacional": true` en `companies.json`, como Moderna, que vende casi todo en el 3T y el 4T): el 4T solo se contrasta con el 3T y con un rango de 0,25–4, y los saltos de ingresos se miden frente al mismo trimestre del año anterior (aviso si sube más de un 150% o cae más de un 60%).
6. **Caída de ingresos > 25 %** en un año: aviso de posible operación discontinuada o reclasificación (caso AppLovin 2023).
7. **Años de 52/53 semanas** (Broadcom): los trimestres se etiquetan por su cierre respecto al fin de ejercicio que publica la SEC; aviso informativo.
8. **Sin deuda etiquetada** (Reddit): deuda = 0 con la marca `"asumido": true` y aviso.
9. **Balance:** solo los saldos de los ~16 meses anteriores al último informe.
10. **Acciones:** las de la portada del último informe (`dei:EntityCommonStockSharesOutstanding`). Las compañías con varias clases (Alphabet, AppLovin, Reddit) solo las publican por clase, y la API de la SEC no las incluye; entonces se usan las acciones diluidas medias del último trimestre, con aviso informativo.
11. **Informes:** del último 10-Q/10-K y del último 8-K de resultados (Item 2.02) se guardan fecha, tipo, enlace al documento y enlace al Exhibit 99.1.
12. **Compañías extranjeras** (20-F, IFRS): se marcan `"soportada": false` con un aviso; no se muestra ninguna cifra.

## Formato de cada cifra

```json
{
  "valor": 127577000000,
  "fuente": "SEC EDGAR · 10-Q",
  "url": "https://www.sec.gov/Archives/edgar/data/1652044/…-index.htm",
  "fecha_presentacion": "2026-10-29",
  "etiqueta": "us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax",
  "periodo_inicio": "2026-07-01",
  "periodo_fin": "2026-09-30",
  "formulario": "10-Q",
  "accn": "0001652044-26-…",
  "periodo": "3T26",
  "derivado": "Año − 1T − 2T − 3T"
}
```

Los valores están en dólares (no en millones), salvo el BPA (dólares por acción) y las acciones (número). `derivado` solo aparece cuando la cifra se calcula a partir de otras.

## Avisos

Cada `data/<TICKER>.json` lleva una lista `avisos` con `nivel` (`info`, `aviso` o `error`), `codigo` y `mensaje` en español. Códigos: `etiqueta_obsoleta`, `4t_descartado`, `trimestres_no_suman`, `posible_discontinuada`, `salto_raro`, `anio_52_53_semanas`, `deuda_asumida_cero`, `componente_no_etiquetado`, `concepto_no_encontrado`, `informe_sin_xbrl`, `sin_precio`, `cik`, `no_soportada`. La web (fase 2) los mostrará junto a la cifra afectada.

## Ejecutar en local

```bash
export SEC_USER_AGENT="Ana Pérez ana@ejemplo.com"
export FINNHUB_API_KEY="…"            # opcional
python -m fetcher.main                 # todas
python -m fetcher.main --only GOOGL    # una
pip install pytest && python -m pytest -v
```

## Problemas frecuentes

- **El Action no hace commit:** revisa el paso 5 (permisos de escritura).
- **Error «Falta SEC_USER_AGENT»:** la variable del paso 2 no existe o no tiene el formato «Nombre email».
- **No se ejecuta de noche:** GitHub desactiva los workflows programados de repositorios públicos tras 60 días sin actividad; el propio commit diario lo evita, pero si lo ves desactivado, reactívalo en *Actions*.

## Noticias

Cada noche, la pestaña Fuentes reúne hasta 30 titulares del último mes de cuatro orígenes, sin leer ninguna web:

| Origen | Qué aporta | Cómo se obtiene |
|---|---|---|
| Prensa financiera | Yahoo Finance, Seeking Alpha, Benzinga, Motley Fool, Zacks, CNBC… | APIs de Finnhub y Marketaux (opcional, con sentimiento) |
| Medios del sector | Utility Dive, World Nuclear News, The Next Platform, Data Center Dynamics, AdExchanger, Digiday, Oil & Gas Journal, Food Dive… | Feed RSS que publica cada medio, filtrado por el nombre de la compañía y sus alias |
| Notas de prensa | Business Wire, PR Newswire (GlobeNewswire bloquea a los robots) | Feed RSS de cada agencia; solo cuenta si la compañía está en el titular |
| Oficial | 8-K presentados a la SEC, con su tema en español | `submissions` de EDGAR (sin peticiones extra) |

- **Qué medios lee cada compañía:** campos `medios` (ids de `fetcher/news.py`) y `alias` (otros nombres: Google, AWS, VMware…) de `companies.json`. Al dar de alta una compañía se le asignan medios según su sector (código SIC); puedes cambiarlos a mano.
- **Sin duplicados y con variedad:** la misma noticia en dos medios cuenta una vez (gana el medio original sobre Yahoo), y cada medio tiene un tope (Yahoo 10, el resto 6). Si no hay bastantes medios distintos se rellena, pero Yahoo nunca pasa de 15.
- **Se acumula:** los feeds RSS solo muestran lo último, así que lo encontrado se conserva noche a noche durante 30 días.
- **Si un medio falla,** la compañía no recibe avisos: el estado de cada feed queda en `data/_noticias_estado.json`. El workflow **Probar fuentes de noticias** muestra qué feeds responden y qué titulares encuentran para un ticker.
- **Reuters, FT, Bloomberg, WSJ e Investing** no ofrecen API ni RSS públicos para esto. Sus artículos se leen para escribir el análisis con tu sesión iniciada en el navegador de la app de escritorio (ver `claude/fuentes-de-prensa.md` en el proyecto), y en la web quedan los enlaces «Buscar en…».


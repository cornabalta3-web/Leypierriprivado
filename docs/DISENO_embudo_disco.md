# Embudo con el disco de SIPO: diseño

> **Diseño, no implementado. Fecha: 04/12/2026; revisado contra las fuentes el 05/12/2026.** El diagnóstico gratis (§6) está programado desde el 06/12/2026 y se adaptó el 09/12/2026 al formato real de la entrega de SIPO (§6.2). El 11/12/2026 se sumó, aparte, la lectura gratis de los documentos de cada expediente por texto (§6.7).

Este documento complementa `docs/DISENO_lector_expedientes.md`, del 13/10/2026, que acá se llama **el diseño anterior**. No lo repite: cuando algo de ese diseño sigue valiendo, se remite a su sección (§). Lo que reemplaza está dicho en el §1.1.

Como el anterior, tiene dos públicos:

- **Balta.** Cada sección empieza con un bloque **En pocas palabras**, en castellano llano.
- **Las sesiones de Claude Code que lo implementen.** Lo técnico va en los bloques **Detalle técnico**.

**Qué cambió desde el 13/10/2026.**
- El 02/12/2026 SIPO entregó un kit: el listado `Expedientes_uejecutora_2026-12-02.xlsx` (35.007 expedientes, 1.492.065 páginas, unos 258 GB), un script de descarga (`DESCARGAR_IMAGENES.bat` y `descargar_imagenes.ps1`), checksums y un LEEME.
- Los archivos van a estar en un **disco externo del Gobierno conectado a una sola computadora: la de la Escribana General.** Acá se la llama **la computadora del disco**. Todo lo que lea el disco se hace ahí.
- El sistema principal es la versión web (GitHub Pages, datos cifrados en `datos/*.enc`), no el kit con `pierri.db` que suponía el diseño anterior.
- La planilla de trámites (SIA) ya estima la posesión de casi todos los expedientes, y los elegibles ya se dividen en «con resolución» y «sin resolución».
- **El 09/12/2026 se conoce el formato real de la entrega**, por el manifiesto de checksums del kit, sin bajar imágenes (son cifras agregadas, sin datos de nadie). El disco de SIPO no llegó: la entrega se está bajando con el script del kit a un disco externo (decisión 17). En la carpeta que se elige (`E:\Expedientes`) están los archivos del kit y la carpeta `EXPEDIENTES\<expediente>\`, una por expediente: **1.492.065 archivos PDF, 258 GB, 35.007 carpetas**. Unos 28.100 expedientes vienen **un PDF por cara de hoja**, frente y dorso (`0001_FrenteColor-1-1.pdf`, `0002_DorsoColor-1-1.pdf`…), y 6.888 en **un solo PDF** (`0001_<expediente>.pdf`). Las «1.492.065 páginas» del listado son esos archivos. Lo que cambia en el diagnóstico está en el §6.2.

**Marcas.**
- **[V]** verificado el 04/12/2026, y la verificación se repitió el 05/12/2026: en el código del repositorio, en la documentación de Anthropic (`platform.claude.com/docs`, consultada esos días), en MDN, en el código fuente de Chromium (`raw.githubusercontent.com`: el código, las definiciones de políticas y las traducciones), en la documentación de .NET, o con pruebas sobre PDF inventados. Lo medido con PDF inventados que no dejó registro en el repositorio va como [C].
- **[B]** resumen del buscador: la página no se pudo abrir.
- **[E]** estimado: es una cuenta, y la cuenta está a la vista.
- **[C]** a calibrar con el disco real o en el piloto.
- **[sin verificar]** cifra que salió de la conversación y nadie contó.
- **[T], [P] y [NV]** son las marcas jurídicas del diseño anterior y se usan igual: [T] fragmento textual no cotejado, [P] resumen del buscador, [NV] no verificado. Antes de usar una cita en un documento oficial hay que cotejarla (diseño anterior, encabezado).

**Vocabulario** (además del del diseño anterior):
- **Listado de SIPO**: el Excel del kit del 02/12. No es la planilla de trámites (SIA), que ya está cargada en la web.
- **Huella**: SHA-1 de los bytes del archivo, recortada a 16 caracteres. Es la misma en el kit y en la web (`web/pierri_web.js:155`, `pierri_lector.js:26`) [V].
- **Texto útil**: una página tiene texto útil si su capa de texto (OCR) alcanza para leerla por reglas (umbral en §3.4).
- **Borde**: estimado a `margenBordeMeses` o menos de la fecha límite, antes o después (12 de fábrica, `pierri_core.js:47`; en la web lo fija el administrador en `datos/criterio.enc`) [V, `pierri_core.js:177`].
- **Ventana**: un grupo de páginas consecutivas de un expediente que se manda junto a la IA. La **ventana final** son las últimas páginas que no están en blanco.
- **Estado del disco**: lo que el sistema sabe de un expediente después de mirar su PDF en el disco (§4).

---

## 1. En pocas palabras

**En pocas palabras.** Las respuestas a lo que preguntó Balta.

**¿Se puede hacer el relevamiento entero en la computadora del disco?** Sí, una vez que se programe el panel «Disco» (§10.2), que hoy no existe.
- Con el disco enchufado, se abre la misma web de siempre en Chrome y se elige la carpeta del disco: un botón y dos confirmaciones (§2). El sistema recorre ahí mismo los 35.007 expedientes. No hay que instalar nada.
- Los PDF enteros no se copian ni se suben a ningún lado. Lo que sale de la computadora:
  - a la IA de Anthropic, solo páginas elegidas: la resolución y, si hace falta, las últimas o las primeras páginas del expediente (hasta unos 15 GB con OCR; de 37 a 51 GB sin OCR, §5). Eso depende de la autorización (condición 1);
  - a GitHub, los resultados, cifrados como hoy;
  - a Catastro (IDECOR), los números de cuenta de las resoluciones leídas, como hoy.
- Desde otra computadora se ven todos los resultados. Lo que necesita el PDF se hace solo en la computadora del disco y solo con el usuario de administrador: leer y controlar con IA, mirar una página, controlar el borde a mano, elegir entre la planilla y la declaración, y la verdad a mano del piloto (3 a 4 horas). O sea, Balta frente a esa computadora y en horario de oficina.

**¿Es un PDF por expediente?** No (09/12/2026). Unos 28.100 expedientes vienen en una carpeta con un PDF por cara de hoja, frente y dorso, y 6.888 en un solo PDF. El sistema mira cada carpeta como un solo expediente, con las páginas en el orden de las fojas, y la resolución se busca en el expediente entero aunque quede repartida en varios archivos (§6.2). Los dorsos se escanearon y casi todos están en blanco: no cuentan para la ventana final ni van a la IA.

**¿Se puede saber en qué páginas está la resolución sin leer todo el expediente?** Depende de una sola cosa que todavía no sabemos: **si los PDF traen texto (OCR)**.
- **Con texto:** sí, gratis. La computadora busca las palabras de la resolución (VISTO, RESUELVE, PROTOCOLÍCESE) y no se le manda nada a la IA para encontrarla.
- **Sin texto:** se le mandan a la IA solo las últimas páginas del expediente (para empezar, 8 de las unas 43 que tiene en promedio), porque suponemos que la resolución está cerca del final. No está comprobado. Si no está ahí, las anteriores. El piloto mide dónde está de verdad, y si el supuesto falla, el costo sube (§5.3, peor caso).

**¿Hace falta que el Excel de los 35.007 esté en el disco?** No. Vino en el zip del 02/12 y se carga desde donde esté. Sirve para cruzar archivos con expedientes, pero el sistema puede andar sin él, porque ya tiene la planilla de trámites.

**¿Se puede saber si los expedientes sin resolución «son aplicables»?** No. Lo que el sistema dice, y ya dice hoy, es **Elegible o No elegible solo en cuanto a la antigüedad de la posesión**, según el criterio configurado. Si el caso es aplicable a la ley no lo puede decir, porque:
- la reglamentación de la Ley 8932 no está dictada;
- quien verifica los requisitos es la autoridad de aplicación, «pudiendo desestimar las solicitudes que no reúnan los requisitos exigidos» (Ley 24.374 art. 6 inc. b [T]).

Lo que agrega el disco:
1. **En los que tienen resolución, leerla.** La fecha de la posesión pasa de estimada a leída. Son hasta 17.759 según la planilla [sin verificar]; cuántos están en el disco lo dice el diagnóstico.
2. **En los que no tienen resolución y están cerca de la fecha límite, o no tienen fecha, leer la declaración jurada del expediente.** Sirve para ver si confirma la estimación de la planilla o queda del otro lado. Las dos son lo que declaró quien inició el trámite: ninguna acredita la posesión.
3. **Confirmar con el texto del expediente que de verdad no tienen resolución.** Es gratis si hay OCR.

**¿Cuánto cuesta y cuánto tarda?**
- Primero, una pasada gratis por todo el disco, sin IA: con lo medido el 09/12/2026 en Chromium sobre expedientes inventados con el formato de la entrega (un PDF por cara), unas 1,2 h con «Despacio» y unas 0,7 h con «Rápido» (3 procesos); con la lectura del disco, el listado de 1.492.065 archivos y archivos más pesados que los inventados, se da de 1 a 3 horas. En la computadora del disco lo dice la muestra rápida [C].
- IA con OCR: entre casi nada y unos **US$ 60** como techo. Sin OCR: **US$ 31 a 59**, más unos US$ 25 si hace falta el Paso 5 (hasta 31 si el caché de las instrucciones no acierta; §3.8). Leer todas las páginas costaría US$ 310 a 1.040: el embudo existe para no hacerlo (§5).
- Máquina: una noche con OCR; una o dos sin OCR, si la cuenta de Anthropic está en el nivel Start o más arriba (el nivel de uso que Anthropic le da a la cuenta; se ve en la consola, §5.5 y §10.1). Con OCR manda la espera de las respuestas; sin OCR, también la velocidad de subida a internet de la oficina.
- Antes de gastar en serio, y con la autorización contestada, un piloto con 40 expedientes: menos de US$ 3 de IA y unas 3 a 4 horas de Balta verificando a mano (§7).
- Lo que más tarda no es la máquina: es la verificación a mano y lo que quede con dudas.

**Condiciones, ninguna resuelta todavía:**
1. Que la autorización cubra mandar a la IA de Anthropic páginas de estos expedientes. Primero las resoluciones: hoy no está confirmado que estén cubiertas (`docs/SPEC.md`, §13, ABIERTO). Además, nombradas expresamente, las que no son la resolución: las últimas páginas cuando no hay OCR y la declaración jurada. Esas traen datos de terceros (testigos) y pueden traer datos de salud. Falta también revisar los términos de uso de datos de la API y leer la política de retención comercial de Anthropic, que todavía no se pudo abrir (§2, punto 3). Quién firma la autorización (ministro, UEST, EGG) queda para Balta.
2. Que Sistemas permita usar Chrome sobre el disco y dejar la computadora prendida de noche.
3. Que la Escribana General esté de acuerdo con que se use su computadora de noche para la corrida, y en horario de oficina para los controles a mano y el piloto. Si la corrida de noche va con la sesión de Windows desbloqueada (§2, opción a), la computadora queda desbloqueada toda la noche, en una oficina cerrada con llave.
4. Que SIPO confirme cómo vienen los archivos, o que lo diga el diagnóstico.
5. Que la autorización no exija retención cero (ZDR: que Anthropic no guarde nada de lo que se le manda, ni siquiera por seguridad). Si la exige, la web no puede llamar a la IA desde el navegador y el plan cambia (§2).

**Detalle técnico.**

### 1.1 Qué queda del diseño anterior

| § del diseño anterior | Qué pasa | Por qué |
|---|---|---|
| §1, universo | **Cambia.** El universo pasa a ser los 35.007 del listado de SIPO, todos con PDF [C]. Las categorías de Neura («solo resolución», «sin digitalizar») pueden no existir en SIPO. Los fines del §1 (motivo de baja, cuenta faltante, indicios) quedan para después: esta versión cubre la resolución y la declaración jurada | Lo que pidió Balta: «leer los expedientes y ver los que no tienen la resolución» |
| §2, la norma | **Sigue entero, con una excepción:** la declaración jurada se compara con el criterio configurado, el mismo de la estimación de la planilla, para que «mismo lado / otro lado» compare lo mismo. Si el criterio es el plazo móvil (proyecto PE-13/26, con media sanción según la SPEC; su estado actual está a cotejar [NV]), la ficha lo dice (§3.6). Las anclas (§2.1), lo que se puede afirmar (§2.2) y lo que no se codifica (§2.3) siguen igual | El disco no cambia la ley |
| §3, tipos y roles | **Sigue** como lista de trabajo. Acá se usan solo `RESOLUCION`, `RESOLUCION_TRAMITE`, la cédula y `DDJJ_POSESION`, como marcas de página | — |
| §4.1, `procesar_cuerpos.js`, `carpetaCuerpos`, `--importar-cuerpos`, los comandos | **Reemplazado** por el panel «Disco» de la web (§2 y §3). Node queda como plan B para un solo paso (§2) | La web es el sistema principal y no tiene `pierri.db` |
| §4.2 Paso 0, la cola desde `inventario` | **Reemplazado.** La cola sale de la planilla SIA (§3.1) | La planilla trae resolución, estado y estimación |
| §4.2 Paso 1, el perfil de página | **Sigue la idea.** Pasa a ser el diagnóstico en el navegador (§6), guardado en la computadora y no en `paginas.jsonl` | — |
| §4.2 Paso 2, reglas por foja | **Sigue solo la parte de fojas resolutivas**, como «modo expediente» (§3.4). `clasificarFoja` y los demás tipos, para después | — |
| §4.2 Paso 3, decisión «sin triaje con miniaturas porque rasterizar es una dependencia nueva» | **La premisa cae** [V]: el navegador dibuja páginas con canvas, y en Node `pdfjs-dist` 4.10.38 ya trae `@napi-rs/canvas` como dependencia opcional. Aun así, esta versión no usa miniaturas por defecto (§3.5) | — |
| §4.2, tramos de ≈80.000 tokens o ≈28 MB | **Cambia:** tramos de hasta 60.000 tokens. Los 28 MB dejan de cortar | El límite por pedido es 128 MB (§1.2) |
| §4.2 Paso 4, segunda lectura con Sonnet | **Fuera** de esta versión | Con el control gratis contra la planilla alcanza (§3.7) |
| §4.4, el pedido al modelo | **Sigue** la tabla de parámetros por modelo, la salida con esquema y el manejo de rechazos. **Batch queda afuera** (§2). El `custom_id` pasa a ser la clave de pedido (§3.10) | — |
| §4.5, no pagar dos veces | **Sigue el principio.** La clave es huella del archivo + páginas + propósito + versión (§3.11) | — |
| §4.6, fojas sin OCR | **Cambia:** el OCR se le pide a SIPO, no a Neura; rasterizar ya no es una dependencia nueva; el OCR local (tesseract) sigue siéndolo | — |
| §4.7, arreglos al lector | Los puntos 1 y 2 entran en el modo expediente (§3.4). El 3 (`esTomo`) no importa para el disco. El 4 (tokens desglosados) sigue y va de los primeros (§10.2) | — |
| §5.1 a §5.3, tablas, `PRAGMA`, migración, respaldo | **Reemplazado.** Lo local va al navegador de la computadora del disco (IndexedDB); lo compartido, cifrado a `datos/` (§3.11) | No hay base SQLite en la web |
| §5.4, disco | **Sigue:** los PDF no se duplican. «Ver la página» anda solo en la computadora del disco | — |
| §5.5, datos personales | **Sigue** (cita corta, `DOC_SENSIBLE`, autorización que nombre las páginas del cuerpo). Se agrega un riesgo nuevo: el almacenamiento del navegador lo comparten los sitios de la misma cuenta de GitHub Pages (§2) | — |
| §6.1 a §6.3, §6.5 a §6.7, evidencia e indicios | **Siguen** para una etapa posterior. Esta versión no arma indicios documentales | Dependen de §13.A 1 a 5 y 12 |
| §6.4, cuatro fechas | Esta versión llena `posee_desde_ddjj` y lo guarda siempre aparte, nunca como lectura (§4). En dos casos pasa a ser la fecha de la estimación: cuando la planilla no trae fecha (decisión 8) y cuando una persona elige la declaración en Controlar. Esto se aparta del diseño anterior (§6.4, «ninguna absorbe a las otras»; §6.7) y cambia la definición de la estimación en `CLAUDE.md`, que hay que actualizar. Si la planilla tiene su estimación, no se borra: queda al lado | — |
| §6.6, `SIN_CUERPO_DIGITALIZADO` | Deja de describir a los 35.007 | Todos tienen PDF [C] |
| §7, motivos de baja | **Fuera**, salvo contar las resoluciones de trámite y las cédulas que aparezcan | — |
| §8, vista «Cuerpos» y rutas `/api/...` | **Reemplazado** para esta versión: no hay vista nueva. Un panel «Disco» en «Cargar y cruzar» y líneas nuevas en la ficha de Expedientes (§4). «Cuerpos» queda para los indicios | El Tablero ya gira alrededor de `certeza()` y `proximoPaso()` |
| §9.1 y §9.2, precios | Confirmados, con las correcciones del §1.2 | — |
| §9.3 a §9.6, cifras y piloto | **Reemplazados** por §5 y §7 | Otro universo y otro embudo |
| §9.7, control del gasto | **Sigue,** adaptado: tope en la web y límite en el Workspace (§3.11) | — |
| §10, calidad | **Sigue:** medición a ciegas y regresión del lector actual (23 de 23) | — |
| §11, etapas | **Reemplazado** por el orden del §10 | — |
| §12, muestras de Neura | **Reemplazado** por el diagnóstico (§6) y el piloto (§7) | — |
| §13.A y §13.D, preguntas | **Siguen todas abiertas.** Las que pesan acá son la 3, la 5, la 8, la 11 y la 12 del §13.A, y la 29 del §13.D (§8.4) | — |
| §13.B 14, 17 y 18 | La 17 (export del SUAC) la cubre la planilla SIA, que trae iniciador, DNI y estado (`pierri_sia.js:36-53`) [V en el código; C cuánto cubre]. La 14 y la 18 las contesta el diagnóstico | — |
| §13.C 21, «si Haiku 5.5 usa el tope de ≈4.784 tokens» | **Contestada:** una página de PDF tiene tope de 1.568 tokens de imagen en todos los modelos [V] | — |

### 1.2 Correcciones al diseño anterior

Ese archivo no se editó. Lo que hay que corregir en él:

- **`:390` y `:966`:** el límite por pedido con PDF es **128 MB**, no 32 [V, `build-with-claude/pdf-support`]. La guía de la API que usa Claude Code, en su copia del 03/11/2026, todavía decía 32 MB. Con los pedidos de este diseño (hasta 36 páginas, unos 8 MB en base64) da igual.
- **`:399-400`, `:928`, `:964`, `:1001-1002`, `:1012`, `:1022`, `:1032`, `:1178` y `:1325`:** el escenario «imagen al tope (≈4.784)» **no corre para páginas de PDF**, que tienen tope de 1.568 tokens de imagen en todos los modelos [V, `pdf-support`]. Corre solo si la página se manda como imagen grande a un modelo 4.7 o posterior, Haiku 5.5 incluido [V, `build-with-claude/vision` y `models/haiku-5-5/migration-guide`].
- **`:944`:** la lectura de caché de Sonnet 5.5 es US$ 0,10 por millón [V, `about-claude/pricing`].
- **`:432`:** la temperatura fija ya no está en `pierri_lector.js:72`; está en `pierri_tomos.js:216` [V].

### 1.3 Datos de partida

| Dato | Valor | Marca |
|---|---|---|
| Expedientes en el listado de SIPO | 35.007 | dato de SIPO |
| Archivos PDF (el listado los llama páginas) | 1.492.065, en 35.007 carpetas | dato de SIPO y manifiesto del kit (09/12/2026) |
| Tamaño | unos 258 GB | dato de SIPO y manifiesto |
| Expedientes en carpeta de páginas (un PDF por cara) | unos 28.100: 742.559 frentes y 742.516 dorsos «Color», 217 y 217 sin «Color», 2 frentes sin número y 2 con un número de más | manifiesto |
| Expedientes en un solo PDF | 6.888 (`0001_<expediente>.pdf`, mediana 1,2 MB) y 98 más (`0001_<n>.pdf`) | manifiesto |
| Archivos por expediente | promedio 1.492.065 / 35.007 = 42,6 [E]; mediana 32, percentil 90: 90, máximo 984 | manifiesto |
| Tamaño de cada cara | frentes: mediana 210 KB (percentil 10: 104, 90: 342); dorsos: mediana 48 KB (37 y 233). El 60 % de los dorsos pesa menos de 60 KB: casi todos en blanco | manifiesto; [C] cuántos en blanco, lo dice el diagnóstico |
| Bytes por archivo, promedio | 258 GB / 1.492.065 = 172,9 KB | [E] |
| Fojas con contenido por expediente | menos que los archivos: la mitad de las caras de los 28.100 son dorsos, casi todos en blanco. Las cuentas del §5 que multiplican por 42,6 páginas por expediente (el peor caso, «todas las páginas») quedan altas | [E]; [C] la cifra, lo dice el diagnóstico (§6.4, puntos 5 y 7) |
| Con resolución según la planilla | 17.759 | [sin verificar]: sale hoy de la pantalla «Planilla de trámites» |
| Sin resolución según la planilla | 35.007 − 17.759 = 17.248, solo si la planilla y el listado son el mismo universo | [C]: no está confirmado (el diseño anterior contaba 49.668 expedientes en el SIA). Cuántos hay en la planilla y cuántos de ellos están en el disco lo dice el cruce del diagnóstico (§6.4, punto 8) |
| Estimados sin resolución, del borde o sin fecha | 3.000, **solo como ejemplo** para las cuentas | [C]: sale hoy de Expedientes |
| Muestra al azar fija (`enMuestra`, 1 de cada 200) | 17.248 / 200 ≈ 86 de los sin resolución | [E] sobre una cifra [C] |
| Resoluciones escaneadas según Neura | 7.082 | inventario del 13/10/2026 |

**La tensión que el disco va a resolver.** Neura contaba 7.082 resoluciones escaneadas; la planilla registra resolución en unos 17.759. O sea, unas 10.700 resoluciones estarían adentro del cuerpo o no estarían escaneadas, si los 17.759 están entre los 35.007 del disco; si la planilla incluye expedientes sin digitalizar, la diferencia es menor. Es la pregunta que quedó abierta en `docs/SPEC.md:508`, y el diagnóstico la contesta si hay OCR (§6).

---

## 2. Dónde corre

**En pocas palabras.**
- **En el navegador**, con la web de siempre, en la computadora del disco. No se instala nada.
- **Un perfil de Chrome aparte**, «Relevamiento», que se usa solo para esto. No toca las pestañas de la Escribana General y protege los datos que quedan en el navegador.
- No se usa el modo «por lotes» de Anthropic (Batch), que cobra la mitad. Con este embudo el ahorro es de US$ 13 a 30 en total. Que Batch ande desde el navegador no está documentado ni probado [C]. Con un programa instalado sí anda, pero instalar programas en una computadora del Gobierno no se justifica por esa plata.
- Hay un plan B: un programa que se instala en esa computadora (Node), para tres casos (abajo).

> **Decisión:** el relevamiento corre en la web, en el navegador de la computadora del disco, eligiendo la carpeta del disco. **Por qué:**
> 1. **Lo que decide qué leer está solo en la web, cifrado:** la planilla, el criterio y lo ya leído. Con el programa de consola habría que sacar la planilla descifrada a esa computadora y programar una importación nueva, porque la de hoy reemplaza todo lo anterior (detalle técnico abajo).
> 2. **Lo que más ahorra es el modelo, no Batch.** Haiku 5.5 cuesta la décima parte que Haiku 4.5 [V]. Batch ahorra la mitad de lo que queda: US$ 13 a 30 en todo el plan (§5).
> 3. **Privacidad.** La documentación de la API dice que el contenido de los pedidos y de las respuestas «is not retained by default», pero lo dice entre los compromisos de las funciones que necesitan guardar datos. Para la retención de siempre, sin acuerdo de retención cero, remite a la política comercial de Anthropic, que el 05/12/2026 no se pudo abrir: según resúmenes del buscador, dice que se borran dentro de los 30 días [B]. Lo que marquen los controles de seguridad puede guardarse hasta 2 años, aun con retención cero, y lo que exija la ley, sin plazo [V]. Batch guarda hasta 29 días y no admite retención cero [V]. Si la política comercial dice 30 días, la privacidad deja de ser una razón contra Batch. Es un dato para el pedido de autorización, no una conclusión jurídica.
> 4. **Nada que instalar ni que mantener en una computadora del Gobierno.** Lo que hace falta para leer los PDF ya viene dentro de la web [V].
>
> **Ojo:** si la autorización exige retención cero (ZDR), la web no puede llamar a la IA desde el navegador, porque la API rechaza esos pedidos [V]. Batch tampoco admite ZDR. En ese caso el plan B sería Node con pedidos directos, no Batch.

**Detalle técnico.**

**De dónde sale la decisión.**
- La planilla está en `datos/sia.enc` y el criterio en `datos/criterio.enc`. Con Node habría que programar una importación que *agregue*: hoy `importar` reemplaza entero lo del kit (`web/pierri_web.js:950-971`, aviso en `tablero_pierri.html:1932-1934`) [V].
- pdf.js, pdf-lib y xlsx ya vienen dentro del sitio, en `web/vendor/` [V], y `pierri_tomos.js` es el mismo en el kit y en la web [V].
- Retención [V, `manage-claude/api-and-data-retention`, 05/12/2026]: «Conversation content (your prompts and Claude’s outputs) is not retained by default» está bajo «Where a feature necessarily requires storage, Anthropic designs for the smallest possible retention footprint under the following commitments». Para la retención estándar, la página remite a «the commercial data retention policy» (`privacy.claude.com/en/articles/7996866`), que el 05/12/2026 no se pudo abrir desde la sesión de Claude Code (el dominio no está permitido en su red); el enlace de la página de Batch (`support.claude.com/en/articles/7996866-…`) da 404. Lo de los 2 años está en «Retention regardless of arrangement». Batch: «up to 29 days after batch creation» (`build-with-claude/batch-processing`) y «No» en la tabla de retención cero.
- Con retención cero, la API rechaza los pedidos desde el navegador (CORS) aunque lleven el encabezado de acceso directo: devuelve 401 «CORS requests are not allowed for this Organization» [V, `api-and-data-retention` y `manage-claude/authentication`, «Browser-based applications»]. Esa misma página no excluye a Batch de los pedidos desde el navegador, ni lo incluye: por eso el [C] de arriba.

**Lo que hace falta en la computadora del disco:**

| | Navegador (lo elegido) | Node en la consola (plan B) |
|---|---|---|
| Programas | Chrome 122 o posterior. Desde esa versión, el permiso sobre la carpeta se puede conservar entre visitas [B la versión; V en el código de Chromium que hoy está prendido en escritorio, `kFileSystemAccessPersistentPermissions`]. Para no darlo en cada visita, en el cuadro que Chrome muestra al volver («Visualizar y editar archivos de la última vez que visitaste este sitio:») hay que elegir la opción de permitir en cada visita, o instalar el sitio (abajo) [B]. Edge también abre carpetas, pero no se sabe si conserva el permiso [C] | Node 22.13 o posterior (instalador con permisos de administrador, o el `.zip` portable si el antivirus lo deja [C]), el código del repositorio privado y `npm install` con salida a npm. Para dibujar páginas, `@napi-rs/canvas-win32-x64-msvc` [C] |
| Elegir la carpeta | `showDirectoryPicker({mode: 'read'})`: Chrome 86+ y Edge, no Firefox ni Safari [V, MDN]. La primera vez son tres pasos: el botón de la web, elegir la carpeta en el cuadro de Windows y contestar «Permitir» en el cuadro de Chrome «¿Quieres permitir que este sitio vea y copie archivos?» [V, código y traducción es-419 de Chromium]. La raíz de un disco USB (por ejemplo `E:\`) debería poder elegirse. En Windows, Chromium no deja elegir el perfil del usuario, el Escritorio, Documentos ni Descargas (ni las carpetas que los contienen; sí sus subcarpetas). Tampoco Windows, Program Files, AppData, ProgramData, la instalación de Chrome ni sus datos (ni lo que tienen adentro ni lo que los contiene), ni las carpetas con punto del perfil (.ssh, .config y otras). No hay una regla para raíces de unidad: `C:\` queda afuera porque contiene Windows, y `E:\` no contiene nada de eso [V en el código de Chromium, `GenerateBlockPaths` y `ShouldBlockAccessToPath`; C en esa máquina]. Fallaría si en `E:\` hubiera un Chrome portable o una carpeta de Windows redirigida al disco. Si Chrome la rechaza, muestra «No se puede abrir esta carpeta: … no puede abrir esta carpeta porque contiene archivos del sistema», con el botón «Elegir otra carpeta» [V]. Si no se puede, primero se elige la subcarpeta donde están los PDF; si tampoco, `<input webkitdirectory>`, que ya existe (`tablero_pierri.html:470`) [V], con las limitaciones del §9 | No aplica |
| Políticas de Sistemas | Que no bloqueen el acceso a archivos desde el navegador. En Chrome son tres políticas [V, definiciones de políticas de Chromium]: `DefaultFileSystemReadGuardSetting` (2 = ningún sitio puede pedir leer carpetas; 3 o sin fijar = se puede pedir), `FileSystemReadAskForUrls` / `FileSystemReadBlockedForUrls` (la excepción por sitio; el patrón es por origen, así que alcanza a todos los sitios de la cuenta en `github.io`) y `AllowFileSelectionDialogs` (deshabilitada, no se abre ningún selector de archivos: traba también `<input webkitdirectory>`). En Edge no se verificó [C] | Que dejen correr `node.exe` y que el antivirus no lo frene |
| Red | Salida a `api.anthropic.com`, `api.github.com` y al sitio publicado en `github.io` [C]. También a `idecor-ws.mapascordoba.gob.ar` (Catastro): cada guardado de lecturas le consulta las cuentas leídas (`web/pierri_web.js:1147-1153`, `pierri_core.js:422`) [V]. Si está bloqueado no traba nada: queda para el botón «Catastro» | Lo mismo, más npm |
| Credenciales | El usuario de administrador de la web. El token de GitHub y la clave de la API pasan a guardarse también en la computadora del disco, cifrados con la contraseña del administrador (`web/pierri_web.js:49-52`) [V]. Es un cambio a la regla de `CLAUDE.md` («la clave de API queda solo en la computadora del administrador») y de `web/pierri_web.js:41` y `:68` («un token de GitHub que queda solo en su computadora»; la clave, «solo en esta computadora»), y lo decide Balta. Para esa computadora, un token propio, de grano fino, solo para el repositorio publicado, con permiso de contenido y vencimiento a 90 días [C: que alcance para todo lo que escribe la web], y la clave del Workspace del §3.11. La contraseña de administrador la escribe solo él | La clave en una variable de entorno, a mano en cada sesión, y la planilla descifrada en el disco local (riesgo nuevo) |
| Energía | Enchufada, sin suspensión durante la corrida. La traba de pantalla (Wake Lock) anda solo con la página visible [V, MDN] | Lo mismo, con la consola abierta |
| Lugar | Unos 100 a 300 MB libres para lo que la web guarda en el navegador [E] | Lugar para los archivos de salida |

**El perfil aparte no es un detalle.**
- El almacenamiento del navegador es por origen, y **todos los sitios de GitHub Pages de una misma cuenta comparten el origen** `<cuenta>.github.io`. Por eso hoy el token y la clave se guardan cifrados (`web/pierri_web.js:49-52`) [V].
- Lo que este diseño guarda en IndexedDB (rutas del disco, respuestas de la IA, fechas de las declaraciones, la verdad del piloto) va **cifrado con una llave propia de la computadora del disco (LLD)**, por la misma razón. La LLD se guarda dentro de la bóveda del administrador (`datos/admin.enc`), que se vuelve a sellar en cada rotación (`web/pierri_web.js:497`) [V], así que no cambia cuando cambia la DEK. Eso tiene un costo: la contraseña vieja del administrador abre la bóveda vieja del historial, y con ella la LLD de hoy; quien la tenga y consiga una copia de la IndexedDB de ese perfil puede abrir lo guardado también después del cambio. Desde el 10/12/2026 lo mirado está además en el sistema (la rama `disco`, §6.3), cifrado con una llave que sale de la LLD: con la contraseña vieja y el repositorio, que es público, alcanza; ya no hace falta la copia de la IndexedDB. El comentario de `web/pierri_web.js:45-50` y el LEEME lo dicen. **Decisión de Balta: la LLD no cambia cuando cambia la contraseña del administrador.** Vive en la bóveda (`datos/admin.enc`); al cambiar la contraseña se vuelve a cifrar la bóveda (AK nueva, sellada para las llaves nuevas del administrador) y la LLD viaja adentro igual, sin cambiar, así que lo mirado se sigue abriendo sin rehacer nada (`cambiarClavePropia` → `cambiarUsuarios` en `web/pierri_web.js`, y el control «con la DEK y la AK rotadas, la LLD sigue» de `pruebas/prueba_panel_disco.js`) [V]. Se acepta el costo de arriba. Si algún día hace falta cerrarlo, lo más barato es una LLD nueva al cambiar la contraseña del administrador, que obliga a borrar y rehacer el diagnóstico (gratis). Con la DEK no serviría: desactivar a alguien o cambiar una contraseña la cambia (`web/pierri_web.js:45-47`, `:490-492`) [V], la pestaña se recarga (`:400-404`) y lo cifrado con la DEK vieja no se podría abrir más.
- La referencia a la carpeta no se puede cifrar. En un perfil donde solo se abre esta web, ningún otro sitio de la cuenta puede pedir permiso sobre ella.
- Si Chrome lo permite con este sitio, conviene **instalarlo como aplicación** en ese perfil: con el sitio instalado el permiso sobre la carpeta queda guardado [B], y una ventana propia es más difícil de cerrar sin querer. El sitio no tiene manifiesto: si Chrome no ofrece instalarlo, se sigue sin eso [C].

**La sesión vive solo en la memoria de la página** (`web/pierri_web.js:49`) [V]. Si la computadora se reinicia o se cierra la pestaña, para retomar Balta, el único administrador, tiene que volver a ingresar con su contraseña. No hay retomar desatendido, y está bien que no lo haya.

**Pestaña en segundo plano.** Con la pestaña oculta, los temporizadores encadenados (5 o más niveles) pasan a revisarse una vez por minuto. En el Chrome de hoy eso empieza al minuto de ocultarse una página ya cargada (a los 5 minutos si todavía estaba cargando, o si hay política fijada) [V, código de Chromium; MDN todavía dice 5 minutos]. No corre si la página sonó en los últimos 30 segundos, ni con WebRTC o WebTransport; sí con fetch y WebSocket [V, código]. Sistemas lo puede apagar con la política `IntensiveWakeUpThrottlingEnabled` en deshabilitada [V que existe]. Edge duerme las pestañas inactivas a las 2 horas por defecto, si la opción está prendida (políticas `SleepingTabsEnabled` y `SleepingTabsTimeout`) [B]. El Wake Lock se suelta cuando la página deja de verse [V, MDN]. Por eso:
- el avance no depende de temporizadores, salvo las esperas por saturación de la API: con la pestaña oculta, una espera suelta se alinea al segundo, y las encadenadas (5 o más niveles, como los reintentos) se estiran a un minuto o más;
- el PDF se procesa en Web Workers. Si los Workers quedan afuera del freno [C];
- la corrida de noche va de una de estas dos maneras, y Balta elige una con Sistemas y la Escribana General:
  - **(a) Sesión de Windows desbloqueada**, ventana visible con Wake Lock y oficina cerrada con llave. Toda la noche queda abierta la sesión de administrador de la web, con los datos descifrados, el permiso de escritura en GitHub y la clave de la API; y si la corrida va en la sesión de Windows de la Escribana General, también su cuenta.
  - **(b) Sesión bloqueada.** El Wake Lock no sirve. Sistemas configura que la computadora no se suspenda enchufada, y la corrida tiene que aguantar el freno de las pestañas ocultas, salvo que Sistemas lo apague con `IntensiveWakeUpThrottlingEnabled`; el piloto mide cuánto rinde. Que Chrome tome como oculta la ventana cuando la sesión está bloqueada no está verificado [C].

**Plan B (Node), solo en estos casos:**
1. Chrome y Edge no dejan elegir la carpeta del disco por política (por ejemplo, `AllowFileSelectionDialogs` deshabilitada traba las dos salidas), y Sistemas no da otra salida.
2. El piloto muestra que la pestaña no aguanta una noche.
3. Se decide leer gran parte de las páginas con IA (por ejemplo, los indicios documentales): ahí Batch ahorra cientos de dólares.

Aun así, Node haría **un solo paso**: mandar en Batch las páginas que la web ya ubicó y dejar un archivo que la web *agregue*. Ojo, nada de lo que hay sirve tal cual [V, en el relevamiento con PDF inventados]:
- `pierri.js` copia cada PDF a `embudo/` (`:420`), o sea, duplicaría los 258 GB;
- `procesar_lote.js` corta con `cortarTomo` sin el expediente (`:176`), reanuda por nombre de archivo (`:149`), junta en memoria el texto de todas las unidades (`:167-186`) y reescribe el `.jsonl` entero cada 10 lecturas (`:241`).

---

## 3. Los pasos del embudo

**En pocas palabras.** Dos principios:
- **Una sola pasada por los 258 GB, gratis, en la computadora del disco.** Lo que se mide ahí queda en la computadora y, si se pierde, se rehace.
- **La IA ve solo páginas elegidas.** Lo que se paga sube cifrado a GitHub enseguida y nunca se paga dos veces.

```
Disco (35.007 exp.) ─▶ Paso 0  Diagnóstico y lectura por texto (gratis, en la computadora)
                                  │
 planilla de trámites ──────────▶ Paso 1  Cruce y cola (gratis)
                                  │
                         [ piloto de 40 expedientes: §7 ]
                                  │
        ┌─────────────────────────┼──────────────────────────────┐
        ▼                         ▼                              ▼
 Con resolución            Sin resolución,                 Sin resolución,
 según la planilla         del borde o sin fecha           lejos del borde
        │                         │                              │
 ¿El texto la leyó?        Paso 3  Declaración jurada      Nada: queda la
   sí ─▶ leída                    (por texto, o las         estimación
   no ─▶ Paso 2  IA:              primeras 6 páginas)
         páginas ubicadas,
         o la ventana final
        │
 Paso 4  Control: lo leído por texto que choca con la planilla, el borde y la muestra
```

| Grupo, según la planilla y el criterio | Cuántos | Qué se lee | Costo |
|---|---|---|---|
| Con resolución, todavía sin leer en el sistema | hasta 17.759 [sin verificar] | Solo la resolución | Gratis con OCR; si no, Paso 2 |
| Con resolución ya leída en el sistema | [C] | Nada (con OCR, se compara gratis) | 0 |
| Sin resolución, del borde o sin fecha | 3.000 de ejemplo [C] | Solo la declaración jurada | Paso 3 |
| Sin resolución, de la muestra al azar | unos 86 [C] | La declaración jurada, para medir la planilla | Paso 3 |
| Sin resolución, lejos del borde | el resto de los sin resolución [C] | Nada. Con OCR, la pasada gratis confirma que no aparece una resolución | 0 |
| Anulados o archivados | [C] | Solo la pasada gratis | 0 |
| En el disco y no en la planilla | [C] | Se cuentan; después se decide (decisión 10) | — |

**Detalle técnico.**

### 3.1 Orden de la cola

Nada de lo que va a la IA arranca sin la autorización (condición 1). Lo gratis (Pasos 0 y 1) sí.

1. Con resolución, del borde: es donde leer cambia el resultado.
2. Con resolución, elegibles estimados.
3. Con resolución, sin fecha en la planilla.
4. Con resolución, no elegibles estimados.
5. Declaraciones juradas (Paso 3), una vez que la autorización las nombre.
6. Archivos en el disco y no en la planilla, si se decide leerlos.
7. Paso 5 (opcional).

Dentro de cada grupo, por número de expediente.

### 3.2 Paso 0. Diagnóstico y lectura por texto (gratis)

Es una sola pasada por el disco. El detalle está en el §6. Por cada expediente (una carpeta de páginas, mirada como un solo PDF, o un PDF suelto):
- lo abre con pdf.js y saca el texto de cada página, que **no se guarda**;
- mide las imágenes de cada página con pdf-lib, sin decodificarlas;
- calcula la huella (de una carpeta, la de las huellas de sus archivos);
- reconoce el expediente (§3.3);
- si hay texto útil, ubica la resolución y la declaración jurada, y lee la resolución con las reglas de hoy (§3.4).

Cuesta US$ 0 y tarda de 1 a 3 horas (lo medido en Chromium con expedientes inventados en caras da 1,2 h con «Despacio» y 0,7 h con «Rápido», sin la lectura del disco ni el listado) (§5.5). Primero se corre una **muestra rápida de 200 expedientes enteros** (unos minutos, sobre todo por listar los 1.492.065 archivos [C]), que da la velocidad real, y con ella el panel calcula las horas del total (§6.4, punto 1).

### 3.3 Paso 1. Cruce y cola (gratis)

- **Qué expediente es cada archivo**, en este orden: el nombre del archivo (`canonExpediente`, `pierri_sia.js`); la ruta; el listado de SIPO; el texto de la primera página. Se anota de dónde salió (`exp_de`).
  - Hoy `expedienteDelNombre` espera `documento_<expediente>_<hash>.pdf` (`pierri_tomos.js:61-64`) [V]. Cómo nombra SIPO los archivos está por verse [C].
- **Un expediente en una carpeta de páginas** (la entrega real, §6.2): la carpeta es el expediente, y su nombre, el número. Sus archivos se juntan en el orden de las fojas —por el número de orden que pone el script de descarga (`0001_`); sin él, por hoja, el frente antes que el dorso— y se miran como si fueran un solo PDF con esas páginas. Las páginas se numeran en el expediente entero: **una ventana o un bloque cruza de un archivo a otro**, y la resolución de tres páginas en tres archivos es una sola. Que el orden del número de orden sea el de las fojas lo confirma la muestra rápida [C].
  - La clave del pedido y `pdf_disco` usan la huella y la ruta de cada archivo de esas páginas (con un PDF por cara, uno por página).
- **Un expediente en varios PDF sueltos** (otras entregas, o los PDF que no son de una carpeta de páginas): se ordenan por nombre y se juntan por el expediente después de mirarlos; ahí las páginas se numeran dentro de cada archivo y la ventana final sale del último.
- **Lo que no se puede unir con un expediente** va a una lista aparte en el panel «Disco».
- **Qué expedientes de la planilla no están en el disco:** siguen con el paso «Conseguir la resolución» (§4).
- **Qué no se lee nunca:** lo ya leído, los anulados o archivados, y los que no tienen resolución y están lejos del borde.
- **Expediente que ya tiene la resolución leída en el sistema** (por los PDF cargados antes): no va a la IA. Si el disco tiene texto, se compara gratis.

### 3.4 Modo expediente: cómo se ubica la resolución con texto

Es un modo nuevo de `cortarTomo`, solo para los PDF del disco. **El Embudo de hoy no cambia**: los cambios van detrás de una opción, y la regresión del lector actual (`banco_pruebas_texto.js`, 23 de 23; diseño anterior §10) tiene que seguir igual.

1. **Texto útil por página:** 200 caracteres o más, y al menos el 60 % de las palabras de dos letras o más [C umbrales]. Si no, la página se trata como sin texto.
2. **Marcas por página**, guardadas como bits, nunca como texto:
   - **INICIO:** «VISTO: El expediente» (`RE_INICIO`, `pierri_tomos.js:33`) [V], o «RESOLUCIÓN N°» en los primeros 400 caracteres [nueva, C].
   - **DISPOSITIVA:** `RE_RESOLUTIVA` (`:43`), con un cambio: «ARTÍCULO 1» cuenta solo si aparece después de «RESUELVE», o si lo sigue un verbo dispositivo (ORDENAR, DESESTIMAR, RECHAZAR, HACER LUGAR, DISPONER) dentro de unos 80 caracteres. Nunca si lo sigue «de la Ley». Hoy, una nota que cita el «artículo 1° de la Ley 24.374» se toma como resolución [V, relevamiento].
   - **FIN:** PROTOCOLÍCESE.
   - **ORDENA:** `RE_ORDEN_INSCRIPCION` (`:49`) [V].
   - **CÉDULA:** `RE.cedula` de `pierri_texto.js:38` («CÉDULA DE NOTIFICACIÓN») [V] y fórmulas parecidas [C].
   - **DDJJ:** «DECLARACIÓN JURADA» a menos de unos 300 caracteres de posesión, poseo, posee, antigüedad o 9150 [nueva, C].
   - **DOC_FECHA:** boleto, cesión, recibo, boleta o factura junto a una fecha [nueva, C]. Solo se cuenta, para saber el tamaño de una etapa futura de indicios.
3. **Corte:** `cortarTomo(pags, expediente, {modo: 'expediente'})`, con el expediente que dio el cruce y no solo el del nombre. Cambia tres cosas:
   - **(a)** Si ningún bloque tiene parte dispositiva, devuelve **cero** unidades. Hoy devuelve todos los bloques (`pierri_tomos.js:105-106`) [V], y un expediente con texto y sin resolución se convierte en 43 «resoluciones» de una página que irían a la IA [V, relevamiento].
   - **(b)** Un bloque que empieza en una página CÉDULA no compite con la resolución. Se anota aparte: «hay una cédula que transcribe la resolución, página N».
   - **(c)** Devuelve también las páginas del resto del expediente y las resoluciones de trámite descartadas (diseño anterior §4.7, punto 1). En esta versión solo se cuentan.
4. **Elección:** `unaPorExpediente` sin cambios (`pierri_tomos.js:122-149`) [V]: gana la que ordena la inscripción; si empatan, la última.
5. **Contraprueba con la planilla, gratis:** si la planilla trae número o fecha de resolución (`pierri_sia.js:40-41`) [V] y aparecen dentro del bloque, queda «coincide con la planilla». Si no aparecen, queda la señal «con dudas».
6. **Si la planilla registra resolución y no apareció:**
   - si el expediente tiene páginas sin texto útil, esas páginas, y solo esas, pasan al camino sin texto (§3.5), empezando por el final;
   - si todo tiene texto útil, queda «no se encontró en el expediente del disco».
7. **Si solo aparece una cédula que transcribe la parte resolutiva**, no es la resolución: queda «solo transcripción».
8. **Lectura:** el bloque elegido se lee con `extraerDeTexto`, como hoy. Si el texto alcanza, queda **leído, gratis**. Si no, va al Paso 2 solo con esas páginas.
9. **Si la planilla no registra resolución y el texto muestra una** con parte dispositiva, se lee igual, con la nota «la planilla no la registraba».

### 3.5 Paso 2. La resolución con IA (solo lo que el texto no resolvió)

**Qué entra:**
- **(a)** Resolución ubicada por texto pero con lectura incompleta: se mandan solo las páginas del bloque (2 a 4).
- **(b)** Expediente sin texto, o con la resolución en páginas sin texto: se busca así.
  1. **Ventana final:** las últimas K páginas que no están en blanco. K = 8 para empezar; el piloto lo fija (§7). Una página en blanco es una página sin texto útil cuya imagen pesa mucho menos que la mediana del archivo [C umbral].
  2. Se recortan del PDF del disco con `recortarPaginas` (`web/pierri_web.js:1247`) [V], sin dibujar nada, y van en **un solo pedido** que pide dos cosas:
     - qué es cada página: resolución original, cédula que la transcribe, nota, formulario u otra;
     - si está la resolución original, su lectura con el mismo esquema de hoy.
  3. **El pedido no lleva el número ni la fecha que registra la planilla**, para que la IA no «encuentre» lo que se le dice que busque. Se comparan después, gratis.
  4. **Si no está en la ventana final:** la ventana anterior, sin repetir páginas.
  5. **Si tampoco:** el resto del expediente, en tramos de hasta 60.000 tokens estimados (unas 36 páginas sin texto).
  6. **Si no aparece en todo el expediente:** «no se encontró en el expediente del disco».
- Las páginas que señala la IA se guardan. «Controlar con IA» y «Ver la página» usan solo esas.

> **Decisión:** sin OCR, la resolución se busca con ventanas y, si no aparece, con el resto del expediente en tramos. **No** con una hoja de miniaturas. **Por qué:**
> - Las miniaturas (12 páginas en una imagen, unos 400 tokens por página [E: hoja de 12 páginas al tope de alta resolución, 4.784 / 12 ≈ 400; V que Haiku 5.5 usa ese nivel]) ahorrarían unos US$ 6 en el 10 % de expedientes donde la ventana falla: US$ 4,2 contra US$ 10,5 [E, §5.3].
> - A cambio suman dibujar páginas en el navegador, una instrucción más y la duda de si en una miniatura se reconoce la resolución. Que Haiku 5.5 tome imágenes grandes en el nivel de alta resolución está verificado (`models/haiku-5-5/migration-guide`, «Recount tokens»).
> - Si la miniatura no alcanza para reconocer la resolución, hay que mandar las páginas igual.
>
> Las miniaturas se miden en el piloto (§7) y se adoptan solo si la ventana falla en más del 10 % de los expedientes.

**Otra cosa que se mide en el piloto, solo para el escenario con OCR:** mandar la página como imagen dibujada en la computadora, en vez del PDF.
- El PDF cobra la imagen (hasta 1.568 tokens) **más** el texto de la capa (1.500 a 3.000 tokens) [V, `pdf-support`].
- Una imagen de 924 × 1.307 px cuesta ⌈924/28⌉ × ⌈1.307/28⌉ = 33 × 47 = 1.551 tokens y no lleva texto [V la fórmula; E la cuenta].
- Bajaría la entrada a la mitad o a un tercio, si la IA lee igual [C].

### 3.6 Paso 3. La declaración jurada (sin resolución: borde, sin fecha y muestra)

**Qué entra:**
- los estimados que siguen estimados después del Paso 2 (sin resolución, o con una resolución que no apareció) **y** están en el borde o no tienen fecha en la planilla;
- los sin resolución de la muestra al azar fija (`enMuestra`, unos 86), para medir cuánto coincide la planilla con la declaración lejos del borde.

**Por qué sirve en el borde.** La estimación de la planilla es la fecha de ingreso menos una antigüedad en años (`pierri_sia.js`, `estimacion`) [V]: un año de diferencia cambia el resultado. La declaración puede traer el año o la fecha exacta que se declaró.

**Cómo se ubica:**
- **Con texto:** la página marcada DDJJ más cercana al principio, dentro del primer tercio, **que no sea de la resolución ni de una cédula** (`ddjjDe`, §6.6). Si la fecha se puede tomar por regla sin ambigüedad, se toma [regla nueva, C]. Una página que menciona cesión, herencia, cedente o causante nunca es «sin ambigüedad»: va a la IA. Si no, esa página (y la siguiente) va a la IA.
- **Sin texto:** una ventana con las primeras 6 páginas que no están en blanco. La hipótesis es que el trámite empieza con la solicitud y la declaración [C].
- **Lo que mostró la revisión a ojo (11/12/2026, el disco entero):** de 15 declaraciones encontradas por texto, 10 lo eran; las 5 que no, eran la resolución (la nombra en los considerandos y, en un expediente corto, cae en el primer tercio). De 10 expedientes con texto y sin declaración encontrada, 9 la tenían, 8 en las primeras 6 páginas con contenido. Por eso, en la proyección del costo (§6.4, punto 13), **a la IA van siempre las primeras 6 páginas con contenido** de cada expediente (sin las vacías ni las en blanco), la haya encontrado el texto o no, y además la que marcó el texto si está más adelante. La regla del texto queda para el resumen y para la revisión.
- **Expedientes anteriores a la Ley 9150.** Pueden haberse tramitado bajo la Ley 9100 y traer otra declaración (diseño anterior §3 y pregunta 11). Desde cuándo rige la 9150 está a cotejar [NV]; el diseño anterior pide calibrarlo con expedientes de 2003 y 2004. Hasta verlos en el piloto, su declaración va a Controlar: una persona mira la página antes de que cuente para algo.

**Qué se le pide a la IA, y nada más:** la página; la fecha, o el año, desde el que **el propio declarante** dice poseer, tal como está escrito; si en vez de una fecha declara una antigüedad, cuántos años; la fecha de la declaración; y aparte, si menciona la posesión de un antecesor (cedente o causante), desde cuándo. **Ni nombres, ni documentos, ni texto.**

Para decidir el lado se usa solo la fecha del declarante. Si solo aparece la del antecesor, queda «sin fecha propia»: no decide nada y sigue la estimación de la planilla. No se suman posesiones (diseño anterior §2.3 y §6.2; pregunta 3).

Si declara una antigüedad, `posee_desde_ddjj` = fecha de la declaración − la antigüedad, con `calcularPoseeDesde`, como la planilla: precisión de año, o de mes si la antigüedad trae meses.

**Qué decide:** si la fecha cae **del mismo lado** de la fecha límite que la estimación de la planilla, o **del otro**. Se compara con `evaluarElegibilidad` y el criterio configurado (el mismo que usa todo el Tablero y la estimación de la planilla). El diseño anterior compara toda fecha, también la de la declaración, con `CORTE_FIJO` (§2.1, primera fila, y §6.5). Acá se aparta a propósito, para que «mismo lado / otro lado» compare lo mismo; si el criterio es el plazo móvil (proyecto PE-13/26, con media sanción según la SPEC; su estado actual está a cotejar [NV]), la ficha lo dice. Los indicios documentales, cuando lleguen, siguen con `CORTE_FIJO`.

Si la planilla registra resolución, la declaración solo se muestra: lo que decide es conseguir y leer la resolución (§4).

**Qué guarda:** página, fecha tal como se leyó, precisión, fecha de la declaración, de qué lado cae y, si la hay, la fecha del antecesor, aparte y sin usarla. En el estado del disco, **no como lectura** (§3.11). Es una fecha declarada: nunca sostiene un indicio (`DECLARADA_EN_DOC`, diseño anterior §6.3).

**Condición:** la autorización tiene que nombrar estas páginas (condición 1).

### 3.7 Paso 4. Control

- **Lo leído por texto** que choca con la planilla (`chocaConPlanilla`, `tablero_pierri.html`) [V], lo del borde y lo de la muestra al azar: «Controlar con IA», como hoy (`web/pierri_web.js:1394-1516`), leyendo las páginas del disco en vez de `traerPDF` (`:1458`). Texto e IA son dos lecturas independientes.
- **Lo leído por IA** no se vuelve a leer con IA. Una segunda lectura del mismo modelo sobre las mismas páginas no es un control independiente. Tiene dos controles gratis:
  - número y fecha de la resolución contra la planilla (§3.4, punto 5);
  - Elegible o No elegible contra lo que estimaba la planilla (`chocaConPlanilla`).
- **El borde lo controla una persona**, con la página en pantalla, en la computadora del disco.
- Sin Sonnet: con un tope del 5 %, la segunda lectura costaría tanto como toda la primera pasada (diseño anterior §4.2, Paso 4).

### 3.8 Paso 5 (opcional). Confirmar los «sin resolución» que no tienen OCR

Con OCR se hizo gratis en el Paso 0. Sin OCR, no se sabe si la planilla se equivoca.

- **Cómo se decide si hace falta:** la ventana final de los unos 86 sin resolución de la muestra al azar. Cuesta unos US$ 0,15 [E: 86 × 8 × 1.568 tokens × US$ 0,10 por millón ≈ US$ 0,11, más la salida]. Si **2 o más** tienen resolución (≈2 %), se hace el paso.
- **Qué hace:** la ventana final de los sin resolución (17.248 si la planilla y el listado son el mismo universo [C]). Cuesta unos US$ 25, y hasta 31 si el caché de las instrucciones no acierta [E, §5.3].

### 3.9 Lo que se deja sin leer a propósito

- **El resto del expediente cuando la resolución ya se leyó.** No cambia la clasificación de la resolución (diseño anterior §6.7, «Lo que no cambia»). Lo que el cuerpo puede aportar (indicios en las desestimadas, motivo de baja: diseño anterior §6 y §7) queda para una etapa posterior.
- **Los sin resolución lejos del borde.** La estimación los ubica a más de `margenBordeMeses` (12 de fábrica; en la web, lo que fije el administrador) de la fecha límite. Las dos fuentes son declaraciones de quien inició el trámite, pero no son la misma: la planilla trae una antigüedad en años, y la declaración puede traer otra fecha. Cuánto difieren se mide en la muestra al azar (Paso 3). Si en la muestra la declaración cae seguido del otro lado, se amplía el Paso 3 [C umbral].
- **Los anulados y archivados**, hasta que se conteste la pregunta 8 (§13.A del diseño anterior).
- **Las páginas en blanco**, siempre.
- **Las cédulas y las resoluciones de trámite**: se anotan, no se leen.
- **Los documentos con fecha** (boletas, boletos, cesiones): se cuentan y nada más. Dependen de las preguntas 1 a 5 y 12 del §13.A del diseño anterior.
- **El texto del OCR solo, sin la imagen:** sería más barato, pero se perdería justo lo que el OCR leyó mal.

### 3.10 El pedido a la IA

| | Valor | Marca |
|---|---|---|
| Modelo | `claude-haiku-5-5`, el id exacto, sin fecha | [V, guía de la API] |
| `temperature` | **No se manda.** Con Haiku 5.5 cualquier valor distinto del de fábrica da error 400. Hoy `cuerpoModelo` manda `temperature: 0` (`pierri_tomos.js:216`): con Haiku 4.5 anda, con Haiku 5.5 rompe | [V] |
| Esfuerzo | `output_config: {effort: 'low'}`. El de fábrica de Haiku 5.5 es `medium` | [V] |
| Pensamiento | Apagado (`{type: 'disabled'}`, permitido con esfuerzo `high` o menor) o adaptativo: lo elige el piloto. El pensamiento se cobra como salida aunque no se muestre | [V] |
| `max_tokens` | Unos 6.000 para una ventana; unos 2.000 para una declaración [C]. Si vuelve con `stop_reason: 'max_tokens'`, el tramo se parte en dos y se reintenta (diseño anterior §4.4) | [C] |
| Instrucciones | Con `cache_control`. El mínimo cacheable de Haiku 5.5 es 512 tokens; el de Haiku 4.5, 4.096. Con unos 3.000 tokens, en Haiku 5.5 cada pedido lee las instrucciones de caché (US$ 0,01 por millón) o las escribe (US$ 0,125, 1,25 veces la entrada): no hay pedido «sin caché». Con pedidos a la vez, el caché sirve recién cuando empezó la primera respuesta | [V, `prompt-caching`] |
| Salida | Con esquema (`output_config.format`). Haiku 5.5 y Haiku 4.5 lo admiten; el esquema no pide razonamiento (un campo así arriesga un rechazo `reasoning_extraction`). El piloto mide que compile y que lea bien | [V, `build-with-claude/structured-outputs`; C la calidad] |
| Tramo | Hasta 60.000 tokens estimados. Arriba de 100.000, Haiku 5.5 cobra **todo** el pedido cinco veces más. Si la estimación pasa de 50.000, primero `count_tokens`, que es gratis y anda desde el navegador | [V] |
| Encabezados | `anthropic-version: 2023-06-01` y `anthropic-dangerous-direct-browser-access: true`, como hoy (`web/pierri_web.js:1198`) | [V] |
| Si se niega | `stop_reason: 'refusal'`: un reintento con `claude-haiku-4-5-20251001`. Haiku 5.5 no tiene respaldo automático del lado del servidor. Si vuelve a fallar, queda «la IA no la leyó» y el paso sigue en LEER | [V] |
| Si la API está saturada (429, 529) | Hoy: 5 intentos, con esperas de 1,5 a 24 s (unos 46 s en total; `web/pierri_web.js:1259-1276`), sin leer `retry-after`. Para el disco: se respeta `retry-after`; se separan por `error.details.error_code` la rampa (`ramp_limit_exceeded`) y el tope del nivel (`enforced_spend_limit_reached`), y también el 400 del límite de gasto, que hoy se confunde con un PDF rechazado (§9); se agrega una espera larga, de hasta 15 minutos, y después pausa con aviso. Es código nuevo | [V, `api/rate-limits` y el código de hoy] |
| Pedidos a la vez | 8 para empezar, pero no de golpe: se arranca con 2 y se sube de a uno por minuto. Un salto brusco de uso da 429 por el límite de rampa (`ramp_limit_exceeded`), aunque se esté debajo del límite por minuto [V, `api/rate-limits`]. Arrancar de a poco sirve también para que el caché de las instrucciones ya esté escrito. El piloto lo ajusta | [C] |

**Las instrucciones nuevas** (ventana, declaración) van como las de hoy: cifradas en `datos/modelo.enc`, nunca en el código publicado, y con ejemplos inventados.

**Clave de cada pedido:** `<huella16>_<desde>_<hasta>_<propósito>_<versión>`.
- `propósito` es `res`, `ventana`, `ddjj` o `control`.
- `versión` es un hash corto de modelo + instrucciones + esquema.
- Cumple `^[a-zA-Z0-9_-]{1,64}$`, así que sirve también como `custom_id` si algún día se usa Batch (diseño anterior §4.4).
- Para no pagar dos veces se busca sin la versión (§3.11, punto 1).

**Los tokens se guardan por pedido y por separado:** entrada, lectura de caché, escritura de caché y salida, más `stop_reason` y modelo. Hoy `tokensDe` los suma en un solo número (`pierri_tomos.js:225-228`) [V] y así el costo no se puede reconstruir.

### 3.11 No pagar dos veces, y dónde se guarda cada cosa

**En la computadora del disco** (IndexedDB, base `pierri_disco`, cifrada con la LLD salvo la referencia a la carpeta; §2):
- `archivos`: el diagnóstico de cada archivo (§6), con la ruta relativa como clave.
- `pedidos`: cada pedido a la IA por su clave, con su estado (`enviado`, `respondido`, `subido`), la respuesta cruda y los tokens.
- `ajustes`: la referencia a la carpeta, la velocidad elegida y el avance.

**Cómo se evita pagar dos veces:**
1. Antes de mandar, se busca `<huella16>_<desde>_<hasta>_<propósito>`, **sin la versión**, en `pedidos` y en lo ya subido a GitHub. Si tiene respuesta, se reusa. Si la respuesta es de otra versión, se usa igual y queda marcada «versión vieja». Releer con la versión nueva es una decisión explícita: un botón con el costo estimado.
2. **Antes de mandar se anota `enviado`.** Al volver, la respuesta cruda se guarda en `pedidos` **antes** que en cualquier otro lado.
3. Si se corta en el medio, lo `enviado` sin respuesta se manda **una sola vez más** y queda anotado. Lo que se puede pagar de más es lo que estaba en vuelo: con 8 pedidos a la vez, unos US$ 0,02 [E: 8 × US$ 0,0025].
4. **Cambiar las instrucciones no obliga a releer**, porque se guarda la respuesta cruda y la versión queda en el pedido (diseño anterior §4.5).
5. Un expediente que ya tiene la resolución leída por otra vía no se manda.
6. Hoy lo leído con IA que GitHub no guardó vive solo en la pestaña (`PEND_MODELO`). Pasa a vivir en `pedidos`.
7. Mientras haya pedidos respondidos sin subir o verdad del piloto sin subir, la web de la computadora del disco no deja desactivar usuarios ni cambiar contraseñas: primero sube. Si el cambio se hace desde otra computadora, la pestaña del disco se recarga, pero lo local se abre con la LLD y no se pierde (§9).

**En GitHub, cifrado:**
- **Las lecturas de resoluciones** (por texto o con IA) van a `datos/lecturas/NNNN.enc`, como hoy, con el mismo id de registro (`<huella16>#<desde>`, `pierri_tomos.js:173`) [V]. En lugar de `pdf_web` llevan `pdf_disco: {huella, ruta, desde, hasta}`. **El PDF no se sube**: el modo disco no hace `PEND.pdfs.push` (hoy `web/pierri_web.js:1081`) [V].
- **El estado del disco** (el registro de cada expediente del diagnóstico, con el detalle por página: §6.3) va a `datos/disco/NNNNNN.enc` en la rama `disco`, cifrado con la LLD, no con la DEK. **Hecho el 10/12/2026** (§6.3, «En el sistema»).
- Las lecturas y el estado del disco llevan **las claves de los pedidos pagados**, también las de las ventanas donde no apareció la resolución, para que la búsqueda del punto 1 encuentre todo aunque se borre el navegador.
- **La verdad a mano del piloto** (§7.2) va a `datos/disco/` apenas se anota cada expediente.
- **El resumen del diagnóstico**, sin datos personales, va en el índice de `datos/disco/` (`indice.enc`), con las respuestas de la revisión a ojo. **Hecho el 10/12/2026.**
- Lo de `datos/disco/` va cifrado con la LLD, no con la DEK: no entra en `leerIndice` ni en `rutasCifradas`, y rotar la DEK no lo toca (la LLD viaja en la bóveda). Las lecturas de resoluciones con `pdf_disco`, cuando lleguen, sí van con la DEK, en `datos/lecturas/`, como hoy: esas las ve también Consulta.

> **Decisión:** todo lo nuevo se guarda **en partes de hasta 1,5 MB a las que solo se agrega**, como las lecturas de hoy (`LECTURA_MAXIMA`, `web/pierri_web.js:83`). Ni un `datos/disco.enc` único que se reescribe, ni las lecturas con IA en `datos/completadas.enc`. **Por qué:**
> - Cada guardado deja en el historial del repositorio una copia completa de lo que se reescribió.
> - El estado de 35.007 expedientes son unos 7 MB sin comprimir [E: 35.007 × 200 bytes]. 17.759 lecturas son unos 53 MB sin comprimir [E: 17.759 × 3 KB].
> - Reescribir eso entero en cada guardado de una noche llenaría el historial de cientos de MB.
> - Con partes que solo se agregan, el historial crece poco más que los datos.
>
> El estado del disco es un registro de cambios: la vista toma el último estado de cada expediente. Lo leído con IA desde el disco es una lectura más, no un «completado». `datos/completadas.enc` sigue para lo de hoy.

**Cada cuánto se sube:** cada 500 lecturas o cada 30 minutos, lo que llegue primero.
- Como la respuesta cruda ya está en la computadora, esperar no arriesga plata. Si se borrara el almacenamiento del navegador antes de subir, se perdería como mucho lo de una tanda: unos US$ 1,3 [E: 500 × US$ 0,0025].
- Con 2.880 pedidos por hora [E: 8 a la vez, 10 s cada uno], son unas 6 tandas por hora: muy lejos de las 500 escrituras por hora de GitHub que anota `web/pierri_web.js:79-80`.
- Si hay más de 500 respuestas pagadas sin subir, la cola no manda pedidos nuevos hasta que GitHub guarde, como hoy hace «Leer con IA» (`web/pierri_web.js:1295`). Así lo que se puede perder sigue siendo como mucho una tanda.

**Dos topes de gasto:**
- **En la web:** un tope en dólares por corrida, calculado con una tabla de precios en el código (con fecha y fuente: `about-claude/pricing`, 04/12/2026). La corrida se niega a empezar si el modelo no tiene precio, para que el gasto estimado nunca dé 0 (diseño anterior §9.7).
- **En Anthropic:** un Workspace y una clave de API propios para este trabajo, con límite de gasto (US$ 110, decisión 13). Cuando se llega a ese límite, la API contesta 400, y la cola tiene que pausar en vez de tomarlo como un PDF rechazado (§9).

---

## 4. Qué dice el sistema de cada expediente

**En pocas palabras.**
- **No hay una cuarta certeza.** Siguen las tres de hoy: estimado, leído, controlado. La declaración jurada también es lo que declaró quien inició el trámite, así que no sube la certeza: el expediente sigue «estimado», y la ficha dice de dónde sale.
- **No hay pasos nuevos.** Cambia el nombre de uno: «Conseguir el PDF» pasa a ser **«Conseguir la resolución»**, y la ficha dice por qué falta (no está en el disco, no se encontró en el expediente del disco, o no abre).
- Cada expediente sigue en un solo paso, y los pasos siguen sumando el total.
- Un expediente sin resolución cuya declaración cae del otro lado de la fecha límite va a **«Controlar»**: alguien mira la página y elige cuál vale. Mientras tanto se muestra lo de la planilla, con dudas.

| Situación | Certeza | Próximo paso |
|---|---|---|
| La planilla registra resolución y el expediente no está en el disco | estimado | «Conseguir la resolución» (hoy «Conseguir el PDF») |
| Está en el disco, la planilla registra resolución y todavía no se leyó (con o sin OCR) | estimado | **Leer** |
| Resolución leída, por texto o con IA | leído, y después controlado | Controlar, Padrón o Sin pendientes, como hoy |
| Resolución ubicada pero ilegible, o la IA no pudo | estimado | Leer, como hoy |
| La planilla registra resolución y no se encontró en el expediente del disco (se buscó entero), solo hay una cédula que la transcribe, o el PDF no abre | estimado | «Conseguir la resolución», y la ficha dice cuál de los tres |
| Con resolución según la planilla que no está o no se encontró, y declaración del otro lado | estimado | «Conseguir la resolución». La línea de la declaración se muestra como dato, sin elegir |
| Sin resolución según la planilla (con OCR, tampoco aparece en el texto) | estimado | Todavía sin resolución, como hoy |
| Sin resolución, la declaración cae del mismo lado | estimado | Todavía sin resolución |
| Sin resolución, la declaración cae del otro lado (o es de un expediente anterior a la Ley 9150, §3.6) | estimado, con dudas | **Controlar**, hasta que alguien elija |
| Sin fecha en la planilla y declaración leída | estimado con la declaración del expediente (decisión 8) | Todavía sin resolución |
| Sin resolución según la planilla, pero el expediente la tiene | leído | Como cualquier leída, con la nota «la planilla no la registraba» |
| Anulado o archivado | estimado | Trámite anulado o archivado, como hoy; no se lee |
| En el disco y no en la planilla | — | No entra en Expedientes hasta la decisión 10; se cuenta en el panel «Disco» |

> **Decisión:** no se agregan los pasos «Leer del disco» ni «Mirar el expediente a mano». **Por qué:**
> - «Leer del disco» sería un estado de pocos días: después del diagnóstico, todo lo que está en el disco y falta leer ya tiene su paso, **Leer** («Leer con IA o a mano»).
> - «Mirar a mano» mezclaba tres cosas que ya tienen paso:
>   - elegir entre dos fechas es **Controlar**;
>   - una resolución ilegible es **Leer**;
>   - una resolución que no está en un expediente buscado entero hay que **conseguirla**.
> - Cada paso nuevo obliga a tocar la lista de pasos, las pruebas de que suman el total, el Resumen, el Excel y la lista para pedir PDF.

**Detalle técnico.**

**Lo que se le muestra a quien mira un expediente sin resolución.** El título y la línea de la planilla quedan como hoy. Debajo va **una** de estas líneas. Entre llaves, lo que pone el sistema. {fechaLimite}, el lado y las palabras salen de `evaluarElegibilidad` (de su resultado, no escritas fijas). Con el corte fijo compara con «<» (pregunta 29) y {lado} dice «anterior | igual o posterior». Con el plazo móvil compara con «<=» y dice «igual o anterior | posterior».

- **Con texto, sin resolución:** «El expediente está en el disco ({n} páginas). Según la planilla no tiene resolución, y en el texto del expediente tampoco apareció una.»
- **Sin texto, sin resolución:** «El expediente está en el disco ({n} páginas, sin texto). No se buscó una resolución: según la planilla no la tiene.»
- **Declaración del mismo lado:** «Declaración jurada del expediente (página {p} del PDF): declara poseer desde {fecha o año, tal como está escrito}. Cae del mismo lado del {fechaLimite} que la estimación de la planilla.»
- **Declaración del otro lado:** «Declaración jurada del expediente (página {p} del PDF): declara poseer desde {fecha}, {lado} al {fechaLimite}. La estimación de la planilla queda del otro lado. Hasta que alguien mire la página y elija cuál vale, se muestra la de la planilla, con dudas.»
- **Solo la posesión de un antecesor:** «Declaración jurada del expediente (página {p} del PDF): menciona la posesión de un antecesor desde {fecha}, pero no dice desde cuándo posee quien declara. No se suma: es una pregunta jurídica abierta. Queda la estimación de la planilla.»
- **Sin declaración encontrada:** «Se buscó la declaración jurada en {las páginas con texto | las primeras {N} páginas} del expediente y no se encontró. Queda la estimación de la planilla.»
- **Sin fecha en la planilla:** «La planilla de trámites no trae {la fecha de ingreso | la antigüedad}. En la declaración jurada del expediente (página {p} del PDF) se declara poseer desde {fecha}. La estimación usa esa fecha.»

**Siempre debajo, fija:** «Elegible o No elegible se refiere solo al requisito de antigüedad de la posesión, según el criterio configurado ({posesión anterior al dd/mm/aaaa | plazo móvil de 10 años al día de hoy, proyecto PE-13/26}), y está calculado con lo que declaró quien inició el trámite. No acredita la posesión ni dice que el caso pueda tramitarse: los demás requisitos de la ley se verifican en el trámite.» El criterio se nombra como ya lo hace `queEsElegible` (`tablero_pierri.html:3011`).

**Otros textos:**
- **La resolución no se encontró en el disco:** «La planilla registra una resolución ({número}, del {dd/mm/aaaa}), pero no se encontró en el expediente del disco: se buscó en {todo el expediente | las páginas con texto}. Puede no estar o no haberse reconocido. Mientras no se lea, el resultado es el estimado.»
- **Solo una transcripción:** «En la página {p} del PDF del disco hay una cédula que transcribe la resolución, pero no la resolución. Mientras no se lea la resolución, el resultado es el estimado.»
- **PDF con problemas:** «El PDF de este expediente en el disco no se pudo abrir ({está dañado | tiene contraseña | está vacío}). Hay que pedirlo de nuevo a SIPO.»
- **Ubicada sin leer:** «La resolución está en las páginas {a} a {b} del PDF del disco, pero no se pudo leer ({motivo}). Se lee a mano, o con IA, desde la computadora del disco.»
- **«Ver la página» desde otra computadora:** «El PDF está en el disco externo, en la computadora del disco.»

**Qué se evita a propósito:**
- No se cita ningún artículo sobre la declaración. Sería la de los arts. 9 y 10 de la Ley 9150 ([T]/[P]), con la numeración sin verificar [NV] (diseño anterior §13.11).
- No se la llama «la DDJJ de la Ley 24.374»: no es la del art. 6 inc. a [P] (diseño anterior §2.1).
- No dice «aplicable», ni «posesión acreditada» salvo para negarla, ni que el caso pueda tramitarse por la Ley Pierri.

**Cambios en el código:**
- **`proximoPaso`** (`tablero_pierri.html`, función `proximoPaso`), solo la rama de lo estimado:
  ```js
  if(deLaPlanilla(r)) return cerrado(r.derivado) ? 'CERRADO'
    : (r.leida_aparte && !r.leida_aparte.tipo) || porLeerEnDisco(r) ? 'LEER'
    : sinResolucionPlanilla(r.derivado) ? (ddjjChoca(r) ? 'CONTROLAR' : 'SIN_RES') : 'PDF';
  ```
  - `porLeerEnDisco(r)`: el estado del disco dice que el PDF está y la resolución falta leer (por ubicar, o ubicada sin leer).
  - `ddjjChoca(r)`: hay declaración del otro lado (o de un expediente anterior a la Ley 9150, §3.6) y no hay revisión que elija. Cuenta solo en los sin resolución según la planilla: si la planilla registra resolución, la declaración se muestra y el paso es conseguir la resolución o leerla.
  - La elección se guarda como revisión del registro de la planilla (`hash` `sia:<expediente>`), con `vale: 'planilla' | 'ddjj'`. Si se elige la declaración, la estimación pasa a usar su fecha (ver «Sin fecha en la planilla», abajo).
- **El nombre del paso PDF** pasa a «Conseguir la resolución» en todos los lugares donde está escrito: `PASO_NOMBRE.PDF` (`tablero_pierri.html:2479`), `CHIP_PASO.PDF` (`:2719`), `PASO_FICHA.PDF` (`:3340`), el chip `PASO_PDF` (`:554`) y el rótulo del filtro (`:2695`), más los comentarios de `:2494` y `:2735`. En `PASO_NOMBRE`: `{hacer: 'Conseguir la resolución', ver: 'Falta la resolución', col: 'c-m'}`. Si se cambia uno solo, el Tablero muestra dos nombres para el mismo paso. El código de `paraPedir` no cambia; lo que lista sí: solo lo que hay que pedirle a SIPO o a la UEST, porque lo que está en el disco y falta leer pasa a LEER. Los del borde con resolución que no se encontró siguen ahí, aunque su declaración caiga del otro lado.
- **`PASOS_PLANILLA`** no se toca: CONTROLAR no es solo de la planilla, y agregarlo lo escondería en el kit y en la web sin planilla (`tablero_pierri.html:2476`, `:2737`, `:3095`). Se actualiza el comentario de `proximoPaso` (`tablero_pierri.html:2449-2463`): CONTROLAR también incluye lo estimado cuya declaración cae del otro lado. Las pruebas de `PierriPasos` siguen comprobando que los pasos suman el total.
- **`planillaEnVista`** (`web/pierri_web.js:802-832`): se le agrega a cada registro el estado del disco de su expediente (`r.disco`). **No cambia qué cuenta como leída.** La declaración nunca entra en `leidas`.
- **Sin fecha en la planilla, o declaración elegida en Controlar:** la estimación toma la fecha de la declaración, con `posee_desde_origen: 'ddjj_expediente'` (hoy existe `'planilla_uest'`). El cambio va en `planillaEnVista`, después de llamar a `registroDePlanilla`; `registroDePlanilla` no cambia. Se ajustan los textos de origen (`resultadoYOrigen`, la ficha).
- **`compararConLeidas`** (`pierri_sia.js:228`) recorre las lecturas y para cada una recalcula la estimación con `registroDePlanilla` (`:238`). Como la fecha de la declaración se aplica fuera de `registroDePlanilla`, la declaración no la contamina. Las resoluciones leídas del disco sí cuentan, como cualquier lectura. La concordancia entre planilla y declaración se mide aparte, sobre la muestra.
- **`certeza`, `evaluable`, `conResolucion`, `estadoInsc`, el mapa y el KML: sin cambios.** El registro sigue siendo `PLANILLA_UEST`.
- **`conDudas`** (`tablero_pierri.html:2442`) hoy excluye todo lo estimado («Lo estimado no.»). Pasa a incluir lo estimado con `ddjjChoca(r)`, para que la etiqueta «Con dudas» de la lista (`:3241`), el filtro `CON_DUDAS` (`:2671`) y la columna del Excel (`:3619`, que hoy deja vacío lo estimado) lo muestren. Los textos de `PASO_FICHA.CONTROLAR` (`:3341`, «Controlarla contra el PDF») y `CHIP_PASO.CONTROLAR` (`:2719`, «Falta controlar contra el documento») no encajan con lo estimado, que no tiene resolución: para lo estimado, «Elegir entre la planilla y la declaración».
- **Excel:** dos columnas más.
  - «Origen de la estimación»: «planilla», «planilla y declaración del expediente» o «declaración del expediente».
  - «Disco»: el estado del disco, en palabras.

---

## 5. Costos y tiempos

**En pocas palabras.**

| | Con OCR | Sin OCR |
|---|---|---|
| Pasada gratis por el disco | US$ 0 | US$ 0 |
| IA, desde el navegador | de casi nada a unos **US$ 60** (techo) | **US$ 31 a 59**, más unos US$ 25 si hace falta el Paso 5, hasta 31 si el caché no acierta (§3.8) |
| Lo mismo con un programa instalado y el modo por lotes (plan B) | US$ 13 a 30 | US$ 15 a 30 |
| Lo que hay que subir a internet | hasta 15 GB | 37 a 51 GB |
| Noches de máquina (cuenta de Anthropic en el nivel Start o más arriba, §5.5) | una | una o dos |

- Con OCR, el costo real queda entre 0 y el techo, según cuántas resoluciones lea el texto completas. Eso lo dice el diagnóstico.
- Para comparar: solo las resoluciones con el modelo de hoy (Haiku 4.5) costarían US$ 305 a 385. Leer todas las páginas, US$ 310 a 1.040.
- Lo que se le dijo a Balta antes:
  - los **US$ 175 a 200 por leer todo** se sostienen solo con Batch y sin OCR;
  - los **US$ 15 a 30 por las resoluciones**, solo con Batch;
  - **«una semana» y «3 a 4 semanas»** no tenían una cuenta detrás.
- Lo que no tiene número todavía es el tiempo de las personas: el piloto, los controles a mano y lo que quede con dudas. Ese tiempo es en la computadora del disco, con el usuario de administrador y en horario de oficina.

**Detalle técnico.** Las cuentas se pueden volver a correr con `node <scratchpad>/embudo/final/cuentas.js`. El scratchpad se borra al reiniciar el contenedor; las fórmulas están todas acá.

### 5.1 Supuestos

| Dato | Valor | Marca |
|---|---|---|
| Haiku 5.5, uso directo (lo único desde el navegador) | US$ 0,10 entrada / 0,50 salida por millón, en pedidos de hasta 100.000 tokens de entrada | [V, `pricing`] |
| Haiku 5.5, más de 100.000 tokens | US$ 0,50 / 2,50 (todo el pedido) | [V] |
| Haiku 5.5 en Batch | US$ 0,05 / 0,25 | [V] |
| Haiku 4.5 | US$ 1 / 5 | [V] |
| Lectura de caché de Haiku 5.5 | US$ 0,01 por millón | [V] |
| Escritura de caché de Haiku 5.5 (5 minutos) | US$ 0,125 por millón, 1,25 veces la entrada | [V, `prompt-caching`] |
| Página de PDF | hasta 1.568 tokens de imagen, más el texto de la capa: 1.500 a 3.000 en una página típica | [V, `pdf-support`] |
| Texto con el tokenizador de Haiku 5.5 | unos 30 % más (es aproximado y depende del contenido; no es un tope): se usa 1.500 (sin el recargo) a 3.900 (3.000 con el 30 %). Los 1.500 a 3.000 de `pdf-support` no dicen con qué tokenizador se midieron | [V «aproximadamente 30 %»; E aplicarlo acá; C el valor real, con `count_tokens` en el piloto] |
| Salida por pedido de resolución, con el pensamiento | 500 a 1.500 tokens | [C] |
| Salida por declaración | 300 a 800 tokens | [C] |
| Instrucciones | unos 3.000 tokens por pedido | [E] |
| Páginas por resolución | 3 | [C] |
| Ventana final | K = 8 páginas | [C] |
| Expedientes donde la ventana falla | 10 % | [C] |
| Declaraciones | 3.000 del borde o sin fecha (ejemplo) + 86 de la muestra = 3.086 | [C] / [E] |
| Control con IA (Paso 4, con OCR) | 2.000 expedientes | [C] |
| Base64 | × 4/3 sobre los bytes (+33,3 %) | [V] |

**Horas de subida = GB × 8.000 / Mbps / 3.600.** Con 10 Mbps son 0,22 horas por GB; con 50 Mbps, 0,044.

### 5.2 Escenario A: los PDF traen OCR (techo: todo lo que no lee el texto va a la IA)

| Partida | Cuenta | US$ |
|---|---|---|
| Resoluciones, entrada | 17.759 × 3 = 53.277 páginas × (1.568 + 1.500 a 3.900) = 163,5 a 291,3 M tokens | 16,3 a 29,1 |
| Resoluciones, salida | 17.759 × 500 a 1.500 = 8,9 a 26,6 M | 4,4 a 13,3 |
| Declaraciones | 3.086 × 2 páginas × 3.068 a 5.468 = 18,9 a 33,7 M; salida 3.086 × 300 a 800 | 2,3 a 4,6 |
| Control con IA | 2.000 × 3 páginas × 3.068 a 5.468 = 18,4 a 32,8 M; salida 2.000 × 500 a 1.500 | 2,3 a 4,8 |
| Instrucciones | 22.845 pedidos (17.759 + 3.086 + 2.000) × 3.000 tokens = 68,5 M, leídas de caché (US$ 0,01); si el caché no acierta nunca, se escriben en cada pedido (US$ 0,125; con `cache_control` y más de 512 tokens, Haiku 5.5 no las cobra «sin caché») | 0,7 a 8,6 |
| **Total (techo)** | | **26 a 60** |
| Subida | (53.277 + 6.172 + 6.000) páginas × 172,9 KB × 4/3 = **15,1 GB** | 3,4 h con 10 Mbps; 0,7 h con 50 |

### 5.3 Escenario B: los PDF no traen OCR

| Partida | Cuenta | US$ |
|---|---|---|
| Ventana final | 17.759 × 8 × 1.568 = 222,8 M | 22,3 |
| Salida | 17.759 × 500 a 1.500 = 8,9 a 26,6 M | 4,4 a 13,3 |
| Donde la ventana falla (10 %) | 1.776 × 34,6 páginas restantes × 1.568 = 96,4 M; salida 1.776 × 1.000 | 10,5 |
| …o, si se adoptan, con miniaturas | 1.776 × 34,6 × 400 = 24,6 M, más leer 3 páginas: 1.776 × 3 × 1.568 = 8,4 M; salida 1.776 × 1.000 | 4,2 |
| Declaraciones, ventana del principio | 3.086 × 6 × 1.568 = 29,0 M; salida 3.086 × 300 a 800 | 3,4 a 4,1 |
| Control con IA | No hay: lo leído con IA se controla gratis contra la planilla (§3.7) | 0 |
| Instrucciones | (20.845 + de 0 a 3.552 pedidos del 10 %) × 3.000 = 62,5 a 73,2 M, de caché o escritas en cada pedido | 0,6 a 9,1 |
| **Total sin el 10 %** | | **31 a 48** |
| **Total con el 10 %** | | **41 a 59** |
| Subida | ventana 32,8 GB + declaraciones 4,3 GB = 37 GB; con el 10 %, +14,2 = **51,2 GB** | 8,2 a 11,4 h con 10 Mbps; 1,6 a 2,3 h con 50 |
| Peor caso: la resolución no tiene lugar fijo y va el expediente entero | 17.759 × 42,62 × 1.568 = 1.186,9 M; salida hasta 26,6 M | unos 132; 174,5 GB (38,8 h con 10 Mbps) |
| Paso 5 opcional | 17.248 [C] × 8 × 1.568 = 216,4 M; salida 17.248 × 300; instrucciones 17.248 × 3.000 = 51,7 M, de caché | unos 25 (hasta 31 si el caché no acierta); +31,8 GB (7,1 h con 10 Mbps) |

**Cuánto cambia con K** (ventana final, sin OCR, solo la entrada): K = 4, US$ 11,1; K = 8, 22,3; K = 12, 33,4; K = 16, 44,6 [E: 17.759 × K × 1.568 × US$ 0,10 por millón]. Cada 4 páginas de K son 16,4 GB más de subida.

### 5.4 Para comparar

| Alternativa | US$ | Subida |
|---|---|---|
| Solo resoluciones con Haiku 4.5, como hoy (escenario B: 222,8 M de entrada a US$ 1 + 17,8 M de salida a US$ 5 + 53,3 M de instrucciones a US$ 1, sin caché: 3.000 tokens no llegan al mínimo de 4.096 de Haiku 4.5) | unos 365 | igual que B |
| Lo mismo en el escenario A (163,5 a 243,4 M de entrada; con el tokenizador de Haiku 4.5; más unos US$ 53 de instrucciones sin caché) | unos 305 a 385 | igual que A |
| Todas las páginas con Haiku 5.5, directo (1.492.065 × 1.568 a 5.468 = 2.340 a 8.159 M de entrada, más 100 a 300 de salida por página) | 310 a 1.040 | 344 GB: 76 h con 10 Mbps; 15 h con 50 |
| Lo mismo en Batch (con Node, plan B) | 155 a 520 | igual |
| Un pedido que pase de 100.000 tokens con Haiku 5.5 | ×5 todo el pedido | — |

### 5.5 Tiempos

| Etapa | Cuenta | Tiempo |
|---|---|---|
| Leer los 258 GB del disco | A 130 MB/s (disco rígido USB 3; WD_BLACK P10, 131 MB/s medidos): 33 min. Un SSD en USB 3.2 Gen 2 (Samsung T7, hasta 1.050 MB/s): unos 4 min. A 35 MB/s (USB 2): 123 min. A 400 MB/s (SSD en USB 3.2 Gen 1): 11 min | [B] los 130 y los 1.050 MB/s; [E] los 35 y los 400 MB/s; [E] las cuentas |
| Procesar en Node, la entrega real (un PDF por cara) | 1,6 ms por archivo con un proceso: 1.492.065 × 1,6 ms = 0,7 h («Despacio»). Con 3 procesos a la vez, 0,8 ms de reloj por archivo: 0,3 h («Rápido»). Abrir cada archivo con pdf-lib y pdf.js es lo que pesa: manda la cantidad de archivos, no la de expedientes | [C: medido el 09/12/2026 con `pruebas/medir_diagnostico.js --generar 80 --semilla 5 --por-pagina --ppp 150 --procesos 3`, expedientes inventados con el formato de la entrega, en una máquina de 4 núcleos; E el total] |
| Procesar en el navegador | 2,4 ms por archivo en el proceso, 3,0 ms de reloj con «Despacio» (1 proceso): 1.492.065 × 3,0 ms = 1,2 h. Con «Rápido» (3 procesos), 1,8 ms de reloj por archivo: 0,7 h. Los archivos inventados pesan menos que los reales (frentes de 210 KB), y la carpeta de prueba está en el almacenamiento del navegador, no en un disco USB | [C: medido el 09/12/2026 en Chromium por `pruebas/prueba_panel_disco.js`, punto 24; E el total]. En la computadora del disco lo mide la muestra rápida |
| Listar la carpeta | 1.492.065 archivos en 35.007 carpetas. Los de las carpetas de páginas se listan sin medir cada uno (se miden al mirarlos): Chrome solo recorre las carpetas | [C]: sin medir con el disco. El de una carpeta de prueba, en segundos |
| **Diagnóstico completo** | Lectura y proceso se superponen, así que manda el más lento: el proceso en el navegador (1,2 h «Despacio», 0,7 h «Rápido») o la lectura (33 min con el disco a 130 MB/s; unas 2 h con USB 2). Falta medir el listado de 1.492.065 archivos, la huella sobre archivos reales y el antivirus | **1 a 3 h** [E]; en la computadora del disco, [C] |
| Pedidos a la IA | unos 22.600 a 24.400 (A: 17.759 + 3.086 + 2.000 controles = 22.845; B: 17.759 + 3.086 + de 1.776 a 3.552 pedidos del 10 % = 22.621 a 24.397); con 8 a la vez y 10 a 15 s cada uno, 32 a 48 por minuto | 8 a 13 h (A: 8 a 12 h). Con 16 a la vez, 4 a 6,5 h [C], solo con OCR o con 50 Mbps: sin OCR y con 10 Mbps la subida deja pasar unas 40 ventanas por minuto (1,8 MB cada una), y mandar más pedidos a la vez no acorta nada [E]. Ojo con los tramos del 10 % (unos 54.000 tokens cada uno): 8 a la vez de esos pueden sumar 1,7 a 2,6 M tokens por minuto y tocar el límite del nivel Start [E] |
| Límite de la API | En el nivel Start, el más bajo con límites publicados, Haiku 5.5 tiene 4.000 pedidos, 2 millones de tokens de entrada y 400.000 de salida por minuto, y las lecturas de caché no cuentan [V, `api/rate-limits`, 05/12/2026]. B manda unos 350 M sin caché, y A, en el techo, unos 360 M. Con 8 a la vez se usan 0,4 a 0,8 M por minuto. Una cuenta nueva o con poco uso puede estar en el nivel Evaluation, con límites menores que la página no detalla [V]. El nivel se ve en la consola, en Rate limits (§10.1, punto 5) | En Start o más arriba, 3 h como mínimo (3,5 h si las instrucciones no entran en caché): no es lo que frena. En Build, 1,2 h; en Scale, 0,6 h. En Evaluation, [C] |
| Subida | §5.2 y §5.3 | B con 10 Mbps: 8 a 11 h |

**Lo que frena es la espera de las respuestas y, sin OCR y con 10 Mbps, también la subida.** Las dos van juntas, no se suman: a 10 Mbps pasan unas 40 ventanas por minuto, más o menos lo que dan 8 pedidos a la vez. El límite de la API no frena en el nivel Start o más arriba; si la cuenta está en Evaluation, está por verse [C] (por ejemplo, con 200.000 tokens de entrada por minuto, B tardaría unas 29 h [E, hipotético]). En total, después del piloto: con OCR, una noche (en el techo, 8 a 12 h de pedidos con 8 a la vez); sin OCR, una o dos (9 a 14 h con 10 Mbps [E: 8 pedidos / (1,5 s de subida + 10 a 15 s), con el tope de unas 40 ventanas por minuto que da la subida]).

---

## 6. El primer paso gratis: diagnóstico del disco

**En pocas palabras.**
- Es un panel nuevo, **«Disco»**, en «Cargar y cruzar», solo para el administrador y solo en la web.
- Anda sin clave de la API, no escribe nada en el disco externo y no manda nada a la IA.
- Recorre todos los expedientes y contesta lo que define todo lo demás: si traen OCR, cuántas páginas tienen, cuántas en blanco, cómo se llaman, si cruzan con la planilla y, si hay texto, dónde está la resolución.
- Cada carpeta con un PDF por cara de hoja es **un expediente**: se mira entera, en el orden de las fojas, como si fuera un solo PDF.
- Primero una **muestra rápida de 200 expedientes** enteros (unos minutos [C]), que da la velocidad real; después **todo el disco**: de 1 a 3 horas (lo medido en Chromium con expedientes inventados en caras da 1,2 h con «Despacio» y 0,7 h con «Rápido», sin la lectura del disco ni el listado). Una tarde o una noche.
- Lo que no es PDF (el `config.ini` del kit, con la clave de descarga, el Excel, los `.txt`) **no se abre nunca**: solo se cuenta.
- Se puede **pausar y seguir** cuando se quiera. Si se desconecta el disco, pausa solo y avisa.
- Para pegar en el chat sale solo un **resumen con cifras**, sin datos de nadie. El estado de cada expediente y las lecturas por texto suben cifrados a GitHub, como todo.

**Detalle técnico.**

### 6.1 Antes de empezar (una vez, unos 30 minutos [E])

- Comprueba la versión del navegador y si existe `showDirectoryPicker`.
- Pide la carpeta en solo lectura (el botón, el cuadro de Windows y el «Permitir» de Chrome, §2) y guarda la referencia en IndexedDB.
- Pide almacenamiento persistente (`navigator.storage.persist()`), para que el navegador no borre IndexedDB por falta de lugar.
- Toma el candado `navigator.locks`: si otra pestaña ya trabaja con el disco, avisa «ya hay otra pestaña trabajando con el disco».
- Lee 5 archivos y mide los MB/s.
- Si se carga el listado de SIPO, lo lee en la computadora con el xlsx que ya viene en la web. Se quedan solo expediente, nombre de archivo y páginas, si las trae. De las demás columnas, solo los **nombres** y cuántas filas tienen dato.
  - Si hay una columna de resolución o «fallo», se informa solo cuántos la tienen y cuántos coinciden con «con resolución» de la planilla, sin guardar los valores. Usarla o no es la decisión 15.
- Si el disco trae un archivo de checksums con un algoritmo que tenga Web Crypto (SHA-1, SHA-256, SHA-384 o SHA-512; MD5 no), se verifica de paso en la pasada completa [C].

### 6.2 El recorrido

**La entrega real** (manifiesto del kit, 09/12/2026). Se elige `E:\Expedientes` o, si Chrome no deja, `E:\Expedientes\EXPEDIENTES`: las dos andan, y dan los mismos expedientes.
- En la raíz, los archivos del kit: `Expedientes_uejecutora_2026-12-02.xlsx` (el listado de SIPO), `checksums_uejecutora.txt` (213 MB), **`config.ini`, con las credenciales de descarga**, `DESCARGAR_IMAGENES.bat`, `descargar_imagenes.ps1`, `LEEME.txt` y, al terminar la descarga, `_descargados.txt`, `_verificacion.txt`, `checksums_md5.txt` y `_errores.txt`. **El panel no abre ni lee nunca un archivo que no sea PDF**: los cuenta, por extensión, y nada más (lo controla `pruebas/prueba_panel_disco.js`, punto 24). El listado de SIPO se carga aparte, con su botón.
- En `EXPEDIENTES\<expediente>\`, las páginas. El nombre de la carpeta es el número de expediente con guiones: casi todos `####-######-####`; unos pocos `####-######-####-#`, `####-#######-####`, `####-#####-####` o `####-######-###`. El último (año de tres cifras) no se reconoce: sale del listado o de la carátula.
- Unos 28.100 expedientes vienen **un PDF por cara de hoja**, con el número de orden adelante, que pone el script de descarga: `0001_FrenteColor-1-1.pdf`, `0002_DorsoColor-1-1.pdf`, `0003_FrenteColor-2-1.pdf`… El primer número después de la cara es la hoja.
- 6.888 vienen en **un solo PDF**: `0001_<expediente>.pdf`. Y 98, `0001_<n>.pdf`.

**Las unidades.** Lo que se mira es el expediente, no el archivo (`unidadesDe`, `pierri_disco.js`):
- **Una carpeta con archivos de páginas** (con el número de orden `0001_` adelante, o que empiezan con Frente o Dorso: `esArchivoDeCarpeta`) es un expediente. Sus archivos se ordenan con `ordenarPaginas`: por el número de orden, si está; si no, por hoja, el frente antes que el dorso, y el segundo número. Con los nombres crudos del almacenamiento de SIPO (sin `0001_`), el orden de las rutas pondría todos los dorsos primero: por eso el orden es propio, y se prueba.
- **Cualquier otro PDF** es una unidad sola, como antes: un disco con un PDF por expediente, con otros nombres, se sigue mirando igual.
- `diagnosticarCarpeta` mira los archivos de la carpeta **en orden, como un solo PDF con esas páginas** (`diagnosticar`, el mismo código que un PDF suelto): el texto de cada página se junta en la memoria mientras dura el expediente —como el de un PDF de 900 páginas— y se tira; nunca se guarda. Así la resolución, la declaración jurada, las cédulas, las páginas en blanco y la ventana final salen de la secuencia entera, y el mismo expediente en un PDF y partido en páginas da el mismo diagnóstico (`pruebas/prueba_diagnostico.js`, con y sin número de orden, con dorsos en blanco). Un archivo dañado, vacío o con contraseña adentro de la carpeta no corta el expediente: se mira sin esas páginas y se cuenta (`archivos_mal`). Uno que tarda más de un minuto, o una falla del programa, sí: el expediente queda «lento» o se vuelve a probar.
- **Página en blanco:** sin texto útil y con la imagen más liviana que el 30 % de la mediana del expediente. Con frente y dorso, la mediana es la de los frentes: los dorsos, casi todos en blanco, la bajarían [C el umbral]. Un dorso en blanco no cuenta para la ventana final, para «fin» ni para «k», y no va nunca a la IA. Cada página guarda su cara (frente, dorso o no se sabe), del nombre del archivo.

**El listado y la escala.**
- Lista los archivos de todas las subcarpetas. Los PDF de las carpetas de páginas se juntan por carpeta **sin medir cada uno**: de cada carpeta quedan la ruta, cuántos archivos tiene y la firma de sus nombres (`firmaCarpeta`, una cuenta FNV), y de todas juntas, las máscaras de los nombres, cuántos frentes y dorsos y cuántos traen el número de orden (`infoPaginas`). Los demás archivos se miden uno por uno, como antes (son pocos). Medir 1.492.065 archivos en cada visita, y guardar un registro por archivo, no tendría sentido.
- La clave de cada expediente es la ruta relativa de su carpeta (o del PDF suelto). Al retomar, se saltea el expediente que ya tiene registro con la misma versión de reglas y, si es una carpeta, la misma firma de sus nombres; si es un PDF suelto, el mismo tamaño y la misma fecha de modificación. Que un archivo de una carpeta cambie de contenido sin cambiar de nombre no se ve: la descarga verifica el MD5 de cada archivo y escribe solo en su carpeta [C].
- Al mirar un expediente, la página le pide a Chrome sus archivos (`getFile`, sin leerlos) y se los pasa todos juntos a un proceso, que los lee de a uno.
- **Dos modos:**
  - **«Muestra rápida»:** 200 expedientes enteros, elegidos por una cuenta fija sobre la ruta de la carpeta;
  - **«Todo el disco»**.
- **Dos velocidades:**
  - **«Despacio»:** 1 proceso, para cuando la Escribana General usa la computadora;
  - **«Rápido»:** núcleos menos uno (`navigator.hardwareConcurrency`), para la noche.
- Cada proceso es un Web Worker con pdf.js y pdf-lib [C: cómo corre pdf.js dentro de un Worker]. En Node cada proceso usó 200 a 280 MB [C: medido el 04/12/2026 con PDF inventados, sin registro en el repositorio].
- Un archivo que tarda más de 60 segundos se corta y su expediente queda «lento».
- Pide Wake Lock mientras corre, y lo vuelve a pedir cada vez que la página se vuelve visible.

### 6.3 Qué se guarda por expediente (en la computadora del disco y en el sistema)

Un registro por expediente (35.007, no 1.492.065), cifrado con la LLD en IndexedDB y, también cifrado con la LLD, en el sistema (ver «En el sistema», al final de esta sección).
- **Identificación:** ruta (de la carpeta o del PDF suelto), tamaño (de una carpeta, la suma), fecha de modificación (la más nueva), huella (de una carpeta, la de las huellas de sus archivos en orden), y de una carpeta, cuántos archivos tiene, la firma de sus nombres y cuántos no se pudieron abrir; tiempos en milisegundos (leer, abrir, texto, imágenes; de una carpeta, sumados).
- **Expediente:** el número y de dónde salió (nombre, ruta, listado, texto o ninguno); si está en la planilla, con su grupo (con resolución, sin resolución, cerrado, borde); si está en el listado; si otro archivo tiene el mismo expediente.
- **Apertura:** ok, dañado, con contraseña, vacío, no es PDF o lento.
- **Contenido:**
  - páginas;
  - versión del PDF;
  - el programa que lo generó, por familia de una lista corta (ABBYY, Kofax, Adobe, iText, otro). **Nunca el título, el autor ni el asunto**: solo si están o no;
  - la clase del archivo: `CON_TEXTO` (90 % o más de las páginas no vacías con texto útil), `PARCIAL` o `SIN_TEXTO`.
- **Ubicaciones:**
  - la resolución: desde, hasta, si ordena la inscripción, si coincide con la planilla, cómo resultó la lectura por reglas, a cuántas páginas del final está;
  - las cédulas y la cantidad de documentos con fecha. La declaración jurada **no se guarda**: sale de las marcas de cada página, la resolución y las cédulas (`ddjjDe`, §6.6). Lo mirado con `disco-4` antes del 11/12/2026 trae `ddjj` con la regla anterior, que ya no se usa salvo para las respuestas de la revisión a ojo.
- **Control:** la versión de las reglas.

**Por página**, como un arreglo compacto dentro del registro del expediente (21 bytes por página, 28 en base64; con el resto del registro, unos 37 bytes por página en JSON [C, medido con expedientes inventados]: unos 55 MB en total [E: 1.492.065 × 37]):
- ancho, alto y rotación;
- caracteres de texto y calidad del OCR: 0 ninguno, 1 dudoso, 2 bueno;
- imágenes: cantidad; de la mayor, filtro (`DCTDecode`, `JPXDecode`, `JBIG2Decode`, `CCITTFaxDecode`, `FlateDecode` u otro), ancho y alto en píxeles, bytes y ppp estimados; grises o color;
- clase: `TEXTO`, `IMAGEN_OCR`, `IMAGEN` o `VACIA`;
- marcas como bits: INICIO, DISPOSITIVA, FIN, ORDENA, CÉDULA, DDJJ, DOC_FECHA;
- la cara, por el nombre del archivo (frente, dorso o no se sabe), y si es la primera página de su archivo.

**El texto no se guarda.** Si hace falta, se vuelve a sacar: tarda unos 83 ms por expediente [C: medido el 04/12/2026 en Node con PDF inventados, sin registro en el repositorio].

**En el sistema** (hecho el 10/12/2026, pedido de Balta: «que quede en el sistema», para verlo desde la computadora de la oficina, la de su casa o la de la Escribana General, y no perderlo si se rompe una máquina). `web/pierri_web.js`, sección «En el sistema».
- **Qué sube:** todo lo que se guarda por expediente (también el detalle por página, para que el resumen salga igual en otra computadora) y los ajustes que hacen falta para que el panel, la muestra de la revisión, las respuestas y el resumen salgan iguales: lo listado (`archivos`, `carpetas`), el listado de SIPO, la carpeta con su testigo, las preferencias, la última corrida con el equipo con que se miró (el punto 1 del resumen sale igual aunque se arme en otra computadora), el resumen y las respuestas (`revision`). **Los PDF y su texto no suben nunca**; la referencia a la carpeta, el sello y lo que está abierto en una corrida (`en_curso`) tampoco.
- **Dónde:** en la rama `disco` del repositorio (no se publica en la página, como la rama `pdf`), en `datos/disco/`: `indice.enc` (la generación, la lista de partes y los ajustes chicos), `NNNNNN.enc` (las partes) y `archivos.enc`, `carpetas.enc` y `listado.enc`. Todo va comprimido (gzip, `CompressionStream`) y cifrado con AES-GCM con una llave que sale de la LLD por HKDF (`sistema`), con la ruta del archivo como dato adicional: solo lo abre un administrador. En los nombres de los archivos y en los mensajes de los commits («Diagnóstico del disco») no va ningún expediente ni ruta.
- **Partes que solo se agregan, no trozos fijos por huella** (como dice la decisión del §3.11). Cada guardado sube una parte con lo mirado desde el anterior (hasta 3 MB de JSON sin comprimir por parte); quien lee se queda, de cada expediente, con lo mirado con las reglas más nuevas y, a igual reglas, con lo más reciente. Con trozos fijos repartidos por una huella del expediente, 1.000 expedientes entre guardado y guardado tocarían casi todos los trozos: cada guardado los reescribiría casi enteros (el historial del repositorio crecería cientos de MB por pasada) y serían cien escrituras por guardado contra las 500 por hora que deja GitHub; con partes que se agregan son cinco o seis. Con 60 partes o más (o más repetidos que vivos), una computadora que tiene todo, sin corrida, las vuelve a armar y borra las viejas.
- **Tamaño** [E]: lo inventado da unos 37 bytes por página en JSON y, comprimido, 4 a 6 (5 a 8 en base64, como se guarda): para los 35.007 expedientes y 1.492.065 páginas, unos 8 a 12 MB en GitHub. Lo real comprime peor que lo inventado: hay que contar con 15 a 30 MB. Cada parte de una corrida (1.000 expedientes, unos 1,6 MB sin comprimir) son unos 0,3 a 1 MB. Una pasada entera del disco son unas 35 a 50 partes, y el historial de la rama crece como los datos (más 1 a 2 MB de índices); cuando las partes se vuelven a armar (con 60 o más: en la segunda pasada, por ejemplo, con reglas nuevas) se escribe todo una vez más. Unos 15 a 30 MB la primera pasada y el doble cada una de las siguientes.
- **Cuándo:** cada 1.000 expedientes o cada 5 minutos, lo que llegue primero (mirando todo el disco, 30 a 50 guardados por hora: 150 a 300 escrituras, debajo de las 500 por hora de GitHub), y al pausar o terminar; las respuestas, 8 segundos después de la última (contestar 20 seguidas es un solo guardado); lo listado, el listado de SIPO y el resumen, a los 3 segundos (`SUBIDA` en `web/pierri_web.js`). **Mirar no espera a la subida.** Lo que falta subir queda marcado en la computadora (el almacén `subir`, con la clave HMAC de cada expediente, y el ajuste `sistema`), así que cerrar la pestaña no pierde nada: se sube la próxima vez. Si GitHub no responde, se reintenta solo a los 30 s, 1, 2 y cada 5 minutos.
- **Dos computadoras a la vez:** cada guardado lee el índice del último commit de la rama, agrega su parte y junta los ajustes (gana el más nuevo; las respuestas, la más nueva de cada caso); si otra guardó en el medio, GitHub rechaza el avance de la rama y se vuelve a armar sobre lo nuevo. Nada se pisa.
- **Al abrir la caja** (cada vez que se entra a «Cargar y cruzar»), se trae lo que la computadora no tiene: las partes nuevas, los ajustes más nuevos. Lo que estaba mirado acá antes de esta versión se sube entero la primera vez.
- **En pantalla**, una línea: «Guardado en el sistema hace 3 min», «Guardando en el sistema…», «Sin guardar en el sistema: 120 expedientes, se reintenta solo», o que falta el permiso de GitHub en esa computadora. Sin el disco enchufado (lo mirado vino del sistema), el paso 1 dice «el disco está en otra computadora», «Seguir» queda apagado y «Ver la página» lo explica.
- **Borrar** pregunta: «Solo en esta computadora» (lo del sistema queda y se vuelve a traer) o «En esta computadora y en el sistema»: el índice pasa a una generación nueva, vacía, se borran las partes, y la generación vieja queda anotada como borrada; las otras computadoras de administración, al abrir la caja, borran su copia y lo dicen.
- Lo prueba `pruebas/prueba_panel_disco.js` (punto 25): dos computadoras (dos contextos de Chromium con su IndexedDB) contra el mismo GitHub falso.

### 6.4 El resumen que puede salir de la computadora

Solo conteos, etiquetas fijas, máscaras, nombres de columnas y familias de programas:
1. **Equipo:** navegador y versión, núcleos, memoria (`navigator.deviceMemory`), si se pudo elegir la raíz del disco, si se obtuvo Wake Lock, MB/s (mediana y percentil 10), milisegundos por expediente (mediana, percentil 90 y promedio) y por página, horas proyectadas para los expedientes del disco.
2. **Archivos:** total, PDF, otros por extensión, carpetas, profundidad máxima, GB (de las carpetas de páginas, lo de las ya miradas). La forma de la entrega: expedientes en un solo PDF y en carpeta de páginas, con los archivos por expediente (mediana, percentil 90 y máximo); y las caras, por el nombre del archivo: frentes, dorsos, sin cara, y cuántos traen el número de orden adelante.
3. **Nombres:** la máscara (dígitos → `#`, letras → `a`; en el código, `/\p{L}/gu`, para tapar también las letras con tilde o cedilla [C]), con su cantidad, **solo para máscaras con 50 archivos o más**; el resto, «otros (n)». De lo mirado, la ruta de cada expediente (la carpeta o el PDF); de las carpetas de páginas, los nombres de sus archivos, de todo lo listado. Cuántos expedientes tienen 1, 2, 3 o más archivos. Cuántos no tienen expediente en el nombre, y de dónde salió (la ruta, el listado, la carátula).
4. **Apertura:** ok, dañados, con contraseña, vacíos, lentos, no PDF.
5. **Páginas:** total; por expediente, mínimo, mediana, percentiles 90 y 99 y máximo; cuántos pasan de 36, de 100 y de 600 páginas.
6. **Texto:** archivos `CON_TEXTO`, `PARCIAL` y `SIN_TEXTO`, separados por grupo de la planilla; páginas por clase; calidad del OCR; caracteres por página (mediana y percentil 10).
7. **Imágenes:** filtros en porcentaje; ppp en tramos; KB por página (mediana y percentil 90); grises o color; páginas en blanco probables. Con caras: frentes y dorsos mirados, los que están en blanco probables de cada uno, y los KB de la imagen de cada uno (mediana).
8. **Cruce:** en la planilla y en el disco, en cada uno sin el otro, por grupo; lo mismo con el listado; columnas del listado.
9. **Resolución por texto:**
   - buscadas, encontradas, con el número o la fecha de la planilla adentro, solo cédula;
   - la planilla la registra y no aparece: separado entre los que tienen páginas sin texto y los que tienen todo con texto;
   - la planilla no la registra y aparece;
   - lectura por reglas completa o incompleta;
   - **a cuántas páginas del final está:** 0 a 2, 3 a 5, 6 a 8, 9 a 15, 16 o más, o en el medio.
10. **Declaración jurada por texto:** encontradas (fuera de la resolución y de las cédulas), y a cuántas páginas del principio; con lo mirado antes del cambio de regla, cuántas se corrigieron sin volver a mirar.
11. **Documentos con fecha:** cuántos expedientes tienen alguno.
12. **Programa que generó el PDF:** solo las familias que aparecen en 50 archivos o más.
13. **Costo y subida proyectados**, con las fórmulas del §5 y los valores medidos.
14. **Revisión a ojo** (§6.6), solo si hay alguna respuesta: por grupo, cuántos casos, cuántos sí, no, no sé y sin responder, y de los «Sí, está en la página …», en qué tramo (desde el principio o hasta el final); aparte, las respuestas de D dadas con la regla anterior sobre una página que ya no es la marcada. Nunca un expediente, la página de un caso ni una fecha.

Todas las cifras del resumen van con separador de miles (1.492.065). Las máscaras tapan los dígitos con `#`, que no es un dígito: con `9`, una máscara como «9999-999999-9999» tendría forma de expediente y el control frenaría el resumen entero.

**Control antes de mostrarlo o copiarlo** (con la idea del de `armar_web.js`, no con sus mismos patrones): si aparece algo con forma de expediente (`\d{3,4}-\d{4,7}`), una secuencia de 7 dígitos o más (DNI, CUIT, cuenta) o una fecha con día y mes, el resumen no se muestra. Los patrones de `armar_web.js` no sirven tal cual: su regla «DNI con puntos» (`armar_web.js:113`) frenaría cualquier cifra de 7 dígitos con separador, como 1.492.065. Y al revés, un DNI con puntos no se distingue de una cifra con separador, así que el resumen solo puede llevar conteos que el propio sistema calculó, nunca texto copiado de un archivo. El control corre sobre el texto final, sin excepciones, y se prueba contra un resumen inventado (con nombres de expediente enmascarados y cifras grandes) antes de darlo por bueno. Se muestra con un botón «Copiar» y se guarda cifrado en la primera parte de `datos/disco/`.

### 6.5 Cortar y retomar

- **Cada expediente se anota apenas termina**, en una sola transacción.
- **«Pausar»** termina los expedientes abiertos (como mucho, uno por proceso) y para.
- **«Seguir»** pide de nuevo el permiso sobre la carpeta guardada (un clic en la página y «Permitir» en el cuadro de Chrome, o nada si el permiso quedó guardado entre visitas) y saltea lo hecho. Si cambió la letra de la unidad, se elige la carpeta otra vez: el avance se reconoce por la ruta relativa.
- **La misma carpeta, siempre.** Se guarda el nombre de la carpeta elegida y un testigo: ruta y tamaño de 5 archivos fijos. Al tocar «Seguir» o «Ver la página», si la carpeta elegida no da con el testigo (es otra, o un nivel arriba o abajo), se avisa «Elegiste otra carpeta: tiene que ser {nombre}» antes de hacer nada. El nombre sale de lo que da Chrome para la carpeta, y para la raíz de una unidad puede no ser un nombre útil [C]: ahí manda el testigo. Como respaldo, cada archivo se ubica también por nombre, tamaño y huella.
- **Si se desconecta el disco:** con tres errores de lectura seguidos (`NotFoundError` o `NotReadableError`), pausa sola y dice «Se desconectó el disco: conectalo y tocá Seguir». Esos archivos **no** se marcan como fallados.
- **Lo que falló** se reintenta una vez al final.
- **En pantalla:** «12.430 de 35.007 · 530.000 páginas · faltan unas 2 h», en grande, con el rótulo «Expedientes mirados de todo el disco», y aparte «3 expedientes con problemas · ver» (así quedó en el Tablero, con los cuatro pasos arriba). Cada problema va en castellano llano (también «un archivo no se pudo abrir: se miró sin esas páginas»); la ruta se ve solo en esa pantalla.
- **Lo mirado se guarda en el sistema mientras se mira** (§6.3, «En el sistema»): si se borran los datos del navegador o se rompe la computadora, se vuelve a traer al abrir la caja; lo que todavía no se subió (como mucho, unos minutos) se vuelve a mirar, gratis.
- **«Guardar copia»** (sin hacer) bajaría un archivo cifrado a la propia computadora, nunca a GitHub, por si se borran los datos del navegador. Incluye el diagnóstico, la verdad del piloto y los pedidos pagados sin subir. **«Cargar copia»** la vuelve a poner. Igual, rehacer el diagnóstico es gratis.

### 6.6 Revisar a ojo (antes de gastar en IA)

**Para qué.** La primera corrida real (379 expedientes, 09/12/2026) dio resoluciones encontradas por texto donde la planilla no registra ninguna, pocas coincidencias con el número o la fecha de la planilla, y declaraciones juradas casi siempre en las primeras páginas. Antes de pagar la IA hay que saber si esas detecciones son reales. Los PDF no pueden salir de la computadora del disco: la verificación la hace Balta mirando las páginas en su pantalla, y lo único que sale es un recuento en el resumen. Las reglas de detección no se tocan hasta tener esa respuesta.

**Cómo es.** Dentro de la caja «Disco», plegado debajo del resumen: «Revisar a ojo».
- **Una muestra chica y fija** de lo ya mirado (`muestraRevision`, `pierri_disco.js`, armada en el proceso del disco sobre los mismos registros que el resumen, cruzados con la planilla y el listado). En cada grupo, primero los casos ya contestados y después, hasta el cupo, los de cuenta más baja sobre el número de expediente (FNV-1a, como `enMuestra`): no cambia al recargar ni depende del orden en que se miró. Los cupos son constantes (`CUPOS_REVISION`).
  - **A.** Resolución encontrada y la planilla no la registra (hasta 15).
  - **B.** Resolución encontrada, la planilla trae número o fecha y no coincide (hasta 15).
  - **C.** Resolución encontrada y coincide (hasta 5, de control).
  - **D.** Declaración jurada encontrada (hasta 15).
  - **E.** Con texto útil y sin declaración jurada encontrada (hasta 10).
  - **F.** La planilla registra la resolución y no apareció, con todo el expediente con texto (hasta 5). Sin casos, el grupo no se muestra.
  - Un expediente puede caer en un grupo de la resolución y en uno de la declaración: son dos preguntas distintas. Sin la planilla cargada, toda resolución encontrada va a A, y B, C y F quedan vacíos.
- **Cada caso:** el número de expediente, la pregunta («¿Esta página es la resolución?», «¿Esta página es la declaración jurada?», «¿Hay una declaración jurada en el expediente?», «¿Está la resolución en el expediente?») y «Ver la página».
- **«Ver la página»** lee del disco el archivo de esa página con el acceso a la carpeta que ya tiene el panel (el de esta visita, o la carpeta guardada con el permiso de Chrome y el testigo del §6.5) y la dibuja con pdf.js en la misma página, en un lienzo. En una carpeta de páginas, el archivo sale del orden de `ordenarPaginas`; si algún archivo de la carpeta no se pudo abrir al mirarla, se cuentan las páginas de cada uno como al mirarla. Se pasa de página con «Anterior» y «Siguiente» (la resolución, de «desde» a «hasta»); en E y F, también «Ir a la página». Debajo de la página, el archivo, la cara y si está marcada por el texto.
- **Respuestas:** «Sí», «No», «No sé»; en E y F, «Sí, está en la página …» (con el número, que se puede dejar vacío), «No está» y «No sé». Se guardan en esa computadora, en IndexedDB `pierri_disco`, en el ajuste `revision`, cifradas con la LLD como lo demás, y en el sistema (el índice de `datos/disco/`, §6.3), también cifradas con la LLD: desde otra computadora de administración se ven las mismas respuestas (de cada caso, la más reciente). Nunca en `localStorage`. «Borrar el diagnóstico» las borra también, solo acá o también en el sistema.
- **Al resumen** va solo el punto 14 (§6.4). El control del resumen frena, además, la página de un caso dentro de ese punto («página 41»): ahí van solo tramos.
- Lo prueban `pruebas/prueba_diagnostico.js` (la muestra, el recuento, el punto 14 y su control) y `pruebas/prueba_panel_disco.js` (en Chromium: la misma muestra al recargar, la página correcta en un PDF suelto y en una carpeta de páginas, también con un archivo dañado y con la carpeta guardada, las respuestas cifradas y al recargar, el resumen, y que a la red va solo el guardado en el sistema, cifrado, en la rama `disco`).
- **Grupo G** (desde el 11/12/2026): un documento leído por texto por expediente (§6.7), de los que aporta el rogante y con fecha, hasta 10. La pregunta es si el tipo y la fecha están bien («¿Es una boleta de impuesto o tasa, de 03/1998 (período)?»); las respuestas, las mismas, y al resumen, el recuento.
- **La declaración jurada no es la resolución** (11/12/2026, después de revisar a ojo el disco entero: las 5 «No» de D eran la resolución). `ddjjDe` (`pierri_disco.js`) es la única regla, para lo mirado antes y después: la primera página marcada DDJJ en el primer tercio que no está adentro de la resolución guardada ni de una cédula, ni de una resolución armada con las marcas (una página INICIO hasta la primera DISPOSITIVA o FIN, en no más de 10 páginas: las de trámite, que el registro no ubica), ni está marcada INICIO, DISPOSITIVA, ORDENA o CÉDULA. Sale de lo guardado (las marcas de cada página, la resolución y las cédulas): **no hace falta volver a mirar el disco**, y las reglas siguen en `disco-4`. Lo mirado de ahora en más no guarda la declaración.
  - **Las respuestas de antes.** El caso de D pregunta por una página, y su id la lleva («D|expediente|página»). Las respuestas de antes del cambio tenían el id sin la página: valen para el caso nuevo solo si la regla anterior marcaba la misma página (la `ddjj` que guardaba `disco-4`); si marcaba otra (la resolución), no se muestran como respuesta de ningún caso, no se borran y el punto 14 las cuenta en un renglón aparte. Un expediente que deja de tener declaración pasa a E, que pregunta por el expediente y no cambia. La muestra de D puede cambiar: entran otros casos hasta el cupo.
- **Grupo H** (11/12/2026): de las resoluciones leídas enteras por reglas (`lectura: 'completa'`), hasta 15. La fecha de posesión que leyó el texto **no está en el registro** (no se guardan los datos leídos) y sacarla para todos obligaría a volver a mirar el disco, cinco horas: por eso se lee **al abrir el caso**, solo de las páginas de esa resolución, del disco de esa computadora (`fechaRevision` en `web/pierri_web.js`, `fechaPosesion` en `pierri_disco.js`, con las mismas reglas: `extraerDeTexto` y `calcularPoseeDesde`). «Ver la página» muestra la página donde aparece la fecha (la última que, leída sola, da la misma; si no se la encuentra, la primera de la resolución) y pregunta «¿La fecha de posesión que leyó, 12/03/1990, es la que dice la resolución?». Sin abrir el caso no se contesta. La respuesta guarda la fecha sobre la que se preguntó (`f`), cifrada como las demás; del texto no se guarda ni se muestra nada más. Al resumen, solo el recuento.

### 6.7 Los documentos de cada expediente, leídos por texto (gratis, sin IA)

**En pocas palabras.** Balta quiere decidir si un expediente es elegible con **todo** lo que trae, no solo con la resolución: la declaración jurada, boletos, cesiones, recibos, boletas, facturas, actas. Mandar los cuerpos a la IA necesita una autorización que todavía no existe. Esta es la parte que sale gratis: una **pasada aparte del diagnóstico**, en la misma caja, que vuelve a abrir del disco solo las páginas con texto de lo ya mirado y corta cada expediente en documentos: tipo, fechas con su rol, si menciona a la persona o al inmueble, y páginas. En la ficha de cada expediente, el administrador ve esos documentos y un resumen de indicios **propuesto** (el documento más antiguo, cuántos antes del corte, el mayor hueco, la diferencia con la declaración jurada), con la aclaración de que el resultado sigue siendo el de la resolución o la estimación. El detalle está en el §14 del diseño anterior.

**Detalle técnico.**
- **Una capa aparte.** No cambia las reglas del diagnóstico (`VERSION_REGLAS` sigue en `disco-4`) ni obliga a mirar el disco de nuevo: se apoya en el registro de cada expediente (qué páginas tienen texto, la primera página de cada archivo) y tiene su versión propia (`VERSION_DOCS`, `docs-1`). Un registro de documentos está al día si es de estas reglas y de lo mismo que miró el diagnóstico (sus reglas, su huella, sus páginas y la firma de la carpeta); si el diagnóstico vuelve a mirar el expediente, los documentos se vuelven a leer.
- **Qué abre.** Las páginas con algo de texto (calidad 1 o 2). En una carpeta de caras, solo los archivos que las tienen: nunca los dorsos en blanco ni las caras sin OCR. En una carpeta con un archivo que no se pudo abrir (o con registros de reglas viejas) no se sabe qué archivo es cada página: se abren todos, contando las páginas como al mirarlos. Un expediente sin ninguna página con texto se anota sin abrir nada. No mide imágenes ni calcula huellas.
- **Dónde corre.** En los mismos procesos que el diagnóstico (`web/pierri_disco_worker.js`, mensaje `documentos`), con el mismo candado (una sola pestaña, una sola corrida a la vez: diagnóstico o documentos), pausa y seguir, reintento al final, «lento» al minuto, aviso de desconexión y Wake Lock. Necesita el disco en esa computadora (la carpeta de esta visita o la guardada, con el permiso de Chrome y el testigo, §6.5); no lista la carpeta entera: de cada expediente pide solo sus archivos.
- **Qué guarda.** Un registro por expediente: tipos, fechas (`[fecha, precisión, rol]`), páginas, coincidencias (`p` persona; `i.c`, `i.m`, `i.d` cuenta, matrícula y dirección: `s`, `n` o `?`), cuántas páginas sin texto útil y en blanco, y los tiempos. Ningún texto, cita, nombre ni documento. En esta computadora, cifrado con la LLD en la IndexedDB **`pierri_disco_docs`** (almacenes `documentos` y `subir`), aparte de `pierri_disco` para no cambiarle la versión mientras una pestaña con la versión anterior del sitio mira el disco. En el sistema, en la rama `disco`, en `datos/disco/documentos/NNNNNN.enc`, partes que solo se agregan y se vuelven a armar como las de lo mirado, con su lista en el índice (`idx.docs`); «Borrar el diagnóstico» las borra también.
- **Lo que ya se sabe**, para las coincidencias, sale de la planilla (iniciador, documento, cuenta, domicilio de la parcela) y de las resoluciones leídas (rogantes, cuenta, matrícula, calle): queda en la memoria mientras dura la corrida y se le pasa al proceso solo lo de cada expediente.
- **En el panel:** el recuadro «Los documentos de cada expediente, leídos por texto», con «12 de 200 expedientes de la muestra · 340 documentos · faltan unos 3 minutos», la barra, «Leer los documentos» / «Seguir» / «Leer lo que cambió», «Pausar», y «Una muestra (200 expedientes)» / «Todo lo mirado». La línea del sistema suma «los documentos de N expedientes» si faltan guardar.
- **En el resumen para el chat:** el punto 15, solo cifras (§14 del diseño anterior), que pasa `controlResumen`. Incluye cuántas páginas no tienen texto útil (lo que iría a la IA si se autoriza) y su costo estimado con Haiku 5.5.
- **En la ficha** (Expedientes, solo el administrador en la web): «Documentos del expediente (leídos por texto)», con la aclaración, el resumen de indicios y, arriba, lo que aportó quien inició el trámite; plegado, las demás piezas, lo que no se sabe qué es y las páginas sin texto. «Ver la página» lee la página del disco si está en esa computadora; si no, lo dice.
- **Medido** con expedientes inventados en caras (40, 2.457 PDF): en Chromium, 80 ms por expediente contra 141 del diagnóstico, con un proceso; para los 35.007, unas 0,8 h con «Despacio» [C con el disco real].
- Lo prueban `pruebas/prueba_documentos.js` y `pruebas/prueba_documentos_panel.js`; lo mide `pruebas/medir_documentos.js`.

---

## 7. La prueba piloto

> **14/12/2026:** con la autorización escrita de la UEST y de la EGG para las tres clases de páginas del punto 13 (ver `CLAUDE.md`), está programado un piloto más chico que el de abajo, para medir costo y acierto sin la verdad a mano: unos 50 expedientes fijos por clase, con tope de US$ 5 (`pierri_piloto.js`, «Leer con IA · piloto» en la caja «Disco»). Lo de abajo sigue siendo el plan del piloto con la verdad a mano.

**En pocas palabras.**
- **Cuándo:** después del diagnóstico, que dice si hay OCR, y con la autorización contestada (condición 1): el piloto manda páginas a la IA.
- **Cuántos:** 40 expedientes, elegidos por el sistema con una regla fija, para que nadie los elija a mano.
- **Lo de Balta:** abrir 30 de esos expedientes en la computadora del disco y anotar dónde está la resolución, qué fecha de posesión fija y qué dice la declaración jurada. Son unas 3 a 4 horas. Los otros 10 ya tienen la resolución leída y controlada, así que no hay que anotarlos.
- **Costo de IA:** menos de US$ 3; el tope del piloto es US$ 15.
- **No se gasta en volumen hasta que el piloto cumpla los criterios** (§7.4).

**Detalle técnico.**

**Condición.** El piloto no se corre hasta que la autorización esté contestada. Las ventanas de 16 y de 6 páginas mandan páginas que no son la resolución: van solo si la autorización las nombra. Si cubre las resoluciones y no las demás páginas, el piloto se limita: con OCR, a lo que el texto ubica gratis, y a la IA van solo las 2 a 4 páginas de cada resolución ubicada; sin OCR, no se corre.

### 7.1 Los 40

Dentro de cada grupo se ordenan por la misma cuenta fija de `enMuestra` (FNV-1a sobre el número canónico, `pierri_sia.js:213`), pero sin el resto de 200, y se toman los primeros.

| Grupo | Cuántos | Para qué |
|---|---|---|
| Con resolución ya leída y controlada en el sistema, que estén en el disco | 10 | Verdad conocida, sin trabajo a mano |
| Con resolución según la planilla, sin leer: 5 del borde y 5 no | 10 | Ubicar y leer |
| Sin resolución según la planilla: 8 del borde, 4 sin fecha y 3 lejos | 15 | ¿De verdad no la tienen? ¿Se encuentra la declaración? ¿Coincide con la planilla? |
| Difíciles según el diagnóstico: los más largos (percentil 99), con texto parcial, solo cédula, resolución lejos del final, archivo sin fila en la planilla; si los hay, que dos sean de 2003 o 2004 (§3.6, expedientes anteriores a la Ley 9150) | 5 | Casos límite |

- **Para ajustar** umbrales, K y las instrucciones: los 5 difíciles y los 5 del borde del segundo grupo.
- **Para medir, a ciegas:** los 30 restantes.
- **Si algo se corrige después de medir**, se vuelve a medir sobre **30 nuevos** de la muestra al azar fija (`enMuestra`), que no se usó para ajustar. Un cambio que mejora un caso y rompe otro no es una mejora (diseño anterior §10).

### 7.2 La verdad a mano

- Un formulario en el panel «Disco» muestra el PDF del disco y **no muestra lo que leyó el sistema hasta que se guarda lo anotado**.
- Por expediente se anota:
  - las páginas de la resolución, o «no hay»;
  - la fecha de la posesión según la resolución;
  - la página de la declaración jurada y la fecha o antigüedad declarada.
- La verdad se guarda cifrada y sube a GitHub (`datos/disco/`, como el estado del disco) apenas se anota cada expediente. Nunca va al repositorio del código.

### 7.3 Qué se manda y qué se mide

**Qué se manda:**
- **Con resolución:** con OCR, las páginas del bloque que ubicó el texto (dónde está ya lo midió el diagnóstico, §6.4, punto 9). Sin OCR, la ventana final con K = 16, pidiendo qué es cada página. Las ventanas de 4, 8 y 12 se evalúan recortando esa respuesta [E: 40 × 16 × 1.568 = 1 M tokens, unos US$ 0,10]. Donde la resolución no está, el camino real (§3.5).
- **Sin resolución:** la ventana del principio, de 6 páginas, para la declaración (o, con OCR, la página que ubicó el texto). Además, en el escenario sin OCR, la ventana final de los unos 86 sin resolución de la muestra al azar, para decidir el Paso 5 (§3.8).
- **Comparación:** las resoluciones ubicadas, leídas también con Haiku 4.5, como hoy.
- **`count_tokens`** sobre 20 PDF, para ver si da 1.568 por página sin texto.
- **No se mandan expedientes enteros:** la verdad a mano ya da dónde está cada pieza, y así sale menos del expediente.

**Qué se mide:**
1. **Ubicación de la resolución:** aciertos; resoluciones falsas (una nota, una cédula o una de trámite tomada como resolución); a cuántas páginas del final está. De ahí sale K.
2. **Lectura:** si coinciden la fecha de la posesión, la cuenta, el expediente y el resultado, que son los cuatro campos que ya compara `compararLecturas`. Con OCR, cuántas se leyeron gratis por reglas.
3. **La planilla contra el disco:** cuántos «sin resolución» la tienen; en los «con resolución», si coinciden número y fecha.
4. **Declaración jurada:** si se encontró, si la fecha coincide con la anotada, y cuántos meses la separan de la estimación.
5. **Tokens reales** (entrada, caché, salida con el pensamiento) contra lo estimado.
6. **Modelo:** Haiku 5.5 con esfuerzo `low`, con el pensamiento apagado y adaptativo, contra Haiku 4.5.
7. **Opcionales:** miniaturas, solo si la ventana falla en más del 10 %; con OCR, la página como imagen en vez del PDF (§3.5).
8. **Tiempo:** segundos por pedido, pedidos por minuto, si hubo 429 por la rampa, MB/s del disco, MB subidos, y, con la opción elegida para la noche (§2, a o b), si siguió andando y cuánto rindió.

### 7.4 Criterio para seguir

Tienen que cumplirse todos:
- Con el K elegido (12 o menos), **como mucho 1 de cada 20 resoluciones del piloto (5 %) queda fuera de la ventana**, y esa la encuentra el camino siguiente (§3.5). En el piloto hay unas 20 a 25 resoluciones.
- En los 30 a ciegas, que traen unas 15 resoluciones (las 10 leídas y controladas y las 5 que no son del borde, más alguna «sin resolución» que la tenga):
  - la fecha de la posesión es idéntica en al menos el 93 % de las resoluciones leídas (14 de 15 si son 15);
  - **ningún error cambia Elegible ↔ No elegible sin que salte una señal** («con dudas» o «choca con la planilla»);
  - **cero resoluciones falsas** que decidan un resultado.
- La declaración se encuentra y se lee bien en 10 o más de los 12 del borde y sin fecha. Si no, el Paso 3 no se hace en volumen.
- Haiku 5.5 no es peor que Haiku 4.5 en los mismos expedientes.
- El costo por expediente no pasa de 1,5 veces lo estimado, y el total proyectado entra en el tope aprobado.
- Una noche entera sin intervenir, o con cortes que se entienden por el mensaje que dio el sistema.
- En `datos/` no apareció ningún archivo nuevo que no sea `.enc`; `indice.json` lleva solo nombres de partes; la rama `pdf` no tuvo commits durante el piloto (el modo disco no sube PDF).

Con unas 15 resoluciones a ciegas los umbrales son orientativos: un solo error mueve el porcentaje casi 7 puntos.

**Si algo falla:** se ajusta K, las instrucciones o el modelo, y se repite con 30 nuevos (§7.1).

---

## 8. Decisiones para Balta, y preguntas

**En pocas palabras.** Cada decisión trae una recomendación. Las preguntas para SIPO y para Sistemas se pueden mandar ya, sin esperar el disco.

**Detalle técnico.**

### 8.1 Decisiones

| # | Decisión | Recomendación |
|---|---|---|
| 1 | Dónde corre | En la web, en el navegador de la computadora del disco, con un perfil de Chrome aparte. Node solo en los tres casos del §2 |
| 2 | Modelo | Haiku 5.5 con esfuerzo `low`, si en el piloto acierta igual o mejor que Haiku 4.5. Cuesta unas diez veces menos. Si se niega, un reintento con Haiku 4.5. Implica sacar `temperature: 0` |
| 3 | Subir PDF a GitHub | No, ni siquiera las páginas de la resolución, que serían unos 9 GB [E: 17.759 × 3 × 172,9 KB]. «Ver la página» anda solo en la computadora del disco |
| 4 | Ubicar la resolución sin OCR | Ventana final de 8 páginas (el piloto fija K); si no está, la anterior y el resto en tramos. Miniaturas solo si el piloto muestra que la ventana falla en más del 10 % |
| 5 | Control | Lo leído por texto que choca con la planilla, el borde y la muestra: «Controlar con IA». Lo leído con IA: control gratis contra la planilla, y el borde a mano. Sin Sonnet |
| 6 | Declaración jurada | Solo en los estimados del borde, en los sin fecha y en la muestra al azar. Ni nombres ni texto: página y fecha |
| 7 | Si la declaración y la planilla quedan de distinto lado | Sigue la planilla, con dudas, en «Controlar», hasta que una persona elija. La pregunta 5 del §13.A del diseño anterior sigue abierta: el código no la resuelve |
| 8 | Sin fecha en la planilla | Usar la fecha de la declaración del expediente como estimación, rotulada así. Lo decide Balta: cambia con qué fecha el sistema dice Elegible o No elegible, y se aparta del diseño anterior (§1.1, fila §6.4) |
| 9 | Anulados y archivados | Solo la pasada gratis, hasta que se conteste la pregunta 8 |
| 10 | Archivos en el disco y no en la planilla | Contarlos primero. Si son pocos (menos del 2 %), leerles la resolución como a los demás: con la ventana final cuestan unos US$ 0,0018 cada uno [E: (8 × 1.568 × 0,10 + 1.000 × 0,50) / 1.000.000] |
| 11 | Paso 5: confirmar los «sin resolución» sin OCR | Solo si 2 o más de los unos 86 de la muestra tienen resolución |
| 12 | Certeza y pasos | Sin cuarta certeza y sin pasos nuevos. «Conseguir el PDF» pasa a «Conseguir la resolución» |
| 13 | Presupuesto | Piloto: tope de US$ 15. Plan: US$ 65 si hay OCR (el techo es US$ 60), US$ 90 si no (hasta US$ 59, más hasta US$ 31 del Paso 5). Límite de US$ 110 en el Workspace de Anthropic: piloto y plan juntos, en el peor caso, son US$ 105, y así frena primero el tope de la web. Que la cuenta esté en el nivel Start o más arriba (§5.5): se ve en la consola |
| 14 | Autorización | Que cubra mandar a la IA de Anthropic páginas de estos expedientes. Primero las resoluciones: hoy no está confirmado que estén cubiertas (`docs/SPEC.md`, §13, ABIERTO). Además, nombradas expresamente, las que no son la resolución: las últimas páginas cuando no hay OCR y la declaración jurada, que traen datos de terceros (testigos) y pueden traer datos de salud. Falta revisar los términos de uso de datos de la API y la política de retención comercial de Anthropic (§2, punto 3). Quién la firma (ministro, UEST, EGG) queda para Balta. Sin autorización no corre nada que vaya a la IA, tampoco el piloto. Si cubre las resoluciones y no las demás páginas: con OCR, todo lo de texto sigue igual y a la IA van solo las páginas del bloque ubicado; sin OCR, no hay forma de ubicar la resolución sin mandar páginas vecinas, salvo un OCR local, que es una dependencia nueva |
| 15 | Listado de SIPO | Al principio, solo los nombres de las columnas y cuántas tienen dato. Si trae una columna de resolución o «fallo», se decide después de ver cuánto coincide con la planilla |
| 16 | Horario | De noche y los fines de semana, en una ventana aparte, con la opción (a) o (b) del §2; de día, en pausa o «Despacio». Con el visto bueno de la Escribana General y de Sistemas. Al terminar cada tanda, «Salir» de la web. Al terminar el relevamiento: borrar la clave de la API (dejar el campo vacío y guardar), tocar «Olvidar» en el permiso de GitHub y revocar ese token en GitHub |
| 17 | El script de descarga de SIPO (`.bat` y `.ps1`) | **Cambió el 09/12/2026.** El disco de SIPO no llegó, y el script se revisó: baja solo de ese bucket, con credenciales de solo lectura; verifica el MD5 de cada archivo; escribe solo en su carpeta; y borra su archivo temporal con la clave. Se usó para bajar la entrega a un disco externo. Lo que deja en la raíz (`config.ini` con las credenciales, los `.txt`, el Excel) el panel no lo abre nunca (§6.2) |
| 18 | Indicios documentales (boletas, boletos, cesiones) | No por ahora. Lo que los frena son las preguntas jurídicas, no la plata |

### 8.2 Preguntas para SIPO

Contestadas en parte el 09/12/2026 con el manifiesto de checksums y el listado del kit (cifras agregadas, sin datos de nadie):

1. ¿Hay un PDF por expediente, o hay expedientes partidos en varios archivos? En ese caso, ¿cómo se ordenan? **Contestada:** una carpeta por expediente (35.007). Unos 28.100 vienen un PDF por cara de hoja; 6.888, en un solo PDF (y 98 más, `0001_<n>.pdf`). El orden lo da el número de orden que el script de descarga pone adelante (`0001_`); sin él, la hoja del nombre, el frente antes que el dorso (§6.2).
2. ¿Cómo se nombran los archivos? ¿El nombre trae el número de expediente, y con qué forma? **Contestada:** el número va en la carpeta, con guiones: casi todos `####-######-####`, y unos pocos `####-######-####-#`, `####-#######-####`, `####-#####-####` y `####-######-###`. Los archivos de cada carpeta: `0001_FrenteColor-1-1.pdf`, `0002_DorsoColor-1-1.pdf`… (742.559 frentes y 742.516 dorsos «Color»; 217 y 217 sin «Color»; 2 `FrenteColor.pdf` sin números; 2 con un número de más), o `0001_<expediente>.pdf` si viene en un solo PDF.
3. ¿Los PDF traen capa de texto (OCR)? Si no, ¿pueden generarla con su software?
4. ¿Las páginas van en el orden de las fojas? ¿Se escanearon los dorsos en blanco? **En parte:** los dorsos se escanearon (742.516) y casi todos están en blanco: el 60 % pesa menos de 60 KB, contra una mediana de 210 KB de los frentes. Que el número de orden siga las fojas lo confirma la muestra rápida [C].
5. ¿Qué significa cada columna del listado? Sobre todo: ¿hay una de resolución o «fallo», la foja de la resolución, la cantidad de páginas, la fecha de digitalización? **En parte:** las columnas son EXPEDIENTE, ASUNTO, INICIADOR, FECHA, DEPARTAMENTO, NRO_RESOLUCION (7.082 con dato, 66 de ellos «NO POSEE»), FALLO (6.414 con dato: ORDENAR 5.689, APROBAR 517, SUSPENDER 135, RECHAZAR 16, otros 57) y PATH_IMAGENES. 16 números de expediente aparecen repetidos. No hay foja de la resolución, cantidad de páginas ni fecha de digitalización. Falta que SIPO diga qué es FECHA y de dónde salen NRO_RESOLUCION y FALLO (decisión 15).
6. ¿Las resoluciones están adentro del expediente, o algunas se escanearon aparte?
7. ¿Los 35.007 son todos los expedientes de la UEST o solo los digitalizados?
8. ¿Con qué escáner y a cuántos ppp se digitalizó? ¿Cada PDF trae algún índice de documentos por foja?
9. El disco: ¿modelo, rígido o SSD, USB 2 o 3, sistema de archivos? ¿Es de solo lectura? ¿Los checksums del kit con qué algoritmo están? **En parte:** el manifiesto trae el MD5 y el tamaño de cada archivo (MD5 no está en Web Crypto: el panel no lo verifica; lo verifica el script al bajar). El disco no llegó: la entrega se bajó a un disco externo (decisión 17), así que el modelo y la velocidad son los de ese disco.
10. ¿Va a haber entregas nuevas o actualizaciones? ¿Cómo se reconoce un expediente nuevo o rehecho?
11. ¿Hay condiciones de uso o de confidencialidad para estos archivos?

### 8.3 Preguntas para Sistemas

1. ¿Están fijadas en Chrome (o en Edge) `DefaultFileSystemReadGuardSetting`, `FileSystemReadBlockedForUrls` o `AllowFileSelectionDialogs`? Si la primera está en 2, ¿pueden agregar el sitio a `FileSystemReadAskForUrls`? (§2)
2. ¿Hay pestañas dormidas o ahorro de memoria fijados por política? En Edge, si la opción está prendida, las pestañas se duermen a las 2 horas (`SleepingTabsEnabled` y `SleepingTabsTimeout`) [B]. Para la corrida con la sesión bloqueada (§2, opción b): ¿pueden fijar `IntensiveWakeUpThrottlingEnabled` en deshabilitada en esa computadora?
3. ¿Esa computadora se suspende, se bloquea o se reinicia para actualizarse de noche? ¿Puede quedar prendida?
4. ¿El antivirus revisa cada archivo que se lee? Con 1.492.065 archivos puede frenar la lectura.
5. ¿Cuál es la velocidad real de subida de la oficina?
6. ¿Hay salida a `api.anthropic.com`, `api.github.com`, `github.io` e `idecor-ws.mapascordoba.gob.ar` (Catastro) desde esa computadora? Si Catastro está bloqueado no traba nada: queda para el botón «Catastro».
7. Solo para el plan B: ¿se puede instalar Node?
8. ¿Se puede crear un usuario de Windows aparte para el relevamiento en esa computadora?
9. ¿Hay bloqueo de sesión forzado por inactividad?
10. ¿Chrome tiene conectores de análisis de contenido (DLP)? Si los tiene, los archivos elegidos con el selector de carpeta de respaldo (`<input webkitdirectory>`) podrían pasar por ese análisis [C].

### 8.4 Preguntas jurídicas que pesan en este diseño

Siguen abiertas en el §13.A del diseño anterior (la 29, en el §13.D). Este diseño no las resuelve:
- **3. Continuadores:** si cuenta la antigüedad del cedente o del causante. Acá no se suma: se usa solo la fecha propia del declarante (§3.6).
- **5. Fechas que no coinciden:** cuál manda entre la planilla y la declaración. Acá elige una persona, caso por caso (decisión 7).
- **8. Expedientes cerrados:** si un anulado o archivado puede ser candidato. Acá no se leen (decisión 9).
- **12. Alcance de la adhesión de la Ley 8932:** define la fecha límite misma.
- **29. El corte exacto:** con el corte fijo, `evaluarElegibilidad` compara con «<»; con el plazo móvil, con «<=» (`pierri_core.js:176`) [V].
- **11. Numeración de la Ley 9150:** por eso la ficha no cita artículo para la declaración.

---

## 9. Riesgos y qué hacer si pasan

**En pocas palabras.** Lo pagado se guarda apenas llega y nunca se paga dos veces. Lo gratis se rehace. Lo peor que puede pasar en una noche es perder horas de máquina, no plata ni datos.

**Detalle técnico.**

| Qué pasa | Qué se ve | Qué hace el sistema | Qué se pierde |
|---|---|---|---|
| Se desconecta el disco | «Se desconectó el disco: conectalo y tocá Seguir» | Pausa con tres errores de lectura seguidos y no marca esos archivos como fallados | Nada |
| La computadora se suspende, se apaga o Windows se reinicia | Al volver, el panel en pausa, con el avance | Hay que volver a ingresar (la sesión vive solo en memoria), tocar «Seguir» y dar el permiso. Primero sube lo pagado pendiente | Lo gratis en curso. Lo pagado en vuelo: unos US$ 0,02 |
| Se cierra la pestaña, o el navegador la descarta | Lo mismo | Lo mismo: las respuestas ya están en IndexedDB | Lo mismo |
| La pestaña se frena oculta o con la sesión bloqueada | En el piloto: «anoche: 40 de 600 por hora» | El trabajo avanza con lecturas y respuestas, no con temporizadores. Wake Lock solo con la opción (a) del §2 | Tiempo. Si no se resuelve: la opción (a), en una oficina cerrada con llave; que Sistemas apague el freno con `IntensiveWakeUpThrottlingEnabled` (§2); o el plan B |
| Chrome o Edge no dejan elegir `E:\` | «No se puede abrir esta carpeta», con el botón «Elegir otra carpeta» (§2) | Primero, elegir la subcarpeta donde están los PDF. Si tampoco: `<input webkitdirectory>`, con dos limitaciones que el panel avisa en castellano llano antes de abrir el selector. Una: Chrome pregunta «¿Deseas cargar 1.492.065 archivos a este sitio?» («Esta acción cargará todos los archivos de "{carpeta}". Hazlo únicamente si el sitio es de confianza.»), con el botón «Cargar»; con Chrome en español de España dice «subir» [V, traducciones de Chromium; C qué idioma tiene esa máquina]. No se sube nada y hay que tocar «Cargar»: el botón marcado es Cancelar, y Enter cancela. El cuadro sale después de que Chrome lista los 1.492.065 archivos, así que puede tardar. Dos: hay que volver a elegir la carpeta cada vez que se abre la web y después de cada desconexión | Si tampoco anda: Sistemas, o el plan B |
| La IA se niega o el PDF le da error | «La IA no la leyó: {se negó, el PDF no se pudo procesar}» | Un reintento con Haiku 4.5 si se negó; si no, queda en Leer, a mano | Un pedido |
| La API está saturada, o se llega al límite por minuto o al de rampa (429, 529) | «Anthropic está saturado: sigue solo en 10 minutos» | Si viene `retry-after`, se espera eso. Si no, 5 intentos en unos 46 s, como hoy; después, una espera larga de hasta 15 minutos (código nuevo) y, si sigue, pausa. Con `ramp_limit_exceeded`, baja los pedidos a la vez y los vuelve a subir de a poco [V, `api/rate-limits`] | Tiempo |
| Se llega a un límite de gasto en Anthropic: el del Workspace o uno propio de la organización (400 `invalid_request_error`, «You have reached your specified … API usage limits»), o el tope mensual del nivel (429 `enforced_spend_limit_reached`, sin `retry-after`) | «Se llegó al límite de gasto de Anthropic: pausado» | Pausa enseguida, sin reintentar y sin marcar ningún expediente. Hoy ese 400 se toma como «la API rechazó el PDF» (`pierri_tomos.js:255`; el texto no es el de «credit balance» que atrapa `:249`) y el expediente se saltea (`web/pierri_web.js:1330`): con el código de hoy, cada expediente de la cola quedaría en Leer, a mano. Para seguir hay que subir el límite en la consola; el tope del nivel vuelve solo el 1.º del mes siguiente [V, `api/rate-limits`] | Nada |
| Se corta internet | «Sin conexión: pausado, sigue solo cuando vuelva» | Ante un error de red en la cola de IA no se marca ningún expediente: se pausa, se prueba cada minuto con un pedido que no cobra (la lista de modelos, `/v1/models`) y se sigue | Tiempo |
| Se llega al tope de gasto de la web | «Se gastaron US$ 40 de 40: pausado» | Para. Seguir requiere subir el tope | Nada |
| GitHub falla o vence el token | «Hay 230 lecturas pagadas esperando guardarse» | Quedan en IndexedDB y se suben con el próximo guardado que funcione. Con más de 500 sin subir, la cola no manda nada nuevo (§3.11). `transaccion` rearma si otro guardó en el medio (`web/pierri_web.js:271-313`) [V] | Nada, salvo que se borre el navegador antes: como mucho una tanda, unos US$ 1,3 |
| Se cambia una contraseña o se desactiva a alguien durante la corrida | La pestaña del disco se recarga sola | Al volver a ingresar, lo local se abre con la LLD (§2) y se sube lo pendiente | Nada |
| Una política borra el almacenamiento del navegador | El diagnóstico aparece vacío | Se rehace (1 a 3 h, gratis), o se carga la copia (§6.5). La verdad del piloto y lo pagado ya están en GitHub o en la copia | Horas de máquina |
| La Escribana General necesita su computadora | — | «Pausar» con un clic, o «Despacio». El perfil aparte no toca sus pestañas | Lo que estaba en curso |
| Dos pestañas a la vez | «Ya hay otra pestaña trabajando con el disco» | `navigator.locks` lo impide | Nada |
| El antivirus frena la lectura | El diagnóstico mide los MB/s | — | Si es muy lento, Sistemas |
| El OCR es basura | Se ve en la calidad del OCR del resumen | Esas páginas van por el camino sin texto | Cuesta como el escenario B |
| Un archivo se une al expediente equivocado | El número leído no coincide con el del archivo o con la planilla | Nunca pisa una lectura existente; queda «con dudas» | Se ve en el piloto |
| La planilla está desactualizada, o 17.759 no es la cifra real | El cruce del diagnóstico lo muestra | Manda la resolución leída, con la nota «la planilla no la registraba». Las cuentas del §5 se rehacen | Nada |
| Se retira un modelo | — | Anthropic avisa con al menos 60 días. Haiku 5.5 no se retira antes del 07/10/2027. Haiku 4.5 ya pasó su fecha mínima («no antes del 15/10/2026») [V, `model-deprecations`] | Otra razón para pasar a Haiku 5.5 |
| La autorización exige retención cero (ZDR) | La API rechaza los pedidos desde el navegador | Batch tampoco admite ZDR: el plan B sería Node con pedidos directos, no Batch [V, `api-and-data-retention`] | El plan de dónde corre (decisión 1) |
| Vence un lote de Batch (con Node, plan B) | «Lote vencido: N sin leer, se reenvían» | Lo vencido no se cobra; se reenvían solo esas claves. Los resultados se bajan dentro de los 29 días [V] | Nada |

---

## 10. Qué hace falta para arrancar

**En pocas palabras.** Hay cosas que Balta puede hacer hoy, otras el día que llega el disco, y una parte grande del programa se puede hacer ya, con expedientes inventados, sin esperar el disco.

**Detalle técnico.**

### 10.1 Lo que tiene que traer o hacer Balta, en orden

1. **Hoy, tres números del Tablero** (sin datos de nadie):
   - cuántos expedientes tienen resolución según la planilla: en «Planilla de trámites». Confirma o corrige los 17.759;
   - cuántas filas tiene la planilla, en total: en «Planilla de trámites». Dice si la planilla y el listado de SIPO pueden ser el mismo universo (§1.3);
   - cuántos estimados sin resolución están en el borde o no tienen fecha: en Expedientes, con los filtros. Reemplaza los 3.000 de ejemplo.
2. **Mandar las preguntas a SIPO** (§8.2), sobre todo las tres primeras.
3. **Pedir la autorización** (condición 1): que cubra las resoluciones, que hoy no está confirmado, y que nombre expresamente las páginas que no son la resolución (las últimas páginas cuando no hay OCR, y la declaración jurada), con sus datos de terceros y los datos de salud que puedan aparecer; y revisar los términos de uso de datos de la API. Puede servir lo que dice la documentación de Anthropic, citado en inglés y con la fecha de consulta (05/12/2026): “Retained data is never used for model training without your express permission”; “Even with ZDR or HIPAA arrangements in place, Anthropic may retain data where required by law or where it has been flagged by Anthropic’s automated trust and safety systems. As a result, if a chat or session is flagged, Anthropic may retain inputs and outputs for up to 2 years” (`manage-claude/api-and-data-retention`); y “Batch processing stores request and response data for up to 29 days after batch creation” (`build-with-claude/batch-processing`). No decir que no se retiene por defecto hasta leer la política de retención comercial (`privacy.claude.com`), a la que esa misma página remite: según resúmenes del buscador, dice 30 días [B]. El 05/12/2026 no se pudo abrir desde la sesión de Claude Code: hay que permitir ese dominio en la red de la sesión, o que Balta la abra en su navegador, **antes de mandar el pedido**. Si piden retención cero, avisar antes de aceptarla: con ella la web no puede llamar a la IA (§2).
4. **Hablar con Sistemas** (§8.3) **y con la Escribana General** (horario, perfil aparte en su computadora, la opción para la noche del §2 y los controles a mano en horario de oficina).
5. **Anthropic:** un Workspace para este trabajo, con límite de gasto de US$ 110 (decisión 13), una clave nueva, y ver en qué nivel está la cuenta: en la consola, en Rate limits (`platform.claude.com/spending/rate-limits`). Con Start o más arriba, el límite por minuto no frena (§5.5). Si dice Evaluation, los límites son menores que los publicados: anotar los que muestra esa página (sobre todo los tokens de entrada por minuto) y avisar antes del piloto.
6. **Tener a mano el zip del 02/12** con el listado de SIPO. El `.bat` y el `.ps1` se revisaron y se usaron para bajar la entrega a un disco externo (decisión 17).
7. **El día que llega el disco, en la computadora del disco, antes de nada.** Son comandos que solo leen. Se abre PowerShell (menú Inicio, escribir «PowerShell»). Donde dice `E:` va la letra que Windows le dio al disco.
   - Qué disco es (modelo y tamaño). Si contesta «Access to a CIM resource was not available to the client», se saltea: puede pedir administrador [C], y no hace falta pedirlo por esto. Si en tipo dice «Unspecified», el tipo no se sabe; tampoco dice si el puerto es USB 2 o 3. La velocidad real la mide el panel «Disco»:
     ```
     Get-PhysicalDisk | Select-Object FriendlyName, MediaType, BusType, Size
     ```
   - Cuántos PDF hay y cuánto pesan (con 1.492.065 archivos puede tardar bastante):
     ```
     Get-ChildItem E:\ -Recurse -File -Filter *.pdf | Measure-Object Length -Sum -Average -Maximum
     ```
   - Cómo se llaman, con números y letras tapados (muestra 5, sin datos de nadie). `\p{L}` es «cualquier letra», con tilde o sin ella [V, documentación de .NET], y así el comando queda escrito sin tildes:
     ```
     Get-ChildItem E:\ -Recurse -File -Filter *.pdf | Select-Object -First 5 | ForEach-Object { ($_.FullName -replace '\d','#') -replace '\p{L}','a' }
     ```
   - La versión de Chrome: escribir `chrome://version` en la barra de direcciones (en Edge, `edge://version`).

   El resultado de estos comandos se puede pegar en el chat. **No pegar en ningún lado nombres de archivo sin tapar**: traen números de expediente.
8. **En el perfil «Relevamiento»**, ingresar como administrador y cargar en Configuración el token propio de esa computadora y la clave del Workspace (§2, Credenciales).
9. **Con el panel «Disco» (ya programado):** entrar a la web con el usuario de administrador, en el perfil «Relevamiento»; elegir `E:\Expedientes` (o `E:\Expedientes\EXPEDIENTES`); correr la muestra rápida (200 expedientes, unos minutos) y después «Todo el disco» una tarde o una noche. Copiar el resumen y pegarlo en el chat.
10. **Piloto:** solo con la autorización contestada (punto 3). Unas 3 a 4 horas de verificación a mano (§7).
11. **Aprobar el presupuesto** con los números del piloto y arrancar de noche.

### 10.2 Lo que se puede programar ya, antes de tener el disco

**Hecho el 06/12/2026:** los puntos 2, 3 y 4 —el modo expediente, `perfilarPdf` (en `pierri_disco.js`, solo para la web: el kit no lo usa todavía) y el panel «Disco» con el diagnóstico—, con sus pruebas en `pruebas/`. **El 09/12/2026**, el diagnóstico se adaptó al formato real de la entrega (§6.2): el expediente en carpeta de páginas como unidad, el orden de las caras, la resolución entre archivos, la página en blanco con la mediana de los frentes, la muestra de expedientes, el listado sin medir cada archivo, y el generador con `--por-pagina` para medir y probar con ese formato. También el 400 y el 429 del límite de gasto, que ahora cortan la cola en «Leer con IA» (parte del punto 6). La regresión con `banco_pruebas_texto.js` queda para la máquina de Balta, que es donde vive. Después de la primera corrida real, la **revisión a ojo** (§6.6), para saber si lo que encuentra el texto es de verdad antes de tocar las reglas o de gastar en IA. **El 10/12/2026**, el diagnóstico y las respuestas de la revisión **en el sistema** (§6.3): cifrados con la LLD en la rama `disco`, para verlos desde otra computadora de administración y no perderlos (parte del punto 5: el estado del disco en `datos/disco/`, en partes que solo se agregan). Lo demás de esta lista sigue pendiente.

Todo se prueba con PDF inventados de 43 páginas, con y sin capa de texto, en los ocho casos del relevamiento: con resolución al final, en el medio, con cédula, sin resolución, con una nota que cita el art. 1, con la resolución sin OCR, solo imágenes, y solo la resolución con OCR. Va en orden: cada punto sirve aunque no se haga el siguiente.

1. **El pedido a la IA** (`pierri_tomos.js`, `web/pierri_web.js`):
   - `cuerpoModelo` con parámetros según el modelo: sin `temperature` para Haiku 5.5; con `temperature: 0` para Haiku 4.5, como hoy, para que la lectura actual no cambie;
   - `output_config.effort`, `max_tokens` por pedido, `thinking`;
   - `tokensDe` con los cuatro contadores por separado, conservando la suma por compatibilidad;
   - `claude-haiku-5-5` en `MODELOS` (`web/pierri_web.js:70`);
   - la tabla de precios en el código, con fecha y fuente.
2. **El modo expediente** (§3.4) en `pierri_tomos.js`, detrás de una opción, con un generador de expedientes inventados que puede ir al repositorio porque no tiene datos de nadie. Regresión: `banco_pruebas_texto.js` en 23 de 23, en la máquina de Balta (vive fuera del repositorio), y el Embudo de hoy igual.
3. **`perfilarPdf(bytes)`**, común al kit y a la web: clases de página, páginas en blanco e imágenes con pdf-lib sin decodificar.
4. **El panel «Disco», diagnóstico** (§6): `showDirectoryPicker` con el respaldo de `webkitdirectory`, IndexedDB cifrado con la LLD guardada en la bóveda (§2), Web Workers, pausa y seguir, desconexión, `navigator.locks`, Wake Lock, el resumen con su control. Se prueba en Chromium con `playwright-core`, instalado aparte en la máquina de pruebas y fuera de `package.json` (es una herramienta de prueba nueva, no una dependencia del sistema), sobre una carpeta de 200 PDF inventados, con algunos dañados y otros con contraseña. El generador de PDF inventados del punto 2 y un script que mida los tiempos van al repositorio, para que las mediciones del §5.5 y del §6 se puedan repetir.
5. **El modo disco:** lecturas con `pdf_disco` y sin subir el PDF; el estado del disco en `datos/disco/`, en partes que solo se agregan; «Ver la página» desde el disco.
   **Hecho el 17/12/2026 (pedido de Balta), la parte del resultado:** la resolución que el diagnóstico leyó entera por texto, que fija la posesión y tiene la fecha guardada (la misma que cuenta el punto 16), da el resultado del expediente en lugar de la estimación de la planilla: leído, sin controlar, con la fuente «disco de SIPO, resolución, pág. N», el paso Controlar contra la página del disco y la estimación en `planilla_estimaba`. No son lecturas con `pdf_disco` en `datos/lecturas/`: la computadora de administración con lo mirado al día con el sistema publica `datos/disco_resultados.enc` (cifrado con la DEK, en la rama publicada, como el resto de `datos/`), con solo la fecha, la precisión, el origen, el tipo corto, las páginas y la versión de las reglas de cada expediente (nunca un nombre, una ruta ni texto), y todos lo leen al traer los datos: Consulta y cualquier computadora ven las mismas cifras. Qué manda: la resolución cargada como PDF (y lo controlado) > la del disco > la estimación > sin fecha. Lo leído con IA desde el disco sigue en diseño (punto 6).
6. **«Leer lo del disco» con IA:** cola continua con «Pausar», el registro de pedidos en IndexedDB, la clave de pedido, el tope en dólares, el reintento con Haiku 4.5 y el guardado por tandas. Arranca con 2 pedidos a la vez y sube de a uno por minuto; respeta `retry-after`; y separa la rampa, el tope del nivel y el 400 del límite de gasto, que pausan en vez de saltear el expediente (§3.10 y §9). Sigue siendo con el botón: nunca al cargar, como dice `CLAUDE.md`.
7. **Las dos instrucciones nuevas** (ventana y declaración), con ejemplos inventados, cifradas como `datos/modelo.enc`.
8. **El Tablero** (§4): `proximoPaso`, el nombre del paso PDF en los cinco lugares donde está escrito (`PASO_NOMBRE`, `CHIP_PASO`, `PASO_FICHA`, el chip y el rótulo del filtro), `conDudas` y los textos de Controlar para lo estimado, las líneas de la ficha, el Excel, y las pruebas de `PierriPasos`.
9. **`armar_web.js`:** confirmar que el control de ejemplos reales sigue cortando con el código nuevo.

### 10.3 Lo que espera al disco

- El diagnóstico real y sus umbrales: texto útil, página en blanco, calidad del OCR.
- Si la carpeta de cada expediente se reconoce (`canonExpediente`): la forma es conocida desde el 09/12/2026, y la del año de tres cifras no se reconoce.
- K, la ventana del principio, las instrucciones, esfuerzo y pensamiento: el piloto.
- La velocidad de pdf.js en un Worker del navegador de esa computadora.
- Si la raíz del disco se puede elegir, si el permiso se conserva y si la pestaña aguanta una noche.
- Los tokens reales por página, con `count_tokens`.

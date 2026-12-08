# Contexto para Claude

## Qué es esto

Sistema de relevamiento para la **Escribanía General de Gobierno de la Provincia de Córdoba**. Lee resoluciones en PDF de la Unidad Ejecutora para el Saneamiento de Títulos (Ley 9150) y determina qué expedientes son elegibles para la Ley Pierri (Ley nacional 24.374 / Ley provincial 8932), según la antigüedad de la posesión declarada.

El usuario es Balta, abogado de la Escribanía. No es programador de oficio: las explicaciones van en castellano llano, y los comandos completos, listos para copiar y pegar en una consola de Windows.

## Reglas que no se negocian

- **Datos personales.** El sistema trata nombre, DNI, domicilio y situación posesoria de miles de ciudadanos. Nunca se commitea la base `pierri.db`, los PDF, la carpeta `embudo/`, el padrón, `config.json`, ni el banco de pruebas. El `.gitignore` los excluye; revisarlo antes de cada commit.
- **Versión web.** Con autorización del ministro, el sistema anda desde un link de GitHub Pages (repositorio público aparte, `relevamiento-pierri`), y es el sistema principal: ahí se leen los PDF, se corrigen y se cruzan. Ahí solo va el código que arma `armar_web.js`, sin los ejemplos reales (los comentarios de las reglas salen con los dígitos tapados), y los datos que el propio sitio guarda cifrados: `datos/` en la rama publicada y los PDF originales, cifrados uno por uno, en la rama `pdf`, que no se publica. Nunca se sube nada sin cifrar, y este repositorio sigue sin datos.
- **Claves.** La clave de API va en una variable de entorno, nunca en un archivo del repositorio ni en `config.json` versionado.
- **Nada de normativa inventada.** Si una afirmación jurídica no está respaldada por el texto de la ley, no se escribe. Ante la duda, preguntar.
- **La reglamentación de la Ley 8932 no está dictada.** No afirmar que algo del circuito puede hacerse sin ella.
- **Sin dependencias nuevas** salvo necesidad real. El sistema corre con Node y tres librerías. Sin framework, sin compilación, sin servidor de base de datos.

## Cómo está armado

Node 22.13 o superior, sin framework. Base SQLite en un único archivo, usando el módulo `node:sqlite` incorporado. Servidor HTTP del módulo `http`. El tablero es un solo archivo HTML sin build.

| Archivo | Responsabilidad |
|---|---|
| `pierri.js` | servidor, base de datos, usuarios y sesiones, auditoría, endpoints, importación de lotes |
| `pierri_core.js` | criterio de elegibilidad, departamentos y pedanías, localidades, comparación de lecturas |
| `pierri_texto.js` | reglas de extracción sobre la capa de texto (expedientes, fechas, cuentas, matrículas, tipos) |
| `pierri_lector.js` | lectura de un PDF en Node: capa de texto (pdfjs-dist), carril modelo y Catastro |
| `pierri_tomos.js` | reconocer y cortar tomos, y armar el registro por el carril texto; lo usan el kit y la web |
| `pierri_base.js` | Padrón, inventario, repetidos y correcciones en memoria, con las mismas reglas que las consultas de `pierri.js`; lo usa la web |
| `pierri_sia.js` | la planilla de trámites de la UEST (SIA): lee las columnas que sirven y estima la posesión (ingreso − antigüedad declarada); solo la web |
| `pierri_disco.js` | diagnóstico gratis de los PDF del disco de SIPO: perfil de cada archivo y de cada página, dónde está la resolución y la declaración jurada, el listado de SIPO, el resumen y su control; no guarda texto; solo la web |
| `web/pierri_disco_worker.js` | el Worker que mira un PDF del disco por vez para el panel «Disco» |
| `procesar_lote.js` | motor de línea de comandos para carpetas de miles de PDF, reanudable |
| `cruzar_padron.js` | cruce con el padrón del Registro General |
| `web/pierri_web.js` | versión web: hace en el navegador lo que pierri.js (usuarios, cifrado AES-256-GCM, leer PDF, guardar en GitHub) |
| `armar_web.js` | arma el sitio público con el Tablero y `web/pierri_web.js`; saca los ejemplos reales y corta si queda alguno |
| `evaluar_motor.js` | mide exactitud contra resoluciones verificadas a mano |
| `tablero_pierri.html` | el tablero completo: listado, filtros, mapa, expediente, usuarios, auditoría |

Dos carriles de lectura: primero la capa de texto del PDF, que no cuesta nada; solo si no alcanza, se consulta el modelo. Cualquier cambio que empuje más resoluciones al carril modelo tiene costo real por expediente, así que se justifica.

## Cómo se prueba

El cambio en las reglas de extracción se verifica contra el banco de pruebas y contra resoluciones leídas a mano, que viven **fuera del repositorio** porque tienen datos reales:

```bash
node banco_pruebas_texto.js
node evaluar_motor.js --verdad ./verdad.csv --resultados ./salida/resultados.jsonl
```

Un cambio que mejore un caso y rompa otro no es una mejora. La medición a ciegas —resoluciones que el motor no vio antes— es el criterio que vale.

Lo del disco se prueba con expedientes inventados que arma `pruebas/generar_expedientes.js` (se niega a escribir dentro del repositorio). Estas pruebas sí van al repositorio, porque no tienen datos de nadie:

```bash
node pruebas/prueba_modo_expediente.js     # el modo expediente de cortarTomo, en los ocho casos del diseño
node pruebas/prueba_diagnostico.js         # pierri_disco.js sin carpeta de PDF: listado, resumen y su control
node pruebas/medir_diagnostico.js --generar 200 --semilla 1 --listado   # tiempos y memoria contra el manifiesto
node pruebas/prueba_panel_disco.js         # el panel en Chromium, con GitHub falso; Playwright fuera de package.json
node pruebas/prueba_resumen.js             # el Resumen y su mapa en Chromium, con /api falso: cifras contra un recuento aparte, perfiles, claro y oscuro, 1360 y 390
node pruebas/prueba_mapa_grande.js         # el mapa grande: los departamentos según el filtro, abrir uno, Por lugar, el globo, pantalla completa y 50.000 inventados
node pruebas/prueba_volver.js              # el «atrás» del navegador y «‹ Volver» en cada pantalla: kit con /api falso, suelto (también sin historial) y la web con GitHub falso
```

## Estado

En producción incipiente, instalado en un equipo del Gobierno de la Provincia. Pendiente con la Dirección de Sistemas: ambientes, cifrado en reposo, antivirus sobre las cargas, y la excepción documentada al estándar de bases de datos E_SIG_002. Está detallado en `docs/BRECHAS_estandares_gobierno.md`.

La versión web hace todo lo del kit salvo "Volver a leer todo" y "Vaciar la base". El carril modelo en la web se usa **solo con el botón** "Leer con IA las que quedaron sin leer" (nunca al cargar): la clave de API queda solo en la computadora del administrador, cifrada como el token, y las instrucciones del modelo (citan resoluciones reales) se cargan una vez y van cifradas en `datos/modelo.enc`, nunca en el código publicado. Lo completado va en `datos/completadas.enc`. "Controlar con IA" (también solo con el botón, en la lista de Controlar y en Configuración) vuelve a leer con la IA las leídas por texto y compara las dos lecturas con `compararLecturas`, como la doble lectura de `procesar_lote.js`: lo que coincide en posee_desde, cuenta, expediente y resultado queda controlado con IA; lo que no, queda con dudas hasta que alguien elija en la ficha cuál vale (se guarda como revisión, con `vale`). Va en `datos/controles.enc`, con el mismo cuidado que lo completado: lo pagado no se pierde si GitHub no lo guarda y no se paga dos veces. El pedido a la API (`cuerpoModelo`, `respuestaModelo`, `fusionar`) es el mismo en el kit y en la web: vive en `pierri_tomos.js`. La lógica de Padrón e inventario está dos veces: en SQL en `pierri.js` y en memoria en `pierri_base.js`; un cambio en una va en las dos.

El Tablero tiene un menú de seis entradas: Resumen · Mapa · Expedientes · Planilla de trámites · Cargar y cruzar · Configuración (en el teléfono, pestañas fijas abajo). Consulta ve las cuatro primeras (la Planilla, solo en la web), sin botones de acción. El Resumen se titula «¿Son elegibles?» y da la respuesta primero: elegibles, no elegibles y sin fecha, con la certeza de cada cifra en una barra (controlado, leído, PDF sin leer, estimado) y la aclaración del criterio; dónde están (un mapa de Leaflet con los departamentos pintados de claro a oscuro según cuántos elegibles tienen; al tocar uno, el mapa vuela hasta él y muestra un punto por expediente —color: el resultado; marca: la certeza—, con zoom y arrastre como cualquier mapa; los que solo tienen la localidad van en una burbuja por localidad, que se abre en flor si son pocos o abre la lista si son muchos; sin Leaflet queda un dibujo de la provincia); lo que todavía puede cambiar (el borde sin controlar) y el acierto de la planilla. Mapa y Expedientes son la misma pantalla, con el interruptor "Lista | Mapa" y una sola barra de filtros; el mapa grande se porta como el del Resumen y usa sus piezas (`MG`, `claseLienzo`, `prepararGrupos`, `armarBurbujas`): al entrar, la provincia con los departamentos pintados según cuántos expedientes del filtro tienen (con «Todos», los evaluables), sin puntos y sobre el fondo gris; al tocar un departamento, o al acercarse, vuela y pone sus expedientes con los filtros, con las burbujas de los que solo tienen la localidad; con un Lugar elegido abre ese departamento; "Cargar y cruzar" reúne las tres cargas (resoluciones en PDF, Padrón del Registro e inventario de digitalizados) y, para el administrador en la web, la caja «Disco». Cada paso de la persona (cambiar de pantalla, abrir una lista con filtros, un departamento del mapa, una ficha, el PDF, la pantalla completa, la flor de una burbuja) deja una entrada en el historial con `pushState` (`NAV`, `conPaso`, `navPaso`): el «atrás» del navegador o del teléfono la deshace y el botón «‹ Volver», a la izquierda del título, hace lo mismo; lo que se cierra con su propio botón saca su entrada, y lo que no hace la persona usa `replaceState`. Sin historial (algún modo de abrir el archivo suelto), el botón anda con su pila propia. Dos funciones del Tablero mandan sobre todo lo que se muestra y no se repiten en otro lado: `certeza(r)` ('estimado' con la planilla, 'leido', o 'controlado' a mano o con IA; es la misma marca en la lista, la ficha, el mapa, el Excel y el KML: punteado, lleno, con tilde, y hueco para el PDF cargado sin leer; la da `marcaDe(r)`) y `proximoPaso(r)` (Conseguir el PDF, Leer, Controlar, Confirmar en el Padrón, Todavía sin resolución —un trámite que según la planilla no tiene resolución y que el inventario de digitalizados tampoco registra; si el inventario tiene una, el paso es Conseguir el PDF y la ficha avisa que una de las dos está mal (`planillaContraInventario`)—, Trámite anulado o archivado o Sin pendientes: un solo paso por expediente, y los pasos suman el total; un PDF de trámite o cédula de un expediente estimado no cambia su paso, y un PDF sin leer lo pasa a Leer; el PDF que no reemplaza a la estimación va con ella y no suma aparte). Los colores son los del manual de marca del Gobierno de Córdoba 2026, iguales en toda la página: celeste elegible, rojo no elegible, gris sin fecha, dorado en el borde y gris claro hueco lo que no se cuenta; letra Plus Jakarta Sans, claro y oscuro. El resultado se dice **Elegible / No elegible**, siempre con la aclaración de que es solo el requisito de antigüedad de la posesión según el criterio configurado; los demás requisitos de la ley se verifican en el trámite. En la web, el criterio (regla, corte y margen del borde) lo fija el administrador para todos y va cifrado en `datos/criterio.enc`; en el kit está en `config.json`.

La planilla de trámites (SIA, `datos/sia.enc`) existe solo en la web. En pantalla se la nombra "planilla de trámites (SIA)", sin afirmar de dónde vino. Cada expediente sin resolución leída aparece con `fuente: 'planilla'` y tipo `PLANILLA_UEST`, con la posesión **estimada** como fecha de ingreso menos la antigüedad declarada al iniciar el trámite. Es una estimación, no lo que fijó la resolución: no presentarla como resultado firme. Cuando se lee la resolución, manda la lectura; `compararConLeidas` mide cuánto acierta la planilla, en dos números que van siempre juntos: en la muestra al azar fija (`enMuestra`: 1 de cada 200 por el número de expediente, sin guardar nada), que es la que vale, y en todo lo leído, que no es al azar. La lista para pedir los PDF (`paraPedir` en el Tablero) va en orden fijo: del borde con la resolución escaneada según el inventario; los que la planilla da sin resolución y el inventario con una (el PDF dice cuál de las dos está mal); el resto del borde, y la muestra al azar, con la columna "Para qué". No se guardan los testigos, el domicilio del iniciador ni los comentarios.

Un trámite que la planilla da por anulado o archivado (ESTADO TRAMITE que empieza con ANULAD o ARCHIVAD, sin importar mayúsculas ni tildes) lleva `tramite_cerrado` ('ANULADO' | 'ARCHIVADO') en lo derivado (`registroDePlanilla`), y `clasificar()` lo deja en NO_APLICA, en `pierri_core.js` y en su copia dentro del Tablero: no se cuenta como elegible, ni como no elegible, ni entre los evaluables. Se sigue viendo en Expedientes con la etiqueta "Trámite anulado" o "Trámite archivado" y "no se cuenta" (nunca "No ordena la inscripción", que es de las resoluciones), tiene su propio paso (`CERRADO`, "Trámite anulado o archivado") y queda fuera de la lista para pedir PDF, de las tareas y del cruce con el Padrón (`estadoInsc` da 'CERRADO': no entra en las cifras del Registro, ni en las listas que abren, ni lleva su etiqueta; la ficha dice "no se cuenta"). Con su paso puesto, "Por lugar" y los departamentos del mapa cuentan esos trámites. El encabezado del Resumen dice cuántos quedaron sin contar. Si el expediente tiene una resolución leída, manda la lectura, como siempre; `compararConLeidas` mide igual su estimación. El kit no tiene planilla y no cambia.

Con la planilla, la Planilla de trámites divide los elegibles estimados en dos, que se tocan (abren Expedientes con Elegibles, lo estimado y el filtro **Resolución**, en "Filtros", que solo aparece con la planilla): **con resolución** —lo estimado cuya planilla registra número o fecha de resolución: "la UEST ya dictó la resolución; el PDF existe y leerlo confirma la fecha"— y **sin resolución** —lo estimado que no la registran ni la planilla ni el inventario (`sinResolucion`; si solo el inventario la registra, cuenta como con resolución): "el trámite sigue en curso; todavía no hay resolución para leer, y la estimación es solo lo que se declaró al iniciarlo"—. Reparte además los no elegibles, los sin fecha, los anulados o archivados aparte y lo leído. El Resumen no lleva esa división: la certeza de cada cifra va en su barra (rayado: estimado). El Excel suma la columna **Resolución** (con o sin, y de dónde sale) solo cuando hay planilla.

En diseño, sin implementar: el lector de expedientes completos (cuerpos), para buscar en boletas, facturas, boletos y cesiones indicios de posesión, y el motivo de las bajas de la UEST. Está en `docs/DISENO_lector_expedientes.md`. Sus citas legales están marcadas [T]/[P]/[NV] y hay que cotejarlas con el texto oficial antes de usarlas.

El embudo para los 35.007 expedientes de SIPO, que van a estar en un disco externo conectado a una sola computadora, la de la Escribana General: corre en la web, en esa computadora, con un panel «Disco». Primero un diagnóstico gratis, después la resolución con IA solo donde el texto no alcanza, y la declaración jurada solo en el borde, en los sin fecha y en la muestra. Está en `docs/DISENO_embudo_disco.md`, que complementa al diseño anterior y dice qué reemplaza de él. Nada de lo que va a la IA arranca sin la autorización que nombre esas páginas.

Del embudo está programado el primer paso, el **diagnóstico gratis** (§6 y §10.2, puntos 2 a 4): el modo expediente de `cortarTomo` (`{modo:'expediente'}`; sin la opción, el corte de tomos sigue igual), `pierri_disco.js` y la caja «Disco» en "Cargar y cruzar", que ve solo el administrador y solo en la web. Lo mirado queda en esa computadora, en la IndexedDB `pierri_disco`, cifrado con una llave del disco que se guarda en la bóveda (`datos/admin.enc`); sin cifrar quedan solo el acceso a la carpeta que guarda Chrome (no se puede cifrar) y un sello al azar, sin datos, para que dos pestañas no se pisen. No manda nada a la IA ni sube nada de los PDF: de la computadora sale solo el resumen, que pasa por `controlResumen` y lleva cifras, nunca el texto de un PDF ni de una celda del listado. Lo que sigue (el modo disco, «Leer lo del disco» con IA y los cambios del Tablero) sigue en diseño.

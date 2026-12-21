/*
 * Relevamiento Ley Pierri — tomos y carril de texto
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pierri_tomos.js — la parte del Lector que no necesita Node: reconocer un tomo, cortarlo en resoluciones
 * y armar el registro con lo que leyó la capa de texto. Recibe el texto de cada página ya extraído; leer
 * el PDF, calcular el hash y consultar al modelo quedan afuera, en quien lo use.
 *
 * Lo usan el Lector del kit (pierri_lector.js) y la versión web, que lee los PDF en el navegador. Una sola
 * implementación: una resolución se corta y se clasifica igual en los dos lados.
 *
 *   esTomo(pags) / cortarTomo(pags, expArchivo)          reconocer y cortar tomos en resoluciones
 *   cortarTomo(pags, expediente, {modo: 'expediente'})   ubicar la resolución en un expediente entero (el disco de SIPO)
 *   marcasPagina(t) / esTextoUtil(t) / calidadTexto(t)   lo que se anota de cada página de un expediente (bits de MARCAS)
 *   expedienteDelNombre(nombre)                          expediente que trae el nombre del archivo de la UEST
 *   unidadesDe(pags, nombre, h)                          las resoluciones a leer de un archivo (suelto o tomo)
 *   leerTexto(u)                                         carril texto sobre una unidad (PierriTexto.extraerDeTexto)
 *   registroBase(u, h)                                   lo común a todo registro de una unidad
 *   registroPorTexto(base, u, lect, cfg, tabla, vistos)  registro cuando el texto alcanzó
 *   registroIncompleto(base, u, lect, cfg, tabla, vistos, porque, fallaModelo)
 *                                                        registro cuando el texto no alcanzó y no se usó el modelo
 *
 * Sin DOM y sin require propios: recibe PierriCore y PierriTexto. Node (module.exports) y navegador
 * (window.PierriTomos, cargado después de pierri_core.js y pierri_texto.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pierri_core.js'), require('./pierri_texto.js'));
  else root.PierriTomos = factory(root.PierriCore, root.PierriTexto);
})(typeof self !== 'undefined' ? self : this, function (PierriCore, PierriTexto) {
  'use strict';

  // ───────────────────────────── Tomos ─────────────────────────────
  const RE_INICIO = /VISTO\s*:?\s*El\s+expediente/i;
  const RE_EXP = /expediente\s*N?\s*[°ºo*“"']*\s*(\d{4})\s*-?\s*(\d{5,7})\s*\/\s*(\d{4})/i;
  const RE_EXP_TEMPRANO = /^[\s\S]{0,400}?(\d{4})\s*-?\s*(\d{5,7})\s*\/\s*(\d{4})/;
  const RE_FIN = /PROTOCOL[IÍ]CESE|PROTOCOLICESE|RESUELVE\s*:|\bORDENAR\b|\bDESESTIMAR\b/i;
  const RE_FIN_FUERTE = /PROTOCOL[IÍ]CESE|PROTOCOLICESE/i;
  /**
   * Marca de que un bloque es realmente una resolución y no una foja cualquiera del cuerpo del expediente.
   * En un expediente completo (20 fojas o más) casi todas las fojas mencionan el número de expediente
   * —oficios, cédulas, informes, la declaración jurada— pero solo la resolución tiene parte dispositiva.
   */
  const RE_RESOLUTIVA = /RESUELVE\s*:|PROTOCOL[IÍ]CESE|PROTOCOLICESE|\bORDENAR\b|\bDESESTIMAR\b|\bART[IÍ]CULO\s+1/i;
  /**
   * La resolución que interesa: la que ordena la inscripción en el Registro Personal de Poseedores.
   * Un expediente suele traer además resoluciones de trámite (ordenan una constatación, rectifican un
   * dato, desestiman una oposición). Todas tienen parte dispositiva, pero solo una cierra el trámite.
   */
  const RE_ORDEN_INSCRIPCION = /ORDENAR[\s\S]{0,1200}?(Registro\s+Personal\s+de\s+Poseedores|inscripci[oó]n[\s\S]{0,200}?Registro)/i;
  const RE_ORDENAR = /\bORDENAR\b/i;
  /** Puntaje para elegir, dentro de un mismo expediente, cuál de sus resoluciones es la definitiva. */
  function puntajeResolucion(texto) {
    if (RE_ORDEN_INSCRIPCION.test(texto)) return 3;      // ordena la inscripción: es la que buscamos
    if (RE_ORDENAR.test(texto)) return 2;                 // ordena algo, pero no la inscripción
    return 1;                                             // rectifica, desestima, archiva
  }
  /** El texto de una página a partir de lo que da pdf.js (getTextContent().items): el mismo en el kit y en la web. */
  function textoDeItems(items) { return items.map(t => t.str).join(' ').replace(/\s+/g, ' ').trim(); }
  function esTomo(pags) { return pags.length > 6 || pags.filter(t => RE_INICIO.test(t)).length > 1; }
  /** El nombre del archivo del sistema de la UEST ya trae el expediente: documento_0535-004490-2004_<hash>.pdf */
  function expedienteDelNombre(nombre) {
    const m = String(nombre || '').match(/(\d{4})-(\d{5,7})-(\d{4})/);
    return m ? `${m[1]}-${m[2]}/${m[3]}` : null;
  }
  /**
   * @param {string[]} pags         texto de cada página
   * @param {string} [expArchivo]   el expediente del archivo, si se sabe
   * @param {object} [opciones]     {modo: 'expediente'} para un expediente completo (cortarExpediente); sin eso, lo de siempre
   */
  function cortarTomo(pags, expArchivo, opciones) {
    if (opciones && opciones.modo === 'expediente') return cortarExpediente(pags, expArchivo);
    const unidades = [], sueltas = [];
    let abierta = null;
    const cerrar = () => { if (abierta) { unidades.push(abierta); abierta = null; } };
    for (let p = 0; p < pags.length; p++) {
      const t = pags[p] || '';
      const esInicio = RE_INICIO.test(t) || (RE_EXP_TEMPRANO.test(t) && !RE_FIN.test(t));
      const esFin = RE_FIN.test(t);
      if (esInicio) {
        cerrar();
        const m = t.match(RE_EXP);
        abierta = { desde: p, hasta: p, expediente: m ? `${m[1]}-${m[2]}/${m[3]}` : null };
        if (esFin && RE_FIN_FUERTE.test(t)) cerrar();
        continue;
      }
      if (abierta) {
        abierta.hasta = p;
        if (!abierta.expediente) { const m = t.match(RE_EXP); if (m) abierta.expediente = `${m[1]}-${m[2]}/${m[3]}`; }
        if (esFin || abierta.hasta - abierta.desde >= 3) cerrar();
        continue;
      }
      if (esFin && sueltas.length && sueltas[sueltas.length - 1] === p - 1) {
        const desde = sueltas.pop();
        const m = t.match(RE_EXP) || (pags[desde] || '').match(RE_EXP);
        unidades.push({ desde, hasta: p, expediente: m ? `${m[1]}-${m[2]}/${m[3]}` : null, dudosa: true });
        continue;
      }
      sueltas.push(p);
    }
    cerrar();
    // Quedarse solo con los bloques que tienen parte dispositiva: el resto es cuerpo del expediente.
    const texto = u => pags.slice(u.desde, u.hasta + 1).join(' ');
    const conParteResolutiva = unidades.filter(u => RE_RESOLUTIVA.test(texto(u)));
    const cuerpo = unidades.filter(u => !RE_RESOLUTIVA.test(texto(u)));
    if (conParteResolutiva.length) {
      const paginasCuerpo = cuerpo.reduce((a, u) => a + (u.hasta - u.desde + 1), 0);
      const elegidas = unaPorExpediente(conParteResolutiva, texto, expArchivo);
      return { unidades: elegidas, sueltas, paginasCuerpo, bloquesDescartados: cuerpo.length,
        resolucionesTramite: conParteResolutiva.length - elegidas.length };
    }
    // Ningún bloque tiene parte dispositiva: puede ser un expediente sin resolución, o un OCR muy sucio.
    return { unidades, sueltas, paginasCuerpo: 0, bloquesDescartados: 0 };
  }
  /**
   * De cada expediente se conserva una sola resolución: la que ordena la inscripción. Si hay varias
   * con el mismo puntaje se toma la última del documento, que es la que cierra el trámite.
   * Las unidades sin número de expediente legible se conservan todas (van a revisión manual).
   */
  function mejorDe(lista, texto, puntaje) {
    const pj = puntaje || puntajeResolucion;   // el modo expediente pasa el suyo (ORDENAR en mayúsculas)
    let mejor = lista[0], mejorPuntaje = pj(texto(lista[0]));
    for (const u of lista.slice(1)) {
      const p = pj(texto(u));
      if (p > mejorPuntaje || (p === mejorPuntaje && u.desde > mejor.desde)) { mejor = u; mejorPuntaje = p; }
    }
    mejor.descartadasDelExpediente = lista.length - 1;
    return mejor;
  }
  function unaPorExpediente(unidades, texto, expArchivo, puntaje) {
    // Caso expediente individual: el nombre del archivo dice de qué expediente se trata, así que todo lo
    // que hay adentro le pertenece —aunque el OCR no haya podido leer el número en algunos bloques— y
    // sale una sola resolución. También cubre el número del plano de Catastro (0033-…) que aparece en el
    // medio del texto y que si no se tomaría como un expediente aparte.
    if (expArchivo) {
      const elegida = mejorDe(unidades, texto, puntaje);
      if (!elegida.expediente) elegida.expediente = expArchivo;
      return [elegida];
    }
    // Sin pista en el nombre: agrupar por el expediente que aparece en cada bloque.
    const porExp = new Map(), sinExp = [];
    for (const u of unidades) {
      if (!u.expediente) { sinExp.push(u); continue; }
      if (!porExp.has(u.expediente)) porExp.set(u.expediente, []);
      porExp.get(u.expediente).push(u);
    }
    // Un solo expediente en todo el archivo: los bloques sin número también son de él.
    if (porExp.size === 1) {
      const [exp, lista] = [...porExp][0];
      const elegida = mejorDe(lista.concat(sinExp), texto, puntaje);
      if (!elegida.expediente) elegida.expediente = exp;
      return [elegida];
    }
    const elegidas = [];
    for (const [, lista] of porExp) elegidas.push(lista.length === 1 ? lista[0] : mejorDe(lista, texto, puntaje));
    return elegidas.concat(sinExp).sort((a, b) => a.desde - b.desde);
  }

  // ───────────────────────────── Modo expediente ─────────────────────────────
  // Para los PDF del disco de SIPO (docs/DISENO_embudo_disco.md §3.4): cada archivo es UN expediente entero, de unas
  // 43 fojas, y no un tomo de resoluciones. En un expediente casi todas las fojas traen el número arriba, así que el
  // número no sirve para saber dónde empieza la resolución, y casi nunca hay resolución si el trámite sigue abierto.

  /** Texto útil: una página con menos que esto se trata como sin texto (va por el camino de las imágenes). */
  const TEXTO_UTIL_MIN_CARACTERES = 200;
  const TEXTO_UTIL_MIN_PROPORCION = 0.6;   // de las palabras, cuántas tienen dos letras seguidas o más
  /**
   * ¿La página tiene texto que sirva? 200 caracteres o más, y al menos el 60 % de las palabras con dos letras seguidas o
   * más. Los números y los signos sueltos no cuentan como palabras. El OCR basura («l i . I ' ,») no pasa.
   */
  function esTextoUtil(t) {
    const s = String(t || '').replace(/\s+/g, ' ').trim();
    if (s.length < TEXTO_UTIL_MIN_CARACTERES) return false;
    let palabras = 0, buenas = 0;
    for (const p of s.split(' ')) {
      if (!/\p{L}/u.test(p)) continue;
      palabras++;
      if (/\p{L}\p{L}/u.test(p)) buenas++;
    }
    return palabras > 0 && buenas / palabras >= TEXTO_UTIL_MIN_PROPORCION;
  }
  /** Calidad del texto de una página: 0 ninguno, 1 dudoso (hay algo, pero no es útil), 2 bueno (útil). */
  function calidadTexto(t) {
    if (!/[\p{L}\p{N}]/u.test(String(t || ''))) return 0;
    return esTextoUtil(t) ? 2 : 1;
  }

  /** Las marcas de una página, como bits: se guardan así, nunca como texto. */
  // EMPLAZA: un emplazamiento bajo apercibimiento de archivo (marcasEmplazamiento de pierri_texto.js), suelto o en una cédula.
  const MARCAS = Object.freeze({ INICIO: 1, DISPOSITIVA: 2, FIN: 4, ORDENA: 8, CEDULA: 16, DDJJ: 32, DOC_FECHA: 64, EMPLAZA: 128 });
  /** Los nombres de las marcas prendidas en `bits`, en el orden de MARCAS. */
  function nombresMarcas(bits) { return Object.keys(MARCAS).filter(k => bits & MARCAS[k]); }

  // INICIO: «VISTO: El expediente» (o «El Expte.»), «Y VISTOS:» o el título «RESOLUCIÓN N° …» arriba de la página. En
  // mayúsculas, porque una nota o una providencia la nombran en el medio del texto («la Resolución N° …») y eso no es el
  // comienzo de una. VISTO, en mayúsculas o seguido de dos puntos (el título de la sección): un dictamen o una nota que
  // empieza «Visto el expediente de referencia, …» no es una resolución. En minúsculas cuentan solo arriba de la página,
  // sin una palabra en minúscula antes (que sería la cita: «por la Resolución N° …») y con el número: el título
  // «Resolución N° 4321» y «Visto el Expediente N° 0535-…» sin los dos puntos.
  const N_DE = '(?:N\\s*[°ºoO]\\.?|N[Rr][Oo]\\.?|N\\.|N[UuÚú][Mm][Ee][Rr][Oo])';
  const RE_RESOLUCION_NRO = new RegExp(`(?:RESOLUCI[OÓ]N\\s*${N_DE}?|(?<![a-záéíóúñü,;]\\s{0,2})Resoluci[oó]n\\s*${N_DE})\\s*:?\\s*(\\d[\\d.]*)`);
  const INICIO_RESOLUCION_CARACTERES = 400;
  /** El número del título «RESOLUCIÓN N° …» arriba de la página (sin puntos), o null. */
  const numeroTitulo = t => { const m = String(t || '').slice(0, INICIO_RESOLUCION_CARACTERES).match(RE_RESOLUCION_NRO); return m ? m[1].replace(/\./g, '') : null; };
  // El título «RESOLUCIÓN N°» arriba de la página aunque no se lea el número (sellado a mano) o el OCR lo haya roto
  // («RES0LUCIÓN», «RESOLU CIÓN», «RESOLUClÓN»): abre la resolución, y el bloque que abre es el de una resolución (para el
  // largo). La palabra sola, sin «N°», no («PROYECTO DE RESOLUCIÓN» en una providencia).
  const RE_TITULO_SIN_NUMERO = new RegExp(`R\\s?E\\s?S\\s?[O0]\\s?L\\s?U\\s?C\\s?[IÍ1l]\\s?[OÓ0]\\s?N\\s*${N_DE}(?![A-Za-zÁÉÍÓÚÑáéíóúñ])`);
  const tituloResolucion = t => !!numeroTitulo(t) || RE_TITULO_SIN_NUMERO.test(String(t || '').slice(0, INICIO_RESOLUCION_CARACTERES));
  const RE_INICIO_VISTO = /\b(?:VISTO\s*:?|[Vv]isto\s*:)\s*[Ee][Ll]\s+[Ee][Xx][Pp](?:[Ee][Dd][Ii][Ee][Nn][Tt][Ee]|[Tt][Ee]\b)|\bY\s+VISTOS\s*:/;
  const RE_INICIO_VISTO_MINUSCULAS = new RegExp(`(?<![a-záéíóúñü,;]\\s{0,2})\\bVisto\\s+el\\s+Exp(?:ediente|te\\b\\.?)\\s*${N_DE}\\s*\\d`);
  /** Dónde está el VISTO que abre la resolución (-1 si no hay). */
  function posicionVisto(s) {
    const i = s.search(RE_INICIO_VISTO), j = s.slice(0, INICIO_RESOLUCION_CARACTERES).search(RE_INICIO_VISTO_MINUSCULAS);
    return i < 0 ? j : j < 0 ? i : Math.min(i, j);
  }
  // DISPOSITIVA: RE_RESOLUTIVA, pero «ARTÍCULO 1» solo cuenta después de RESUELVE o seguido de un verbo dispositivo.
  // Una nota que pide «los beneficios del artículo 1° de la Ley 24.374» no es una resolución. ORDENAR y DESESTIMAR, solo
  // en mayúsculas (así los escribe la parte dispositiva): una nota que pide «se sirva ordenar la inscripción», un
  // dictamen que dice «corresponde ordenar…» o una providencia «no correspondiendo desestimar…» no disponen nada.
  const RE_DISPOSITIVA_FUERTE = /RESUELVE\s*:|PROTOCOL[IÍ]CESE/i;
  const RE_VERBO_MAYUSCULAS = /\b(?:ORDENAR|DESESTIMAR)\b/;
  const RE_ARTICULO_PRIMERO = /\bART(?:[IÍ]CULO|\.)\s*(?:1(?!\d)|PRIMERO\b)/gi;
  const RE_VERBO_DISPOSITIVO = /\b(?:ORDENAR|DESESTIMAR|RECHAZAR|HACER\s+LUGAR|DISPONER)\b/i;
  const ART_VERBO_CARACTERES = 80;
  // «… 1° de la Ley», «1, inciso a), de la Ley», «1° del Decreto»: cita una norma, no dispone nada.
  const RE_ART_DE_NORMA = /^\s*[°ºo]?\s*\.?\s*(?:[,)\-–]\s*)?(?:inc(?:iso|\.)?\s*\w+\)?\s*,?\s*)?(?:de\s+la\s+(?:Ley|Resoluci[oó]n|Constituci[oó]n)|del?\s+(?:Decreto|C[oó]digo|Reglamento))/i;
  function articuloPrimeroDispositivo(t) {
    for (const m of String(t).matchAll(RE_ARTICULO_PRIMERO)) {
      const fin = m.index + m[0].length, despues = t.slice(fin, fin + ART_VERBO_CARACTERES);
      if (RE_ART_DE_NORMA.test(despues)) continue;
      if (/RESUELVE/i.test(t.slice(0, m.index)) || RE_VERBO_DISPOSITIVO.test(despues)) return true;
    }
    return false;
  }
  /** ¿El texto tiene parte dispositiva? La versión del modo expediente de RE_RESOLUTIVA. */
  function esDispositiva(t) { const s = String(t || ''); return RE_DISPOSITIVA_FUERTE.test(s) || RE_VERBO_MAYUSCULAS.test(s) || articuloPrimeroDispositivo(s); }
  // CÉDULA: el título de una cédula (el mismo patrón que RE.cedula de pierri_texto.js, o un oficio de notificación)
  // arriba de la página, o una fórmula que solo usa quien notifica. Una resolución que dice «notifíquese por cédula de
  // notificación» en el medio no es una cédula.
  // El título y las marcas de quien notifica son las de pierri_texto.js (CEDULA_TITULO, marcasNotificacion), con el OCR
  // sucio: las mismas para el tipo del documento y para el corte. Las fórmulas cuentan si están antes de lo que abre la
  // resolución transcripta.
  const RE_CEDULA_TITULO = PierriTexto.CEDULA_TITULO;
  const CEDULA_TITULO_CARACTERES = 300;
  const RE_NOTIFICADO = /n[oó0]t[iíl1]f[iíl1]cad[oa]s?\b|\brecib[ií1l]\s+(?:una\s+)?c[oó0]pia/i;
  const tituloCedula = s => RE_CEDULA_TITULO.test(String(s || '').slice(0, CEDULA_TITULO_CARACTERES));
  /**
   * ¿La página empieza una resolución (INICIO) o es una cédula? Lo primero que aparece manda: una resolución que en el
   * VISTO nombra «la cédula de notificación de fs. 30», o que en los considerandos dice «queda notificado» o «en su parte
   * resolutiva dispone» (cuando rectifica otra), sigue siendo una resolución. La fórmula de cédula y el título, si están
   * antes del VISTO o del «RESOLUCIÓN N°» que transcribe (el título, además, arriba): una cédula sin título que empieza
   * «Se le hace saber…» o «Queda Ud. notificado de lo resuelto: VISTO: …» es una cédula.
   * soloNumero: el INICIO sale solo del título, sin VISTO (puede ser la hoja 2 que repite «RESOLUCIÓN N° …» arriba).
   */
  function inicioOCedula(t) {
    const s = String(t || '');
    const visto = posicionVisto(s);
    const arriba = s.slice(0, INICIO_RESOLUCION_CARACTERES);
    const pos = [visto, arriba.search(RE_RESOLUCION_NRO), arriba.search(RE_TITULO_SIN_NUMERO)].filter(i => i >= 0);
    const inicio = pos.length ? Math.min(...pos) : -1;
    const titulo = s.slice(0, CEDULA_TITULO_CARACTERES).search(RE_CEDULA_TITULO);
    const cedula = titulo >= 0 ? (inicio < 0 || titulo < inicio) : !!PierriTexto.marcasNotificacion(inicio < 0 ? s : s.slice(0, inicio));
    return { inicio: !cedula && inicio >= 0, cedula, soloNumero: !cedula && inicio >= 0 && visto < 0 };
  }
  function esCedula(t) { return inicioOCedula(t).cedula; }
  // ORDENA en el modo expediente: RE_ORDEN_INSCRIPCION con ORDENAR en mayúsculas. Una resolución que DESESTIMA y en los
  // considerandos cuenta que el rogante pidió «ordenar la inscripción en el Registro» no la ordena. Después de
  // «RESUELVE:», el verbo que abre un artículo cuenta aunque no esté en mayúsculas («Artículo 1°.- Ordenar la
  // inscripción…»). La inscripción: el Registro Personal de Poseedores (o «R.P.P.»), «inscripción … Registro», o que se
  // tome razón en el Registro. «Tome razón … de la posesión» no alcanza: una de trámite ordena que el área técnica o
  // Catastro tome razón, y «posesión» está en casi cualquier resolución de la UEST.
  // Tolera el OCR en el verbo («0RDENAR», «OROENAR»), como el tipo de pierri_texto.js (A05).
  const RE_ORDENAR_MAYUSCULAS = /\b[O0]R[DO0][EÉ]NAR\b/g;
  const RE_INSCRIPCION_DESPUES = /^[\s\S]{0,1200}?(?:Registro\s+Personal\s+de\s+Poseedores|\bR\.?\s?P\.?\s?P\b|inscripci[oó]n[\s\S]{0,200}?Registro|\btom[ae]n?\s+raz[oó]n[\s\S]{0,80}?(?:\bRegistro\b|\bR\.?\s?P\.?\s?P\b))/i;
  const RE_VERBO_DE_ARTICULO = /(?:RESUELVE\s*:|\bART(?:[IÍ]CULO|\.)\s*(?:\d+\s*[°ºo]?|PRIMERO|SEGUNDO|TERCERO|CUARTO)\s*[.\-–—:]*)\s*(ORDENAR|DESESTIMAR)\b/gi;
  /** Los verbos que abren un artículo de la parte dispositiva (después del primer «RESUELVE:»), sin importar mayúsculas. */
  function verbosDeArticulos(s) {
    const i = s.search(/RESUELVE\s*:/i);
    if (i < 0) return [];
    return [...s.slice(i).matchAll(RE_VERBO_DE_ARTICULO)].map(m => ({ verbo: m[1].toUpperCase(), fin: i + m.index + m[0].length }));
  }
  function ordenaInscripcion(t) {
    const s = String(t || '');
    const finales = [...s.matchAll(RE_ORDENAR_MAYUSCULAS)].map(m => m.index + m[0].length)
      .concat(verbosDeArticulos(s).filter(v => v.verbo === 'ORDENAR').map(v => v.fin));
    return finales.some(fin => RE_INSCRIPCION_DESPUES.test(s.slice(fin, fin + 1500)));
  }
  /**
   * El puntaje de unaPorExpediente en el modo expediente: el de siempre, con ORDENAR en mayúsculas (o abriendo un
   * artículo después de RESUELVE:), y DESESTIMAR al mismo nivel que ORDENAR: una resolución de trámite («ORDENAR la
   * constatación») no le gana a la final que desestima; si empatan, gana la última.
   */
  const puntajeExpediente = t => (ordenaInscripcion(t) ? 3 : /\b(?:ORDENAR|DESESTIMAR)\b/.test(t) || verbosDeArticulos(String(t || '')).length ? 2 : 1);
  // PROVIDENCIA: un emplazamiento o una providencia («Ref. Expte. N° …», «Previo a emitir Dictamen, …», «Emplácese al
  // rogante…», «previo a la prosecución del trámite») no es una resolución, aunque diga DESESTIMAR o NOTIFÍQUESE: no tiene
  // RESUELVE, ni PROTOCOLÍCESE, ni el título «RESOLUCIÓN N°», y no ordena la inscripción. No arma la «dudosa» con la foja
  // de RESUELVE que la sigue, y un bloque así no es candidato.
  const RE_PROVIDENCIA = /^[\s\S]{0,200}?\bRef(?:erencia|\.)?\s*:?\s*Exp(?:ediente|te)\b|Previo\s+a\s+emitir\s+(?:el\s+)?Dictamen|\bEmpl[aá]cese\b|previo\s+a\s+la\s+prosecuci[oó]n/i;
  const esProvidencia = t => { const s = String(t || ''); return !!s && !RE_DISPOSITIVA_FUERTE.test(s) && !tituloResolucion(s) && !ordenaInscripcion(s) && RE_PROVIDENCIA.test(s); };
  // FIN en el modo expediente: cierra un bloque abierto. Como RE_FIN, con los verbos en mayúsculas. Para armar un bloque
  // con una página suelta y la anterior hace falta más: RESUELVE: o PROTOCOLÍCESE (la primera foja de la resolución quedó
  // sin INICIO, por ejemplo porque el OCR no leyó el título).
  const esFinExpediente = s => RE_DISPOSITIVA_FUERTE.test(s) || RE_VERBO_MAYUSCULAS.test(s);
  // El largo de un bloque que la parte dispositiva todavía no cerró. Con el título «RESOLUCIÓN N° …» arriba de su primera
  // foja (aunque no se lea el número) y sin parte dispositiva a la vista, puede ser una resolución larga: 6 fojas con
  // texto o 10 en total. Si lo abrió solo un VISTO (también lo usan las providencias y los dictámenes) o ya tiene parte
  // dispositiva (una resolución de trámite, un dictamen que «aconseja ORDENAR»), 4 fojas con texto u 8 en total, para que
  // no tape a la resolución que venga después. Los dorsos en blanco no cuentan entre las fojas con texto.
  const RESOLUCION_FOJAS_TEXTO = 6, RESOLUCION_FOJAS = 10, BLOQUE_FOJAS_TEXTO = 4, BLOQUE_FOJAS = 8;
  // DDJJ: «DECLARACIÓN JURADA» cerca de la posesión. La resolución también la nombra en los considerandos: quien busca
  // la declaración toma la primera página marcada, en el primer tercio del expediente.
  const RE_DDJJ = /DECLARACI[OÓ]N\s+JURADA/gi;
  const RE_DDJJ_CERCA = /posesi[oó]n|\bpose[oe]\b|antig[üuú]edad|9150/i;
  const DDJJ_CERCA_CARACTERES = 300;
  function hayDDJJ(t) {
    for (const m of String(t).matchAll(RE_DDJJ)) {
      const zona = t.slice(Math.max(0, m.index - DDJJ_CERCA_CARACTERES), m.index + m[0].length + DDJJ_CERCA_CARACTERES);
      if (RE_DDJJ_CERCA.test(zona)) return true;
    }
    return false;
  }
  // DOC_FECHA: un boleto, una cesión, un recibo, una boleta o una factura con una fecha cerca. Solo se cuenta, para saber
  // el tamaño de una etapa futura de indicios; no cuenta en una resolución ni en una cédula, que los nombran al pasar.
  const RE_DOCUMENTO = /\b(?:boletos?|cesi[oó]n(?:es)?|recibos?|boletas?|facturas?)\b/gi;
  const RE_FECHA_DOC = /\b\d{1,2}\s*[\/\-.]\s*\d{1,2}\s*[\/\-.]\s*(?:19|20)\d{2}\b|\b(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre)\s+(?:del?\s+)?(?:a[nñ]o\s+)?(?:19|20)\d{2}\b/i;
  const DOC_FECHA_CARACTERES = 200;
  function hayDocumentoConFecha(t) {
    for (const m of String(t).matchAll(RE_DOCUMENTO)) {
      if (RE_FECHA_DOC.test(t.slice(Math.max(0, m.index - DOC_FECHA_CARACTERES), m.index + m[0].length + DOC_FECHA_CARACTERES))) return true;
    }
    return false;
  }
  /**
   * Las marcas de una página (bits de MARCAS). Mira el texto tal cual: quien llama decide si la página tiene texto útil
   * (cortarExpediente no le marca nada a una página sin texto útil).
   */
  function marcasPagina(t) {
    const s = String(t || '').replace(/\s+/g, ' ').trim();
    if (!s) return 0;
    let m = 0;
    const ic = inicioOCedula(s);
    if (ic.inicio) m |= MARCAS.INICIO;
    if (esDispositiva(s)) m |= MARCAS.DISPOSITIVA;
    if (RE_FIN_FUERTE.test(s)) m |= MARCAS.FIN;
    if (ordenaInscripcion(s)) m |= MARCAS.ORDENA;
    if (ic.cedula) m |= MARCAS.CEDULA;
    if (hayDDJJ(s)) m |= MARCAS.DDJJ;
    if (!(m & (MARCAS.INICIO | MARCAS.DISPOSITIVA | MARCAS.CEDULA)) && hayDocumentoConFecha(s)) m |= MARCAS.DOC_FECHA;
    if (PierriTexto.marcasEmplazamiento(s)) m |= MARCAS.EMPLAZA;
    return m;
  }
  /**
   * cortarTomo(pags, expediente, {modo: 'expediente'}). Lo mismo que el corte de siempre, con estas diferencias:
   *  - una página sin texto útil se trata como sin texto;
   *  - empieza una resolución solo una página INICIO (el número del expediente arriba de la foja no alcanza); una página
   *    suelta y la anterior hacen un bloque («dudosa») solo si esa página trae RESUELVE: o PROTOCOLÍCESE;
   *  - INICIO, CÉDULA, ORDENAR y DESESTIMAR más estrictos que en el corte de siempre (ver inicioOCedula y esDispositiva);
   *  - una página de cédula abre un bloque aparte que no compite con la resolución, aunque transcriba la parte resolutiva;
   *  - un bloque que cierra sin PROTOCOLÍCESE se lleva la página siguiente si esa lo trae (el art. 2° que pasó de hoja);
   *  - un bloque se cierra por largo (ver RESOLUCION_FOJAS_TEXTO) y deja suelta su última foja; los dorsos en blanco no
   *    cortan, y la hoja que repite el título de la resolución abierta es de la misma (ver repiteTitulo);
   *  - parte dispositiva con esDispositiva, no con RE_RESOLUTIVA;
   *  - si ningún bloque tiene parte dispositiva, cero unidades (hoy volverían todos los bloques).
   * La elección entre las que quedan es la de siempre (unaPorExpediente). Las páginas se cuentan desde 0.
   * @returns {{ modo: 'expediente', unidades: object[], sueltas: number[], paginasCuerpo: number, bloquesDescartados: number,
   *   resolucionesTramite: number, tramite: object[], cedulas: object[], resto: number[], sinTexto: number[], marcas: number[] }}
   *   unidades: { desde, hasta, expediente, ordena, descartadasDelExpediente, dudosa? } (una, si se sabe el expediente)
   *   tramite:  las otras resoluciones, descartadas: { desde, hasta, expediente, ordena }
   *   cedulas:  { desde, hasta, expediente, transcribe } (transcribe: trae parte dispositiva)
   *   resto:    las páginas que no son de la resolución elegida · sinTexto: las páginas sin texto útil
   *   marcas:   los bits de cada página (0 en las páginas sin texto útil)
   */
  function cortarExpediente(pags, expArchivo) {
    const n = pags.length;
    const txt = pags.map(t => esTextoUtil(t) ? String(t).replace(/\s+/g, ' ').trim() : '');
    const marcas = txt.map(marcasPagina);
    // El emplazamiento partido entre dos fojas («se EMPLAZA…» en una y «…bajo apercibimiento de archivo» en la que sigue,
    // salteando un dorso en blanco): se marca la segunda, que es donde termina.
    for (let p = 0; p < n; p++) {
      if (!txt[p] || (marcas[p] & MARCAS.EMPLAZA)) continue;
      const q = p + 1 < n && !txt[p + 1] ? p + 2 : p + 1;
      if (q < n && txt[q] && !(marcas[q] & MARCAS.EMPLAZA) && PierriTexto.marcasEmplazamiento(txt[p] + ' ' + txt[q])) marcas[q] |= MARCAS.EMPLAZA;
    }
    const sinTexto = [];
    txt.forEach((t, p) => { if (!t) sinTexto.push(p); });
    const expDe = t => { const m = t.match(RE_EXP); return m ? `${m[1]}-${m[2]}/${m[3]}` : null; };
    const bloques = [], sueltas = [];
    let abierta = null;
    const cerrar = () => { if (abierta) { bloques.push(abierta); abierta = null; } };
    // ¿La página q repite arriba el título de la resolución abierta a, sin VISTO («RESOLUCIÓN N° 4321 — HOJA 2»)? Es la
    // hoja siguiente de la misma, también después de RESUELVE:. Con el mismo número; si el de la primera foja no se leyó
    // (sellado, roto), cualquiera. Si el bloque lo abrió un VISTO sin título (una providencia, un dictamen), no.
    const repiteTitulo = (a, q) => !!a && !a.cedula && !!a.titulo && q < n && !!txt[q] && inicioOCedula(txt[q]).soloNumero
      && (!a.numero || numeroTitulo(txt[q]) === a.numero);
    // Cierra el bloque en la página p. Si cerró por RESUELVE u ORDENAR y no por PROTOCOLÍCESE, y la página que sigue
    // (salteando un dorso en blanco) trae PROTOCOLÍCESE y no empieza otra cosa, es el final de la misma resolución: se la
    // lleva. Si esa página repite el título, no cierra: la resolución sigue en ella (y el dorso del medio es suyo).
    // Devuelve la última página que miró.
    const cerrarConCola = p => {
      const sig = p + 1 < n && !txt[p + 1] && p + 2 < n && txt[p + 2] ? p + 2 : p + 1;
      if (!(marcas[p] & MARCAS.FIN) && repiteTitulo(abierta, sig)) { abierta.hasta = sig - 1; return sig - 1; }
      const tomar = !abierta.cedula && !(marcas[p] & MARCAS.FIN) && sig < n
        && (marcas[sig] & MARCAS.FIN) && !(marcas[sig] & (MARCAS.INICIO | MARCAS.CEDULA));
      if (tomar) abierta.hasta = sig;
      cerrar();
      return tomar ? sig : p;
    };
    const largoCumplido = a => (a.titulo && !a.dispositiva
      ? a.conTexto >= RESOLUCION_FOJAS_TEXTO || a.hasta - a.desde + 1 >= RESOLUCION_FOJAS
      : a.conTexto >= BLOQUE_FOJAS_TEXTO || a.hasta - a.desde + 1 >= BLOQUE_FOJAS);
    // Cerrado por largo: su última foja con texto (y los dorsos que la siguen) queda suelta, para que una foja con
    // RESUELVE: o PROTOCOLÍCESE que venga justo después arme la «dudosa» con ella. También si el bloque ya tenía parte
    // dispositiva (un dictamen que «aconseja ORDENAR», una de trámite de una foja): esa foja puede ser la primera de la
    // final, con el título y el VISTO que el OCR no leyó.
    const cerrarPorLargo = p => {
      let q = p;
      while (q > abierta.desde && !txt[q]) q--;
      if (q <= abierta.desde) return cerrar();
      abierta.hasta = q - 1;
      cerrar();
      for (let i = q; i <= p; i++) sueltas.push(i);
    };
    for (let p = 0; p < n; p++) {
      const t = txt[p], mk = marcas[p], esFin = esFinExpediente(t);
      // Una página que es cédula solo por la fórmula («queda notificado») y cae adentro de una resolución abierta es de
      // la resolución: los considerandos también la usan. Con el título arriba, abre la cédula igual.
      if ((mk & MARCAS.CEDULA) && !(abierta && !abierta.cedula && !tituloCedula(t))) {
        // La segunda foja de la misma cédula (el resto de lo transcripto y «Queda Ud. notificado»): la sigue, sin otro título.
        if (abierta && abierta.cedula && !tituloCedula(t) && abierta.hasta === p - 1) {
          abierta.hasta = p;
          if (esFin || RE_NOTIFICADO.test(t) || abierta.hasta - abierta.desde >= 3) cerrar();
          continue;
        }
        cerrar();
        abierta = { desde: p, hasta: p, expediente: expDe(t), cedula: true };
        if (esFin || RE_NOTIFICADO.test(t)) cerrar();
        continue;
      }
      // Una hoja que repite arriba el título de la resolución abierta no la parte en dos (ver repiteTitulo), y no cuenta
      // para el largo: es la misma resolución.
      const sigue = repiteTitulo(abierta, p);
      if ((mk & MARCAS.INICIO) && !sigue) {
        cerrar();
        abierta = { desde: p, hasta: p, expediente: expDe(t), conTexto: 1, dispositiva: !!(mk & MARCAS.DISPOSITIVA),
          numero: numeroTitulo(t), titulo: tituloResolucion(t) };
        if (mk & MARCAS.FIN) cerrar();
        continue;
      }
      if (abierta) {
        abierta.hasta = p;
        if (t) abierta.conTexto = (abierta.conTexto || 0) + 1;
        if (mk & MARCAS.DISPOSITIVA) abierta.dispositiva = true;
        if (!abierta.expediente) abierta.expediente = expDe(t);
        if (abierta.cedula) { if (esFin || RE_NOTIFICADO.test(t) || abierta.hasta - abierta.desde >= 3) cerrar(); }
        else if (esFin) p = cerrarConCola(p);
        else if (!sigue && largoCumplido(abierta)) cerrarPorLargo(p);
        continue;
      }
      // Una foja suelta con RESUELVE: o PROTOCOLÍCESE y la suelta anterior (salteando un dorso en blanco): la «dudosa».
      if (RE_DISPOSITIVA_FUERTE.test(t) && sueltas.length && sueltas[sueltas.length - 1] === p - 1) {
        let desde = p - 1;
        if (!txt[desde] && sueltas[sueltas.length - 2] === p - 2 && txt[p - 2]) desde = p - 2;
        if (esProvidencia(txt[desde])) desde = p;   // la anterior es una providencia: la «dudosa» es la foja sola
        while (sueltas.length && sueltas[sueltas.length - 1] >= desde) sueltas.pop();
        abierta = { desde, hasta: p, expediente: expDe(t) || expDe(txt[desde]), dudosa: true };
        p = cerrarConCola(p);
        continue;
      }
      sueltas.push(p);
    }
    cerrar();
    const texto = u => txt.slice(u.desde, u.hasta + 1).join(' ');
    const cedulas = [], candidatas = [], cuerpo = [];
    for (const b of bloques) {
      // Una «dudosa» (sin la primera foja) que resulta ser lo que escribe quien notifica, mirada entera: es una cédula.
      if (!b.cedula && b.dudosa && PierriTexto.esCedulaTexto(texto(b))) b.cedula = true;
      if (b.cedula) cedulas.push({ desde: b.desde, hasta: b.hasta, expediente: b.expediente, transcribe: esDispositiva(texto(b)) });
      else (esDispositiva(texto(b)) && !esProvidencia(texto(b)) ? candidatas : cuerpo).push(b);
    }
    const paginasCuerpo = cuerpo.reduce((a, u) => a + (u.hasta - u.desde + 1), 0);
    const elegidas = candidatas.length ? unaPorExpediente(candidatas, texto, expArchivo, puntajeExpediente) : [];
    for (const u of elegidas) u.ordena = ordenaInscripcion(texto(u));
    const tramite = candidatas.filter(u => !elegidas.includes(u))
      .map(u => ({ desde: u.desde, hasta: u.hasta, expediente: u.expediente, ordena: ordenaInscripcion(texto(u)) }));
    const enElegida = new Set();
    for (const u of elegidas) for (let p = u.desde; p <= u.hasta; p++) enElegida.add(p);
    const resto = [];
    for (let p = 0; p < n; p++) if (!enElegida.has(p)) resto.push(p);
    return { modo: 'expediente', unidades: elegidas, sueltas, paginasCuerpo, bloquesDescartados: cuerpo.length,
      resolucionesTramite: tramite.length, tramite, cedulas, resto, sinTexto, marcas };
  }

  // ───────────────────────────── Un archivo → unidades ─────────────────────────────
  /**
   * Las resoluciones que hay que leer en un archivo. Un PDF suelto es una sola unidad; un tomo (o un
   * expediente completo) se corta y de cada expediente queda la resolución que ordena la inscripción.
   * @param {string[]} pags    texto de cada página, en orden
   * @param {string} nombre    nombre del archivo
   * @param {string} h         hash del archivo completo (lo calcula quien llama)
   * @returns {{ unidades: object[], tipo: 'suelta'|'tomo', sueltas: number[], paginasCuerpo: number,
   *   bloquesDescartados: number, resolucionesTramite: number }}
   *   Cada unidad: { nombre, texto, paginas, tomo, nombreControl, id }
   */
  function unidadesDe(pags, nombre, h) {
    const unidades = [];
    let sueltas = [];
    const tipo = esTomo(pags) ? 'tomo' : 'suelta';
    let paginasCuerpo = 0, bloquesDescartados = 0, resolucionesTramite = 0;
    if (tipo === 'tomo') {
      const r = cortarTomo(pags, expedienteDelNombre(nombre));
      sueltas = r.sueltas; paginasCuerpo = r.paginasCuerpo || 0; bloquesDescartados = r.bloquesDescartados || 0;
      resolucionesTramite = r.resolucionesTramite || 0;
      r.unidades.forEach(u => unidades.push({ nombre: `${nombre}#p${u.desde + 1}-${u.hasta + 1}`, texto: pags.slice(u.desde, u.hasta + 1).join(' '), paginas: u.hasta - u.desde + 1,
        tomo: { archivo: nombre, desde: u.desde, hasta: u.hasta, expedienteVisto: u.expediente, dudosa: !!u.dudosa },
        nombreControl: u.expediente ? `documento_${u.expediente.replace('/', '-')}_tomo.pdf` : null, id: `${h}#${u.desde}` }));
    } else {
      unidades.push({ nombre, texto: pags.join(' '), paginas: pags.length, tomo: null, nombreControl: nombre, id: h });
    }
    return { unidades, tipo, sueltas, paginasCuerpo, bloquesDescartados, resolucionesTramite };
  }

  // ───────────────────────────── Una unidad → registro ─────────────────────────────
  /** Lectura de la capa de texto de una unidad. El nombre de control permite detectar un expediente distinto al del archivo. */
  function leerTexto(u) { return PierriTexto.extraerDeTexto(u.texto, u.nombreControl); }
  /** Lo que todo registro de una unidad trae, se haya leído por texto, con el modelo o con error. */
  function registroBase(u, h) {
    return { archivo: u.nombre, hash: u.id, hash_archivo: h, paginas: u.paginas, tomo: u.tomo, tokens: 0 };
  }
  /**
   * El texto alcanzó: el registro sale entero de la capa de texto, sin costo.
   * @param {object} base   registroBase(u, h); se completa y se devuelve el mismo objeto
   * @param {object} u      la unidad (de unidadesDe)
   * @param {object} lect   leerTexto(u), con lect.suficiente
   */
  function registroPorTexto(base, u, lect, cfg, tabla, vistos) {
    const derivado = PierriCore.procesarRegistro(lect.extraido, cfg, tabla, vistos, { nombreArchivo: u.nombreControl, textoCapaPDF: u.texto });
    return Object.assign(base, { extraido: lect.extraido, derivado, fuente: 'texto', lectura: { fuente: 'texto', cobertura: lect.cobertura, faltan: lect.faltan } });
  }
  /**
   * El texto no alcanzó y no se consultó al modelo (no hay clave, o el modelo quedó bloqueado). Se guarda
   * lo que leyó el texto, marcado para revisar, para completarlo después con el modelo.
   * @param {string} porque          aclaración que sigue a la lista de faltantes, p. ej. ' (se completa con clave de API)'
   * @param {string} [fallaModelo]   por qué no se usó el modelo, si estaba bloqueado
   */
  function registroIncompleto(base, u, lect, cfg, tabla, vistos, porque, fallaModelo) {
    const derivado = PierriCore.procesarRegistro(lect.extraido, cfg, tabla, vistos, { nombreArchivo: u.nombreControl, textoCapaPDF: u.texto });
    derivado.revisar = true;
    derivado.motivos_revision = (derivado.motivos_revision || []).concat(['el texto del PDF no alcanzó: faltan ' + lect.faltan.join(', ') + (porque || '')]);
    return Object.assign(base, { extraido: lect.extraido, derivado, fuente: 'texto_incompleto', falla_modelo: fallaModelo || null,
      lectura: { fuente: 'texto_incompleto', cobertura: lect.cobertura, faltan: lect.faltan } });
  }

  // ───────────────────────────── Carril modelo: lo que no depende de Node ─────────────────────────────
  const MODELO_POR_DEFECTO = 'claude-haiku-4-5-20251001';
  // La lectura con IA del disco (el piloto y lo que venga): Haiku 5.5, con el que se proyectó el presupuesto aprobado
  // (docs/DISENO_embudo_disco.md §3.10 y §5). Los PDF cargados y el kit siguen con MODELO_POR_DEFECTO.
  const MODELO_DISCO = 'claude-haiku-5-5';
  /*
   * Los modelos de la generación 5 (Haiku 5.5 y los demás) rechazan con 400 una temperatura distinta de la de fábrica (y
   * top_p, top_k), el prefill y el presupuesto de pensamiento (budget_tokens): piensan solos (adaptive) y se regulan con
   * el esfuerzo (output_config.effort; el de fábrica de Haiku 5.5 es medium). Para sacar datos de una página va «low»; el
   * pensamiento se puede apagar ({type: 'disabled'}, aceptado con esfuerzo high o menos; en Sonnet 5.5, between_tools) y se
   * cobra como salida. Ningún
   * pedido de este sistema usa prefill ni tool_choice. Haiku 4.5 y Sonnet 4.6 siguen con temperature 0, como siempre.
   */
  const RE_GENERACION_5 = /^claude-(?:haiku|sonnet|opus)-5(?:-|$)|^claude-(?:fable|mythos)-/;
  /**
   * Lo que va en el pedido según el modelo: temperature 0 (los anteriores) o el esfuerzo y, si se pide, el pensamiento
   * (los de la generación 5). o: { esfuerzo: 'low'|'medium'|'high', pensamiento: 'apagado'|'adaptativo' }.
   */
  function parametrosModelo(modelo, o) {
    if (!RE_GENERACION_5.test(String(modelo || ''))) return { temperature: 0 };
    const x = { output_config: { effort: (o && o.esfuerzo) || 'low' } };
    // Apagado: {type: 'disabled'}; Sonnet 5.5 lo rechaza (400) y se apaga con {type: 'between_tools'}, sin otro campo y con
    // esfuerzo high o menos (acá, low).
    if (o && o.pensamiento === 'apagado') x.thinking = { type: /^claude-sonnet-5-5$/.test(String(modelo)) ? 'between_tools' : 'disabled' };
    else if (o && o.pensamiento === 'adaptativo') x.thinking = { type: 'adaptive' };
    return x;
  }
  /** El pedido a la API de Anthropic para leer una resolución en PDF (base64): el mismo en el kit y en la web. */
  function cuerpoModelo(datosB64, modelo, sistema, usuario) {
    return {
      model: modelo || MODELO_POR_DEFECTO, max_tokens: 3000, ...parametrosModelo(modelo || MODELO_POR_DEFECTO),
      system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: datosB64 } },
        { type: 'text', text: usuario },
      ] }],
    };
  }
  /** Los tokens que cobró una respuesta, aunque no haya traído los datos. */
  function tokensDe(data) {
    const u = (data && data.usage) || {};
    return (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  }
  /** Lo leído y los tokens gastados, a partir de la respuesta de la API. null si el modelo no devolvió JSON válido. */
  function respuestaModelo(data) {
    const texto = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    const extraido = PierriCore.parsearJSON(texto);
    if (!extraido) return null;
    extraido._fuente = 'modelo';
    return { extraido, tokens: tokensDe(data) };
  }
  /**
   * El límite de gasto de la cuenta de Anthropic: el que se fijó uno (400, «You have reached your specified API usage
   * limits», o «… workspace API usage limits») o el tope mensual del nivel (429 con enforced_spend_limit_reached, «monthly
   * API usage threshold»). No es culpa del PDF ni se arregla esperando unos minutos: hay que cortar la cola.
   */
  const RE_LIMITE_GASTO = /reached your specified (?:workspace )?API usage limits|enforced_spend_limit_reached|monthly API usage threshold/i;
  /** Convierte un error de la API en una frase que entienda cualquiera. `grave` = no tiene sentido seguir intentando. */
  function motivoModelo(err) {
    const m = String((err && err.message) || err || '');
    // Primero por el código de la respuesta: un número suelto en el texto (tokens, request_id) no tiene que confundir.
    const api = (m.match(/la API respondió (\d{3})/) || [])[1], pdf = (m.match(/GitHub no devolvió el PDF \(respuesta (\d{3})\)/) || [])[1];
    if (pdf) return Number(pdf) >= 500
      ? { texto: 'GitHub no está entregando los PDF guardados (falla de su lado); probá en unos minutos', grave: false }
      : { texto: 'GitHub no devolvió el PDF de esa resolución: si recién se cargó, hay que esperar unos minutos', grave: false, documento: true };
    if (/conexión con GitHub/i.test(m)) return { texto: 'no hay conexión con GitHub', grave: false };
    if (api) {
      const st = Number(api);
      if (st === 401) return { texto: 'la clave de API no es válida', grave: true };
      if ((st === 400 || st === 429) && RE_LIMITE_GASTO.test(m)) return { texto: 'se llegó al límite de gasto de la cuenta de Anthropic', grave: true };
      if (st === 402 || (st === 400 && /credit balance|billing/i.test(m))) return { texto: 'la cuenta de Anthropic no tiene crédito', grave: true };
      if (st === 403) return { texto: 'la clave no tiene permiso para usar la IA', grave: true };
      if (st === 429) return { texto: 'demasiados pedidos seguidos; reintentar en unos minutos', grave: false };
      if (st === 529) return { texto: 'Anthropic está sobrecargado; probá en unos minutos', grave: false };
      if (st >= 500) return { texto: 'Anthropic tuvo una falla de su lado; probá en unos minutos', grave: false };
      if (st === 413) return { texto: 'el PDF de esa resolución es demasiado grande para mandarlo a la IA', grave: false, documento: true };
      if (st === 400) return { texto: 'la API rechazó el PDF de esa resolución: puede estar dañado o ser demasiado grande', grave: false, documento: true };
    }
    if (/invalid x-api-key|API key is invalid|authentication_error/i.test(m)) return { texto: 'la clave de API no es válida', grave: true };
    if (/credit balance|billing/i.test(m)) return { texto: 'la cuenta de Anthropic no tiene crédito', grave: true };
    if (RE_LIMITE_GASTO.test(m)) return { texto: 'se llegó al límite de gasto de la cuenta de Anthropic', grave: true };
    if (/no devolvió JSON/i.test(m)) return { texto: 'la IA contestó, pero no pudo leerla', grave: false, documento: true };
    if (/fetch failed|ENOTFOUND|ECONN|network|No hay conexión|error de red/i.test(m)) return { texto: 'no hay conexión a internet', grave: false };
    return { texto: 'la IA no respondió (' + m.slice(0, 120) + ')', grave: false };
  }
  function fusionar(deTexto, delModelo) {
    const e = JSON.parse(JSON.stringify(delModelo || {}));
    // Una lectura por texto incompleta (o traída del kit) puede no tener dominio ni posesión: se toma lo que haya.
    const t = deTexto || {}, afT = Array.isArray(t.dominio && t.dominio.afectados) ? t.dominio.afectados : [], posT = t.posesion || {};
    e._fuente = 'mixto';
    e.dominio = e.dominio || {}; e.posesion = e.posesion || {};
    if (!e.expediente && t.expediente) e.expediente = t.expediente;
    if (afT.length) {
      for (const a of e.dominio.afectados || []) {
        if (!a || a.cuenta) continue;
        const x = afT.find(y => y && y.matricula === a.matricula && y.cuenta);
        if (x) a.cuenta = x.cuenta;
      }
      if (!(e.dominio.afectados || []).length) e.dominio.afectados = afT;
    }
    if (!e.posesion.antiguedad_anios && !e.posesion.fecha_inicio_declarada && (posT.antiguedad_anios || posT.fecha_inicio_declarada))
      Object.assign(e.posesion, posT);
    // La posesión que leyó el texto, aparte: procesarRegistro la cruza con la del modelo cuando no tiene la capa de texto
    // (la web y «Completar» del kit). Sin esto, el modelo se controlaba con la frase que él mismo copió.
    if (posT.antiguedad_anios || posT.fecha_inicio_declarada)
      e._posesion_texto = { antiguedad_anios: posT.antiguedad_anios == null ? null : posT.antiguedad_anios, antiguedad_meses: posT.antiguedad_meses || 0,
        fecha_referencia: posT.fecha_referencia || null, fecha_inicio_declarada: posT.fecha_inicio_declarada || null, frase: posT.texto_original || 'lectura por texto' };
    return e;
  }
  // ───────────────────────────── El piloto con IA del disco (pierri_piloto.js) ─────────────────────────────
  /**
   * El pedido con las páginas dibujadas como imágenes JPEG (base64), en el orden del expediente, cada una precedida por su
   * número («Imagen 3 de 8»), con las instrucciones con caché y los parámetros del modelo (parametrosModelo; opciones:
   * el esfuerzo y el pensamiento).
   */
  function cuerpoImagenes(imagenes, modelo, sistema, usuario, maxTokens, opciones) {
    const contenido = [];
    (imagenes || []).forEach((datos, i) => {
      contenido.push({ type: 'text', text: `Imagen ${i + 1} de ${imagenes.length}` });
      contenido.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: datos } });
    });
    contenido.push({ type: 'text', text: usuario });
    return {
      model: modelo || MODELO_DISCO, max_tokens: maxTokens || 3000, ...parametrosModelo(modelo || MODELO_DISCO, opciones),
      system: [{ type: 'text', text: sistema, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: contenido }],
    };
  }
  /**
   * La resolución (clase 1 del piloto) va con las instrucciones de siempre (datos/modelo.enc) y esto al final del pedido:
   * las imágenes pueden no ser todas de la resolución (la ventana final), y hace falta saber en cuál está la fecha.
   */
  const AGREGADO_VENTANA = 'Las imágenes son páginas consecutivas de un expediente, numeradas en el orden en que van. Pueden no ser todas de la '
    + 'resolución: leé solo la resolución original, no una cédula ni una nota que la transcriba o la nombre. Agregá al JSON tres claves: '
    + '"_hay_resolucion" (true o false), "_paginas_resolucion" ([primera, última], los números de imagen) y "_pagina_posesion" (el número de '
    + 'imagen donde dice desde cuándo se posee, o null). Si en estas imágenes no está la resolución, devolvé solo {"_hay_resolucion": false}.';
  /**
   * La resolución ENCONTRADA en el disco (la lectura con IA de las resoluciones, clase 1): van solo las páginas que ubicó la
   * lectura por texto. Lo mismo que la ventana, sin buscarla en otras páginas.
   */
  const AGREGADO_UBICADA = 'Las imágenes son las páginas donde la lectura por texto ubicó la resolución de este expediente, en orden. Leé solo la '
    + 'resolución original, no una cédula ni una nota que la transcriba. Agregá al JSON tres claves: "_hay_resolucion" (true o false), '
    + '"_paginas_resolucion" ([primera, última], los números de imagen) y "_pagina_posesion" (el número de imagen donde dice desde cuándo se '
    + 'posee, o null). Si en estas imágenes no está la resolución, devolvé solo {"_hay_resolucion": false}.';
  /** La declaración jurada (clase 2 del piloto): un pedido mínimo, sin ejemplos reales; devuelve solo fechas y la página. */
  const PEDIDO_DDJJ = Object.freeze({
    sistema: 'Leés páginas escaneadas de un expediente administrativo de la Provincia de Córdoba, de un trámite de regularización '
      + 'dominial. Buscás la declaración jurada de posesión que firma quien inicia el trámite. Contestás solo con un objeto JSON, sin '
      + 'texto antes ni después, con estas claves: "hay_declaracion" (true o false); "pagina" (el número de imagen donde está, o null); '
      + '"fecha_posesion" (desde cuándo dice poseer quien declara: aaaa-mm-dd, o aaaa si solo dice el año; null si no lo dice); '
      + '"antiguedad_anios" y "antiguedad_meses" (si en vez de una fecha declara una antigüedad; si no, null); "fecha_declaracion" '
      + '(la fecha de la declaración, aaaa-mm-dd, o null); "antecesor_desde" (si menciona la posesión de un antecesor, cedente o '
      + 'causante, desde cuándo, aaaa-mm-dd o aaaa; si no, null). En "fecha_posesion" va solo lo que declara la propia persona: lo del '
      + 'antecesor va aparte y no se suma. No copies nombres, números de documento, domicilios ni ningún otro texto de las páginas.',
    usuario: 'Estas son las primeras páginas del expediente. Contestá con el JSON pedido.',
  });

  /** El nombre con que se controla una resolución ya guardada (en un tomo, el del expediente que se vio adentro). */
  function nombreControlDe(r) { return r.tomo ? (r.tomo.expedienteVisto ? `documento_${r.tomo.expedienteVisto.replace('/', '-')}_tomo.pdf` : r.archivo) : r.archivo; }

  return { textoDeItems, MODELO_POR_DEFECTO, cuerpoModelo, respuestaModelo, tokensDe, motivoModelo, fusionar, nombreControlDe,
    cuerpoImagenes, parametrosModelo, MODELO_DISCO,
    // Una por renglón: el barrido de armar_web.js toma dos palabras en mayúsculas con una coma en el medio por un apellido y un nombre.
    AGREGADO_VENTANA,
    AGREGADO_UBICADA,
    PEDIDO_DDJJ,
    RE_INICIO, RE_EXP, RE_EXP_TEMPRANO, RE_FIN, RE_FIN_FUERTE, RE_RESOLUTIVA, RE_ORDEN_INSCRIPCION, RE_ORDENAR,
    puntajeResolucion, esTomo, expedienteDelNombre, cortarTomo, mejorDe, unaPorExpediente,
    unidadesDe, leerTexto, registroBase, registroPorTexto, registroIncompleto,
    // Modo expediente (los PDF del disco)
    MARCAS, nombresMarcas, marcasPagina, esTextoUtil, calidadTexto, esDispositiva, esCedula, esProvidencia,
    TEXTO_UTIL_MIN_CARACTERES,
    TEXTO_UTIL_MIN_PROPORCION,
  };
});

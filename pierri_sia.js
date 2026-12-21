/*
 * Relevamiento Ley Pierri — la planilla de trámites de la UEST
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pierri_sia.js — la planilla de trámites que exporta el sistema de la UEST (SIPO / SIA: una fila por expediente) como
 * fuente de una ESTIMACIÓN de la posesión cuando todavía no se leyó la resolución:
 *
 *     posee desde ≈ fecha de ingreso del trámite − antigüedad declarada al iniciarlo
 *
 * No reemplaza a la resolución. Cuando se lee la del expediente, manda la lectura, y la planilla queda para medir cuánto
 * acierta (compararConLeidas). Lo usa la versión web.
 *
 *   filasSIA(matriz)                                la hoja (filas de celdas) → filas compactas, una por expediente
 *   registroDePlanilla(fila, cfg, tabla, meta)      un registro con la forma de los leídos, con fuente 'planilla'
 *   registroDelDisco(fila, x, cfg, tabla, meta)     el mismo expediente con el resultado de la resolución leída en el
 *                                                   disco de SIPO (fuente 'disco'): reemplaza a la estimación
 *   registroDeDdjj(fila, x, cfg, tabla, meta)      el mismo expediente con la fecha declarada en la declaración jurada,
 *                                                   leída por texto en el disco (sigue siendo de la planilla)
 *   tramiteCerrado(estado)                          'ANULADO' | 'ARCHIVADO' | 'SUSPENDIDO' | null, según ESTADO TRAMITE
 *   compararConLeidas(registros, porExp, cfg, tabla) cuánto acierta la planilla contra las resoluciones leídas
 *   enMuestra(expediente)                           ¿cae en la muestra al azar fija (1 de cada 200)?
 *   canonExpediente(e)                              "0535-12345-2008" o "0535-012345/2008" → "0535-012345/2008"
 *
 * De la planilla se guarda solo lo que sirve para estimar, ubicar y cruzar. No se leen los testigos, el domicilio del
 * iniciador, los comentarios ni la deuda.
 *
 * Sin DOM. Depende solo de pierri_core.js. Node (module.exports) y navegador (window.PierriSIA).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pierri_core.js'));
  else root.PierriSIA = factory(root.PierriCore);
})(typeof self !== 'undefined' ? self : this, function (PierriCore) {
  'use strict';
  const P = PierriCore;
  const TIPO = 'PLANILLA_UEST';

  /** Las columnas que se leen, por su título (sin tildes ni guiones bajos). Si hay varias, vale la primera con dato. */
  const CAMPOS = {
    expediente: ['NRO EXP SUAC', 'NRO EXPEDIENTE', 'EXPEDIENTE'],
    fecha_ingreso: ['FECHA INGRESO'],
    antiguedad: ['ANTIGUEDAD'],
    resolucion_fecha: ['FECHA RESOLUC', 'FECHA RESOLUCION'],
    resolucion_numero: ['NUMERO RESOLUCION', 'NRO RESOLUCION'],
    iniciador_resolucion: ['IINICIADOR EN RESOLUCION', 'INICIADOR EN RESOLUCION'],
    iniciador: ['INICIADOR'],
    dni: ['NRO DOC INICIADOR'],
    cuenta: ['CUENTA', 'NUMERO CUENTA'],
    localidad: ['LOCALIDAD PARCELA'],
    domicilio: ['DOMICILIO PARCELA'],
    pedania: ['PEDANIA'],
    tipo_lugar: ['TIPO LUGAR'],
    superficie: ['SUPERFICIE'],
    estado: ['ESTADO TRAMITE'],
    etapa: ['TRIBUNAL'],
  };
  const OBLIGATORIOS = ['expediente', 'fecha_ingreso', 'antiguedad'];

  /** "0535-12345-2008", "E 0535-012345/2008" → "0535-012345/2008". null si no tiene forma de expediente. */
  function canonExpediente(e) {
    const s = String(e == null ? '' : e);
    const m = s.match(/(\d{3,4})\s*-*\s*(\d{4,7})\s*[-/*]+\s*(\d{4})(?!\d)/);
    if (m) return `${m[1].padStart(4, '0')}-${m[2].padStart(6, '0')}/${m[3]}`;
    // Los expedientes digitales del SUAC ("UE01-123456789-123") van tal cual.
    const d = s.toUpperCase().match(/\b([A-Z]{2,5}\d{2}-\d{9}-\d{3})\b/);
    return d ? d[1] : null;
  }
  const SIN_DATO = /^(S\/?D|N\/?D|NO DECLARA|SIN DATOS?|-+|0)$/i;
  function texto(v, largo) {
    if (v == null) return null;
    const s = String(v).replace(/\s+/g, ' ').trim();
    return !s || SIN_DATO.test(s) ? null : s.slice(0, largo || 160);
  }
  /** Fecha de una celda: "15/3/2008" (con o sin punto final), "2008-03-15" o el número de serie de Excel. */
  function fechaCelda(v) {
    if (v == null || v === '') return null;
    let d = null;
    // Una fecha de Excel con hora trae decimales: la hora no cambia el día (redondear pasaría la tarde al día siguiente).
    if (typeof v === 'number') { if (v > 20000 && v < 80000) d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000); }
    else d = P.parseFecha(String(v).trim().replace(/\s+\d{1,2}:\d{2}.*$/, '').replace(/\.+$/, ''));
    if (!d) return null;
    const a = d.getUTCFullYear();
    return a >= 1950 && a <= new Date().getUTCFullYear() + 1 ? P.fmtFecha(d) : null;
  }
  function numero(v) {
    if (v == null || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  /** La cuenta de Rentas de 12 dígitos con departamento posible (11 a 36), como la valida el inventario. */
  function cuentaDe(v) {
    const c = String(v == null ? '' : v).replace(/\D/g, '');
    return c.length === 12 && Number(c.slice(0, 2)) >= 11 && Number(c.slice(0, 2)) <= 36 ? c : null;
  }
  function dniDe(v) {
    const m = String(v == null ? '' : v).replace(/\./g, '').match(/\d{6,9}/);
    return m ? m[0].replace(/^0+/, '') : null;
  }
  const LECTOR = { expediente: canonExpediente, fecha_ingreso: fechaCelda, resolucion_fecha: fechaCelda, antiguedad: numero, cuenta: cuentaDe, dni: dniDe,
    resolucion_numero: v => { const s = texto(v, 20); return s && /\d/.test(s) ? s.replace(/^0+(?=\d)/, '') : null; } };

  /**
   * Lee la hoja de la planilla de trámites, tal como la da XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true }).
   * Una fila por expediente: si la planilla lo repite, la fila de más abajo completa y corrige a la anterior.
   * @param {Array<Array>} matriz
   * @param {{fecha1904: boolean}} [opciones]   el libro usa el sistema de fechas de 1904
   * @returns {{ filas: object[], descartadas: number, total: number }}
   */
  function filasSIA(matriz, opciones) {
    const filas = matriz || [];
    // Con el sistema de fechas de 1904 el número de serie de Excel cuenta 1462 días menos.
    const corrida = (opciones && opciones.fecha1904) ? v => fechaCelda(typeof v === 'number' ? v + 1462 : v) : fechaCelda;
    const lector = Object.assign({}, LECTOR, { fecha_ingreso: corrida, resolucion_fecha: corrida });
    const norm = v => P.normalizarTexto(v == null ? '' : v);
    // La fila de títulos: la primera (de las veinte de arriba) que tenga las columnas obligatorias.
    let cab = -1;
    for (let i = 0; i < Math.min(filas.length, 20) && cab < 0; i++) {
      const t = (filas[i] || []).map(norm);
      if (OBLIGATORIOS.every(k => CAMPOS[k].some(n => t.includes(n)))) cab = i;
    }
    if (cab < 0) {
      // Qué falta, y qué títulos parecidos hay en las veinte filas de arriba (no solo en la primera).
      const arriba = filas.slice(0, 20).flatMap(f => (f || []).filter(v => v != null && String(v).trim()));
      const nombre = { expediente: 'número de expediente (NRO_EXP_SUAC)', fecha_ingreso: 'fecha de ingreso (FECHA_INGRESO)', antiguedad: 'antigüedad (ANTIGUEDAD)' };
      const faltan = OBLIGATORIOS.filter(k => !arriba.some(v => CAMPOS[k].includes(norm(v)))).map(k => nombre[k]);
      const parecidos = [...new Set(arriba.map(v => String(v).trim().slice(0, 40)).filter(v => /EXP|INGRESO|ANTIG/.test(norm(v))))].slice(0, 8);
      throw new Error('en las primeras 20 filas no hay una fila con los títulos de número de expediente (NRO_EXP_SUAC), fecha de ingreso (FECHA_INGRESO) y antigüedad (ANTIGUEDAD), como en la planilla de trámites del SIA de la UEST'
        + (arriba.length ? `. No encontré: ${faltan.join(', ') || 'los tres en una misma fila'}` + (parecidos.length ? `. Títulos parecidos: ${parecidos.map(v => '«' + v + '»').join(', ')}` : '') : '. Las primeras 20 filas están vacías'));
    }
    const titulos = filas[cab].map(norm);
    const cols = {};
    for (const [campo, nombres] of Object.entries(CAMPOS)) cols[campo] = nombres.flatMap(n => titulos.flatMap((t, j) => t === n ? [j] : []));
    const porExp = new Map();
    let descartadas = 0, total = 0;
    for (const f of filas.slice(cab + 1)) {
      if (!f || !f.some(v => v != null && String(v).trim() !== '')) continue;
      total++;
      const fila = {};
      for (const [campo, js] of Object.entries(cols)) {
        const leer = lector[campo] || texto;
        let valor = null;
        for (const j of js) { valor = leer(f[j]); if (valor != null) break; }
        fila[campo] = valor;
      }
      if (!fila.expediente) { descartadas++; continue; }
      const previa = porExp.get(fila.expediente);
      if (previa) { for (const [k, v] of Object.entries(fila)) if (v != null) previa[k] = v; }
      else porExp.set(fila.expediente, fila);
    }
    return { filas: [...porExp.values()], descartadas, total };
  }

  /** La antigüedad que se puede usar: de 1 a 100 años, como la que se acepta al leer una resolución. */
  const antiguedadUsable = a => Number.isFinite(a) && a >= 1 && a <= 100;
  function estimacion(f, cfg) {
    const a = numero(f.antiguedad), usable = antiguedadUsable(a);
    const pos = usable && f.fecha_ingreso
      ? P.calcularPoseeDesde({ fecha_referencia: f.fecha_ingreso, antiguedad_anios: Math.floor(a), antiguedad_meses: Math.round((a % 1) * 12) })
      : { fecha: null, precision: null };
    const motivo = !f.fecha_ingreso ? 'la planilla no trae la fecha de ingreso del trámite'
      : !usable ? `la planilla no trae una antigüedad que se pueda usar (${a == null ? 'vacía' : a + ' años'})` : null;
    return { fecha: pos.fecha, precision: pos.precision, motivo, elegibilidad: P.evaluarElegibilidad(pos.fecha, cfg) };
  }
  const tipoInmueble = t => { const s = P.normalizarTexto(t); return /^RUR/.test(s) ? 'rural' : /^U/.test(s) ? 'urbano' : null; };
  /**
   * El estado del trámite según la planilla (ESTADO TRAMITE), si no sigue: 'ANULADO', 'ARCHIVADO' o 'SUSPENDIDO' (empieza
   * con ANULAD, ARCHIVAD o SUSPEND, sin importar mayúsculas ni tildes). Cualquier otro estado (INC-Incompleto, OK, vacío)
   * da null.
   */
  function tramiteCerrado(estado) {
    const s = P.normalizarTexto(estado);
    return /^ANULAD/.test(s) ? 'ANULADO' : /^ARCHIVAD/.test(s) ? 'ARCHIVADO' : /^SUSPEND/.test(s) ? 'SUSPENDIDO' : null;
  }

  /**
   * A08 (20/12/2026): el tipo de la resolución leída contra el estado del trámite en la planilla (ESTADO TRAMITE). Si la
   * planilla lo da inscripto o en curso y el texto dice que desestima, o lo da desestimado o suspendido y el texto dice que
   * ordena la inscripción, una de las dos está mal: el motivo para revisar ('tipo_vs_planilla: …'), o null. No cambia el
   * resultado: ataja lo que se le escape a la regla del tipo.
   * @param {string} tipo     el tipo_documento leído (RESOLUCION_DESESTIMA…) o el corto del disco (DESESTIMA…)
   * @param {string} estado   ESTADO TRAMITE de la planilla
   */
  function tipoContraEstado(tipo, estado) {
    const e = P.normalizarTexto(estado), t = String(tipo || '').replace(/^RESOLUCION_/, '');
    if (!e || !t) return null;
    if (t === 'DESESTIMA' && /^(INSCRIPT|INSCRIPCION|EN CURSO|EN TRAMITE|CURSO|TRAMITE)/.test(e))
      return `tipo_vs_planilla: la resolución leída desestima, pero la planilla dice «${String(estado).trim()}»`;
    if (t === 'INSCRIPCION' && /^(DESESTIM|RECHAZ|SUSPEND)/.test(e))
      return `tipo_vs_planilla: la resolución leída ordena la inscripción, pero la planilla dice «${String(estado).trim()}»`;
    return null;
  }

  /**
   * Un expediente de la planilla con la forma de un registro leído, para que el Tablero lo liste, lo ubique, lo cruce
   * con el Padrón y lo cuente igual que a los demás. Va con fuente 'planilla' y tipo PLANILLA_UEST: no es una lectura.
   * Si la planilla da el trámite por anulado, archivado o suspendido, el derivado lleva tramite_cerrado ('ANULADO' |
   * 'ARCHIVADO' | 'SUSPENDIDO'): es el estado en la UEST (PierriCore.estadoUEST), contexto; se evalúa igual que los demás.
   * @param {object} f      fila de filasSIA
   * @param {object} cfg    el criterio de elegibilidad
   * @param {object} tabla  TABLA_CODIGOS (departamentos y pedanías)
   * @param {{archivo, cargado_en}} meta
   */
  function registroDePlanilla(f, cfg, tabla, meta) {
    const m = meta || {}, est = estimacion(f, cfg);
    const fRes = P.parseFecha(f.resolucion_fecha);
    const dec = P.decodificarCuenta(f.cuenta, tabla);
    const nombre = f.iniciador_resolucion || f.iniciador || null;
    const derivado = {
      expediente: f.expediente, tipo_documento: TIPO,
      resolucion_numero: f.resolucion_numero || null, resolucion_fecha: P.fmtFecha(fRes), resolucion_anio: fRes ? fRes.getUTCFullYear() : null,
      cantidad_rogantes: nombre ? 1 : 0, rogante_principal: nombre, rogantes_todos: nombre ? `${nombre} (DNI ${f.dni || '?'})` : null, dni_principal: f.dni || null,
      matriculas: [], titulares_registrales: null,
      posee_desde: P.fmtFecha(est.fecha), posee_desde_precision: est.precision, posee_desde_origen: 'planilla_uest', posesion_criterio: TIPO,
      elegibilidad: est.elegibilidad,
      geo: { cuenta_normalizada: dec.normalizada, dep_codigo: dec.dep_codigo, dep_nombre: dec.dep_nombre, ped_codigo: dec.ped_codigo,
        ped_nombre: dec.ped_nombre || (f.pedania ? String(f.pedania).toUpperCase() : null), origen_ubicacion: dec.valida ? 'cuenta' : f.localidad ? 'texto' : null,
        localidad: f.localidad || null, calle: f.domicilio || null, tipo_inmueble: tipoInmueble(f.tipo_lugar) },
      senales: [], validaciones: [], revisar: false, motivos_revision: [], sin_estimar: est.motivo,
    };
    const cerrado = tramiteCerrado(f.estado);
    if (cerrado) derivado.tramite_cerrado = cerrado;
    return { hash: 'sia:' + f.expediente, archivo: m.archivo || null, cargado_en: m.cargado_en || null, fuente: 'planilla', extraido: null, derivado,
      planilla: { fecha_ingreso: f.fecha_ingreso, antiguedad: numero(f.antiguedad), estado: f.estado || null, etapa: f.etapa || null,
        superficie: f.superficie || null, tipo_lugar: f.tipo_lugar || null, con_resolucion: !!(fRes || f.resolucion_numero) } };
  }

  /**
   * Un expediente de la planilla con la resolución leída en el disco de SIPO (Balta, 17/12/2026): el resultado sale de esa
   * resolución, leída entera por texto y sin controlar, y no de la estimación. Lo demás (el iniciador, la cuenta, el lugar,
   * el número y la fecha de la resolución que registra la planilla, el estado del trámite) sigue siendo de la planilla. Va
   * con fuente 'disco' y el tipo de la resolución; la estimación que reemplaza la deja compararConLeidas en
   * planilla_estimaba, como en una resolución cargada.
   * @param {object} f   fila de filasSIA
   * @param {{f, p, o, t, g, d, h, v}} x   lo publicado de ese expediente (datos/disco_resultados.enc): la fecha de posesión
   *   (aaaa-mm-dd), su precisión y su origen, el tipo corto (INSCRIPCION, RECTIFICA), la página de la fecha y las de la
   *   resolución (desde 0, en el expediente entero) y las reglas con que se miró
   * @returns {object|null}   null si la fecha no sirve o el tipo no fija la posesión
   */
  const TIPOS_DISCO = ['INSCRIPCION', 'RECTIFICA'];
  function registroDelDisco(f, x, cfg, tabla, meta) {
    const pd = x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.f)) ? P.parseFecha(x.f) : null;
    if (!pd || (x.t && !TIPOS_DISCO.includes(x.t))) return null;
    // Una fecha imposible (antes de 1900 o en el futuro) es un error de lectura: no da el resultado, queda la estimación.
    const hoy = new Date(), hoyU = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
    if (pd.getUTCFullYear() < 1900 || pd.getTime() > hoyU) return null;
    const r = registroDePlanilla(f, cfg, tabla, meta), d = r.derivado, pl = r.planilla, ent = n => (Number.isInteger(n) && n >= 0 ? n : null);
    Object.assign(d, { tipo_documento: 'RESOLUCION_' + (x.t || 'INSCRIPCION'), posee_desde: P.fmtFecha(pd), posee_desde_precision: ['fecha', 'mes', 'anio'].includes(x.p) ? x.p : 'fecha',
      posee_desde_origen: x.o === 'antiguedad_y_referencia' ? x.o : 'fecha_inicio_declarada', posesion_criterio: x.ia ? 'DISCO_SIPO_IA' : 'DISCO_SIPO', elegibilidad: P.evaluarElegibilidad(pd, cfg) });
    delete d.sin_estimar;
    // Nadie declara al ingresar una posesión que empieza después, ni la resolución reconoce una posterior a ella: con dudas.
    const fi = P.parseFecha(f.fecha_ingreso), fr = P.parseFecha(f.resolucion_fecha);
    d.motivos_revision = d.motivos_revision || [];
    if (fi && pd > fi) d.motivos_revision.push(`posesion_vs_ingreso: posee desde ${P.fmtFecha(pd)} pero el trámite ingresó el ${P.fmtFecha(fi)} (planilla)`);
    if (fr && pd > fr) d.motivos_revision.push(`posesion_vs_resolucion: posee desde ${P.fmtFecha(pd)} pero la resolución es del ${P.fmtFecha(fr)} (planilla)`);
    // disco-9: la resolución leída cuenta la antigüedad a una fecha posterior a ella misma (un dígito mal leído).
    { const tc = tipoContraEstado(x.t || 'INSCRIPCION', f.estado); if (tc) d.motivos_revision.push(tc); }
    if (x.r) d.motivos_revision.push('fecha_referencia_vs_resolucion: la antigüedad se cuenta a una fecha posterior a la de la resolución (disco)');
    // La doble lectura con IA (Balta, 21/12/2026): la IA volvió a leer la resolución que el texto leyó entera. Coincide (la
    // misma fecha en año y mes, y el mismo resultado por el criterio, como compararLecturas) → controlada con IA; si no, con
    // dudas hasta que alguien elija en la ficha cuál vale. El control queda como el de «Controlar con IA» (control_ia).
    const ci = !x.ia && x.c && typeof x.c === 'object' ? controlDelDisco(d, x.c, cfg) : null;
    if (ci && !ci.coincide) d.motivos_revision.push('texto e IA no coinciden en ' + ci.diferencias.map(z => z.campo).join(', '));
    if (d.motivos_revision.length) d.revisar = true;
    return { hash: 'disco:' + f.expediente, archivo: null, fuente: 'disco', extraido: null, derivado: d, control_ia: ci || undefined,
      disco: Object.assign({ global: ent(x.g), desde: ent(x.d), hasta: ent(x.h), v: x.v || null }, x.ia ? { ia: true } : {}),
      en_planilla: { fecha_ingreso: pl.fecha_ingreso || null, antiguedad: pl.antiguedad, estado: pl.estado, etapa: pl.etapa, con_resolucion: pl.con_resolucion } };
  }

  /**
   * El control con IA de una resolución leída por texto en el disco: { en, coincide, diferencias, texto, ia, disco: true },
   * con la misma forma que lo que deja «Controlar con IA» (la ficha muestra las dos lecturas y deja elegir cuál vale).
   * c: { f, p, g, e } (la fecha que leyó la IA, su precisión, su página y cuándo).
   */
  function controlDelDisco(d, c, cfg) {
    const pc = /^\d{4}-\d{2}-\d{2}$/.test(String(c.f)) ? P.parseFecha(c.f) : null;
    const di = Object.assign({}, d, { posee_desde: pc ? P.fmtFecha(pc) : null, posee_desde_precision: ['fecha', 'mes', 'anio'].includes(c.p) ? c.p : 'fecha',
      elegibilidad: P.evaluarElegibilidad(pc, cfg), revisar: false });
    const clase = x => P.clasificar(x).replace('_BORDE', '');
    const lado = x => ({ posee_desde: x.posee_desde || null, precision: x.posee_desde_precision || null, clasificacion: P.clasificar(x), expediente: x.expediente || null,
      tipo_documento: x.tipo_documento || null, cuenta: (x.geo && x.geo.cuenta_normalizada) || null });
    const diferencias = [];
    if (String(d.posee_desde || '').slice(0, 7) !== String(di.posee_desde || '').slice(0, 7)) diferencias.push({ campo: 'posee_desde', a: d.posee_desde || '', b: di.posee_desde || '' });
    if (clase(Object.assign({}, d, { revisar: false })) !== clase(di)) diferencias.push({ campo: 'clasificacion', a: P.clasificar(d), b: P.clasificar(di) });
    return { en: c.e || null, coincide: !diferencias.length, diferencias, texto: lado(d), ia: Object.assign(lado(di), { pagina: Number.isInteger(c.g) ? c.g : null }), disco: true };
  }

  /**
   * Un expediente de la planilla con la fecha DECLARADA en la declaración jurada, leída por texto en el disco de SIPO (Balta,
   * 21/12/2026: «que todos los datos se lean de los archivos»): reemplaza a la estimación cuando no hay resolución leída
   * (ni cargada ni del disco). Es lo que dice quien inicia el trámite, no lo que fijó la resolución: sigue siendo un
   * registro de la planilla (fuente 'planilla', los datos del trámite son de la planilla) con la fecha de la declaración
   * (posesion_criterio 'DDJJ_DISCO') y r.ddjj: las páginas, la regla y lo que estimaba la planilla.
   * @param {object} f   fila de filasSIA
   * @param {{f, p, o, g, j, k, v}} x   lo publicado de ese expediente (datos/disco_ddjj.enc): la fecha (aaaa-mm-dd), su
   *   precisión, su origen, la página de la frase y la de la declaración (desde 0, en el expediente entero), la regla y la versión
   * @returns {object|null}   null si la fecha no sirve (antes de 1900 o en el futuro)
   */
  function registroDeDdjj(f, x, cfg, tabla, meta) {
    const pd = x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.f)) ? P.parseFecha(x.f) : null;
    if (!pd) return null;
    const hoy = new Date(), hoyU = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
    if (pd.getUTCFullYear() < 1900 || pd.getTime() > hoyU) return null;
    const r = registroDePlanilla(f, cfg, tabla, meta), d = r.derivado, ent = n => (Number.isInteger(n) && n >= 0 ? n : null);
    const estimaba = { posee_desde: d.posee_desde, clasificacion: P.clasificar(d) };
    Object.assign(d, { posee_desde: P.fmtFecha(pd), posee_desde_precision: ['fecha', 'mes', 'anio'].includes(x.p) ? x.p : 'anio', posee_desde_origen: 'ddjj',
      posesion_criterio: 'DDJJ_DISCO', elegibilidad: P.evaluarElegibilidad(pd, cfg) });
    delete d.sin_estimar;
    const c = P.clasificar(d);
    estimaba.coincide = estimaba.clasificacion === 'SIN_DATO' ? null : c.startsWith('ELEGIBLE') === estimaba.clasificacion.startsWith('ELEGIBLE');
    // Nadie declara al iniciar el trámite una posesión que empieza después: con dudas.
    const fi = P.parseFecha(f.fecha_ingreso);
    if (fi && pd > fi) { d.motivos_revision.push(`posesion_vs_ingreso: declara poseer desde ${P.fmtFecha(pd)} pero el trámite ingresó el ${P.fmtFecha(fi)} (planilla)`); d.revisar = true; }
    r.ddjj = { global: ent(x.g), pagina: ent(x.j), regla: x.k || null, v: x.v || null, estimaba };
    return r;
  }

  /**
   * La muestra al azar para medir la planilla: 1 de cada 200 expedientes, elegidos con una cuenta fija sobre el número
   * de expediente (FNV-1a de 32 bits sobre el número canónico; entra si el resto de dividir por 200 es cero). No se guarda nada:
   * el mismo expediente cae siempre en la muestra o fuera de ella, en cualquier computadora. Como no depende de si es del
   * borde ni de lo que se leyó primero, el acierto en la muestra no está sesgado como el de todo lo leído.
   * @param {string} expediente   el número tal como viene (se pasa a la forma canónica)
   */
  const MUESTRA_CADA = 200;
  function enMuestra(expediente) {
    const e = canonExpediente(expediente); if (!e) return false;
    let h = 0x811c9dc5;   // FNV-1a: por cada carácter, h = (h xor carácter) × el primo de FNV (2^24 + 2^8 + 0x93)
    for (let i = 0; i < e.length; i++) { h ^= e.charCodeAt(i); h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0; }
    return h % MUESTRA_CADA === 0;
  }

  /**
   * Cuánto acierta la planilla: para cada resolución leída (válida, que se puede evaluar) cuyo expediente está en la
   * planilla, compara si entra o no según la lectura y según la estimación. Deja en el registro leído lo que estimaba
   * la planilla (r.planilla_estimaba) y devuelve el resumen, con la misma cuenta hecha solo sobre la muestra al azar
   * (muestra: cuántos expedientes de la planilla caen en ella, cuántos tienen la resolución leída y cuántos coinciden).
   * @param {object[]} registros   los leídos, ya con su clasificación final (revisiones aplicadas)
   * @param {Map} porExp           expediente canónico → fila de la planilla
   */
  function compararConLeidas(registros, porExp, cfg, tabla) {
    const out = { comparadas: 0, coinciden: 0, sin_comparar: 0, diferencia_mediana_anios: null, hasta_un_anio: 0,
      muestra: { expedientes: 0, leidas: 0, comparadas: 0, coinciden: 0 } };
    const difs = [], M = out.muestra;
    for (const e of porExp.keys()) if (enMuestra(e)) M.expedientes++;
    for (const r of registros || []) {
      if (!r.derivado || r.repetido_de || r.error || r.fuente === 'planilla' || !r.derivado.tipo_documento) continue;
      if (P.clasificar(r.derivado) === 'NO_APLICA') continue;
      const f = porExp.get(canonExpediente(r.derivado.expediente)); if (!f) continue;
      const x = compararUna(r.derivado, f, cfg, tabla), m = x.en_muestra;
      r.planilla_estimaba = { posee_desde: x.posee_planilla, clasificacion: x.c2, coincide: x.coincide, fecha_ingreso: f.fecha_ingreso, antiguedad: numero(f.antiguedad), en_muestra: m };
      if (m) M.leidas++;
      if (!x.evaluables) { out.sin_comparar++; continue; }
      out.comparadas++; if (x.coincide) out.coinciden++;
      if (m) { M.comparadas++; if (x.coincide) M.coinciden++; }
      if (x.dif != null) { const d = Math.abs(x.dif); difs.push(d); if (d <= 1) out.hasta_un_anio++; }
    }
    if (difs.length) { difs.sort((a, b) => a - b); out.diferencia_mediana_anios = difs[Math.floor(difs.length / 2)]; }
    return out;
  }
  /**
   * Una lectura (el derivado, con su clasificación) contra la estimación de la planilla para ese expediente: lo mismo en
   * compararConLeidas (los PDF cargados) y en compararConDisco (lo leído por texto en el disco). Se mide la estimación de
   * la posesión, también si la planilla da el trámite por anulado, archivado o suspendido.
   * @returns {{ c1, c2, evaluables: boolean, coincide: ?boolean, dif: ?number, posee_planilla, en_muestra: boolean }}
   *   dif: el año de la planilla menos el de la lectura (con signo: negativo, la planilla más vieja)
   */
  function compararUna(d, f, cfg, tabla) {
    const c1 = P.clasificar(d);
    const e = registroDePlanilla(f, cfg, tabla).derivado;
    const c2 = P.clasificar(e);
    const evaluables = !/^(SIN_DATO|REVISAR|NO_APLICA)$/.test(c1) && c2 !== 'SIN_DATO';
    const dif = Number(String(e.posee_desde).slice(0, 4)) - Number(String(d.posee_desde).slice(0, 4));
    return { c1, c2, evaluables, coincide: evaluables ? c1.startsWith('ELEGIBLE') === c2.startsWith('ELEGIBLE') : null,
      dif: Number.isFinite(dif) ? dif : null, posee_planilla: e.posee_desde, en_muestra: enMuestra(f.expediente) };
  }
  /**
   * Los tramos de la diferencia en años (la planilla menos la resolución): lado 'vieja' (la planilla da una posesión más
   * antigua), 'igual' o 'nueva', de [desde, hasta] años.
   */
  const TRAMOS_DIFERENCIA = Object.freeze([['vieja', 11, Infinity, 'más de 10'], ['vieja', 6, 10, '6 a 10'], ['vieja', 3, 5, '3 a 5'], ['vieja', 1, 2, '1 a 2'],
    ['igual', 0, 0, 'igual año'], ['nueva', 1, 2, '1 a 2'], ['nueva', 3, 5, '3 a 5'], ['nueva', 6, 10, '6 a 10'], ['nueva', 11, Infinity, 'más de 10']]);
  const medidaDisco = () => ({ comparadas: 0, coinciden: 0, borde: { comparadas: 0, coinciden: 0 }, cambia: { planilla_elegible: 0, planilla_no_elegible: 0 },
    mediana: null, tramos: TRAMOS_DIFERENCIA.map(([lado, , , t]) => ({ lado, t, n: 0 })), difs: [] });
  /**
   * Cuánto acierta la planilla contra lo leído por texto en el disco de SIPO (pierri_disco.js, posesionesLeidas: la
   * resolución leída entera, que evalúa la posesión, con la fecha leída; leída por texto y sin controlar). Las mismas
   * cuentas que compararConLeidas, con el criterio configurado, en dos números juntos: la muestra al azar (enMuestra) y
   * todo lo leído (que no es al azar). Además, de lo comparado: el borde (si el criterio tiene margen), los que cambian de
   * lado del corte en cada dirección, la mediana de la diferencia en años con signo y su reparto en tramos. No toca ningún
   * resultado del Tablero.
   * @param {Array<{expediente, tipo, posesion}>} lecturas   posesionesLeidas(registros).lecturas
   * @param {Map} porExp   expediente canónico → fila de la planilla
   * @returns {{ lecturas, sin_planilla, sin_estimar, margen, todo, muestra, cambian: Array<{expediente, de, en_muestra}> }}
   *   todo y muestra: { comparadas, coinciden, borde: {comparadas, coinciden}, cambia: {planilla_elegible, planilla_no_elegible},
   *   mediana, tramos: [{lado, t, n}] }; muestra además { expedientes, leidas } · cambian[].de: lo que decía la planilla
   */
  function compararConDisco(lecturas, porExp, cfg, tabla) {
    const out = { lecturas: 0, sin_planilla: 0, sin_estimar: 0, margen: Object.assign({}, P.CONFIG_DEFAULT, cfg || {}).margenBordeMeses,
      todo: medidaDisco(), muestra: Object.assign(medidaDisco(), { expedientes: 0, leidas: 0 }), cambian: [] };
    for (const e of porExp.keys()) if (enMuestra(e)) out.muestra.expedientes++;
    for (const l of lecturas || []) {
      const e = canonExpediente(l && l.expediente), pd = e ? P.calcularPoseeDesde(l.posesion) : null;
      if (!pd || !pd.fecha) continue;
      out.lecturas++;
      const f = porExp.get(e); if (!f) { out.sin_planilla++; continue; }
      const d = { expediente: e, tipo_documento: l.tipo ? 'RESOLUCION_' + l.tipo : 'RESOLUCION_INSCRIPCION', posee_desde: P.fmtFecha(pd.fecha),
        posee_desde_precision: pd.precision, elegibilidad: P.evaluarElegibilidad(pd.fecha, cfg) };
      const x = compararUna(d, f, cfg, tabla);
      if (x.en_muestra) out.muestra.leidas++;
      if (!x.evaluables) { out.sin_estimar++; continue; }
      const borde = x.c1.endsWith('_BORDE') || x.c2.endsWith('_BORDE'), de = x.c2.startsWith('ELEGIBLE') ? 'planilla_elegible' : 'planilla_no_elegible';
      for (const M of x.en_muestra ? [out.todo, out.muestra] : [out.todo]) {
        M.comparadas++; if (x.coincide) M.coinciden++;
        if (borde) { M.borde.comparadas++; if (x.coincide) M.borde.coinciden++; }
        if (!x.coincide) M.cambia[de]++;
        if (x.dif != null) {
          M.difs.push(x.dif);
          const lado = x.dif < 0 ? 'vieja' : x.dif > 0 ? 'nueva' : 'igual', a = Math.abs(x.dif);
          const k = TRAMOS_DIFERENCIA.findIndex(([l2, desde, hasta]) => l2 === lado && a >= desde && a <= hasta);
          if (k >= 0) M.tramos[k].n++;
        }
      }
      if (!x.coincide) out.cambian.push({ expediente: e, de, en_muestra: x.en_muestra });
    }
    for (const M of [out.todo, out.muestra]) {
      if (M.difs.length) { M.difs.sort((a, b) => a - b); M.mediana = M.difs[Math.floor(M.difs.length / 2)]; }
      delete M.difs;
    }
    return out;
  }

  /**
   * Después de cruzar con el Padrón: en un trámite que la planilla no registra con resolución no hay año de resolución
   * para controlar el del diario. Una anotación anterior al año de ingreso del trámite no puede ser de ese trámite: queda
   * ambigua, para mirarla a mano.
   */
  function controlarCruce(registros) {
    for (const r of registros || []) {
      const d = r.derivado, i = d && d.inscripcion, ingreso = r.planilla && r.planilla.fecha_ingreso;
      if (!i || !i.anio_diario || !ingreso || d.resolucion_anio) continue;
      if (Number(i.anio_diario) >= Number(String(ingreso).slice(0, 4))) continue;
      const amb = { estado: 'AMBIGUO', origen: 'padron', confianza: 'anio_incompatible',
        candidatas: [{ nro_unico: i.nro_unico, diario: i.diario, anio: i.anio_diario, estado: i.estado }] };
      r.inscripcion = amb; d.inscripcion = amb;
    }
  }

  return { TIPO, canonExpediente, CAMPOS, filasSIA, registroDePlanilla, registroDelDisco, registroDeDdjj, tramiteCerrado, tipoContraEstado, compararConLeidas, compararConDisco, TRAMOS_DIFERENCIA, controlarCruce, enMuestra, MUESTRA_CADA };
});

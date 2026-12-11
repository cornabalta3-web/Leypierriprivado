#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — expedientes inventados para las pruebas
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/generar_expedientes.js — arma PDF de expedientes INVENTADOS, de unas 43 fojas, para probar el modo expediente
 * y el diagnóstico del disco (docs/DISENO_embudo_disco.md §3.4, §6 y §10.2) sin tener el disco y sin datos de nadie.
 * Todo es inventado: los nombres (PRUEBA, INVENTADO…), los DNI, las cuentas, los expedientes (0535-19xxxx/aaaa) y el
 * texto de las resoluciones. Cada foja es una imagen (PNG hecho con zlib, o JPEG) con o sin capa de texto invisible,
 * como el OCR de un escáner; hay también fojas en blanco, fojas solo de texto y archivos que no se pueden abrir.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/generar_expedientes.js --salida C:\pruebas\disco                 los casos fijos (unos 25 archivos)
 *   node pruebas/generar_expedientes.js --salida C:\pruebas\disco --cantidad 200  200 archivos que mezclan los casos
 *   además: --semilla 7 (la misma semilla da los mismos archivos) · --ppp 40 (resolución de las imágenes; 150 pesa más)
 *           --primero 500 (los expedientes arrancan en 0535-190500: para juntar dos carpetas sin repetir expedientes)
 *           --por-pagina (como la entrega de SIPO: EXPEDIENTES\<expediente>\0001_FrenteColor-1-1.pdf…, un PDF por cara, los
 *           dorsos casi todos en blanco, uno de cada cinco expedientes en un solo PDF y el kit de descarga en la raíz; con
 *           --cantidad, son expedientes y no archivos) · --sin-prefijo (con --por-pagina: los nombres sin el 0001_)
 *           --documentos (más documentos con fecha: facturas de un servicio, cesiones con la fecha en letras, actas de
 *           constatación, tasas municipales, certificados de domicilio, uno de cada tres con el OCR sucio en las fechas;
 *           el manifiesto trae la verdad de cada uno: tipo, página, fechas y rol. Sale de otra cuenta al azar: lo demás
 *           sale igual que sin la opción)
 *
 * Deja en la carpeta manifiesto.json, con la verdad de cada archivo: el caso, el expediente, las páginas de la
 * resolución, de la declaración jurada, de los documentos con fecha… Las páginas se cuentan desde 1. La carpeta no
 * puede estar adentro del repositorio: los PDF no se commitean, ni siquiera inventados.
 *
 * Como módulo: generar({ salida, cantidad, semilla, ppp, primero }) → el manifiesto. Lo usan pruebas/prueba_modo_expediente.js,
 * pruebas/medir_diagnostico.js y pruebas/prueba_panel_disco.js.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { PDFDocument, StandardFonts, PDFRawStream, TextRenderingMode, setTextRenderingMode, pushGraphicsState,
  popGraphicsState, concatTransformationMatrix, drawObject, degrees } = require('pdf-lib');

const REPO = path.resolve(__dirname, '..');

// Los ocho casos del §10.2 y los que se agregan. El caso dice qué tiene el expediente; el manifiesto dice dónde.
const CASOS = {
  RES_FINAL: 'la resolución al final',
  RES_MEDIO: 'la resolución en el medio',
  CEDULA: 'la resolución y una cédula que la transcribe',
  SIN_RES: 'sin resolución',
  NOTA_ART1: 'sin resolución, con una nota que cita el artículo 1° de la Ley 24.374',
  RES_SIN_OCR: 'la resolución sin OCR (el resto con OCR)',
  SOLO_IMAGEN: 'solo imágenes, sin ninguna capa de texto',
  SOLO_RES_OCR: 'solo la resolución con OCR',
  // además de los ocho
  SOLO_CEDULA: 'sin resolución, solo una cédula que la transcribe',
  CON_TRAMITE: 'una resolución de trámite antes de la que ordena la inscripción',
  DESESTIMA: 'la resolución desestima',
  RES_TRES_PAGINAS: 'la resolución en tres páginas, con el PROTOCOLÍCESE en la última',
  RES_DORSO: 'la resolución con un dorso en blanco en el medio',
  PARTIDO: 'un expediente partido en dos archivos',
  // expedientes cortos: la resolución cae en el primer tercio y nombra la declaración jurada en los considerandos
  RES_CORTA: 'expediente corto: la resolución en el primer tercio, y la declaración jurada después',
  RES_CORTA_SIN_DJ: 'expediente corto: la resolución en el primer tercio, y la declaración jurada sin texto',
  // archivos que no se pueden leer
  DANADO: 'PDF dañado', CON_CLAVE: 'PDF con contraseña', VACIO: 'archivo vacío', NO_PDF: 'no es un PDF', TRUNCADO: 'PDF cortado a la mitad',
};
const OCHO = ['RES_FINAL', 'RES_MEDIO', 'CEDULA', 'SIN_RES', 'NOTA_ART1', 'RES_SIN_OCR', 'SOLO_IMAGEN', 'SOLO_RES_OCR'];
const EXTRAS = ['SOLO_CEDULA', 'CON_TRAMITE', 'DESESTIMA', 'RES_TRES_PAGINAS', 'RES_DORSO'];
// Solo entre los casos fijos, al final y con su propia cuenta al azar: lo demás sale igual que antes de agregarlos.
const CORTAS = ['RES_CORTA', 'RES_CORTA_SIN_DJ'];
// Cuánto pesa cada caso en la mezcla de --cantidad (sobre 100). Lo raro, raro.
const PESOS = { RES_FINAL: 30, RES_MEDIO: 4, CEDULA: 5, CON_TRAMITE: 4, DESESTIMA: 2, RES_SIN_OCR: 3, SOLO_RES_OCR: 2,
  RES_TRES_PAGINAS: 4, RES_DORSO: 2, SIN_RES: 22, NOTA_ART1: 3, SOLO_CEDULA: 2, SOLO_IMAGEN: 17 };

// ───────────────────────────── Azar con semilla ─────────────────────────────
/** mulberry32: el mismo número de semilla da siempre los mismos archivos. */
function azar(semilla) {
  let a = semilla >>> 0;
  const r = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.entero = (d, h) => d + Math.floor(r() * (h - d + 1));
  r.uno = lista => lista[Math.floor(r() * lista.length)];
  r.si = p => r() < p;
  r.hex = n => { let s = ''; for (let i = 0; i < n; i++) s += '0123456789abcdef'[Math.floor(r() * 16)]; return s; };
  return r;
}

// ───────────────────────────── Imágenes: PNG con zlib y JPEG mínimo ─────────────────────────────
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) { let c = 0xFFFFFFFF; for (const b of buf) c = TABLA_CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/** Un PNG en grises de 8 bits: firma, IHDR, IDAT (zlib) e IEND. `px` trae ancho × alto bytes. */
function pngGris(ancho, alto, px) {
  const filas = Buffer.alloc((ancho + 1) * alto);
  for (let y = 0; y < alto; y++) { filas[y * (ancho + 1)] = 0; px.copy(filas, y * (ancho + 1) + 1, y * ancho, (y + 1) * ancho); }
  const idat = zlib.deflateSync(filas, { level: 9 });
  const trozo = (tipo, datos) => {
    const cab = Buffer.alloc(8); cab.writeUInt32BE(datos.length, 0); cab.write(tipo, 4, 'latin1');
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([cab.subarray(4), datos])), 0);
    return Buffer.concat([cab, datos, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(ancho, 0); ihdr.writeUInt32BE(alto, 4); ihdr[8] = 8; ihdr[9] = 0;
  return { png: Buffer.concat([Buffer.from('89504E470D0A1A0A', 'hex'), trozo('IHDR', ihdr), trozo('IDAT', idat), trozo('IEND', Buffer.alloc(0))]), idat };
}
/**
 * Un JPEG en grises, de línea base, con un solo valor por bloque de 8 × 8 (solo el coeficiente de continua). Alcanza
 * para que el PDF tenga páginas DCTDecode de verdad, sin librerías. ancho y alto, múltiplos de 8.
 */
function jpegGris(ancho, alto, valorBloque) {
  const cuentasDC = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], valoresDC = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  // Códigos de Huffman canónicos a partir de las cuentas por largo (la tabla estándar de luminancia para la continua).
  const codDC = [], largoDC = [];
  { let cod = 0, k = 0; for (let l = 1; l <= 16; l++) { for (let i = 0; i < cuentasDC[l - 1]; i++) { codDC[valoresDC[k]] = cod++; largoDC[valoresDC[k]] = l; k++; } cod <<= 1; } }
  const datos = []; let acu = 0, nb = 0;
  const poner = (cod, largo) => {
    for (let i = largo - 1; i >= 0; i--) {
      acu = (acu << 1) | ((cod >> i) & 1);
      if (++nb === 8) { datos.push(acu); if (acu === 0xFF) datos.push(0); acu = 0; nb = 0; }
    }
  };
  let previo = 0;
  for (let by = 0; by < alto / 8; by++) for (let bx = 0; bx < ancho / 8; bx++) {
    // Con el divisor de cuantización 8, el coeficiente cuantizado es el promedio del bloque menos 128.
    const q = Math.max(-127, Math.min(127, Math.round(valorBloque(bx, by) - 128)));
    const dif = q - previo; previo = q;
    const cat = dif === 0 ? 0 : Math.floor(Math.log2(Math.abs(dif))) + 1;
    poner(codDC[cat], largoDC[cat]);
    if (cat) poner(dif > 0 ? dif : dif + (1 << cat) - 1, cat);
    poner(0, 1);   // fin de bloque: la tabla de alterna tiene un solo código, «0»
  }
  if (nb) poner((1 << (8 - nb)) - 1, 8 - nb);
  const seg = (marca, cuerpo) => { const b = Buffer.alloc(4); b[0] = 0xFF; b[1] = marca; b.writeUInt16BE(cuerpo.length + 2, 2); return Buffer.concat([b, Buffer.from(cuerpo)]); };
  const cuant = [0, 8].concat(new Array(63).fill(1));
  const sof = [8, alto >> 8, alto & 255, ancho >> 8, ancho & 255, 1, 1, 0x11, 0];
  return Buffer.concat([Buffer.from([0xFF, 0xD8]),
    seg(0xE0, [0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    seg(0xDB, cuant), seg(0xC0, sof),
    seg(0xC4, [0x00].concat(cuentasDC, valoresDC)),
    seg(0xC4, [0x10, 1].concat(new Array(15).fill(0), [0x00])),
    seg(0xDA, [1, 1, 0x00, 0, 63, 0]),
    Buffer.from(datos), Buffer.from([0xFF, 0xD9])]);
}
/** Medidas de una foja A4 a `ppp` puntos por pulgada, redondeadas a múltiplos de 8 (por los bloques del JPEG). */
function medidas(ppp) { return [8 * Math.ceil(8.27 * ppp / 8), 8 * Math.ceil(11.69 * ppp / 8)]; }
/** Una foja escaneada inventada: fondo de papel, renglones de manchas oscuras y algo de ruido. En blanco, sin renglones. */
function pixelesFoja(ancho, alto, r, enBlanco) {
  const px = Buffer.alloc(ancho * alto);
  for (let i = 0; i < px.length; i++) px[i] = 238 + (i % 7);
  if (!enBlanco) {
    const alto_renglon = Math.max(3, Math.round(alto / 70)), paso = alto_renglon * 2;
    for (let y0 = Math.round(alto * 0.08); y0 < alto * 0.92; y0 += paso) {
      let x = Math.round(ancho * 0.12);
      while (x < ancho * 0.9) {
        const largo = r.entero(4, Math.max(5, Math.round(ancho / 12)));
        const tinta = r.entero(40, 110);
        for (let y = y0; y < y0 + alto_renglon; y++) for (let k = x; k < Math.min(x + largo, ancho); k++) px[y * ancho + k] = tinta;
        x += largo + r.entero(2, 6);
      }
    }
  }
  const ruido = enBlanco ? 0.001 : 0.03;
  for (let i = 0; i < px.length; i++) if (r() < ruido) px[i] = r.entero(0, 255);
  return px;
}
function bloquesFoja(anchoB, altoB, r, enBlanco) {
  const v = [];
  for (let by = 0; by < altoB; by++) {
    const renglon = !enBlanco && by > altoB * 0.08 && by < altoB * 0.92 && by % 3 === 0;
    for (let bx = 0; bx < anchoB; bx++) {
      const dentro = bx > anchoB * 0.12 && bx < anchoB * 0.9;
      v.push(renglon && dentro && r.si(0.65) ? r.entero(110, 170) : 236 + r.entero(-4, 4));
    }
  }
  return (bx, by) => v[by * anchoB + bx];
}
/** El juego de imágenes de una corrida: fojas escaneadas y en blanco, en PNG y en JPEG. Se reparten entre los archivos. */
function armarImagenes(r, ppp) {
  const [ancho, alto] = medidas(ppp);
  const png = enBlanco => { const { idat } = pngGris(ancho, alto, pixelesFoja(ancho, alto, r, enBlanco)); return { tipo: 'png', ancho, alto, idat }; };
  const jpg = enBlanco => ({ tipo: 'jpg', ancho, alto, bytes: jpegGris(ancho, alto, bloquesFoja(ancho / 8, alto / 8, r, enBlanco)) });
  const I = { png: { foja: [], blanco: [] }, jpg: { foja: [], blanco: [] } };
  for (let i = 0; i < 10; i++) I.png.foja.push(png(false));
  for (let i = 0; i < 2; i++) I.png.blanco.push(png(true));
  for (let i = 0; i < 6; i++) I.jpg.foja.push(jpg(false));
  I.jpg.blanco.push(jpg(true));
  return I;
}

// ───────────────────────────── Datos inventados ─────────────────────────────
const NOMBRES_F = ['ANA', 'MARÍA', 'LUCÍA', 'SOFÍA', 'ELENA', 'ROSA', 'CLARA', 'JULIA'];
const NOMBRES_M = ['JUAN', 'PEDRO', 'LUIS', 'CARLOS', 'JORGE', 'MARTÍN', 'RAÚL', 'DIEGO'];
const APELLIDOS = ['PRUEBA', 'INVENTADO', 'FICTICIO', 'EJEMPLO', 'SIMULADO', 'IMAGINARIO', 'SUPUESTO', 'MODELO'];
const LUGARES = ['Villa Ejemplo', 'Pueblo Ficticio', 'Colonia Inventada', 'San Prueba', 'Paraje Simulado'];
const CALLES = ['calle Falsa', 'calle Inventada', 'pasaje Ficticio', 'calle Sin Nombre', 'avenida de Prueba'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES3 = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const NUMEROS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece',
  'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés',
  'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve', 'treinta'];
const dos = n => String(n).padStart(2, '0');
/** 1 a 31 y los años de 1900 a 2099, en letras, como en una escritura: «mil novecientos noventa y ocho». */
const DECENAS = { 30: 'treinta', 40: 'cuarenta', 50: 'cincuenta', 60: 'sesenta', 70: 'setenta', 80: 'ochenta', 90: 'noventa' };
function menorDeCien(x) {
  if (x <= 30) return x === 21 ? 'veintiuno' : NUMEROS[x] || (x === 31 ? 'treinta y uno' : '');
  const dec = Math.floor(x / 10) * 10, u = x % 10;
  return DECENAS[dec] + (u ? ' y ' + (u === 1 ? 'uno' : NUMEROS[u]) : '');
}
function enLetras(x) {
  if (x < 100) return x === 31 ? 'treinta y uno' : menorDeCien(x);
  const base = x >= 2000 ? 'dos mil' : 'mil novecientos', resto = x >= 2000 ? x - 2000 : x - 1900;
  return resto ? base + ' ' + menorDeCien(resto) : base;
}
/** El OCR sucio, solo en las fechas: un 0 leído O, un 1 leído l, y la m de un mes leída rn. La verdad no cambia. */
function ensuciar(texto, r) {
  return texto.replace(/\d{1,2}\/\d{1,2}\/\d{4}/g, f => (r.si(0.5) ? f.replace(/0/g, 'O').replace(/1/, 'l') : f))
    .replace(/\b(marzo|mayo|noviembre|diciembre|septiembre)\b/g, m => (r.si(0.5) ? m.replace('m', 'rn') : m));
}
const fechaTexto = f => `${dos(f.d)}/${dos(f.m)}/${f.a}`;
const fechaIso = f => `${f.a}-${dos(f.m)}-${dos(f.d)}`;
function persona(r) {
  const fem = r.si(0.5);
  return { fem, nombre: `${r.uno(fem ? NOMBRES_F : NOMBRES_M)} ${r.uno(APELLIDOS)}`, dni: String(r.entero(10000000, 49999999)) };
}
const conPuntos = dni => dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Todo lo inventado de un expediente: el iniciador, el inmueble, la resolución y las fechas. */
function datosExpediente(r, i) {
  const anio = r.entero(2004, 2012), p = persona(r);
  const ingreso = { d: r.entero(1, 28), m: r.entero(1, 12), a: anio };
  const anios = r.entero(3, 40);
  const res = { d: r.entero(1, 28), m: r.entero(1, 12), a: Math.min(anio + r.entero(1, 4), 2025) };
  const cuil = `${p.fem ? 27 : 20}-${p.dni}-${r.entero(0, 9)}`;
  return {
    exp: `0535-${190000 + i}/${anio}`, archivoExp: `0535-${190000 + i}-${anio}`, anio, ...p, cuil,
    calle: r.uno(CALLES), puerta: r.entero(10, 2999), barrio: r.uno(['Centro', 'Norte', 'Las Prueba', 'El Ejemplo']),
    localidad: r.uno(LUGARES), pedania: r.uno(['Ficticia', 'Inventada']), departamento: r.uno(['Ejemplo', 'Simulado']),
    matricula: String(r.entero(100000, 999999)),
    cuenta: `${r.entero(11, 36)}-${dos(r.entero(1, 9))}-${r.entero(1000000, 9999999)}/${r.entero(0, 9)}`,
    ingreso, anios, aniosEnLetras: r.si(0.5) && anios <= 30, ddjjDesde: r.si(0.5) ? { a: anio - anios } : { d: r.entero(1, 28), m: r.entero(1, 12), a: anio - anios },
    res, resNumero: String(r.entero(1, 2999)), tramNumero: String(r.entero(1, 2999)),
    testigos: [persona(r), persona(r)], vendedor: persona(r),
  };
}

// ───────────────────────────── El texto de cada foja ─────────────────────────────
// Frases de relleno de un expediente: no dicen nada que el lector busque (ni ORDENAR, ni RESUELVE, ni fechas).
const FRASES = [
  'Se agrega a las presentes actuaciones la documentación acompañada por el interesado.',
  'Pase a la Unidad Ejecutora para su conocimiento y prosecución del trámite.',
  'Se deja constancia de que el inmueble se encuentra edificado y habitado por el interesado.',
  'Se adjunta el informe de dominio expedido por el Registro General de la Provincia.',
  'Se solicita la remisión del plano de mensura visado por la repartición técnica.',
  'Cumplido, vuelva a la oficina de origen.',
  'Atento lo informado, prosiga el trámite según su estado.',
  'El agrimensor actuante acompaña la mensura y la planilla de superficies.',
  'Se verificó la existencia de mejoras y de cerco perimetral en todo el lote.',
  'La parcela no registra superposición con inmuebles del dominio público.',
  'Se acompaña copia del boleto de compraventa sin certificación de firmas.',
  'El vecino colindante manifiesta conocer al interesado desde hace muchos años.',
  'Se informa que el expediente cuenta con la totalidad de los informes requeridos.',
  'Se remiten las actuaciones a la asesoría letrada para su dictamen.',
  'No existen objeciones de orden legal para la continuidad del trámite.',
];
const TIPOS_FOJA = ['INFORME TÉCNICO', 'OFICIO', 'PROVIDENCIA', 'CONSTANCIA', 'INFORME DE DOMINIO', 'NOTA DE ELEVACIÓN', 'PLANO DE MENSURA', 'INFORME DE CATASTRO'];
const relleno = (r, n) => Array.from({ length: n }, () => r.uno(FRASES)).join(' ');
const tratamiento = d => d.fem ? 'la Sra.' : 'el Sr.';
const elLa = d => d.fem ? 'La' : 'El';
const aniosTexto = d => d.aniosEnLetras ? NUMEROS[d.anios] : String(d.anios);
const ENCABEZADO = 'GOBIERNO DE LA PROVINCIA DE CÓRDOBA — UNIDAD EJECUTORA PARA EL SANEAMIENTO DE TÍTULOS — ';

const TEXTOS = {
  caratula: (d, r, n) => `GOBIERNO DE LA PROVINCIA DE CÓRDOBA — CARÁTULA — Expediente N° ${d.exp} — Fecha de ingreso: ${fechaTexto(d.ingreso)} — `
    + `Iniciador: ${d.nombre} — Asunto: solicita la inscripción en el Registro Personal de Poseedores (Ley 9150) — Cantidad de fojas: ${n} — `
    + `Ubicación del inmueble: ${d.calle} N° ${d.puerta}, ${d.localidad}. ` + relleno(r, 2),
  ddjj: (d, r) => `Expte. N° ${d.exp} — DECLARACIÓN JURADA DE POSESIÓN (Ley 9150). ${elLa(d)} que suscribe, ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, `
    + `con domicilio en ${d.calle} N° ${d.puerta}, ${d.localidad}, declara bajo juramento que posee en forma pública, pacífica, continua e `
    + `ininterrumpida el inmueble ubicado en ${d.calle} N° ${d.puerta}, Barrio ${d.barrio}, desde ${d.ddjjDesde.d ? 'el ' + fechaTexto(d.ddjjDesde) : 'el año ' + d.ddjjDesde.a}, `
    + `y que lo habita con su grupo familiar. Testigos: ${d.testigos[0].nombre}, D.N.I. ${conPuntos(d.testigos[0].dni)}, y ${d.testigos[1].nombre}, `
    + `D.N.I. ${conPuntos(d.testigos[1].dni)}, quienes manifiestan conocer la posesión. Lugar y fecha: ${d.localidad}, ${fechaTexto(d.ingreso)}.`,
  cuerpo: (d, r, n, p) => `Expte. N° ${d.exp} — ${r.uno(TIPOS_FOJA)} — Foja ${p}. ` + relleno(r, r.entero(5, 10)),
  boleto: (d, r, n, p, v) => {
    const f = { d: r.entero(1, 28), m: r.entero(1, 12), a: d.anio - r.entero(d.anios, d.anios + 3) };
    if (v) Object.assign(v, { tipo: 'BOLETO_COMPRAVENTA', fechas: [{ fecha: fechaIso(f), precision: 'DIA', rol: 'ACTO' }], persona: true });
    return `BOLETO DE COMPRAVENTA. En la localidad de ${d.localidad}, a los ${f.d} días del mes de ${MESES[f.m - 1]} de ${f.a}, entre `
      + `${d.vendedor.nombre}, D.N.I. ${conPuntos(d.vendedor.dni)}, en adelante el vendedor, y ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, en adelante `
      + `el comprador, se celebra el presente boleto de compraventa de los derechos posesorios sobre el inmueble ubicado en ${d.calle} N° ${d.puerta}. `
      + `El precio se fija en la suma de pesos ${r.entero(1000, 90000)}, que el vendedor declara haber percibido en este acto.`;
  },
  recibo: (d, r, n, p, v) => {
    const num = r.entero(1, 999), f = { d: r.entero(1, 28), m: r.entero(1, 12), a: d.anio - r.entero(1, d.anios) };
    if (v) Object.assign(v, { tipo: 'RECIBO', fechas: [{ fecha: fechaIso(f), precision: 'DIA', rol: 'EMISION' }], persona: true });
    return `RECIBO N° ${num} — Fecha: ${fechaTexto(f)}. `
    + `Recibí de ${d.nombre} la suma de pesos ${r.entero(100, 9000)} en concepto de pago de la cuota ${r.entero(1, 36)} del terreno ubicado en `
    + `${d.calle} N° ${d.puerta}, ${d.localidad}. Firma y aclaración del vendedor. Se extiende el presente para constancia del comprador y a sus efectos.`;
  },
  boleta: (d, r, n, p, v) => {
    const vto = { d: r.entero(1, 28), m: r.entero(1, 12), a: d.anio - r.entero(0, 4) };
    const head = `BOLETA DE PAGO — Vencimiento: ${fechaTexto(vto)} — IMPUESTO `;
    const periodo = d.anio - r.entero(1, 5);
    if (v) Object.assign(v, { tipo: 'BOLETA_TRIBUTO', fechas: [{ fecha: fechaIso(vto), precision: 'DIA', rol: 'VENCIMIENTO' }, { fecha: `${periodo}-01-01`, precision: 'ANIO', rol: 'PERIODO' }], persona: true, cuenta: true });
    return head
    + `INMOBILIARIO PROVINCIAL — Cuenta N° ${d.cuenta} — Contribuyente: ${d.nombre} — Período fiscal ${periodo} — Cuota ${r.entero(1, 12)} — `
    + `Importe: $ ${r.entero(10, 999)},${dos(r.entero(0, 99))} — Pagado. Conserve este comprobante para acreditar el pago ante la repartición.`;
  },
  // ── Los que suma --documentos (docs/DISENO_lector_expedientes.md §14): facturas, cesiones, actas, tasas, constancias ──
  factura: (d, r, n, p, v) => {
    const a = d.anio - r.entero(1, d.anios), m = r.entero(1, 10), desde = { d: 1, m, a }, hasta = { d: 28, m: m + 1, a }, emi = { d: r.entero(1, 20), m: m + 2, a };
    if (v) Object.assign(v, { tipo: 'SERVICIO', fechas: [{ fecha: fechaIso(desde), precision: 'DIA', rol: 'PERIODO' }, { fecha: fechaIso(hasta), precision: 'DIA', rol: 'PERIODO' }, { fecha: fechaIso(emi), precision: 'DIA', rol: 'EMISION' }], persona: true, direccion: true });
    return `FACTURA B — COOPERATIVA DE SERVICIOS PÚBLICOS DE PRUEBA LIMITADA — Energía eléctrica — Titular del suministro: ${d.nombre} — `
      + `Domicilio del suministro: ${d.calle} ${d.puerta}, ${d.localidad} — Período facturado: desde ${fechaTexto(desde)} hasta ${fechaTexto(hasta)} — `
      + `Fecha de emisión: ${fechaTexto(emi)} — Consumo: ${r.entero(40, 400)} kWh — Total a pagar: $ ${r.entero(10, 900)},${dos(r.entero(0, 99))}.`;
  },
  cesion: (d, r, n, p, v) => {
    const a = d.anio - r.entero(1, d.anios), m = r.entero(1, 12), dia = r.entero(1, 28), desde = a - r.entero(2, 15), cert = { d: Math.min(28, dia + 2), m, a };
    if (v) Object.assign(v, { tipo: 'CESION_POSESORIA', fechas: [{ fecha: fechaIso({ d: dia, m, a }), precision: 'DIA', rol: 'ACTO' },
      { fecha: `${desde}-01-01`, precision: 'ANIO', rol: 'DECLARADA_EN_DOC' }, { fecha: fechaIso(cert), precision: 'DIA', rol: 'CERTIFICACION' }], persona: true });
    return `CESIÓN DE DERECHOS POSESORIOS. En la ciudad de ${d.localidad}, a los ${enLetras(dia)} días del mes de ${MESES[m - 1]} del año ${enLetras(a)}, `
      + `${d.vendedor.nombre}, D.N.I. ${conPuntos(d.vendedor.dni)}, en adelante el cedente, cede y transfiere a ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, `
      + `en adelante el cesionario, todos los derechos posesorios sobre el inmueble ubicado en ${d.calle} N° ${d.puerta}, que el cedente declara poseer desde el año ${desde}. `
      + `Certifico que las firmas que anteceden fueron puestas en mi presencia el ${fechaTexto(cert)}. Escribano de prueba, registro inventado.`;
  },
  acta: (d, r, n, p, v) => {
    const f = { d: r.entero(1, 28), m: r.entero(1, 12), a: d.anio - r.entero(0, d.anios) };
    if (v) Object.assign(v, { tipo: 'ACTA_CONSTATACION', fechas: [{ fecha: fechaIso(f), precision: 'DIA', rol: 'ACTO' }], persona: true, direccion: true });
    return `ACTA DE CONSTATACIÓN. En la localidad de ${d.localidad}, a los ${f.d} días del mes de ${MESES[f.m - 1]} de ${f.a}, me constituí en el inmueble `
      + `ubicado en ${d.calle} ${d.puerta}, donde constaté que se encuentra ocupado por ${d.nombre} y su grupo familiar, con mejoras y cerco. `
      + 'Leída que fue, se ratifican y firman los presentes ante el oficial actuante, de prueba.';
  },
  tasa: (d, r, n, p, v) => {
    const a = d.anio - r.entero(1, d.anios), m = r.entero(1, 12), vto = { d: r.entero(1, 28), m: Math.min(12, m + 1), a };
    if (v) Object.assign(v, { tipo: 'BOLETA_TRIBUTO', fechas: [{ fecha: `${a}-${dos(m)}-01`, precision: 'MES', rol: 'PERIODO' }, { fecha: fechaIso(vto), precision: 'DIA', rol: 'VENCIMIENTO' }], persona: true, direccion: true });
    return `MUNICIPALIDAD DE ${d.localidad.toUpperCase()} (de prueba) — TASA POR SERVICIOS A LA PROPIEDAD — Contribuyente: ${d.nombre} — `
      + `Inmueble: ${d.calle} ${d.puerta} — Cuota ${dos(m)}/${a} — Vto. ${fechaTexto(vto)} — Importe $ ${r.entero(5, 300)},00.`;
  },
  domicilio: (d, r, n, p, v) => {
    const f = { d: r.entero(1, 28), m: r.entero(1, 12), a: d.anio - r.entero(0, 3) };
    if (v) Object.assign(v, { tipo: 'DNI_DOMICILIO', fechas: [{ fecha: fechaIso(f), precision: 'DIA', rol: 'EMISION' }], persona: true, direccion: true });
    return `CERTIFICADO DE DOMICILIO — Policía de la Provincia, comisaría de prueba — Se certifica que ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, `
      + `vive en ${d.calle} ${d.puerta}, ${d.localidad}, según lo constatado por personal de esta dependencia. Expedido el ${fechaTexto(f)}, a pedido del interesado.`;
  },
  nota: (d, r) => `Expte. N° ${d.exp} — NOTA — ${d.localidad}, ${fechaTexto(d.ingreso)}. Al Señor Director de la Unidad Ejecutora. `
    + `De mi mayor consideración: ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, en el trámite de referencia, me dirijo a Ud. a fin de solicitar que se me `
    + 'incluya en los beneficios previstos en el artículo 1° de la Ley 24.374, conforme la adhesión dispuesta por el art. 1 de la Ley Provincial 8932. '
    + 'Me pongo a disposición para acompañar la documentación que se requiera. Sin otro particular, saludo a Ud. atentamente.',
  cedula: d => `CÉDULA DE NOTIFICACIÓN — ${d.fem ? 'Señora' : 'Señor'}: ${d.nombre} — Domicilio: ${d.calle} N° ${d.puerta}, ${d.localidad}. — `
    + `Expte. N° ${d.exp}. Hago saber a Ud. que en el expediente de referencia se ha dictado la Resolución N° ${d.resNumero} de fecha `
    + `${fechaTexto(d.res)}, que en su parte pertinente dice: «ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor de `
    + `${tratamiento(d)} ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, respecto del inmueble inscripto en la Matrícula ${d.matricula}. ARTÍCULO 2°.- `
    + `PROTOCOLÍCESE, notifíquese y archívese.» Queda Ud. debidamente notificado. ${d.localidad}, ${fechaTexto(d.res)}.`,
  retiro: (d, r) => 'CONSTANCIA DE RETIRO DE COPIAS. Se deja constancia de que el interesado retiró copia simple de las actuaciones, '
    + 'previa acreditación de identidad, y firmó al pie en prueba de conformidad. ' + relleno(r, 2),
  digitalizacion: (d, r, n) => `CONSTANCIA DE DIGITALIZACIÓN. Sistema de prueba para la digitalización de expedientes. Se digitalizaron ${n} fojas del `
    + `expediente de referencia en el lote ${r.entero(1, 99)}, el día ${fechaTexto({ d: r.entero(1, 28), m: r.entero(1, 12), a: 2025 })}. El presente `
    + `documento es una copia digital fiel del original en papel. Puesto de trabajo ${r.entero(1, 20)}. Sin observaciones.`,
  sello: (d, r, n, p) => `ES COPIA FIEL DEL ORIGINAL — Foja ${p}`,
  basura: r => Array.from({ length: 160 }, () => r.uno(['l', 'I', 'i', '1', '.', ',', ';', ':', "'", '~', '-', '|', '!', 'l.', 'I,', 'ii', 'j'])).join(' '),
};
/** Las páginas de una resolución. variante: { tipo: 'inscripcion'|'desestima'|'tramite', paginas: 2|3, cola, yVistos }. */
function textosResolucion(d, r, v) {
  const trat = tratamiento(d), numero = v.tipo === 'tramite' ? d.tramNumero : d.resNumero;
  const titulo = `RESOLUCIÓN N° ${numero} CÓRDOBA, ${d.res.d} ${MESES3[d.res.m - 1]} ${d.res.a} `;
  const inmueble = `${d.calle} N° ${d.puerta}, Barrio ${d.barrio}, Localidad de ${d.localidad}, Pedanía ${d.pedania}, Departamento ${d.departamento}, `
    + `inscripto en la Matrícula ${d.matricula}, empadronado en la cuenta ${d.cuenta}, que afecta en forma total.`;
  const visto = v.yVistos
    ? `Y VISTOS: Estas actuaciones, expediente N° ${d.exp}, en las que se tramita la inscripción de la posesión que ${trat} ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, C.U.I.L. ${d.cuil}, dice detentar sobre el inmueble ubicado en ${inmueble}`
    : `VISTO: El expediente N° ${d.exp} en el que se tramita la inscripción de la posesión que ${trat} ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, C.U.I.L. ${d.cuil}, dice detentar sobre el inmueble ubicado en ${inmueble}`;
  const antig = `Que la antigüedad de la posesión declarada por ${d.fem ? 'la' : 'el'} rogante es de ${aniosTexto(d)} años al ${fechaTexto(d.ingreso)}.`;
  const considerandos = v.tipo === 'tramite'
    ? 'Y CONSIDERANDO: Que para continuar el trámite resulta necesario verificar el estado de ocupación del inmueble. Que el área técnica aconseja una visita al lugar.'
    : `Y CONSIDERANDO: Que se agregó la declaración jurada de posesión prevista por la Ley 9150, con la firma de dos testigos. Que se acompañó el plano de mensura y el informe de dominio. ${antig}`;
  const porEllo = 'Que no se presentaron oposiciones dentro del plazo previsto. Por ello, EL DIRECTOR DE LA UNIDAD EJECUTORA RESUELVE: ';
  const art1 = {
    inscripcion: `ARTÍCULO 1°.- ORDENAR la inscripción en el Registro Personal de Poseedores a favor de ${trat} ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, C.U.I.L. ${d.cuil}, respecto del inmueble inscripto en la Matrícula ${d.matricula}, cuenta ${d.cuenta}.`,
    desestima: `ARTÍCULO 1°.- DESESTIMAR la solicitud formulada por ${trat} ${d.nombre}, D.N.I. ${conPuntos(d.dni)}, por no haberse acreditado los requisitos exigidos para continuar el trámite.`,
    tramite: 'ARTÍCULO 1°.- ORDENAR la constatación del inmueble por personal de esta Unidad, en el plazo de treinta días hábiles.',
  }[v.tipo];
  const protocolo = 'ARTÍCULO 2°.- PROTOCOLÍCESE, notifíquese y archívese.';
  const firma = 'Firmado: Director de la Unidad Ejecutora. Hay un sello que dice: Unidad Ejecutora para el Saneamiento de Títulos, Provincia de Córdoba.';
  const p1 = (v.yVistos ? ENCABEZADO : '') + titulo + visto + ' ' + considerandos;
  if (v.paginas === 2) return [p1 + ' ' + relleno(r, 1), porEllo + art1 + ' ' + protocolo + ' ' + firma];
  if (v.cola) {   // el art. 2° pasó a la hoja siguiente: el bloque cierra en RESUELVE y la tercera trae el PROTOCOLÍCESE
    return [p1 + ' ' + relleno(r, 1), relleno(r, 2) + ' ' + porEllo + art1,
      'ARTÍCULO 2°.- Hágase saber al Registro General de la Provincia a sus efectos. ARTÍCULO 3°.- PROTOCOLÍCESE, notifíquese y archívese. ' + firma];
  }
  return [p1, 'Que obran en autos los informes de Catastro y del Registro General. ' + relleno(r, 4), porEllo + art1 + ' ' + protocolo + ' ' + firma];
}
/** El OCR a veces no lee las tildes: «RESOLUCION», «PROTOCOLICESE», «CEDULA DE NOTIFICACION». */
function sinTildes(s) { return s.normalize('NFD').replace(/[\u0301\u0308]/g, '').normalize('NFC').replace(/Ñ/g, 'N').replace(/ñ/g, 'n'); }
/** Lo que se puede escribir con Helvetica (WinAnsi); lo demás, espacio. */
function escribible(s) { return s.replace(/[^\x20-\x7E\u00A0-\u00FF—–“”‘’…]/g, ' '); }

// ───────────────────────────── El plan de un expediente ─────────────────────────────
/**
 * Arma la lista de fojas de un expediente: qué texto lleva cada una y si es imagen con OCR, imagen sola, texto sin
 * imagen, en blanco o vacía. Las posiciones son índices desde 0 (en el manifiesto van desde 1).
 * @returns {object[]} cada foja: { tipo, texto, ocr, visible, imagen: 'foja'|'blanco'|null, oficio, rotar }
 */
function planExpediente(caso, d, r, op) {
  const n = op.paginas;
  const fojas = Array.from({ length: n }, (_, p) => ({ tipo: 'cuerpo', p }));
  const libre = p => p >= 0 && p < n && fojas[p].tipo === 'cuerpo' && !fojas[p].fijo;
  const poner = (p, tipo, extra) => { fojas[p] = Object.assign({ tipo, p, fijo: true }, extra || {}); };
  const libreAlAzar = (desde, hasta) => {
    for (let i = 0; i < 50; i++) { const p = r.entero(Math.max(0, desde), Math.min(n - 1, hasta)); if (libre(p)) return p; }
    return -1;
  };
  poner(0, 'caratula');
  if (op.ddjj !== false) poner(op.ddjjEn || 1, 'ddjj');
  if (op.digitalizacion) poner(n - 1, 'digitalizacion');
  const res = (desde, variante) => {
    const textos = textosResolucion(d, r, variante);
    textos.forEach((t, k) => poner(desde + k, variante.tipo === 'tramite' ? 'tramite' : 'res', { texto: t, parte: k, variante }));
  };
  for (const [tipo, p, v] of op.colocar) {
    if (tipo === 'res' || tipo === 'tramite') res(p, v);
    else poner(p, tipo);
  }
  // Lo que va en cualquier foja libre: documentos con fecha, en blanco, sellos y OCR basura.
  for (const [tipo, desde, hasta] of op.sueltos) { const p = libreAlAzar(desde, hasta); if (p >= 0) poner(p, tipo); }
  for (const f of fojas) {
    const v = {};
    if (f.texto == null) f.texto = ['blanco', 'vacia'].includes(f.tipo) ? null
      : f.tipo === 'basura' ? TEXTOS.basura(r) : TEXTOS[f.tipo](d, r, n, f.p + 1, v);
    if (v.tipo) f.doc = v;
    if (op.documentos && v.tipo && op.sucio && op.sucio(f)) f.texto = ensuciar(f.texto, op.sucio.r);
    f.visible = f.tipo === 'digitalizacion';
    f.imagen = f.tipo === 'blanco' ? 'blanco' : (f.visible || f.tipo === 'vacia') ? null : 'foja';
    f.ocr = !f.visible && f.texto != null && op.ocr(f);
    if (op.sinTildes && f.texto) f.texto = sinTildes(f.texto);
  }
  if (op.oficio) for (const p of op.oficio) if (fojas[p]) fojas[p].oficio = true;
  if (op.rotar) for (const p of op.rotar) if (fojas[p]) fojas[p].rotar = true;
  return fojas;
}
/** Qué fojas tienen texto útil, según el plan (la prueba controla que esTextoUtil diga lo mismo). */
const conTextoUtil = f => (f.ocr || f.visible) && f.texto != null && !['sello', 'basura'].includes(f.tipo);

/** Las opciones del plan de cada caso. Con `fijo`, las posiciones de los casos fijos; si no, al azar. */
function opcionesCaso(caso, r, fijo, op0) {
  op0 = op0 || {};
  const corta = CORTAS.includes(caso);
  const n = corta ? (caso === 'RES_CORTA' ? 15 : 12) : fijo ? 43 : (r.si(0.02) ? r.entero(100, 160) : r.entero(25, 62));
  const vRes = { tipo: 'inscripcion', paginas: 2, yVistos: !fijo && r.si(0.2) };
  if (!fijo && r.si(0.2)) { vRes.paginas = 3; vRes.cola = r.si(0.5); }
  const op = { paginas: n, colocar: [], sueltos: [], digitalizacion: fijo ? ['RES_FINAL', 'CEDULA', 'DESESTIMA'].includes(caso) : r.si(0.5),
    ddjj: fijo ? true : r.si(0.9), ddjjEn: fijo ? 1 : r.entero(1, 2), sinTildes: fijo ? caso === 'CEDULA' : r.si(0.3), ocr: () => true };
  if (corta) {
    // La carátula, la resolución en las páginas 2 y 3 (en el primer tercio) y la declaración jurada en la 5, con texto
    // (RES_CORTA, en el primer tercio de 15) o escaneada sin OCR (RES_CORTA_SIN_DJ): la que nombra la declaración por texto
    // es solo la resolución.
    Object.assign(op, { digitalizacion: false, ddjjEn: 4, sinTildes: false, sueltos: [['boleto', 6, 6]],
      colocar: [['res', 1, Object.assign(vRes, { paginas: 2, yVistos: false })]] });
    if (caso === 'RES_CORTA_SIN_DJ') op.ocr = f => f.tipo !== 'ddjj';
    return op;
  }
  const ultima = n - 1 - (op.digitalizacion ? 1 : 0);   // la última foja que no es la constancia de digitalización
  if (fijo) {
    op.sueltos = [['boleto', 4, 4], ['recibo', 6, 6], ['boleta', 8, 8], ['blanco', 11, 11], ['blanco', 27, 27], ['sello', 29, 29]];
    if (['RES_FINAL', 'SIN_RES'].includes(caso)) op.sueltos.push(['basura', 16, 16]);
    if (caso === 'SIN_RES') op.sueltos.push(['vacia', 32, 32]);
    op.oficio = caso === 'RES_FINAL' ? [4] : null;
    op.rotar = caso === 'RES_FINAL' ? [14] : null;
  } else {
    if (r.si(0.3)) op.sueltos.push(['boleto', 2, Math.floor(n / 3)]);
    if (r.si(0.3)) op.sueltos.push(['recibo', 2, Math.floor(n / 3)]);
    if (r.si(0.3)) op.sueltos.push(['boleta', 2, n - 2]);
    for (let k = r.entero(0, 3); k > 0; k--) op.sueltos.push(['blanco', 2, n - 2]);
    if (r.si(0.3)) op.sueltos.push(['sello', 2, n - 2]);
    if (r.si(0.15)) op.sueltos.push(['basura', 2, n - 2]);
    if (r.si(0.1)) op.sueltos.push(['vacia', 2, n - 2]);
    if (r.si(0.2)) op.oficio = [r.entero(1, n - 1)];
    if (r.si(0.1)) op.rotar = [r.entero(2, n - 1)];
  }
  if (op0.documentos) {
    // Con --documentos: más documentos con fecha, de los que aporta el rogante, con su propia cuenta al azar (el resto del
    // plan sale igual). Uno de cada tres, con el OCR sucio en las fechas.
    const rd = op0.documentos;
    op.documentos = true;
    const tercio = Math.max(3, Math.floor(n / 3));
    for (const [tipo, desde, hasta, p] of [['factura', 2, n - 2, 0.6], ['cesion', 2, tercio, 0.4], ['acta', 2, n - 2, 0.3], ['tasa', 2, n - 2, 0.6],
      ['domicilio', 2, tercio, 0.4], ['factura', 2, n - 2, 0.3], ['tasa', 2, n - 2, 0.3]]) if (rd.si(p)) op.sueltos.push([tipo, desde, hasta]);
    if (!fijo) { if (!op.sueltos.some(x => x[0] === 'boleto') && rd.si(0.4)) op.sueltos.push(['boleto', 2, tercio]); if (!op.sueltos.some(x => x[0] === 'recibo') && rd.si(0.4)) op.sueltos.push(['recibo', 2, tercio]); }
    op.sucio = Object.assign(f => ['factura', 'cesion', 'acta', 'tasa', 'domicilio', 'recibo'].includes(f.tipo) && rd.si(0.33), { r: rd });
  }
  const alFinal = (largo, margen) => ultima - largo + 1 - margen;
  const largoRes = vRes.paginas;
  switch (caso) {
    case 'RES_FINAL': op.colocar.push(['res', fijo ? 40 : alFinal(largoRes, r.entero(0, 2)), vRes]); break;
    case 'RES_MEDIO': op.colocar.push(['res', fijo ? 20 : r.entero(Math.floor(n / 2) - 3, Math.floor(n / 2) + 3), Object.assign(vRes, fijo ? { yVistos: true } : {})]); break;
    case 'CEDULA': {
      const c = fijo ? 41 : ultima;
      op.colocar.push(['res', c - 1 - largoRes, vRes], ['retiro', c - 1], ['cedula', c]);
      break;
    }
    case 'SIN_RES': break;
    case 'NOTA_ART1': op.colocar.push(['nota', fijo ? 19 : r.entero(5, n - 5)]); break;
    case 'RES_SIN_OCR':
    case 'SOLO_RES_OCR':
      op.colocar.push(['res', fijo ? 40 : alFinal(largoRes, r.entero(0, 2)), vRes]);
      op.ocr = caso === 'RES_SIN_OCR' ? f => f.tipo !== 'res' : f => f.tipo === 'res';
      break;
    case 'SOLO_IMAGEN':
      if (fijo || r.si(0.5)) op.colocar.push(['res', fijo ? 40 : alFinal(largoRes, r.entero(0, 2)), vRes]);
      op.ocr = () => false;
      break;
    case 'SOLO_CEDULA': op.colocar.push(['cedula', fijo ? 39 : r.entero(Math.floor(n / 2), ultima)]); break;
    case 'CON_TRAMITE': op.colocar.push(['tramite', fijo ? 14 : r.entero(8, Math.floor(n / 2) - 2), { tipo: 'tramite', paginas: 2 }],
      ['res', fijo ? 40 : alFinal(largoRes, r.entero(0, 2)), vRes]); break;
    case 'DESESTIMA': op.colocar.push(['res', fijo ? 40 : alFinal(largoRes, r.entero(0, 2)), Object.assign(vRes, { tipo: 'desestima' })]); break;
    case 'RES_TRES_PAGINAS': op.colocar.push(['res', fijo ? 40 : alFinal(3, r.entero(0, 2)), Object.assign(vRes, { paginas: 3, cola: true })]); break;
    case 'RES_DORSO': {
      // La resolución en dos fojas con el dorso en blanco de la primera entre las dos (escaneo de los dos lados).
      const p = fijo ? 39 : alFinal(3, r.entero(0, 2));
      op.colocar.push(['res', p, Object.assign(vRes, { paginas: 2 })]);
      op.dorso = p + 1;
      break;
    }
    default: throw new Error('caso desconocido: ' + caso);
  }
  return op;
}

// ───────────────────────────── El PDF ─────────────────────────────
const PRODUCTORES = [['ABBYY', 'ABBYY FineReader 15'], ['Kofax', 'Kofax Capture 11'], ['Adobe', 'Adobe PDF Library 17'],
  ['iText', 'iText 5.5.13'], ['otro', 'Escáner de prueba 2.0']];
function partirRenglones(texto, ancho) {
  const out = []; let linea = '';
  for (const w of texto.split(' ')) {
    if (linea && (linea + ' ' + w).length > ancho) { out.push(linea); linea = w; } else linea = linea ? linea + ' ' + w : w;
  }
  if (linea) out.push(linea);
  return out;
}
/** Escribe el PDF de un plan. meta: { imagenes: 'png'|'jpg', version, productor, titulo, objetos }. */
async function pdfDePlan(fojas, meta, I, r) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const [fam, prod] = meta.productor;
  doc.setProducer(prod); doc.setCreator(fam === 'otro' ? 'Digitalización de prueba' : prod);
  doc.setCreationDate(new Date(Date.UTC(2025, 2, 1, 10, 0, 0))); doc.setModificationDate(new Date(Date.UTC(2025, 2, 1, 10, 0, 0)));
  if (meta.titulo) doc.setTitle(meta.titulo);
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  const juego = I[meta.imagenes], refs = new Map();
  // k0: la imagen elegida de antemano (las caras: el mismo expediente escrito de varias maneras lleva las mismas imágenes).
  const imagen = async (clase, k0) => {
    const k = clase + ':' + (k0 != null ? k0 % juego[clase].length : clase === 'blanco' ? r.entero(0, juego.blanco.length - 1) : r.entero(0, juego.foja.length - 1));
    if (refs.has(k)) return refs.get(k);
    const im = juego[clase][Number(k.split(':')[1])];
    let ref;
    // Copia propia: pdf-lib lee el JPEG desde el comienzo del ArrayBuffer, y un Buffer chico de Node vive adentro de otro.
    if (im.tipo === 'jpg') ref = (await doc.embedJpg(new Uint8Array(im.bytes))).ref;
    else {
      // El IDAT del PNG es un flujo zlib con los predictores de PNG: va tal cual como FlateDecode con /Predictor 15.
      const dic = doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: im.ancho, Height: im.alto, ColorSpace: 'DeviceGray',
        BitsPerComponent: 8, Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: 1, BitsPerComponent: 8, Columns: im.ancho } });
      ref = doc.context.register(PDFRawStream.of(dic, im.idat));
    }
    refs.set(k, ref);
    return ref;
  };
  for (const f of fojas) {
    const [w, h] = f.oficio ? [612, 1008] : [595.28, 841.89];
    const pagina = doc.addPage([w, h]);
    if (f.rotar) pagina.setRotation(degrees(90));
    if (f.imagen) {
      const nombre = pagina.node.newXObject('Im', await imagen(f.imagen, f.imgK));
      pagina.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, h, 0, 0), drawObject(nombre), popGraphicsState());
    }
    if (f.texto != null && (f.ocr || f.visible)) {
      const renglones = partirRenglones(escribible(f.texto), f.visible ? 85 : 95);
      const tam = f.visible ? 10 : 9, paso = f.visible ? 13 : 11;
      // El OCR de un escáner va invisible (modo de dibujo 3) sobre la imagen; la constancia del sistema, a la vista.
      if (f.ocr) pagina.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));
      renglones.forEach((l, i) => pagina.drawText(l, { x: 40, y: h - 50 - i * paso, size: tam, font: fuente }));
      if (f.ocr) pagina.pushOperators(popGraphicsState());
    }
  }
  const bytes = Buffer.from(await doc.save({ useObjectStreams: meta.objetos }));
  bytes.write(`%PDF-${meta.version}`, 0, 'latin1');   // pdf-lib escribe 1.7; la cabecera tiene siempre el mismo largo
  return bytes;
}
/** Un PDF de una página con contraseña de usuario (cifrado RC4 de 40 bits, el más viejo de la norma, revisión 2). */
const RELLENO_CLAVE = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex');
function rc4(llave, datos) {
  const S = Array.from({ length: 256 }, (_, i) => i); let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + S[i] + llave[i % llave.length]) & 255; [S[i], S[j]] = [S[j], S[i]]; }
  const out = Buffer.alloc(datos.length); let i = 0; j = 0;
  for (let k = 0; k < datos.length; k++) { i = (i + 1) & 255; j = (j + S[i]) & 255; [S[i], S[j]] = [S[j], S[i]]; out[k] = datos[k] ^ S[(S[i] + S[j]) & 255]; }
  return out;
}
function pdfConClave(texto, clave, id) {
  const md5 = (...partes) => crypto.createHash('md5').update(Buffer.concat(partes)).digest();
  const rellenar = s => Buffer.concat([Buffer.from(s, 'latin1'), RELLENO_CLAVE]).subarray(0, 32);
  const O = rc4(md5(rellenar(clave + '-dueno')).subarray(0, 5), rellenar(clave));
  const P = Buffer.alloc(4); P.writeInt32LE(-44);
  const llave = md5(rellenar(clave), O, P, id).subarray(0, 5);
  const U = rc4(llave, RELLENO_CLAVE);
  const llaveObjeto = (num, gen) => md5(llave, Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, gen & 255, (gen >> 8) & 255])).subarray(0, 10);
  const contenido = rc4(llaveObjeto(4, 0), Buffer.from(`BT /F1 11 Tf 50 780 Td (${texto.replace(/[\\()]/g, '\\$&')}) Tj ET`, 'latin1'));
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Filter /Standard /V 1 /R 2 /O <${O.toString('hex')}> /U <${U.toString('hex')}> /P -44 >>`,
  ];
  const partes = [Buffer.from('%PDF-1.4\n', 'latin1')], offs = [];
  let largo = partes[0].length;
  objetos.forEach((o, k) => {
    offs.push(largo);
    const b = o === null
      ? Buffer.concat([Buffer.from(`4 0 obj\n<< /Length ${contenido.length} >>\nstream\n`, 'latin1'), contenido, Buffer.from('\nendstream\nendobj\n', 'latin1')])
      : Buffer.from(`${k + 1} 0 obj\n${o}\nendobj\n`, 'latin1');
    partes.push(b); largo += b.length;
  });
  const xref = ['xref', `0 ${objetos.length + 1}`, '0000000000 65535 f '].concat(offs.map(o => String(o).padStart(10, '0') + ' 00000 n ')).join('\n');
  partes.push(Buffer.from(`${xref}\ntrailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Encrypt 6 0 R /ID [<${id.toString('hex')}> <${id.toString('hex')}>] >>\nstartxref\n${largo}\n%%EOF\n`, 'latin1'));
  return Buffer.concat(partes);
}

// ───────────────────────────── Los archivos ─────────────────────────────
/** El nombre del archivo según la forma. Con `forma` 'carpeta_anio' va en una subcarpeta por año. */
function nombreArchivo(forma, d, r, i, parte) {
  const h = r.hex(32);
  switch (forma) {
    case 'uest': return `documento_${d.archivoExp}_${h}.pdf`;
    case 'simple': return `${d.archivoExp}.pdf`;
    case 'guion_bajo': return `${d.archivoExp.replace(/-/g, '_')}.pdf`;
    case 'expte_copia': return `Expte ${d.archivoExp} (1).pdf`;
    case 'carpeta_anio': return `${d.anio}/${d.archivoExp}.pdf`;
    case 'sin_numero': return `escaneo_${String(i).padStart(5, '0')}.pdf`;
    case 'mayusculas': return `DOCUMENTO_${d.archivoExp}_${h.toUpperCase()}.PDF`;
    case 'partido': return `exp-${d.archivoExp}-parte-${parte}.pdf`;
    default: throw new Error('forma de nombre desconocida: ' + forma);
  }
}
const FORMAS_FIJAS = { RES_CORTA: 'uest', RES_CORTA_SIN_DJ: 'uest', RES_FINAL: 'uest', RES_MEDIO: 'simple', CEDULA: 'uest', SIN_RES: 'guion_bajo', NOTA_ART1: 'expte_copia',
  RES_SIN_OCR: 'carpeta_anio', SOLO_IMAGEN: 'uest', SOLO_RES_OCR: 'mayusculas', SOLO_CEDULA: 'uest', CON_TRAMITE: 'uest',
  DESESTIMA: 'sin_numero', RES_TRES_PAGINAS: 'uest', RES_DORSO: 'uest' };
function formaAlAzar(r) {
  const x = r();
  return x < 0.70 ? 'uest' : x < 0.78 ? 'simple' : x < 0.83 ? 'guion_bajo' : x < 0.88 ? 'expte_copia' : x < 0.95 ? 'carpeta_anio' : x < 0.98 ? 'sin_numero' : 'mayusculas';
}
const unaDesde = lista => lista.map(p => p + 1);
/** Lo que el manifiesto dice de un expediente con PDF sano. */
function verdadDe(caso, fojas, d, op) {
  const util = fojas.map(conTextoUtil);
  const tramos = tipo => {
    const out = [];
    // Un dorso entre dos fojas del mismo tramo (las caras) no lo corta.
    fojas.forEach((f, p) => {
      if (f.tipo !== tipo) return;
      const u = out[out.length - 1];
      if (u && (u.hasta === p || (u.hasta === p - 1 && fojas[p - 1].lado === 'dorso'))) u.hasta = p + 1; else out.push({ desde: p + 1, hasta: p + 1 });
    });
    return out;
  };
  // La resolución va de su primera a su última foja, aunque un dorso en blanco quede en el medio.
  const pr = fojas.map((f, p) => f.tipo === 'res' ? p : -1).filter(p => p >= 0);
  const res = pr.length ? { desde: pr[0] + 1, hasta: pr[pr.length - 1] + 1 } : null;
  let resolucion = null;
  if (res) {
    const v = fojas[res.desde - 1].variante;
    resolucion = { desde: res.desde, hasta: res.hasta, con_texto: util[res.desde - 1], ordena: v.tipo === 'inscripcion', tipo: v.tipo,
      numero: d.resNumero, fecha: fechaTexto(d.res), variante: v.paginas === 3 ? (v.cola ? 'tres_paginas_cola' : 'tres_paginas') : (v.yVistos ? 'y_vistos' : 'dos_paginas') };
  }
  const ddjjP = fojas.findIndex(f => f.tipo === 'ddjj');
  const cedulas = tramos('cedula').map(c => ({ desde: c.desde, hasta: c.hasta, con_texto: util[c.desde - 1], transcribe: true }));
  const tramite = tramos('tramite').map(t => ({ desde: t.desde, hasta: t.hasta, con_texto: util[t.desde - 1] }));
  const esperado = {
    unidades: resolucion && resolucion.con_texto ? [[resolucion.desde, resolucion.hasta]] : [],
    cedulas: cedulas.filter(c => c.con_texto).map(c => [c.desde, c.hasta]),
    tramite: resolucion && resolucion.con_texto ? tramite.filter(t => t.con_texto).map(t => [t.desde, t.hasta]) : [],
  };
  return {
    paginas: fojas.length, resolucion, tramite, cedulas,
    ddjj: ddjjP >= 0 ? { pagina: ddjjP + 1, con_texto: util[ddjjP], desde: d.ddjjDesde.d ? fechaTexto(d.ddjjDesde) : String(d.ddjjDesde.a) } : null,
    doc_fecha: unaDesde(fojas.map((f, p) => ['boleto', 'recibo', 'boleta'].includes(f.tipo) && util[p] ? p : -1).filter(p => p >= 0)),
    en_blanco: unaDesde(fojas.map((f, p) => f.tipo === 'blanco' ? p : -1).filter(p => p >= 0)),
    vacias: unaDesde(fojas.map((f, p) => f.tipo === 'vacia' ? p : -1).filter(p => p >= 0)),
    sin_texto: unaDesde(util.map((u, p) => u ? -1 : p).filter(p => p >= 0)),
    oficio: unaDesde(fojas.map((f, p) => f.oficio ? p : -1).filter(p => p >= 0)),
    rotadas: unaDesde(fojas.map((f, p) => f.rotar ? p : -1).filter(p => p >= 0)),
    sin_tildes: !!op.sinTildes,
    posesion: resolucion && resolucion.tipo === 'inscripcion' ? { anios: d.anios, al: fechaTexto(d.ingreso) } : null,
    cuenta: d.cuenta,
    // Los documentos con su verdad (tipo, fechas y rol), con texto útil, y lo que se sabe del expediente (todo inventado).
    documentos: fojas.map((f, p) => (f.doc && util[p] ? Object.assign({ pagina: p + 1 }, f.doc) : null)).filter(Boolean),
    conocido: { nombre: d.nombre, dni: d.dni, cuenta: d.cuenta, matricula: d.matricula, calle: d.calle, numero: d.puerta },
    ddjj_declara: d.ddjjDesde.d ? fechaIso(d.ddjjDesde) : `${d.ddjjDesde.a}-01-01`,
    esperado,
  };
}
/** Escribe un archivo y devuelve su fila del manifiesto. */
async function escribirExpediente(salida, caso, i, r, I, fijo, extra) {
  const d = datosExpediente(r, i);
  const op = opcionesCaso(caso, r, fijo, extra && extra.documentos ? { documentos: extra.documentos } : null);
  let fojas = planExpediente(caso, d, r, op);
  if (op.dorso != null) {   // el dorso en blanco entra entre las dos fojas de la resolución, en lugar de una foja del cuerpo
    fojas.splice(op.dorso, 0, { tipo: 'blanco', texto: null, imagen: 'blanco', ocr: false, visible: false });
    let k = op.dorso - 1; while (k > 0 && fojas[k].tipo !== 'cuerpo') k--;
    if (k <= 0) throw new Error('no hay una foja del cuerpo para dejarle lugar al dorso');
    fojas.splice(k, 1);
  }
  const forma = (extra && extra.forma) || (fijo ? FORMAS_FIJAS[caso] : formaAlAzar(r));
  const archivo = nombreArchivo(forma, d, r, i);
  const imagenes = fijo ? (['SOLO_IMAGEN', 'RES_SIN_OCR'].includes(caso) ? 'jpg' : 'png') : (r.si(0.25) ? 'jpg' : 'png');
  const meta = { imagenes, version: r.uno(['1.4', '1.5', '1.6', '1.7']), productor: r.uno(PRODUCTORES), titulo: r.si(0.3) ? `Expediente ${d.exp}` : null };
  meta.objetos = meta.version !== '1.4' && r.si(0.5);
  const bytes = await pdfDePlan(fojas, meta, I, r);
  const ruta = path.join(salida, archivo);
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, bytes);
  return Object.assign({ archivo, caso, descripcion: CASOS[caso], expediente: d.exp,
    nombre: { forma, trae_expediente: forma !== 'sin_numero' }, apertura: 'ok', bytes: bytes.length,
    imagenes, version_pdf: meta.version, productor: meta.productor[0], con_titulo: !!meta.titulo }, verdadDe(caso, fojas, d, op));
}
/** Un expediente partido en dos archivos: la primera parte sin resolución, la segunda con la resolución al final. */
async function escribirPartido(salida, i, r, I) {
  const d = datosExpediente(r, i);
  const filas = [];
  const partes = [
    { paginas: 25, colocar: [], sueltos: [['boleto', 4, 10], ['blanco', 5, 20]], ddjj: true, ddjjEn: 1, ocr: () => true },
    { paginas: 18, colocar: [['res', 15, { tipo: 'inscripcion', paginas: 2 }]], sueltos: [['blanco', 3, 12]], ddjj: false, digitalizacion: true, ocr: () => true },
  ];
  for (let k = 0; k < 2; k++) {
    const op = partes[k];
    let fojas = planExpediente('PARTIDO', d, r, op);
    if (k === 1) fojas[0] = Object.assign(fojas[0], { tipo: 'cuerpo', texto: TEXTOS.cuerpo(d, r, 18, 1) });   // la parte 2 no lleva carátula
    const meta = { imagenes: 'png', version: '1.6', productor: PRODUCTORES[0], titulo: null, objetos: false };
    const bytes = await pdfDePlan(fojas, meta, I, r);
    const archivo = nombreArchivo('partido', d, r, i, k + 1);
    fs.writeFileSync(path.join(salida, archivo), bytes);
    filas.push(Object.assign({ archivo, caso: 'PARTIDO', descripcion: CASOS.PARTIDO, expediente: d.exp, parte: { n: k + 1, de: 2 },
      nombre: { forma: 'partido', trae_expediente: true }, apertura: 'ok', bytes: bytes.length, imagenes: 'png', version_pdf: '1.6',
      productor: 'ABBYY', con_titulo: false }, verdadDe('PARTIDO', fojas, d, op)));
  }
  return filas;
}
/** Los archivos que no se pueden leer: dañado, con contraseña, vacío, no PDF, cortado. */
async function escribirRotos(salida, i0, r, I) {
  const filas = [];
  const fila = (archivo, caso, apertura, d, extra) => Object.assign({ archivo, caso, descripcion: CASOS[caso], expediente: d ? d.exp : null,
    nombre: { forma: d ? 'uest' : 'otro', trae_expediente: !!d }, apertura, bytes: fs.statSync(path.join(salida, archivo)).size }, extra || {});
  let d = datosExpediente(r, i0);
  let archivo = nombreArchivo('uest', d, r, i0);
  const basura = Buffer.alloc(30000); for (let k = 0; k < basura.length; k++) basura[k] = r.entero(0, 255);
  fs.writeFileSync(path.join(salida, archivo), Buffer.concat([Buffer.from('%PDF-1.5\n', 'latin1'), basura]));
  filas.push(fila(archivo, 'DANADO', 'danado', d));

  d = datosExpediente(r, i0 + 1); archivo = nombreArchivo('uest', d, r, i0 + 1);
  fs.writeFileSync(path.join(salida, archivo), pdfConClave(`Expte. N° ${d.exp} - documento protegido de prueba`, 'prueba', Buffer.from(r.hex(32), 'hex')));
  filas.push(fila(archivo, 'CON_CLAVE', 'con_clave', d, { clave: 'prueba' }));

  d = datosExpediente(r, i0 + 2); archivo = nombreArchivo('uest', d, r, i0 + 2);
  fs.writeFileSync(path.join(salida, archivo), Buffer.alloc(0));
  filas.push(fila(archivo, 'VACIO', 'vacio', d));

  // Un PNG con nombre de PDF, y un texto suelto en la carpeta.
  archivo = 'escaneo_suelto.pdf';
  fs.writeFileSync(path.join(salida, archivo), pngGris(64, 64, Buffer.alloc(64 * 64, 200)).png);
  filas.push(fila(archivo, 'NO_PDF', 'no_pdf', null));
  archivo = 'leeme.txt';
  fs.writeFileSync(path.join(salida, archivo), 'Carpeta de prueba: expedientes inventados, sin datos de nadie.\n');
  filas.push(fila(archivo, 'NO_PDF', 'no_pdf', null));

  // Un PDF sano cortado a la mitad (se cortó la copia): pdf.js puede rearmar una parte, o no.
  d = datosExpediente(r, i0 + 3);
  const op = opcionesCaso('RES_FINAL', r, true);
  const sano = await pdfDePlan(planExpediente('RES_FINAL', d, r, op), { imagenes: 'png', version: '1.4', productor: PRODUCTORES[4], titulo: null, objetos: false }, I, r);
  archivo = nombreArchivo('uest', d, r, i0 + 3);
  fs.writeFileSync(path.join(salida, archivo), sano.subarray(0, Math.floor(sano.length * 0.55)));
  filas.push(fila(archivo, 'TRUNCADO', 'truncado', d, { paginas_sano: op.paginas }));
  return filas;
}

// ───────────────────────────── La entrega de SIPO: un PDF por cara, en una carpeta por expediente ─────────────────────────────
// Como el disco real (docs/DISENO_embudo_disco.md §6.2), con datos inventados: en la raíz los archivos del kit de descarga
// (inventados, con una clave que no es de nadie) y en EXPEDIENTES\<expediente>\ las páginas, una por cara de hoja:
// 0001_FrenteColor-1-1.pdf, 0002_DorsoColor-1-1.pdf… Los dorsos casi siempre en blanco (una imagen liviana); uno de cada
// cinco, escrito a mano (una imagen sin OCR). Uno de cada cinco expedientes viene en un solo PDF, 0001_<expediente>.pdf,
// con los frentes. Con sinPrefijo, los nombres crudos del almacenamiento de SIPO (FrenteColor-1-1.pdf).
const KIT = {
  'config.ini': '[descarga]\nusuario=INVENTADO\nclave=ESTA-CLAVE-ES-INVENTADA-Y-NO-SIRVE\n',
  'LEEME.txt': 'Kit de descarga INVENTADO para pruebas: no hay nada real.\n',
  'DESCARGAR_IMAGENES.bat': '@echo off\nrem inventado para pruebas\n',
  'descargar_imagenes.ps1': '# inventado para pruebas\n',
  'checksums_uejecutora.txt': 'inventado  EXPEDIENTES/x/0001_FrenteColor-1-1.pdf\n',
  'Expedientes_uejecutora_inventado.xlsx': 'no es un Excel: es un archivo inventado que el panel no tiene que abrir\n',
  '_descargados.txt': 'inventado\n', '_verificacion.txt': 'inventado\n', 'checksums_md5.txt': 'inventado\n', '_errores.txt': '',
};
/**
 * Las caras de un plan: después de cada foja, su dorso (a veces falta el último). Cada cara lleva elegida su imagen
 * (imgK), para que el mismo expediente escrito de varias maneras sea el mismo.
 */
function enCaras(fojas, r, conDorsos) {
  const out = [];
  fojas.forEach((f, k) => {
    out.push(Object.assign(f, { lado: 'frente', hoja: k + 1, imgK: r.entero(0, 59) }));
    if (!conDorsos || (k === fojas.length - 1 && r.si(0.3))) return;
    const escrito = r.si(0.2);
    out.push({ tipo: escrito ? 'dorso_escrito' : 'blanco', texto: null, imagen: escrito ? 'foja' : 'blanco', ocr: false, visible: false,
      lado: 'dorso', hoja: k + 1, imgK: r.entero(0, 59) });
  });
  return out;
}
/** El nombre de cada cara: con el número de orden adelante (0001_) o crudo; con «Color» casi siempre. */
function nombreCara(f, orden, sinPrefijo, color) {
  const cara = `${f.lado === 'frente' ? 'Frente' : 'Dorso'}${color ? 'Color' : ''}-${f.hoja}-1.pdf`;
  return sinPrefijo ? cara : `${String(orden).padStart(4, '0')}_${cara}`;
}
/**
 * Un expediente como lo trae el disco. formas: lista de 'paginas' (una carpeta, un PDF por cara, con el número de orden),
 * 'crudo' (lo mismo, sin el número de orden), 'un_pdf' (todas las caras en un solo PDF, 0001_<expediente>.pdf),
 * 'frentes' (un solo PDF con los frentes, como los 6.888 de la entrega). Todas con el mismo plan y las mismas imágenes.
 * @returns {object[]} una fila del manifiesto por forma: archivo es la ruta de la carpeta; archivos, sus nombres en orden
 */
async function escribirEnCaras(salida, base, caso, i, r, I, fijo, formas, extra) {
  const d = datosExpediente(r, i);
  const op = opcionesCaso(caso, r, fijo, extra && extra.documentos ? { documentos: extra.documentos } : null);
  const fojas = planExpediente(caso, d, r, op);
  // RES_DORSO: el dorso de la primera foja de la resolución es, acá, una cara de verdad (enCaras).
  const conDorsos = !formas.includes('frentes');
  const caras = enCaras(fojas, r, conDorsos);
  const meta = { imagenes: fijo ? (['SOLO_IMAGEN', 'RES_SIN_OCR'].includes(caso) ? 'jpg' : 'png') : (r.si(0.25) ? 'jpg' : 'png'),
    version: r.uno(['1.4', '1.5', '1.6', '1.7']), productor: r.uno(PRODUCTORES), titulo: null, objetos: false };
  const color = !r.si(0.03);
  // La carpeta: el expediente con guiones; unos pocos con un número de más al final, y algún año de tres cifras (que no se lee).
  const variante = extra && extra.carpeta != null ? extra.carpeta : r.si(0.05) ? 'sufijo' : r.si(0.03) ? 'anio_corto' : 'normal';
  const nombreCarpeta = variante === 'sufijo' ? `${d.archivoExp}-${r.entero(1, 3)}` : variante === 'anio_corto' ? d.archivoExp.slice(0, -1) : d.archivoExp;
  const filas = [];
  for (const forma of formas) {
    const carpeta = (extra && extra.subcarpeta ? forma + '/' : '') + (base ? base + '/' : '') + nombreCarpeta;
    fs.mkdirSync(path.join(salida, carpeta), { recursive: true });
    let lista;
    if (forma === 'paginas' || forma === 'crudo') {
      lista = [];
      for (let k = 0; k < caras.length; k++) {
        const nombre = nombreCara(caras[k], k + 1, forma === 'crudo', color);
        const bytes = await pdfDePlan([caras[k]], Object.assign({}, meta, { titulo: null }), I, r);
        fs.writeFileSync(path.join(salida, carpeta, nombre), bytes);
        lista.push({ nombre, bytes: bytes.length });
      }
    } else {
      const nombre = `0001_${d.archivoExp}.pdf`;
      const bytes = await pdfDePlan(caras, meta, I, r);
      fs.writeFileSync(path.join(salida, carpeta, nombre), bytes);
      lista = [{ nombre, bytes: bytes.length }];
    }
    filas.push(Object.assign({ archivo: carpeta, carpeta: true, forma, archivos: lista.map(x => x.nombre), caso, descripcion: CASOS[caso], expediente: d.exp,
      nombre: { forma: 'carpeta_' + variante, trae_expediente: variante !== 'anio_corto' }, apertura: 'ok', bytes: lista.reduce((t, x) => t + x.bytes, 0),
      imagenes: meta.imagenes, version_pdf: meta.version, productor: meta.productor[0], con_titulo: false,
      caras: { frentes: caras.filter(f => f.lado === 'frente').length, dorsos: caras.filter(f => f.lado === 'dorso').length } }, verdadDe(caso, caras, d, op)));
  }
  return filas;
}
/** Una carpeta con una cara dañada (se cortó la descarga): el expediente se mira igual, sin esa página. */
async function escribirCaraDanada(salida, base, i, r, I) {
  const [fila] = await escribirEnCaras(salida, base, 'RES_FINAL', i, r, I, true, ['paginas'], { carpeta: 'normal' });
  // Un dorso en blanco del principio (no toca la resolución): se lo pisa con basura.
  const k = fila.archivos.findIndex((n, j) => /Dorso/.test(n) && j > 2 && fila.en_blanco.includes(j + 1));
  const ruta = path.join(salida, fila.archivo, fila.archivos[k]);
  fs.writeFileSync(ruta, Buffer.concat([Buffer.from('%PDF-1.5\n', 'latin1'), crypto.randomBytes(3000)]));
  // La verdad, sin esa página: las posiciones de después corren una.
  const corre = l => (l || []).filter(p => p !== k + 1).map(p => (p > k + 1 ? p - 1 : p));
  const corrida = x => (x ? Object.assign({}, x, { desde: x.desde > k + 1 ? x.desde - 1 : x.desde, hasta: x.hasta > k + 1 ? x.hasta - 1 : x.hasta }) : x);
  return Object.assign(fila, { caso: 'CARA_DANADA', descripcion: 'una cara dañada en la carpeta', paginas: fila.paginas - 1, archivos_mal: { danado: 1 },
    en_blanco: corre(fila.en_blanco), vacias: corre(fila.vacias), sin_texto: corre(fila.sin_texto), doc_fecha: corre(fila.doc_fecha), oficio: corre(fila.oficio), rotadas: corre(fila.rotadas),
    documentos: (fila.documentos || []).filter(x => x.pagina !== k + 1).map(x => Object.assign({}, x, { pagina: x.pagina > k + 1 ? x.pagina - 1 : x.pagina })),
    resolucion: corrida(fila.resolucion), ddjj: fila.ddjj && Object.assign({}, fila.ddjj, { pagina: fila.ddjj.pagina > k + 1 ? fila.ddjj.pagina - 1 : fila.ddjj.pagina }),
    esperado: { unidades: fila.esperado.unidades.map(([a, b]) => [a > k + 1 ? a - 1 : a, b > k + 1 ? b - 1 : b]), cedulas: fila.esperado.cedulas.map(([a, b]) => [a > k + 1 ? a - 1 : a, b > k + 1 ? b - 1 : b]), tramite: fila.esperado.tramite } });
}
/**
 * La entrega en caras: los casos fijos (o `cantidad` expedientes mezclados) en EXPEDIENTES/, uno de cada cinco en un solo
 * PDF con los frentes, una carpeta con una cara dañada, y el kit en la raíz.
 */
async function generarPorPagina(salida, o, r, I) {
  for (const [n, t] of Object.entries(KIT)) fs.writeFileSync(path.join(salida, n), t);
  const archivos = [], fijo = !o.cantidad, base = 'EXPEDIENTES';
  const forma = () => [r.si(0.2) ? 'frentes' : o.sinPrefijo ? 'crudo' : 'paginas'];
  const ex = o.rd ? { documentos: o.rd } : undefined;
  let i = Number(o.primero) || 0;
  for (const caso of OCHO.concat(EXTRAS)) {
    if (!fijo && archivos.length >= o.cantidad) break;
    archivos.push(...await escribirEnCaras(salida, base, caso, i++, r, I, fijo, fijo ? [o.sinPrefijo ? 'crudo' : 'paginas'] : forma(), ex));
  }
  if (fijo || archivos.length + 1 <= o.cantidad) archivos.push(await escribirCaraDanada(salida, base, i++, r, I));
  if (fijo) { const rc = azar((Number(o.semilla) || 1) + 13); for (const caso of CORTAS) archivos.push(...await escribirEnCaras(salida, base, caso, i++, rc, I, true, [o.sinPrefijo ? 'crudo' : 'paginas'])); }
  const total = Object.values(PESOS).reduce((a, b) => a + b, 0);
  while (!fijo && archivos.length < o.cantidad) {
    let x = r() * total, caso = null;
    for (const [k, p] of Object.entries(PESOS)) { if ((x -= p) < 0) { caso = k; break; } }
    archivos.push(...await escribirEnCaras(salida, base, caso || 'RES_FINAL', i++, r, I, false, forma(), ex));
  }
  return archivos;
}

/**
 * Genera la carpeta. Sin `cantidad`: los casos fijos (los ocho, los extras, el partido, los rotos y los dos cortos). Con `cantidad`:
 * esa cantidad de archivos, primero uno de cada caso y después al azar según PESOS.
 * @param {{ salida: string, cantidad?: number, semilla?: number, ppp?: number, primero?: number, porPagina?: boolean, sinPrefijo?: boolean }} o
 *   primero: cuánto se le suma al número de los expedientes (0535-190000 + primero + i); sin él, 0 · porPagina: la entrega
 *   de SIPO, en caras (ver generarPorPagina); cantidad cuenta expedientes
 * @returns {Promise<object>} el manifiesto (también queda en <salida>/manifiesto.json)
 */
async function generar(o) {
  const salida = path.resolve(o.salida);
  if (salida === REPO || salida.startsWith(REPO + path.sep)) throw new Error('La carpeta de salida no puede estar adentro del repositorio: los PDF no se commitean.');
  fs.mkdirSync(salida, { recursive: true });
  const semilla = o.semilla == null ? 1 : Number(o.semilla), ppp = Number(o.ppp || 40);
  const r = azar(semilla), I = armarImagenes(azar(semilla + 1), ppp);
  // --documentos: los documentos de más salen de otra cuenta al azar, así lo demás sale igual que sin ellos.
  if (o.documentos) o.rd = azar(semilla + 7);
  const archivos = [];
  const fijo = !o.cantidad;
  const lista = OCHO.concat(EXTRAS);
  let i = Number(o.primero) || 0;
  if (o.porPagina) return escribirManifiesto(salida, o, semilla, ppp, await generarPorPagina(salida, o, r, I));
  for (const caso of lista) { if (!fijo && archivos.length >= o.cantidad) break; archivos.push(await escribirExpediente(salida, caso, i++, r, I, fijo, o.rd ? { documentos: o.rd } : undefined)); }
  if (fijo || archivos.length + 2 <= o.cantidad) archivos.push(...await escribirPartido(salida, i++, r, I));
  if (fijo || archivos.length + 6 <= o.cantidad) { archivos.push(...await escribirRotos(salida, i, r, I)); i += 4; }
  if (fijo) { const rc = azar(semilla + 13); for (const caso of CORTAS) archivos.push(await escribirExpediente(salida, caso, i++, rc, I, true)); }
  const total = Object.values(PESOS).reduce((a, b) => a + b, 0);
  while (!fijo && archivos.length < o.cantidad) {
    let x = r() * total, caso = null;
    for (const [k, p] of Object.entries(PESOS)) { if ((x -= p) < 0) { caso = k; break; } }
    archivos.push(await escribirExpediente(salida, caso || 'RES_FINAL', i++, r, I, false, o.rd ? { documentos: o.rd } : undefined));
  }
  return escribirManifiesto(salida, o, semilla, ppp, archivos);
}
function escribirManifiesto(salida, o, semilla, ppp, archivos) {
  const manifiesto = {
    nota: 'Expedientes INVENTADOS para pruebas: ningún nombre, DNI, cuenta ni expediente es real. Páginas contadas desde 1.',
    generado_con: 'pruebas/generar_expedientes.js', semilla, ppp, primero: Number(o.primero) || 0, cantidad: archivos.length,
    por_pagina: !!o.porPagina, sin_prefijo: !!o.sinPrefijo, documentos: !!o.documentos, casos: CASOS, archivos,
  };
  fs.writeFileSync(path.join(salida, 'manifiesto.json'), JSON.stringify(manifiesto, null, 1));
  return manifiesto;
}

if (require.main === module) {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) {
    const c = a[k].replace(/^--/, '');
    if (['salida', 'cantidad', 'semilla', 'ppp', 'primero'].includes(c)) o[c] = a[++k];
    else if (c === 'por-pagina') o.porPagina = true;
    else if (c === 'sin-prefijo') o.sinPrefijo = true;
    else if (c === 'documentos') o.documentos = true;
  }
  if (!o.salida) { console.error('Falta la carpeta: node pruebas/generar_expedientes.js --salida <carpeta> [--cantidad 200] [--semilla 1] [--ppp 40] [--primero 500]'); process.exit(2); }
  if (o.cantidad) o.cantidad = Number(o.cantidad);
  const t0 = Date.now();
  generar(o).then(m => {
    const mb = m.archivos.reduce((s, x) => s + (x.bytes || 0), 0) / 1048576;
    console.log(`Listo: ${m.archivos.length} ${m.por_pagina ? 'expedientes' : 'archivos'} (${mb.toFixed(1)} MB) en ${path.resolve(o.salida)}, en ${((Date.now() - t0) / 1000).toFixed(1)} s. La verdad de cada uno está en manifiesto.json.`);
  }).catch(e => { console.error('No se pudo generar: ' + e.message); process.exit(1); });
}

module.exports = { generar, escribirEnCaras, armarImagenes, CASOS, OCHO, EXTRAS, CORTAS, KIT, azar, pngGris, jpegGris, pdfConClave, textosResolucion, datosExpediente };

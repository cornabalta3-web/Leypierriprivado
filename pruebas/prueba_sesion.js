#!/usr/bin/env node
/*
 * Relevamiento Ley Pierri — prueba de «Mantener la sesión abierta» en la web
 * Ley 24.374 / Ley 8932 · Escribanía General de Gobierno de Córdoba
 * Diseño y desarrollo: Baltasar Corna Fantin, 2026.
 */
/**
 * pruebas/prueba_sesion.js — prueba en Chromium la sesión guardada de la versión web (web/pierri_web.js, recordarSesion y
 * retomarSesion), con el sitio que arma armar_web.js y un GitHub falso en memoria (como pruebas/prueba_panel_disco.js).
 * Los usuarios y las contraseñas son inventados y nada sale de la computadora.
 *
 * Qué controla:
 *   - la casilla «Mantener la sesión abierta en esta computadora» está tildada de entrada y recuerda la última elección;
 *   - con la casilla: recargar entra sin la contraseña; cerrar la pestaña y abrir otra, también; al día siguiente (el reloj
 *     de la página adelantado un día) pide la contraseña y borra lo guardado; «Cerrar sesión» la borra en el acto;
 *   - sin la casilla: recargar pide la contraseña, como siempre;
 *   - si la contraseña cambia (el administrador se la reinicia a alguien, o la cambia el administrador mismo) o la llave de
 *     los datos rota, la sesión guardada deja de servir: pide la contraseña, sin errores;
 *   - lo guardado es lo mínimo y no se puede sacar: en IndexedDB solo hay CryptoKey no extraíbles (exportKey falla), el
 *     usuario, el nombre, el perfil, el vencimiento (las 23:59 de hoy) y una huella; ni la contraseña ni bytes de llaves, y
 *     nada en localStorage ni sessionStorage salvo el sí/no de la casilla y lo que ya estaba (el token, cifrado);
 *   - la puesta en marcha (el alta del administrador), el ingreso y el cambio de contraseña siguen andando;
 *   - con GitHub caído (respuestas 503): al ingresar, «GitHub no está respondiendo: probá de nuevo en unos minutos.» con
 *     «Probar de nuevo»; al traer los datos, un recuadro con el mismo mensaje en lugar de las pantallas (sin la franja roja
 *     técnica ni tarjetas vacías), y «Probar de nuevo» los trae y abre la pantalla pedida, con los filtros de la dirección;
 *   - sin errores de JavaScript.
 *
 * Uso (en la carpeta del sistema):
 *   node pruebas/prueba_sesion.js
 *   además: --sitio <carpeta>   un sitio ya armado con «node armar_web.js --salida <carpeta>» (sin esto, lo arma en una
 *                               carpeta temporal y lo borra al final)
 *           --ver               muestra el navegador mientras corre
 * Necesita Playwright con su Chromium, instalado aparte y fuera de package.json (ver pruebas/prueba_panel_disco.js).
 * Termina con 0 si pasan todos los controles; con 1 si alguno falla (los nombra); con 2 si falta Playwright.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const R = path.resolve(__dirname, '..');

function cargarPlaywright() {
  const candidatos = [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'];
  for (const c of candidatos.filter(Boolean)) { try { return require(c); } catch (e) { /* el siguiente */ } }
  return null;
}
function opciones() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) { const c = a[k].replace(/^--/, ''); if (c === 'sitio') o[c] = path.resolve(a[++k]); else o[c] = true; }
  return o;
}
const resultados = [];
function control(nombre, ok, detalle) {
  resultados.push({ nombre, ok: !!ok, detalle });
  console.log(`${ok ? 'bien' : 'MAL '}  ${nombre}${detalle ? ' — ' + detalle : ''}`);
  return !!ok;
}

/** Un GitHub en memoria: lo justo para la puesta en marcha, los usuarios y los commits (como en prueba_panel_disco.js). */
function githubFalso(OWNER, REPO) {
  const G = { blobs: new Map(), trees: new Map(), commits: new Map(), refs: new Map(), mensajes: [] };
  const sha1 = s => crypto.createHash('sha1').update(s).digest('hex');
  let n = 0;
  const arbol = mapa => { const id = sha1('t' + (++n)); G.trees.set(id, mapa); return id; };
  const commit = (tree, parents, message) => { const id = sha1('c' + (++n)); G.commits.set(id, { tree, parents, message }); return id; };
  G.refs.set('main', commit(arbol(new Map()), [], 'Repositorio vacío'));
  G.archivoEn = (ref, ruta) => { const c = G.commits.get(G.refs.has(ref) ? G.refs.get(ref) : ref), b = c ? G.trees.get(c.tree).get(ruta) : null; return b ? G.blobs.get(b) : null; };
  const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS', 'access-control-expose-headers': '*' };
  G.ruta = async route => {
    const q = route.request(), url = new URL(q.url()), metodo = q.method();
    const json = (status, cuerpo) => route.fulfill({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: JSON.stringify(cuerpo) });
    if (metodo === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
    const pre = `/repos/${OWNER}/${REPO}`;
    if (!url.pathname.startsWith(pre)) return json(404, { message: 'Not Found' });
    const p = url.pathname.slice(pre.length), c = q.postData() ? JSON.parse(q.postData()) : null;
    let m;
    if (p === '' && metodo === 'GET') return json(200, { full_name: `${OWNER}/${REPO}`, permissions: { push: true } });
    if ((m = p.match(/^\/git\/ref\/heads\/(.+)$/)) && metodo === 'GET') { const r = G.refs.get(decodeURIComponent(m[1])); return r ? json(200, { object: { sha: r } }) : json(404, { message: 'Not Found' }); }
    if ((m = p.match(/^\/git\/commits\/([0-9a-f]+)$/)) && metodo === 'GET') {
      const k = G.commits.get(m[1]);
      return k ? json(200, { sha: m[1], tree: { sha: k.tree }, parents: k.parents.map(s => ({ sha: s })) }) : json(404, { message: 'Not Found' });
    }
    if (p === '/git/blobs' && metodo === 'POST') { const b = Buffer.from(c.content, c.encoding === 'base64' ? 'base64' : 'utf8'), id = sha1(b); G.blobs.set(id, b); return json(201, { sha: id }); }
    if (p === '/git/trees' && metodo === 'POST') {
      const base = c.base_tree ? new Map(G.trees.get(c.base_tree)) : new Map();
      for (const e of c.tree) { if (e.sha == null) base.delete(e.path); else base.set(e.path, e.sha); }
      return json(201, { sha: arbol(base) });
    }
    if (p === '/git/commits' && metodo === 'POST') return json(201, { sha: commit(c.tree, c.parents || [], c.message) });
    if ((m = p.match(/^\/git\/refs\/heads\/(.+)$/)) && metodo === 'PATCH') {
      const rama = decodeURIComponent(m[1]), actual = G.refs.get(rama), k = G.commits.get(c.sha);
      if (!k || (actual && k.parents[0] !== actual && !c.force)) return json(422, { message: 'Update is not a fast forward' });
      G.refs.set(rama, c.sha); G.mensajes.push(k.message); return json(200, { object: { sha: c.sha } });
    }
    if (p === '/git/refs' && metodo === 'POST') { const rama = c.ref.replace('refs/heads/', ''); if (G.refs.has(rama)) return json(422, { message: 'Reference already exists' }); G.refs.set(rama, c.sha); return json(201, { object: { sha: c.sha } }); }
    if ((m = p.match(/^\/contents\/(.+)$/)) && metodo === 'GET') {
      const b = G.archivoEn(url.searchParams.get('ref') || 'main', decodeURIComponent(m[1]));
      return b == null ? json(404, { message: 'Not Found' }) : route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'text/plain; charset=utf-8' }, CORS), body: b });
    }
    return json(404, { message: 'Not Found (GitHub falso)' });
  };
  return G;
}

/** Lo que hay en la base de la sesión guardada, mirado desde la página: el tipo de cada campo y, de las llaves, si exportKey falla. */
function mirarGuardado() {
  return new Promise(ok => {
    const r = indexedDB.open('pierri_sesion', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('sesion');
    r.onerror = () => ok({ error: String(r.error) });
    r.onsuccess = () => {
      const db = r.result, q = db.transaction('sesion').objectStore('sesion').get('actual');
      q.onsuccess = async () => {
        db.close(); const g = q.result; if (!g) return ok(null);
        const campos = {}, bytes = [];
        const hayBytes = (x, ruta) => { if (x instanceof ArrayBuffer || ArrayBuffer.isView(x)) bytes.push(ruta); else if (x && typeof x === 'object' && !(x instanceof CryptoKey)) for (const [k, v] of Object.entries(x)) hayBytes(v, ruta + '.' + k); };
        for (const [k, v] of Object.entries(g)) {
          if (v instanceof CryptoKey) {
            let exporta = false;
            for (const f of ['raw', 'pkcs8', 'jwk', 'spki']) { try { await crypto.subtle.exportKey(f, v); exporta = true; } catch (e) { /* no se puede: bien */ } }
            campos[k] = { tipo: 'CryptoKey', extractable: v.extractable, exporta };
          } else campos[k] = { tipo: typeof v, valor: typeof v === 'object' ? null : v };
          hayBytes(v, k);
        }
        ok({ campos, bytes, texto: JSON.stringify(g) });
      };
    };
  });
}

async function main() {
  const o = opciones();
  const pw = cargarPlaywright();
  if (!pw) { console.error('Falta Playwright (ver pruebas/prueba_panel_disco.js).'); return 2; }
  const temporales = [];
  try {
    let sitio = o.sitio;
    if (!sitio) {
      const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pierri-sesion-')); temporales.push(d); sitio = path.join(d, 'sitio');
      execFileSync(process.execPath, [path.join(R, 'armar_web.js'), '--salida', sitio], { cwd: R, stdio: 'pipe' });
    }
    const repoTxt = (fs.readFileSync(path.join(sitio, 'index.html'), 'utf8').match(/window\.PIERRI_WEB_REPO = (\{[^<]*?\});/) || [])[1];
    if (!repoTxt) throw new Error('no encuentro window.PIERRI_WEB_REPO en el index.html del sitio: ¿lo armó armar_web.js?');
    const { owner: OWNER, repo: REPO } = JSON.parse(repoTxt);
    const BASE = `https://${OWNER}.github.io/${REPO}/`;
    const G = githubFalso(OWNER, REPO);
    const ADMIN = 'admin.prueba', CLAVE = 'una frase larga de prueba 1', CONSULTA = 'consulta.prueba', CLAVE_C = 'otra frase de prueba 2', CLAVE_C2 = 'la frase nueva de prueba 3', CLAVE2 = 'la frase nueva del admin 4';
    console.log(`Prueba de «Mantener la sesión abierta»: sitio ${sitio} · ${BASE}`);

    const nav = await pw.chromium.launch({ headless: !o.ver });
    const errores = [];
    const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
    async function contexto() {
      const ctx = await nav.newContext({ viewport: { width: 1360, height: 900 } });
      await ctx.route('**/*', r => r.abort());
      // GitHub caído a pedido (sección 9): 'usuarios' contesta 503 a datos/usuarios.json; 'datos', a todo lo demás de datos/.
      ctx.caido = null;
      await ctx.route(BASE + '**', route => {
        const u = new URL(route.request().url()), rel = decodeURIComponent(u.pathname.slice(`/${REPO}/`.length)) || 'index.html';
        if (rel.startsWith('datos/') && ctx.caido && (ctx.caido === 'usuarios') === (rel === 'datos/usuarios.json')) return route.fulfill({ status: 503, body: 'no' });
        if (rel.startsWith('datos/')) { const b = G.archivoEn('main', rel); return b == null ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }, body: b }); }
        const f = path.join(sitio, rel);
        if (!f.startsWith(sitio + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, headers: { 'content-type': TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream' }, body: fs.readFileSync(f) });
      });
      await ctx.route('https://api.github.com/**', G.ruta);
      return ctx;
    }
    async function pagina(ctx, quien, desfaseMs) {
      const pg = await ctx.newPage();
      pg.on('pageerror', e => errores.push(`${quien}: ${e.message}`));
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_ABORTED/.test(m.text())) errores.push(`${quien}, consola: ${m.text()}`); });
      pg.on('dialog', d => d.accept());
      // El reloj de la página, adelantado (para «al día siguiente»): Date.now() y new Date() sin argumentos.
      if (desfaseMs) await pg.addInitScript(ms => { const D0 = Date; class D extends D0 { constructor(...a) { if (a.length) super(...a); else super(D0.now() + ms); } static now() { return D0.now() + ms; } } window.Date = D; }, desfaseMs);
      return pg;
    }
    /** Abre (o recarga) la página y espera a que diga qué muestra: la pantalla de ingreso o el Tablero con alguien adentro. */
    async function queMuestra(pg, recargar) {
      if (recargar) await pg.reload(); else await pg.goto(BASE + 'index.html');
      await pg.waitForFunction(() => { const v = id => { const e = document.getElementById(id); return e && !e.classList.contains('oculto'); };
        return (v('ingreso') && (v('ingForm') || v('ingInicial'))) || (v('pieUsuario') && document.getElementById('cargandoDatos').classList.contains('oculto')); }, null, { timeout: 60000, polling: 100 });
      await pg.waitForTimeout(200);
      return pg.evaluate(() => { const v = id => !document.getElementById(id).classList.contains('oculto');
        return { adentro: v('pieUsuario') && !v('ingreso'), ingreso: v('ingreso') && v('ingForm'), quien: (document.querySelector('#pieUsuario .quien b') || {}).textContent || '',
          casilla: !!document.getElementById('ingRecordar') && document.getElementById('ingRecordar').checked, casillaVisible: !!(document.getElementById('ingRecordar') || {}).offsetParent,
          error: (document.getElementById('ingError') || {}).textContent || '' }; });
    }
    async function ingresar(pg, usuario, clave, recordar) {
      await pg.fill('#ingUsuario', usuario); await pg.fill('#ingClave', clave);
      await pg.setChecked('#ingRecordar', recordar);
      await pg.click('#btnIngresar');
      await pg.waitForFunction(() => !document.getElementById('pieUsuario').classList.contains('oculto') && document.getElementById('cargandoDatos').classList.contains('oculto'), null, { timeout: 60000 });
    }
    async function salir(pg) {
      await Promise.all([pg.waitForNavigation({ timeout: 60000 }), pg.click('#btnSalir')]);
      return queMuestra(pg, false);
    }
    const guardado = pg => pg.evaluate(mirarGuardado);
    const almacen = pg => pg.evaluate(() => ({ local: Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])), sesion: Object.fromEntries(Object.keys(sessionStorage).map(k => [k, sessionStorage.getItem(k)])) }));
    const yo = pg => pg.evaluate(() => window.PIERRI_WEB.api('/api/yo').catch(e => ({ error: e.message })));

    // ── 1. La puesta en marcha (sigue andando) y un usuario de Consulta ──
    const ctx = await contexto();
    let pg = await pagina(ctx, 'pestaña 1');
    await pg.goto(BASE + 'index.html');
    await pg.waitForSelector('#ingInicial:not(.oculto)', { timeout: 60000 });
    await pg.fill('#iniUsuario', ADMIN); await pg.fill('#iniNombre', 'Administración de prueba');
    await pg.fill('#iniClave', CLAVE); await pg.fill('#iniClave2', CLAVE); await pg.fill('#iniToken', 'token-falso-de-prueba');
    await pg.click('#btnInicial');
    await pg.waitForSelector('#pieUsuario:not(.oculto)', { timeout: 60000 });
    control('la puesta en marcha (alta del administrador) sigue andando', G.mensajes.includes('Puesta en marcha'));
    await pg.evaluate(([u, c]) => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: u, nombre: 'Consulta de prueba', clave: c, rol: 'veedor' }) }), [CONSULTA, CLAVE_C]);
    let M = await salir(pg);
    control('la casilla «Mantener la sesión abierta en esta computadora» se ve y viene tildada', M.ingreso && M.casillaVisible && M.casilla && /Mantener la sesión abierta en esta computadora/.test(await pg.textContent('#ingForm')), JSON.stringify(M));

    // ── 2. Con la casilla: recargar entra sin la contraseña ──
    await ingresar(pg, ADMIN, CLAVE, true);
    let Y = await yo(pg);
    const hoy = new Date(); hoy.setHours(23, 59, 59, 999);
    control('con la casilla, la sesión vence a las 23:59 de hoy', Y.vence === hoy.getTime(), `${Y.vence} / ${hoy.getTime()}`);
    M = await queMuestra(pg, true);
    control('con la casilla, recargar entra sin pedir la contraseña', M.adentro && M.quien === 'Administración de prueba', JSON.stringify(M));
    // Lo guardado: lo mínimo y nada que se pueda sacar.
    let Gd = await guardado(pg);
    const llaves = Gd ? Object.entries(Gd.campos).filter(([, v]) => v.tipo === 'CryptoKey') : [];
    control('en IndexedDB, las llaves son CryptoKey no extraíbles: exportKey falla con todas', llaves.length === 3 && llaves.every(([, v]) => v.extractable === false && v.exporta === false), JSON.stringify(Gd && Gd.campos));
    control('en IndexedDB no hay bytes de llaves ni la contraseña: solo usuario, nombre, perfil, vencimiento y huella', Gd && !Gd.bytes.length && !Gd.texto.includes(CLAVE)
      && Object.keys(Gd.campos).sort().join() === 'huella,llaveApi,llaveToken,nombre,priv,rol,usuario,v,vence', Gd && `${Object.keys(Gd.campos).sort().join()} · bytes: ${Gd.bytes.join() || 'ninguno'}`);
    let A = await almacen(pg);
    control('en localStorage y sessionStorage no queda la sesión: solo el sí/no de la casilla y el token cifrado', A.local.pierri_recordar === 'si' && !JSON.stringify(A).includes(CLAVE)
      && Object.keys(A.local).every(k => ['pierri_recordar', 'pierri_web_token', 'pierri_tema'].includes(k)) && !Object.keys(A.sesion).length, Object.keys(A.local).join(', ') + ' · ' + Object.keys(A.sesion).join(', '));
    // Cerrar la pestaña y abrir otra.
    await pg.close();
    pg = await pagina(ctx, 'pestaña 2');
    M = await queMuestra(pg, false);
    control('con la casilla, cerrar la pestaña y abrir otra entra sin pedir la contraseña', M.adentro, JSON.stringify(M));
    Y = await yo(pg);
    control('… y la sesión retomada sigue con el mismo vencimiento (no corre el cierre por 30 minutos sin uso)', Y.vence === hoy.getTime(), String(Y.vence));

    // ── 3. Al día siguiente pide la contraseña, y borra lo guardado ──
    const manana = await pagina(ctx, 'pestaña de mañana', 24 * 3600 * 1000);
    M = await queMuestra(manana, false);
    Gd = await guardado(manana);
    control('al día siguiente pide la contraseña y borra lo guardado', M.ingreso && !M.adentro && Gd === null, JSON.stringify(M) + ' · ' + JSON.stringify(Gd));
    await manana.close();
    // La pestaña de hoy, al recargar: lo guardado ya no está.
    M = await queMuestra(pg, true);
    control('borrada la sesión guardada, la pestaña de hoy también pide la contraseña al recargar', M.ingreso, JSON.stringify(M));

    // ── 4. «Cerrar sesión» la borra en el acto ──
    await ingresar(pg, ADMIN, CLAVE, true);
    M = await salir(pg);
    Gd = await guardado(pg);
    control('«Cerrar sesión» borra lo guardado: la página pide la contraseña', M.ingreso && Gd === null, JSON.stringify(M));
    M = await queMuestra(pg, true);
    control('… y al recargar sigue pidiéndola', M.ingreso, JSON.stringify(M));

    // ── 5. Sin la casilla, como siempre ──
    await ingresar(pg, ADMIN, CLAVE, false);
    Gd = await guardado(pg); Y = await yo(pg);
    control('sin la casilla no se guarda nada y la sesión no vence a la medianoche', Gd === null && !Y.vence, JSON.stringify(Y.vence));
    M = await queMuestra(pg, true);
    control('sin la casilla, recargar pide la contraseña', M.ingreso, JSON.stringify(M));
    control('la casilla recuerda la última elección (destildada)', M.casilla === false && (await almacen(pg)).local.pierri_recordar === 'no', JSON.stringify(M));

    // ── 6. Consulta, en otra computadora (otro contexto), con la casilla; el administrador le reinicia la contraseña ──
    await ingresar(pg, ADMIN, CLAVE, true);
    const ctx2 = await contexto();
    let pc = await pagina(ctx2, 'consulta');
    M = await queMuestra(pc, false);
    await ingresar(pc, CONSULTA, CLAVE_C, true);
    M = await queMuestra(pc, true);
    control('Consulta, con la casilla: recargar entra sin la contraseña', M.adentro && M.quien === 'Consulta de prueba', JSON.stringify(M));
    Gd = await guardado(pc);
    control('Consulta: lo guardado es su llave privada no extraíble, sin las llaves del administrador', Gd && Gd.campos.priv.tipo === 'CryptoKey' && Gd.campos.priv.exporta === false && !Gd.campos.llaveToken && !Gd.bytes.length, JSON.stringify(Gd && Gd.campos));
    await pg.evaluate(([u, c]) => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'reiniciar_clave', usuario: u, clave: c }) }), [CONSULTA, CLAVE_C2]);
    M = await queMuestra(pc, true);
    Gd = await guardado(pc);
    control('con la contraseña cambiada, la sesión guardada deja de servir: pide la contraseña y la borra, sin errores', M.ingreso && !M.error && Gd === null, JSON.stringify(M));
    await ingresar(pc, CONSULTA, CLAVE_C2, true);
    control('… y entra con la contraseña nueva', (await queMuestra(pc, true)).adentro);
    // Reiniciar una contraseña rota la llave de los datos: la sesión guardada del administrador (anterior al cambio) tampoco sirve.
    M = await queMuestra(pg, true);
    control('la llave de los datos rotó: la sesión guardada del administrador pide la contraseña', M.ingreso && !M.error, JSON.stringify(M));
    await ingresar(pg, ADMIN, CLAVE, true);
    // Desactivar a Consulta: su sesión guardada deja de servir.
    await pg.evaluate(u => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'activo', usuario: u, activo: false }) }), CONSULTA);
    M = await queMuestra(pc, true);
    control('con el usuario desactivado, la sesión guardada deja de servir: pide la contraseña', M.ingreso && !M.error && (await guardado(pc)) === null, JSON.stringify(M));
    await ctx2.close();

    // ── 7. El cambio de contraseña del administrador (en la sesión que quedó abierta) sigue andando y deja sin valor lo guardado ──
    await pg.evaluate(([a, n]) => window.PIERRI_WEB.api('/api/clave', { method: 'POST', body: JSON.stringify({ actual: a, nueva: n }) }), [CLAVE, CLAVE2]);
    M = await queMuestra(pg, true);
    control('después de cambiar su contraseña, el administrador tiene que ingresar de nuevo', M.ingreso && !M.error, JSON.stringify(M));
    await ingresar(pg, ADMIN, CLAVE2, true);
    M = await queMuestra(pg, true);
    control('… con la contraseña nueva, y la sesión vuelve a quedar guardada', M.adentro, JSON.stringify(M));

    // ── 8. La pestaña que quedó abierta pasada la medianoche: la próxima acción pide la contraseña ──
    await pg.evaluate(() => { const D0 = Date, ms = 24 * 3600 * 1000; class D extends D0 { constructor(...a) { if (a.length) super(...a); else super(D0.now() + ms); } static now() { return D0.now() + ms; } } window.Date = D; });
    const e8 = await pg.evaluate(() => window.PIERRI_WEB.api('/api/datos').then(() => '', e => e.message));
    await pg.waitForNavigation({ timeout: 15000 }).catch(() => {});
    M = await queMuestra(pg, false);
    control('pasada la medianoche con la pestaña abierta, la próxima acción dice que la sesión terminó y pide la contraseña', /terminó/.test(e8) && M.ingreso && (await guardado(pg)) === null, `${e8} · ${JSON.stringify(M)}`);

    // ── 9. GitHub caído: mensajes en castellano llano y «Probar de nuevo» ──
    await ingresar(pg, ADMIN, CLAVE2, false);
    await pg.evaluate(([u, c]) => window.PIERRI_WEB.api('/api/usuarios', { method: 'POST', body: JSON.stringify({ accion: 'crear', usuario: u, nombre: 'Consulta 2 de prueba', clave: c, rol: 'veedor' }) }), ['consulta2.prueba', CLAVE_C]);
    const ctx3 = await contexto();
    const pe = await pagina(ctx3, 'GitHub caído');
    await pe.goto(BASE + 'index.html#expedientes?res=ELEGIBLE');
    await pe.waitForSelector('#ingForm:not(.oculto)', { timeout: 60000 });
    ctx3.caido = 'usuarios';
    await pe.fill('#ingUsuario', 'consulta2.prueba'); await pe.fill('#ingClave', CLAVE_C); await pe.setChecked('#ingRecordar', false); await pe.click('#btnIngresar');
    await pe.waitForFunction(() => !document.getElementById('ingError').classList.contains('oculto'), null, { timeout: 30000 }).catch(() => {});
    let E = await pe.evaluate(() => ({ t: document.getElementById('ingError').firstChild ? document.getElementById('ingError').firstChild.textContent : '', boton: (document.querySelector('#ingError .ing-reintentar') || {}).textContent }));
    control('GitHub caído al ingresar: «GitHub no está respondiendo: probá de nuevo en unos minutos.» con «Probar de nuevo» (sin «respuesta 503» ni el nombre de un archivo)', E.t === 'GitHub no está respondiendo: probá de nuevo en unos minutos.' && E.boton === 'Probar de nuevo', JSON.stringify(E));
    ctx3.caido = 'datos';
    await pe.click('#ingError .ing-reintentar');
    await pe.waitForFunction(() => !document.getElementById('errorDatos').classList.contains('oculto'), null, { timeout: 60000 }).catch(() => {});
    E = await pe.evaluate(() => ({ t: document.getElementById('errorDatos').innerText.replace(/\s+/g, ' ').trim(), aviso: document.getElementById('aviso').innerText.trim(),
      vistas: [...document.querySelectorAll('main > .vista')].filter(v => v.offsetParent).length, boton: !!document.getElementById('btnReintentarDatos') }));
    control('GitHub caído al traer los datos: un recuadro con el mensaje y «Probar de nuevo», sin franja técnica ni tarjetas vacías', /^GitHub no está respondiendo Probá de nuevo en unos minutos\./.test(E.t) && E.boton && !E.aviso && E.vistas === 0, JSON.stringify(E));
    ctx3.caido = null;
    await pe.click('#btnReintentarDatos');
    await pe.waitForFunction(() => document.getElementById('errorDatos').classList.contains('oculto') && document.getElementById('cargandoDatos').classList.contains('oculto') && !document.getElementById('v-expedientes').classList.contains('oculto'), null, { timeout: 60000 }).catch(() => {});
    E = await pe.evaluate(() => ({ h: location.hash, eleg: (document.querySelector('#filtros .chip[data-f="ELEGIBLE"]') || {}).getAttribute && document.querySelector('#filtros .chip[data-f="ELEGIBLE"]').getAttribute('aria-pressed') }));
    control('«Probar de nuevo» trae los datos y abre la pantalla pedida, con los filtros de la dirección (#expedientes?res=ELEGIBLE)', E.h === '#expedientes?res=ELEGIBLE' && E.eleg === 'true', JSON.stringify(E));
    await ctx3.close();

    control('sin errores de JavaScript', !errores.length, errores.slice(0, 4).join(' | '));
    await nav.close();
  } catch (e) { control('la prueba terminó sin un error inesperado', false, e.stack); }
  finally { for (const d of temporales) fs.rmSync(d, { recursive: true, force: true }); }
  const mal = resultados.filter(r => !r.ok);
  console.log(mal.length ? `${mal.length} de ${resultados.length} controles fallaron` : `los ${resultados.length} controles dieron bien`);
  return mal.length ? 1 : 0;
}
main().then(c => process.exit(c));

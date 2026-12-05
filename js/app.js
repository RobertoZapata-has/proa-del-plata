// Proa del Plata · la aplicación (pantallas, turnos, compu y juego online)
import * as R from './reglas.js';
import { elegirJugada, NIVELES } from './ia.js';
import { crearEscena } from './escena.js';
import { cargarModelos } from './barcos.js';
import { Sonido } from './sonido.js';
import { crearRed, nuevaSala, extraLink } from './red.js';
import { vineta, precargar, PERSONAJES } from './vigias.js';
import { CAPITULOS, EPILOGO, capitulo, estrellasDe, textoEstrellas } from './campana.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const leer = (k, def = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const borrar = k => { try { localStorage.removeItem(k); } catch (e) {} };
const esperar = ms => new Promise(r => setTimeout(r, ms));
const bandoDe = q => (q === 'h' ? 'p' : 'r');
const nombreBarco = (q, rol) => R.NOMBRES[bandoDe(q)][rol];
const laNave = (q, rol) => { const n = nombreBarco(q, rol); return (/^(Bergant|Falucho)/.test(n) ? 'el ' : 'la ') + n; };
const corto = rol => ({ fragata: 'Fragata', bergantin: 'Bergantín', goleta: 'Goleta', canonera: 'Cañonera', falucho: 'Falucho' })[rol];
const cortoBando = (q, rol) => bandoDe(q) === 'r' ? ({ fragata: 'Corbeta', bergantin: 'Bergantín', goleta: 'Goleta', canonera: 'Balandra', falucho: 'Lancha' })[rol] : corto(rol);
const icono = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const fila = r => r + 1, col = c => R.LETRAS[c];

// ---------- Ajustes ----------
const A = Object.assign({ sonido: true, calidad: 'auto', noche: false, nivel: 'marinero' }, leer('pdp-ajustes', {}));
if (!['auto', 'alta', 'media', 'baja'].includes(A.calidad)) A.calidad = 'auto';
const guardarAjustes = () => escribir('pdp-ajustes', A);
Sonido.activo = A.sonido;

// ---------- Escena ----------
await cargarModelos(); // los barcos de Blender; si no llegan, quedan los hechos con código
const esc = crearEscena($('lienzo'));
window.__esc = esc;
esc.setCalidad(A.calidad);

// ---------- Modo invitación: solo el capitán (con su código) crea partidas ----------
// El código no está escrito acá: solo su huella (SHA-256). Se carga una vez con ?capitan=CODIGO
// o tocando 5 veces el logo de la pantalla "próximamente".
const HUELLA_CAPITAN = '95a3df343be732fd0027691ae9e0023b947e8bb590249b4c40016f415d2a3387';
async function huella(txt) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt.trim().toLowerCase())); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return ''; }
}
async function probarCodigo(txt) { if (txt && await huella(txt) === HUELLA_CAPITAN) { escribir('pdp-capitan', txt.trim().toLowerCase()); guardarFirme(); return true; } return false; }
// le pide al navegador que no borre los datos del juego cuando el celu se queda sin espacio
function guardarFirme() { try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} }
let CAPITAN = false;
{
  const q = new URLSearchParams(location.search);
  if (q.get('capitan')) { await probarCodigo(q.get('capitan')); q.delete('capitan'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }
  CAPITAN = !!leer('pdp-capitan') && await huella(leer('pdp-capitan')) === HUELLA_CAPITAN;
  if (CAPITAN) guardarFirme();
}

// ---------- Estado ----------
const S = {
  modo: null, yo: 'h', cfg: null, flota: [], log: [], est: null,
  fase: 'portada', listo: false, rivalListo: false,
  nivel: A.nivel, flotaCpu: null, tipo: null, mision: null, fecha: null, saltar: false,
  sala: null, red: null, pend: null, rivalFlota: null, chat: [], chatNuevo: false, conectado: false,
  poder: null, orient: true, mira: null, sel: null, dir: 1,
  ocupado: false, vista: 'mio',
  flotas: null, listos: null, // modo de a dos en el mismo cel: las dos flotas y quién ya zarpó
};
window.__S = S;
const rival = () => R.otro(S.yo);
const rivalCpu = () => (S.tipo === 'mision' && capitulo(S.mision)?.rival) || 'Romarate';
const jefe = q => (bandoDe(q) === 'p' ? 'Brown' : 'Romarate');
const nombreRival = () => S.modo === 'cpu' ? rivalCpu() : S.modo === 'local' ? jefe(rival()) : 'tu amigo';
const NombreRival = () => S.modo === 'cpu' ? rivalCpu() : S.modo === 'local' ? jefe(rival()) : 'Tu amigo';
const clavePartida = t => t === 'parte' ? 'pdp-parte' : t === 'mision' ? 'pdp-mision' : 'pdp-cpu';

function estado() { S.est = R.reconstruir(S.cfg, S.yo, S.flota, S.log); return S.est; }

function guardar() {
  if (S.modo === 'cpu') escribir(clavePartida(S.tipo), { cfg: S.cfg, flota: S.flota, flotaCpu: S.flotaCpu, log: S.log, nivel: S.nivel, listo: S.listo, tipo: S.tipo, mision: S.mision, fecha: S.fecha });
  if (S.modo === 'local' && S.flotas) {
    S.flotas[S.yo] = S.flota;
    escribir('pdp-local', { cfg: S.cfg, flotas: S.flotas, listos: S.listos, log: S.log });
  }
  if (S.modo === 'online' && S.sala) {
    escribir('pdp-sala-' + S.sala, { yo: S.yo, cfg: S.cfg, flota: S.flota, log: S.log, listo: S.listo, rivalListo: S.rivalListo, pend: S.pend, rivalFlota: S.rivalFlota, chat: S.chat.slice(-60), tokInv: S.tokInv || null, ts: Date.now() });
    escribir('pdp-ultima', { sala: S.sala, yo: S.yo, fin: !!(S.est && S.est.fin), ts: Date.now() });
  }
}

// =====================================================================
//  AVISOS Y GRITOS
// =====================================================================
function aviso(txt, tipo = '', ms = 2600) {
  const d = document.createElement('div'); d.className = 'aviso ' + tipo; d.innerHTML = txt;
  const cont = $('avisos'); cont.appendChild(d);
  while (cont.children.length > 3) cont.firstChild.remove();
  setTimeout(() => { d.classList.add('sale'); setTimeout(() => d.remove(), 450); }, ms);
}
function grito(txt, sub = '', azul = false) {
  const g = $('grito'); g.hidden = false; g.className = azul ? 'azul' : '';
  g.innerHTML = `<div class="g">${txt}${sub ? `<small>${sub}</small>` : ''}</div>`;
  clearTimeout(g._t); g._t = setTimeout(() => { g.hidden = true; }, 1650);
  if (navigator.vibrate) try { navigator.vibrate(azul ? [80, 40, 160] : [40]); } catch (e) {}
}

// =====================================================================
//  ARRIBA (cartel y flotas)
// =====================================================================
function cartel(t, s = '', mio = false) { $('cartelT').textContent = t; $('cartelS').textContent = s; $('cartel').classList.toggle('mio', mio); }
function pintarFlotas() {
  const est = S.est;
  const yoB = bandoDe(S.yo), elB = bandoDe(rival());
  $('flotaYo').className = 'flota ' + yoB; $('flotaEl').className = 'flota ' + elB;
  $('flotaYoN').textContent = yoB === 'p' ? 'Patriotas' : 'Realistas';
  $('flotaElN').textContent = S.tipo === 'parte' ? 'Realistas' : S.modo === 'cpu' ? rivalCpu() : (elB === 'p' ? 'Patriotas' : 'Realistas');
  // cada barco con sus casillas: amarillas las tocadas (solo las mías se saben), tachado si está hundido
  const pip = (rolId, hundida, danio) => `<span class="nave${hundida ? ' hundida' : ''}" title="${rolId}">${Array.from({ length: R.rol(rolId).largo }, (_, k) => `<i${danio && danio[k] && !hundida ? ' class="t"' : ''}></i>`).join('')}</span>`;
  const misRoles = R.rolesDe(S.cfg, S.yo), susRoles = R.rolesDe(S.cfg, rival());
  const mios = misRoles.map(id => { const b = est && est.mia.barcos.find(x => x.rol === id); return pip(id, b && b.hundido, b && b.danio); }).join('');
  const hund = new Set(est ? est.hundidosRival.map(h => h.rol) : []);
  const suyos = susRoles.map(id => pip(id, hund.has(id))).join('');
  if (S.tipo === 'parte') { // no hay flota propia: el contador de turnos
    $('flotaYoN').textContent = 'Parte del día';
    $('flotaYo').querySelector('.pips').innerHTML = `<span class="cuenta">${est ? est.jugadas.h : 0} turno${est && est.jugadas.h === 1 ? '' : 's'}</span>`;
  } else $('flotaYo').querySelector('.pips').innerHTML = mios;
  $('flotaEl').querySelector('.pips').innerHTML = suyos;
}

// =====================================================================
//  ABAJO (tabla de acciones)
// =====================================================================
const OLA_SVG = `<svg class="ola-anim" viewBox="0 0 34 20"><path d="M1 12c4-6 8-6 12 0s8 6 12 0 6-4 8-2" fill="none" stroke="#7fd6ff" stroke-width="2.4"><animate attributeName="d" dur="1.6s" repeatCount="indefinite" values="M1 12c4-6 8-6 12 0s8 6 12 0 6-4 8-2;M1 10c4 6 8 6 12 0s8-6 12 0 6 4 8 2;M1 12c4-6 8-6 12 0s8 6 12 0 6-4 8-2"/></path></svg>`;

function pintarTabla() {
  const t = $('tabla'); let h = '';
  const est = S.est;
  if (S.fase === 'conectando') {
    h = `<div class="espera">${OLA_SVG}<span>Conectando con tu amigo…</span></div><div class="botones" style="margin-top:8px"><button class="btn chico" data-act="abandonar"><span>Salir</span></button></div>`;
  } else if (S.fase === 'armado') {
    const v = R.validarFlota(R.mapaPorId(S.cfg.mapa), S.flota, R.rolesDe(S.cfg, S.yo).length);
    h = `<h3>Acomodá tu escuadra <small>${bandoDe(S.yo) === 'p' ? 'Patriotas · Brown' : 'Realistas · Romarate'}</small></h3>
    <div id="msjAbajo">${v.ok ? 'Tocá un barco y arrastralo. Tocalo de nuevo para girarlo.' : `<b>${v.motivo}.</b>`}</div>
    <div class="fichas">${S.flota.map((b, i) => `<button class="ficha barco${S.sel === i ? ' sel' : ''}${v.malos.has(i) ? ' mal' : ''}" data-act="elegir" data-i="${i}">
      <div class="n">${cortoBando(S.yo, b.rol)}</div><div class="nave">${'<i></i>'.repeat(R.rol(b.rol).largo)}</div><div class="d">${R.PODERES[R.rol(b.rol).poder].nombre}</div></button>`).join('')}</div>
    <div class="botones"><button class="btn chico" data-act="girar" ${S.sel === null ? 'disabled' : ''}>${icono('girar')} Girar</button>
      <button class="btn chico" data-act="azar">${icono('dado')} Al azar</button>
      <button class="btn fuego" data-act="zarpar" ${v.ok ? '' : 'disabled'}>${icono('ancla')} ¡Zarpar!</button></div>`;
  } else if (S.fase === 'espera') {
    h = `<div class="espera">${OLA_SVG}<span>${S.conectado ? 'Tu amigo todavía está acomodando su flota…' : 'Esperando que tu amigo entre a la batalla…'}</span></div>
    <div class="botones" style="margin-top:8px">${!S.conectado ? `<button class="btn chico" data-act="abandonar"><span>Abandonar</span></button>` : ''}${S.yo === 'h' && !S.conectado ? `<button class="btn azul" data-act="invitar">${icono('botella')} Mandar el link</button>` : ''}<button class="btn" data-act="vista">${icono('ojo')} ${S.vista === 'mio' ? 'Aguas enemigas' : 'Mi flota'}</button></div>`;
  } else if (S.fase === 'combate' && est) {
    if (est.turno === S.yo && !S.ocupado) {
      const fichas = [`<button class="ficha${!S.poder ? ' sel' : ''}" data-act="poder" data-p=""><span class="hx">${icono('tiro')}</span><span class="n">Tiro</span></button>`];
      for (const Ro of R.ROLES) {
        if (S.cfg.poderes ? !S.cfg.poderes.includes(Ro.poder) : !R.rolesDe(S.cfg, S.yo).includes(Ro.id)) continue;
        const P = R.PODERES[Ro.poder], b = est.mia.barcos.find(x => x.rol === Ro.id);
        const ok = est.poderes[Ro.poder], tag = b && b.hundido ? 'hundido' : est.usados[S.yo][Ro.poder] ? 'usado' : '';
        fichas.push(`<button class="ficha${S.poder === Ro.poder ? ' sel' : ''}" data-act="poder" data-p="${Ro.poder}" ${ok ? '' : 'disabled'}>${tag ? `<span class="tag">${tag}</span>` : ''}<span class="hx">${icono(Ro.poder)}</span><span class="n">${P.nombre}</span></button>`);
      }
      if (S.cfg.noche) {
        const puede = est.mia.barcos.some((b, i) => R.maniobraLegal(S.cfg, est.mia, i, 1) || R.maniobraLegal(S.cfg, est.mia, i, -1));
        fichas.push(`<button class="ficha${S.poder === 'maniobra' ? ' sel' : ''}" data-act="poder" data-p="maniobra" ${puede ? '' : 'disabled'}><span class="hx">${icono('maniobra')}</span><span class="n">Maniobrar</span></button>`);
      }
      const { texto, ok } = textoFuego();
      const girar = S.poder === 'andanada' || S.poder === 'sondeo';
      h = `<div id="msjAbajo">${ayudaPoder()}</div><div class="fichas">${fichas.join('')}</div>
      <div class="botones">${S.poder === 'maniobra' && S.sel !== null ? `<button class="btn chico" data-act="dir" data-d="-1" ${R.maniobraLegal(S.cfg, est.mia, S.sel, -1) ? '' : 'disabled'}>◀ Atrás</button><button class="btn chico" data-act="dir" data-d="1" ${R.maniobraLegal(S.cfg, est.mia, S.sel, 1) ? '' : 'disabled'}>Adelante ▶</button>` :
        (S.tipo === 'parte' ? '' : `<button class="btn chico" data-act="vista">${icono('ojo')} ${S.vista === 'mio' ? 'Enemigo' : 'Mi flota'}</button>`)}
        ${girar ? `<button class="btn chico" data-act="orient">${icono('girar')}</button>` : ''}
        <button class="btn fuego" data-act="fuego" ${ok ? '' : 'disabled'}>${S.poder ? icono(S.poder === 'maniobra' ? 'maniobra' : S.poder) : icono('fuego')} ${texto}</button></div>`;
    } else if (est.turno === rival() && !S.ocupado) {
      h = `<div class="espera">${OLA_SVG}<span>${S.modo === 'cpu' ? rivalCpu() + ' prepara los cañones…' : S.modo === 'local' ? 'Le toca a ' + jefe(rival()) + '…' : (S.conectado ? 'Turno de tu amigo…' : 'Tu amigo se desconectó. Lo esperamos…')}</span></div>
      <div class="botones" style="margin-top:8px">${S.modo === 'online' && !S.conectado ? `<button class="btn chico" data-act="abandonar"><span>Abandonar</span></button>` : ''}<button class="btn" data-act="vista">${icono('ojo')} ${S.vista === 'mio' ? 'Ver aguas enemigas' : 'Ver mi flota'}</button></div>`;
    } else {
      h = `<div class="espera">${OLA_SVG}<span>${S.pend ? 'Disparando…' : '¡Fuego!'}</span></div>`;
    }
  } else if (S.fase === 'fin') {
    if (S.tipo === 'parte') h = `<div class="botones"><button class="btn fuego" data-act="resultado">Resultado</button><button class="btn" data-act="inicio">Inicio</button></div>`;
    else if (S.tipo === 'mision') h = `<div class="botones"><button class="btn fuego" data-act="resultado">Resultado</button><button class="btn" data-act="campana">Campaña</button></div>`;
    else h = `<div class="botones"><button class="btn fuego" data-act="revancha">${icono('fuego')} Revancha</button><button class="btn" data-act="resultado">Resultado</button>${CAPITAN ? `<button class="btn" data-act="inicio">Inicio</button>` : `<button class="btn" data-act="abandonar">Salir</button>`}</div>`;
  }
  t.innerHTML = h;
  requestAnimationFrame(ajustarMargenes);
}

let margenesPrev = [0, 0];
function ajustarMargenes() {
  if (S.fase === 'portada') return;
  const sup = $('arriba').hidden ? 20 : $('arriba').getBoundingClientRect().bottom + 8;
  const inf = $('abajo').hidden ? 20 : innerHeight - $('abajo').getBoundingClientRect().top + 8;
  $('avisos').style.top = sup + 'px';
  if (Math.abs(sup - margenesPrev[0]) > 6 || Math.abs(inf - margenesPrev[1]) > 24) { margenesPrev = [sup, inf]; esc.margenes(sup, inf); }
}
addEventListener('resize', () => setTimeout(() => { margenesPrev = [0, 0]; ajustarMargenes(); }, 120));

function ayudaPoder() {
  if (!S.poder) return S.vista === 'mio' ? 'Estás mirando tu flota. Tocá «Enemigo» para apuntar.' : 'Tocá una casilla del río enemigo. Tocala dos veces para disparar.';
  if (S.poder === 'mina') return 'Elegí una casilla <b>de tus aguas</b> sin barco para esconder la mina.';
  if (S.poder === 'maniobra') return S.sel === null ? 'Tocá uno de tus barcos tocados para moverlo una casilla.' : 'Elegí hacia dónde lo movés.';
  return R.PODERES[S.poder].texto;
}
function celdasApuntadas() {
  if (!S.mira) return [];
  const { r, c } = S.mira;
  if (!S.poder) return [[r, c]];
  if (S.poder === 'mina') return [[r, c]];
  return R.areaDe(S.poder, r, c, S.orient);
}
function apuntaValido() {
  if (!S.mira) return false;
  const est = S.est, { r, c } = S.mira;
  if (!S.poder) return R.tiroLegal(S.cfg, est.vista, r, c);
  if (S.poder === 'mina') return R.minaLegal(S.cfg, est.mia, r, c);
  if (S.poder === 'maniobra') return false;
  const mapa = R.mapaPorId(S.cfg.mapa);
  return celdasApuntadas().some(([a, b]) => R.terreno(mapa, a, b) !== 'isla');
}
function textoFuego() {
  if (S.poder === 'maniobra') return { texto: 'Maniobrar', ok: S.sel !== null && R.maniobraLegal(S.cfg, S.est.mia, S.sel, S.dir) };
  const ok = apuntaValido();
  if (!S.mira) return { texto: S.poder === 'mina' ? 'Elegí dónde' : S.poder ? R.PODERES[S.poder].nombre : '¡Fuego!', ok: false };
  const { r, c } = S.mira, nm = R.nombreCelda(r, c);
  const T = { andanada: '¡Andanada!', cruz: '¡Fuego cruzado!', bengala: 'Lanzar bengala', sondeo: S.orient ? `Sondear fila ${fila(r)}` : `Sondear columna ${col(c)}`, mina: `Fondear en ${nm}` };
  return { texto: S.poder ? T[S.poder] : `¡Fuego a ${nm}!`, ok };
}
function pintarMira() {
  if (S.fase === 'armado') return pintarArmado();
  esc.resaltar('rival', []); esc.resaltar('mio', []);
  if (S.fase !== 'combate' || !S.est || S.est.turno !== S.yo || S.ocupado) return;
  if (S.poder === 'maniobra') {
    const lista = [];
    S.est.mia.barcos.forEach((b, i) => {
      if (!(R.maniobraLegal(S.cfg, S.est.mia, i, 1) || R.maniobraLegal(S.cfg, S.est.mia, i, -1))) return;
      for (const [r, c] of R.celdasDe(b)) lista.push({ r, c, tipo: S.sel === i ? 'apunta' : 'sel' });
    });
    if (S.sel !== null && R.maniobraLegal(S.cfg, S.est.mia, S.sel, S.dir)) {
      const b = S.est.mia.barcos[S.sel], nb = { ...b, r: b.h ? b.r : b.r + S.dir, c: b.h ? b.c + S.dir : b.c };
      for (const [r, c] of R.celdasDe(nb)) lista.push({ r, c, tipo: 'area' });
    }
    esc.resaltar('mio', lista); return;
  }
  if (!S.mira) return;
  const tab = S.poder === 'mina' ? 'mio' : 'rival', ok = apuntaValido();
  const lista = celdasApuntadas().map(([r, c]) => ({ r, c, tipo: r === S.mira.r && c === S.mira.c ? (ok ? 'apunta' : 'nope') : 'area' }));
  esc.resaltar(tab, lista);
}

// =====================================================================
//  ESCENA ESTÁTICA (barcos, fuegos, marcas) a partir del estado
// =====================================================================
let recientes = new Set();
function sincronizar(restaurando = false) {
  const est = S.est; if (!est) return;
  esc.flota(est.mia.barcos, bandoDe(S.yo));
  const fuegos = [];
  est.mia.barcos.forEach((b, i) => {
    if (b.hundido) { const cs = R.celdasDe(b); fuegos.push({ clave: 'mh' + i, tab: 'mio', r: cs[Math.floor(cs.length / 2)][0], c: cs[Math.floor(cs.length / 2)][1], tipo: 'humo', y: .1 }); esc.ponerRestos('mio:' + b.rol, 'mio', b); return; }
    R.celdasDe(b).forEach(([r, c], s) => { if (b.danio[s] && S.fase !== 'armado') fuegos.push({ clave: `m${i}-${s}`, tab: 'mio', r, c, tipo: 'fuego', y: .38 }); });
  });
  for (let r = 0; r < R.N; r++) for (let c = 0; c < R.N; c++) if (est.vista[r][c].e === 'impacto') fuegos.push({ clave: `r${r},${c}`, tab: 'rival', r, c, tipo: 'fuego', y: .1 });
  for (const h of est.hundidosRival) { const cs = R.celdasDe(h), m = cs[Math.floor(cs.length / 2)]; fuegos.push({ clave: 'rh' + h.rol, tab: 'rival', r: m[0], c: m[1], tipo: 'humo', y: .1 }); esc.ponerRestos('rival:' + h.rol, 'rival', h); }
  esc.ponerFuegos(fuegos);
  esc.marcas('rival', est.vista, { recientes, noche: S.cfg.noche, restaurando });
  esc.marcas('mio', est.recibidos, { mio: true, recientes, noche: S.cfg.noche, restaurando });
  esc.insignias('rival', est.sondeos);
  esc.ponerMina(est.mia.mina);
  if (S.rivalFlota && S.fase === 'fin') esc.revelar(S.rivalFlota, bandoDe(rival()));
}

function prepararTablero() {
  esc.portada(false); esc.dormir(false);
  esc.setNoche(S.cfg.noche);
  esc.ponerMapa(R.mapaPorId(S.cfg.mapa));
  esc.limpiarMarcas(); esc.quitarRestos(); esc.limpiarRival(); esc.ponerFuegos([]);
  $('arriba').hidden = false; $('abajo').hidden = false; $('portada').hidden = true;
  $('bChat').hidden = S.modo !== 'online'; if (S.modo !== 'online') $('botellaMar').hidden = true;
  margenesPrev = [0, 0];
}

// =====================================================================
//  PORTADA
// =====================================================================
let instalar = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; if (S.fase === 'portada') pintarPortada(); });

function pintarProximo() {
  S.fase = 'portada';
  $('arriba').hidden = true; $('abajo').hidden = true; $('portada').hidden = false; $('chat').hidden = true;
  esc.portada(true); esc.dormir(true);
  $('menuPortada').innerHTML = `<div class="proximo"><b>Próximamente en Play Store</b><span>Si te invitaron a una batalla, abrí el link que te mandaron.</span></div>
    <form class="codigoCap" id="codigoCap" hidden><input id="codigoIn" placeholder="Código de capitán" autocomplete="off" autocapitalize="off"><button class="btn chico" type="submit"><span>Entrar</span></button></form>`;
}
let toquesLogo = 0, toquesT = 0;
$('portada').querySelector('.logo').addEventListener('click', () => {
  if (CAPITAN) return;
  const ahora = Date.now(); toquesLogo = ahora - toquesT < 900 ? toquesLogo + 1 : 1; toquesT = ahora;
  if (toquesLogo >= 5 && $('codigoCap')) { $('codigoCap').hidden = false; $('codigoIn').focus(); }
});
$('menuPortada').addEventListener('submit', async e => {
  if (e.target.id !== 'codigoCap') return; e.preventDefault();
  if (await probarCodigo($('codigoIn').value)) { CAPITAN = true; aviso('¡Bienvenido a bordo, capitán!', 'oro'); pintarPortada(); }
  else { $('codigoIn').value = ''; aviso('Ese código no es', 'rojo'); }
});
function partidaVieja(g) { return !g || (g.ts && Date.now() - g.ts > 3 * 24 * 3600e3); }

function pintarPortada() {
  const sala0 = params.get('sala');
  if (!CAPITAN && !sala0) return pintarProximo();
  S.fase = 'portada';
  $('arriba').hidden = true; $('abajo').hidden = true; $('portada').hidden = false; $('chat').hidden = true; $('botellaMar').hidden = true;
  esc.resaltar('rival', []); esc.resaltar('mio', []);
  esc.setNoche(A.noche); esc.ponerMapa(R.MAPAS[1]); esc.limpiarMarcas(); esc.quitarRestos(); esc.limpiarRival(); esc.ponerFuegos([]); esc.flota([], 'p'); esc.ponerMina(null);
  esc.portada(true); esc.dormir(true); // la portada es una ilustración: el río 3D descansa
  const sala = params.get('sala');
  const cpu = leer('pdp-cpu'); const cpuViva = cpu && cpu.cfg && !R.reconstruir(cpu.cfg, 'h', cpu.flota, cpu.log).fin && cpu.listo;
  let ult = leer('pdp-ultima');
  if (ult && ult.sala && (ult.fin || partidaVieja(leer('pdp-sala-' + ult.sala)))) { borrar('pdp-ultima'); ult = null; }
  let h = '';
  if (sala && !leer('pdp-sala-' + sala)) {
    h += `<div class="invitado"><b>Te desafiaron a una batalla</b><span style="font-style:italic">Vas a comandar la escuadra realista</span></div>
      <button class="btn fuego" data-p="entrar">${icono('ancla')} <span class="tx">Entrar a la batalla</span></button>`;
  } else if (sala) {
    h += `<button class="btn fuego" data-p="volverSala">${icono('ancla')} <span class="tx">Volver a la batalla<small>Sala ${sala}</small></span></button>`;
  }
  if (!CAPITAN) { $('menuPortada').innerHTML = h; return; } // el invitado solo ve su batalla
  const parte = parteDeHoy(), histP = historialParte();
  const parteHecha = parte && R.reconstruir(parte.cfg, 'h', [], parte.log).fin;
  const prog = progresoCampana(), totE = CAPITULOS.reduce((a, c) => a + (prog.estrellas[c.id] || 0), 0);
  const mis = leer('pdp-mision'); const misViva = mis && mis.cfg && capitulo(mis.mision) && !R.reconstruir(mis.cfg, 'h', mis.flota, mis.log).fin;
  h += `<div class="modos">
      <button class="btn modo${parteHecha ? ' hecho' : ''}" data-p="parte">${icono('ancla')}<span class="tx">Parte del día<small>${parteHecha ? `Cumplido en ${R.reconstruir(parte.cfg, 'h', [], parte.log).jugadas.h} turnos · mañana hay otro` : parte ? 'Seguí donde quedaste' : 'Un río nuevo cada día'}${histP.racha > 1 && histP.ultima && (histP.ultima === hoy() || histP.ultima === ayer(hoy())) ? ` · 🔥 ${histP.racha}` : ''}</small></span></button>
      <button class="btn modo" data-p="campana">${icono('bengala')}<span class="tx">Campaña 1814<small>${misViva ? `Seguí: ${capitulo(mis.mision).titulo}` : `${totE}/${CAPITULOS.length * 3} ★ · la historia de Brown`}</small></span></button>
    </div>
    <button class="btn ${sala ? '' : 'fuego'}" data-p="online">${icono('botella')} <span class="tx">Jugar con un amigo<small>Le mandás un link por WhatsApp</small></span></button>
    <button class="btn azul" data-p="cpu">${icono('fuego')} <span class="tx">Contra la compu<small>Romarate te espera en el río</small></span></button>
    <button class="btn" data-p="local">${icono('ancla')} <span class="tx">Dos en este cel<small>Sin internet: se pasan el celular</small></span></button>`;
  if (localViva()) h += `<button class="btn" data-p="seguirLocal">${icono('ancla')} <span class="tx">Seguir la partida de a dos</span></button>`;
  if (cpuViva) h += `<button class="btn" data-p="seguirCpu">${icono('ancla')} <span class="tx">Seguir la partida con Romarate</span></button>`;
  if (!sala && ult && ult.sala && !ult.fin && leer('pdp-sala-' + ult.sala)) h += `<div class="fila-volver"><button class="btn" data-p="ultima" data-s="${ult.sala}">${icono('ancla')} <span class="tx">Volver a la partida online<small>Sala ${ult.sala}</small></span></button><button class="btn chico" data-p="descartar" data-s="${ult.sala}" aria-label="Descartar esa partida"><span>✕</span></button></div>`;
  h += `<div class="interruptor${A.noche ? ' on' : ''}" data-p="noche"><div class="t"><b>Combate nocturno</b><span>De noche no se ve nada: bengalas, memoria y maniobras</span></div><div class="llave"></div></div>
    <div class="pie"><button class="btn" data-p="reglas">Cómo se juega</button>${instalar ? `<button class="btn" data-p="instalar">Instalar</button>` : ''}<button class="btn" data-p="sonido">${A.sonido ? 'Sonido: sí' : 'Sonido: no'}</button></div>`;
  $('menuPortada').innerHTML = h;
}
$('menuPortada').addEventListener('click', e => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  Sonido.desbloquear(); Sonido.tic();
  const p = b.dataset.p;
  if (p === 'noche') { A.noche = !A.noche; guardarAjustes(); esc.setNoche(A.noche); pintarPortada(); }
  if (p === 'reglas') mostrarReglas();
  if (p === 'sonido') { A.sonido = !A.sonido; Sonido.activo = A.sonido; guardarAjustes(); pintarPortada(); }
  if (p === 'instalar' && instalar) { instalar.prompt(); instalar = null; pintarPortada(); }
  if (p === 'cpu' && CAPITAN) elegirNivel();
  if (p === 'seguirCpu') reanudarCpu();
  if (p === 'local' && CAPITAN) nuevaPartidaLocal();
  if (p === 'seguirLocal') reanudarLocal();
  if (p === 'parte' && CAPITAN) empezarParte();
  if (p === 'campana' && CAPITAN) { const g = leer('pdp-mision'); if (g && g.cfg && capitulo(g.mision) && !R.reconstruir(g.cfg, 'h', g.flota, g.log).fin) reanudarCpu('mision'); else mostrarCampana(); }
  if (p === 'online') crearSalaOnline();
  if (p === 'entrar') entrarComoInvitado(params.get('sala'));
  if (p === 'volverSala') reanudarSala(params.get('sala'));
  if (p === 'descartar') { abandonarSala(b.dataset.s, false); pintarPortada(); aviso('Partida descartada', 'oro'); }
  if (p === 'ultima') { location.href = location.pathname + '?sala=' + b.dataset.s + extraLink(); }
});

// =====================================================================
//  MODALES
// =====================================================================
function modal(html, alCerrar, tipo = '') {
  const busca = tipo === 'busca';
  $('modal').className = 'capa ' + (busca ? 'busca' : 'oscura');
  $('modalC').className = busca ? '' : 'pergamino';
  $('modalC').style.cssText = busca ? 'display:flex;flex-direction:column;align-items:center;max-height:100%;overflow:auto;width:100%;padding:8px 0' : '';
  $('modalC').innerHTML = (busca ? '' : `<button class="x" data-m="cerrar" aria-label="Cerrar">×</button>`) + html;
  $('modal').hidden = false; $('modal')._cerrar = alCerrar;
}
function cerrarModal() { $('modal').hidden = true; const f = $('modal')._cerrar; $('modal')._cerrar = null; f && f(); }
$('modal').addEventListener('click', e => {
  if (e.target === $('modal')) return cerrarModal();
  const b = e.target.closest('[data-m]'); if (!b) return;
  Sonido.tic();
  const m = b.dataset.m;
  if (m === 'cerrar') cerrarModal();
  if (m === 'nivel') { S.nivel = b.dataset.n; A.nivel = S.nivel; guardarAjustes(); $('modalC').querySelectorAll('.nivel').forEach(x => x.classList.toggle('sel', x.dataset.n === S.nivel)); }
  if (m === 'zarparCpu') { $('modal').hidden = true; nuevaPartidaCpu(); }
  if (m === 'whatsapp') window.open('https://wa.me/?text=' + encodeURIComponent('¡Te desafío a una batalla naval en el Río de la Plata! ⚓ Entrá acá: ' + linkSala()), '_blank');
  if (m === 'copiar') { navigator.clipboard?.writeText(linkSala()).then(() => aviso('Link copiado', 'oro')).catch(() => {}); }
  if (m === 'compartir') navigator.share?.({ title: 'Proa del Plata', text: '¡Te desafío a una batalla naval!', url: linkSala() }).catch(() => {});
  if (m === 'calidad') { A.calidad = b.dataset.c; guardarAjustes(); esc.setCalidad(A.calidad); menu(); }
  if (m === 'reglas') mostrarReglas();
  if (m === 'inicio') { $('modal').hidden = true; irAlInicio(); }
  if (m === 'abandonar') { $('modal').hidden = true; if (S.modo === 'cpu') borrar(clavePartida(S.tipo)); if (S.modo === 'local') borrar('pdp-local'); irAlInicio(); }
  if (m === 'abandonarOnline') confirmarAbandono();
  if (m === 'abandonarSi') { $('modal').hidden = true; if (S.cfg) enviar({ t: 'abandono', gid: S.cfg.gid }); const sala = S.sala; setTimeout(() => { abandonarSala(sala); irAlInicio(); }, 300); }
  if (m === 'salir') { $('modal').hidden = true; abandonarSala(S.sala); irAlInicio(); }
  if (m === 'invitar') mostrarInvitacion();
  if (m === 'revancha') { $('modal').hidden = true; pedirRevancha(); }
  if (m === 'reintentar') { $('modal').hidden = true; nuevaMision(S.mision); }
  if (m === 'ver') cerrarModal();
  if (m === 'campana') mostrarCampana();
  if (m === 'capitulo') mostrarIntro(b.dataset.id);
  if (m === 'zarparMision') { $('modal').hidden = true; nuevaMision(b.dataset.id); }
  if (m === 'epilogo') mostrarEpilogo();
  if (m === 'parteCompartir') compartirParte(b.dataset.via);
});

function confirmarAbandono() {
  modal(`<h2>¿Abandonar la batalla?</h2><p class="sub">${S.est && !S.est.fin && S.fase === 'combate' ? 'Tu amigo gana esta partida.' : 'Se cierra esta sala.'} Le avisamos para que pueda jugar con otra persona.</p>
    <div class="pila"><button class="btn fuego" data-m="abandonarSi"><span>Sí, abandonar</span></button><button class="btn" data-m="cerrar"><span>Seguir jugando</span></button></div>`);
}
// borra todo lo guardado de una sala online
function abandonarSala(sala, cerrarRed = true) {
  if (!sala) return;
  borrar('pdp-sala-' + sala); borrar('pdp-tok-' + sala);
  const u = leer('pdp-ultima'); if (u && u.sala === sala) borrar('pdp-ultima');
  if (cerrarRed && S.red && S.sala === sala) { S.red.cerrar(); S.red = null; }
}
function elegirNivel() {
  modal(`<h2>Contra la compu</h2><p class="sub">Elegí el rango de tu rival realista</p>
    <div class="niveles">${NIVELES.map((n, i) => `<button class="nivel${n.id === S.nivel ? ' sel' : ''}" data-m="nivel" data-n="${n.id}"><span class="rk">${n.nombre}</span><span class="tx">${n.texto}</span><span class="galon">${'<i></i>'.repeat(i + 1)}</span></button>`).join('')}</div>
    <p style="font-size:14px;font-style:italic;margin:0 0 10px;color:var(--suave)">${A.noche ? 'Combate nocturno activado.' : 'Combate de día.'} Lo podés cambiar en la portada.</p>
    <button class="btn fuego" style="width:100%" data-m="zarparCpu">${icono('ancla')} ¡A la batalla!</button>`);
}
function mostrarReglas() {
  modal(`<h2>Cómo se juega</h2><p class="sub">Río de la Plata, 1814</p>
  <p>Cada uno esconde su escuadra en sus aguas. Por turnos, disparás a una casilla del río enemigo. Gana el primero que hunde los cinco barcos del otro.</p>
  <ul><li><b>Agua</b>: queda una marca blanca. <b>Impacto</b>: el barco se prende fuego.</li>
  <li>Los barcos no se pueden tocar, ni en diagonal.</li>
  <li>Las <b>islas</b> no se pueden usar. En los <b>bancos de arena</b> solo entran los barcos chicos (de 2).</li></ul>
  <p><b>Poderes.</b> Cada barco tiene uno, y lo podés usar una vez en vez de disparar. Si te hunden el barco, perdés su poder.</p>
  <ul>${R.ROLES.map(Ro => `<li><b>${R.PODERES[Ro.poder].nombre}</b> (${corto(Ro.id).toLowerCase()}): ${R.PODERES[Ro.poder].texto}</li>`).join('')}</ul>
  <p><b>Combate nocturno.</b> Las marcas de agua se borran a los pocos segundos: hay que acordarse. Los fuegos sí se ven. Y un barco tocado puede <b>maniobrar</b> una vez: se mueve una casilla, apaga los fuegos y el enemigo pierde su rastro.</p>`);
}
function menu() {
  const q = A.calidad;
  modal(`<h2>Menú</h2>
    <div class="pila">
      <div><b style="font-family:var(--sc);font-weight:400">Gráficos</b> <span style="font-size:13px;font-style:italic;color:var(--suave)">(si anda lento, bajalos)</span>
      <div class="opciones" style="margin-top:5px">${[['auto', 'Auto'], ['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']].map(([k, n]) => `<button class="${q === k ? 'sel' : ''}" data-m="calidad" data-c="${k}">${n}</button>`).join('')}</div></div>
      ${S.modo === 'online' && S.yo === 'h' ? `<button class="btn azul" data-m="invitar">${icono('botella')} Volver a mandar el link</button>` : ''}
      <button class="btn" data-m="reglas">Cómo se juega</button>
      ${(S.modo === 'cpu' || S.modo === 'local') && S.tipo !== 'parte' && S.fase !== 'fin' ? `<button class="btn" data-m="abandonar">${S.tipo === 'mision' ? 'Abandonar el capítulo' : 'Abandonar esta partida'}</button>` : ''}
      ${S.tipo === 'mision' ? `<button class="btn" data-m="campana">Ver la campaña</button>` : ''}
      ${S.modo === 'online' ? `<button class="btn" data-m="abandonarOnline">Abandonar la batalla</button>` : ''}
      ${CAPITAN ? `<button class="btn" data-m="inicio">Volver a la portada</button>` : ''}
    </div>`);
}
const linkSala = () => location.origin + location.pathname + '?sala=' + S.sala + extraLink();
function mostrarInvitacion() {
  modal(`<h2>Invitá a tu amigo</h2><p class="sub">Mandale este link. Mientras tanto, acomodá tu flota.</p>
    <div class="linkbox">${linkSala()}</div>
    <div class="pila" style="margin-top:12px">
      <button class="btn fuego" data-m="whatsapp">Invitar por WhatsApp</button>
      ${navigator.share ? `<button class="btn" data-m="compartir">Compartir…</button>` : ''}
      <button class="btn" data-m="copiar">Copiar link</button>
    </div>
    <p style="font-size:13.5px;font-style:italic;color:var(--suave);margin:10px 0 0">Vos comandás a los patriotas y tu amigo a los realistas. ${S.cfg && S.cfg.noche ? 'Es un combate nocturno.' : ''}</p>`);
}
function irAlInicio() {
  $('modal').hidden = true; $('tapa').hidden = true;
  if (S.red) { S.red.cerrar(); S.red = null; }
  S.modo = null; S.tipo = null; S.mision = null; S.cfg = null; S.est = null; S.log = []; S.ocupado = false;
  history.replaceState(null, '', location.pathname);
  params.delete('sala');
  pintarPortada();
}
$('bMenu').onclick = () => { Sonido.tic(); menu(); };
$('bSonido').onclick = () => { A.sonido = !A.sonido; Sonido.activo = A.sonido; guardarAjustes(); pintarBotonSonido(); };
function pintarBotonSonido() { $('bSonido').innerHTML = icono(A.sonido ? 'son' : 'mudo'); }
pintarBotonSonido();

// =====================================================================
//  ARMADO DE LA FLOTA
// =====================================================================
function empezarArmado() {
  S.fase = S.listo ? (S.modo === 'cpu' || S.modo === 'local' || S.rivalListo ? 'combate' : 'espera') : 'armado';
  if (S.fase === 'combate') return empezarCombate(true);
  prepararTablero(); estado(); sincronizar(true);
  S.sel = null; S.vista = 'mio'; esc.mirar('mio', true);
  actualizarTodo();
}
function pintarArmado() {
  const v = R.validarFlota(R.mapaPorId(S.cfg.mapa), S.flota, R.rolesDe(S.cfg, S.yo).length);
  const lista = [];
  S.flota.forEach((b, i) => { for (const [r, c] of R.celdasDe(b)) if (R.dentro(r, c)) { if (v.malos.has(i)) lista.push({ r, c, tipo: 'mal' }); else if (S.sel === i) lista.push({ r, c, tipo: 'sel' }); } });
  esc.resaltar('mio', lista);
}
function moverBarco(i, r, c, h) {
  const b = S.flota[i], L = R.rol(b.rol).largo;
  h = h ?? b.h;
  r = Math.max(0, Math.min(R.N - (h ? 1 : L), r)); c = Math.max(0, Math.min(R.N - (h ? L : 1), c));
  S.flota[i] = { ...b, r, c, h };
  esc.flota(S.flota.map(x => ({ ...x, hundido: false })), bandoDe(S.yo));
}
function girarBarco(i, cr, cc) {
  const b = S.flota[i], L = R.rol(b.rol).largo, cs = R.celdasDe(b);
  const piv = cr !== undefined ? [cr, cc] : cs[Math.floor((L - 1) / 2)];
  const k = cs.findIndex(([r, c]) => r === piv[0] && c === piv[1]);
  const h = !b.h;
  moverBarco(i, h ? piv[0] : piv[0] - k, h ? piv[1] - k : piv[1], h);
}
let arrastre = null;
function barcoEn(r, c) { return S.flota.findIndex(b => R.celdasDe(b).some(([a, d]) => a === r && d === c)); }

// =====================================================================
//  COMBATE
// =====================================================================
function empezarCombate(restaurando = false) {
  S.fase = 'combate';
  prepararTablero(); estado();
  if (S.est.fin) { S.fase = 'fin'; if (S.modo === 'cpu' && S.flotaCpu) S.rivalFlota = R.reconstruir(S.cfg, 'g', S.flotaCpu, S.log).mia.barcos; if (S.modo === 'local') S.rivalFlota = R.reconstruir(S.cfg, rival(), S.flotas[rival()], S.log).mia.barcos; }
  sincronizar(true);
  S.poder = null; S.mira = null; S.sel = null;
  S.vista = S.est.turno === S.yo ? 'rival' : 'mio';
  if (S.fase === 'fin') S.vista = 'rival';
  esc.mirar(S.vista, true);
  actualizarTodo();
  if (!restaurando) { aviso(S.est.turno === S.yo ? '¡Empezás vos! Elegí dónde disparar' : `Empieza ${nombreRival()}`, 'oro', 3000); if (S.est.turno === S.yo) Sonido.turno(); }
  if (S.fase === 'fin') setTimeout(mostrarFin, 600);
  else turnoCpuSiToca();
}
function actualizarTodo() {
  pintarFlotas();
  const est = S.est;
  if (S.fase === 'armado') cartel('Acomodá tu flota', 'Arrastrá los barcos a su lugar', false);
  else if (S.fase === 'espera') cartel('Flota lista', S.conectado ? 'Tu amigo está acomodando la suya…' : 'Esperando a tu amigo…', false);
  else if (S.fase === 'conectando') cartel('Proa del Plata', 'Conectando…', false);
  else if (S.fase === 'combate' && est) {
    const cuenta = S.cfg.resistir ? ` · aguantá ${Math.max(0, S.cfg.resistir - est.jugadas.g)}` : S.cfg.limite ? ` · víveres ${Math.max(0, S.cfg.limite - est.jugadas.h)}` : S.tipo === 'parte' ? ` · ${est.jugadas.h + 1}` : '';
    const suTurno = (S.modo === 'cpu' ? 'Turno de ' + rivalCpu() : S.modo === 'local' ? 'Turno de ' + jefe(rival()) : 'Turno de tu amigo') + cuenta;
    const deQuien = S.pend ? S.yo : S.log.length ? S.log[S.log.length - 1].by : est.turno; // mientras se anima, de quién fue la jugada
    if (S.ocupado) cartel(deQuien === S.yo ? 'Tu turno' + cuenta : suTurno, '…', deQuien === S.yo);
    else if (est.turno === S.yo) cartel('Tu turno' + cuenta, S.poder ? R.PODERES[S.poder]?.nombre || 'Maniobra' : (S.cfg.noche ? 'Combate nocturno · ' : '') + 'Elegí dónde disparar', true);
    else cartel(suTurno, S.cfg.noche ? 'Combate nocturno' : R.mapaPorId(S.cfg.mapa).nombre, false);
  } else if (S.fase === 'fin' && est) {
    const gane = est.fin === S.yo;
    const t = est.finPor === 'resistir' ? '¡Resististe!' : est.finPor === 'limite' ? 'Sin víveres' : S.tipo === 'parte' ? '¡Parte cumplido!' : gane ? '¡Victoria!' : 'Derrota';
    cartel(t, gane ? 'El río es tuyo' : `${NombreRival()} se quedó con el río`, gane);
  }
  pintarTabla(); pintarMira(); precargarFinal();
}

// ---------- tocar el río ----------
const lienzo = $('lienzo');
let toque = null;
lienzo.addEventListener('pointerdown', e => {
  Sonido.desbloquear();
  toque = { x: e.clientX, y: e.clientY, celda: esc.celdaEn(e.clientX, e.clientY), movio: false, id: e.pointerId };
  if (S.fase === 'armado' && toque.celda && toque.celda.tab === 'mio') {
    const i = barcoEn(toque.celda.r, toque.celda.c);
    if (i >= 0) { arrastre = { i, eraSel: S.sel === i, off: [toque.celda.r - S.flota[i].r, toque.celda.c - S.flota[i].c], movio: false }; S.sel = i; lienzo.setPointerCapture(e.pointerId); pintarTabla(); pintarArmado(); }
  }
});
lienzo.addEventListener('pointermove', e => {
  if (!toque) return;
  if (Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 8) toque.movio = true;
  if (arrastre) {
    const c = esc.celdaEn(e.clientX, e.clientY);
    if (c && c.tab === 'mio') {
      const b = S.flota[arrastre.i], nr = c.r - arrastre.off[0], nc = c.c - arrastre.off[1];
      if (nr !== b.r || nc !== b.c) { moverBarco(arrastre.i, nr, nc); arrastre.movio = true; pintarArmado(); }
    }
  }
});
lienzo.addEventListener('pointerup', e => {
  if (!toque) return;
  const t = toque; toque = null;
  if (arrastre) {
    const a = arrastre; arrastre = null;
    if (!a.movio && a.eraSel && t.celda) { girarBarco(a.i, t.celda.r, t.celda.c); Sonido.tic(); }
    pintarTabla(); pintarArmado(); return;
  }
  if (t.movio || !t.celda) return;
  tocarCelda(t.celda);
});
lienzo.addEventListener('pointercancel', () => { toque = null; arrastre = null; });

function tocarCelda({ tab, r, c }) {
  if (S.fase === 'armado') {
    if (tab !== 'mio') return;
    if (S.sel !== null) {
      const L = R.rol(S.flota[S.sel].rol).largo, b = S.flota[S.sel], k = Math.floor((L - 1) / 2);
      moverBarco(S.sel, b.h ? r : r - k, b.h ? c - k : c); Sonido.tic(); pintarTabla(); pintarArmado();
    }
    return;
  }
  if (S.fase !== 'combate' || !S.est) return;
  const est = S.est;
  if (est.turno !== S.yo || S.ocupado) { if (tab === 'rival' && est.turno !== S.yo) aviso(`Esperá: es el turno de ${nombreRival()}`); return; }
  if (S.poder === 'maniobra') {
    if (tab !== 'mio') return;
    const i = est.mia.barcos.findIndex(b => !b.hundido && R.celdasDe(b).some(([a, d]) => a === r && d === c));
    if (i >= 0 && (R.maniobraLegal(S.cfg, est.mia, i, 1) || R.maniobraLegal(S.cfg, est.mia, i, -1))) { S.sel = i; S.dir = R.maniobraLegal(S.cfg, est.mia, i, 1) ? 1 : -1; Sonido.tic(); }
    else aviso('Ese barco no puede maniobrar');
    return actualizarTodo();
  }
  if (S.poder === 'mina') {
    if (tab !== 'mio') return;
    if (S.mira && S.mira.r === r && S.mira.c === c && apuntaValido()) return confirmar();
    S.mira = { r, c }; Sonido.tic();
    if (!apuntaValido()) aviso('Ahí no se puede: tiene que ser agua sin barco');
    return actualizarTodo();
  }
  if (tab !== 'rival') { if (S.vista === 'mio') aviso('Para disparar, mirá las aguas enemigas'); return; }
  if (S.mira && S.mira.r === r && S.mira.c === c && apuntaValido()) return confirmar();
  S.mira = { r, c }; Sonido.tic();
  if (!apuntaValido() && !S.poder) aviso(R.terreno(R.mapaPorId(S.cfg.mapa), r, c) === 'isla' ? 'Eso es una isla' : 'Ahí ya disparaste');
  actualizarTodo();
}

$('tabla').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  Sonido.desbloquear(); Sonido.tic();
  const a = b.dataset.act;
  if (a === 'elegir') { S.sel = +b.dataset.i; pintarTabla(); pintarArmado(); }
  if (a === 'girar' && S.sel !== null) { girarBarco(S.sel); pintarTabla(); pintarArmado(); }
  if (a === 'azar') { S.flota = R.flotaAlAzar(R.mapaPorId(S.cfg.mapa), Math.random, R.rolesDe(S.cfg, S.yo)); esc.flota(S.flota.map(x => ({ ...x, hundido: false })), bandoDe(S.yo)); pintarTabla(); pintarArmado(); }
  if (a === 'zarpar') zarpar();
  if (a === 'vista') { S.vista = S.vista === 'mio' ? 'rival' : 'mio'; esc.mirar(S.vista); if (S.poder === 'mina' || S.poder === 'maniobra') { S.poder = null; S.mira = null; S.sel = null; } actualizarTodo(); }
  if (a === 'poder') {
    const p = b.dataset.p || null;
    S.poder = S.poder === p ? null : p; S.sel = null;
    if (S.mira && (S.poder === 'mina' || S.poder === 'maniobra')) S.mira = null;
    if (!S.poder || !['mina', 'maniobra'].includes(S.poder)) { if (S.mira && S.vista !== 'rival') S.mira = null; }
    const quiere = S.poder === 'mina' || S.poder === 'maniobra' ? 'mio' : 'rival';
    if (S.vista !== quiere) { S.vista = quiere; S.mira = null; esc.mirar(quiere); }
    actualizarTodo();
  }
  if (a === 'orient') { S.orient = !S.orient; actualizarTodo(); }
  if (a === 'dir') { S.dir = +b.dataset.d; actualizarTodo(); }
  if (a === 'fuego') confirmar();
  if (a === 'invitar') mostrarInvitacion();
  if (a === 'revancha') pedirRevancha();
  if (a === 'resultado') mostrarFin();
  if (a === 'inicio') irAlInicio();
  if (a === 'abandonar') confirmarAbandono();
  if (a === 'campana') mostrarCampana();
});

function zarpar() {
  const v = R.validarFlota(R.mapaPorId(S.cfg.mapa), S.flota, R.rolesDe(S.cfg, S.yo).length); if (!v.ok) return;
  S.listo = true; S.sel = null; esc.resaltar('mio', []);
  guardar();
  if (S.modo === 'cpu') return empezarCombate();
  if (S.modo === 'local') return zarparLocal();
  enviar({ t: 'listo', gid: S.cfg.gid });
  if (S.rivalListo) empezarCombate();
  else { S.fase = 'espera'; actualizarTodo(); if (S.yo === 'h' && !S.conectado) mostrarInvitacion(); }
}

// ---------- confirmar la jugada ----------
function confirmar() {
  const est = S.est; if (!est || est.turno !== S.yo || S.ocupado) return;
  let act = null;
  if (S.poder === 'maniobra') {
    if (S.sel === null || !R.maniobraLegal(S.cfg, est.mia, S.sel, S.dir)) return;
    act = { k: 'maniobra', i: S.sel, d: S.dir };
  } else {
    if (!apuntaValido()) return;
    const { r, c } = S.mira;
    if (S.poder === 'mina') act = { k: 'mina', r, c };
    else if (S.poder === 'bengala') act = { k: 'bengala', r, c };
    else if (S.poder === 'sondeo') act = { k: 'sondeo', r, c, h: S.orient };
    else act = { k: 'tiro', p: S.poder || null, celdas: celdasApuntadas() };
  }
  S.poder = null; S.mira = null; S.sel = null;
  esc.resaltar('rival', []); esc.resaltar('mio', []);
  jugar(act);
}

// Ejecuta una jugada mía
function jugar(act) {
  const n = S.log.length;
  if (act.k === 'mina' || act.k === 'maniobra') {
    const ev = R.sellar(act.k === 'mina' ? R.eventoMina(act.r, act.c) : R.eventoManiobra(S.est.mia, act.i, act.d), n, S.yo);
    if (S.modo === 'online') enviar({ t: 'ev', gid: S.cfg.gid, ev: R.publico(ev) });
    encolar(ev);
    return;
  }
  if (S.modo === 'cpu' || S.modo === 'local') {
    const estEl = S.modo === 'cpu' ? R.reconstruir(S.cfg, 'g', S.flotaCpu, S.log) : R.reconstruir(S.cfg, rival(), S.flotas[rival()], S.log);
    const ev = R.sellar(R.resolverAtaque(S.cfg, estEl.mia, act), n, S.yo);
    encolar(ev);
  } else {
    S.pend = { n, act }; S.ocupado = true; guardar(); actualizarTodo();
    Sonido.disparo();
    enviar({ t: 'act', gid: S.cfg.gid, n, act });
  }
}

// ---------- procesar eventos (en fila, con animación) ----------
let cola = Promise.resolve();
function encolar(ev, animar = true) {
  cola = cola.then(() => procesar(ev, animar)).catch(e => console.error(e));
  return cola;
}
async function procesar(ev, animar) {
  if (ev.n !== S.log.length) return;
  if (S.pend && ev.by === S.yo && ev.n === S.pend.n) S.pend = null;
  const antes = S.est;
  S.log.push(ev); S.ocupado = true;
  const est = estado(); guardar(); precargarFinal();
  recientes = new Set();
  if (ev.res) ev.res.forEach(x => recientes.add(x.r + ',' + x.c));
  if (ev.k === 'bengala') R.areaDe('bengala', ev.r, ev.c).forEach(([a, b]) => recientes.add(a + ',' + b));
  actualizarTodo();
  if (animar) { try { await animarEvento(ev, antes, est); } catch (e) { console.error(e); } }
  sincronizar();
  S.ocupado = false;
  if (est.fin) return terminar();
  // de quién es el turno ahora
  if (est.turno === S.yo) {
    if (S.vista !== 'rival') { S.vista = 'rival'; esc.mirar('rival'); }
    Sonido.turno();
    if (antes && antes.turno === S.yo && ev.by === rival()) {}
    if (ev.by === S.yo && ev.mina) {}
  } else if (S.vista !== 'mio') { await esperar(350); S.vista = 'mio'; esc.mirar('mio'); }
  if (ev.by === rival() && ev.k === 'tiro' && ev.mina) aviso(`¡Tu mina explotó! ${NombreRival()} pierde su próximo turno`, 'oro', 3200);
  actualizarTodo();
  turnoCpuSiToca();
  if (S.modo === 'local' && est.turno !== S.yo) { await esperar(1100); if (S.modo === 'local' && S.fase === 'combate') pasarCel(est.turno); }
}

async function animarEvento(ev, antes, est) {
  const mio = ev.by === S.yo;
  const tab = mio ? 'rival' : 'mio';
  if (ev.k === 'tiro') {
    if (S.vista !== tab) { S.vista = tab; await esc.mirar(tab, false, .9); }
    if (!mio || S.modo !== 'online') Sonido.disparo(!mio);
    let golpes = 0;
    await esc.disparo(tab, ev.res, [], bandoDe(mio ? rival() : S.yo), x => {
      if (x.o === 'agua') Sonido.agua();
      else if (x.o === 'mina') Sonido.mina();
      else if (x.o !== 'nada') { Sonido.impacto(); golpes++; if (!mio && navigator.vibrate) try { navigator.vibrate(120); } catch (e) {} }
    });
    // los vigías reaccionan
    const yoB = bandoDe(S.yo), elB = bandoDe(rival());
    const imp = ev.res.filter(x => x.o === 'impacto' || x.o === 'hundido').length;
    const ladoDe = b => (b === yoB ? 'abajo' : 'arriba');
    if (!ev.hund.length) {
      let quien, cara;
      if (ev.mina) { quien = mio ? elB : yoB; cara = 'trampa'; }
      else if (imp) { if (mio) { [quien, cara] = Math.random() < .5 ? [elB, Math.random() < .5 ? 'averiado' : 'alarma'] : [yoB, 'festejo']; } else { quien = yoB; cara = Math.random() < .5 ? 'averiado' : 'alarma'; } }
      else { quien = mio ? elB : yoB; cara = 'burla'; }
      if (cara === 'burla' || cara === 'trampa') Sonido.burla();
      vineta(quien, cara, { lado: ladoDe(quien) });
      await esperar(700);
    }
    // hundimientos: como en una película
    for (const [k, h] of ev.hund.entries()) {
      const bandoH = mio ? elB : yoB;
      if (est.fin && est.finPor === 'hundidos' && k === ev.hund.length - 1) { // el último barco de la flota: el corto animado
        const v = await videoFinal(bandoH);
        if (v) {
          esc.hundir(tab, h, bandoH, {}); Sonido.hundido(); if (navigator.vibrate) try { navigator.vibrate([120, 60, 220]); } catch (e) {}
          await reproducirFinal(v, bandoH);
          continue;
        }
      }
      document.body.classList.add('pelicula'); $('cine').classList.add('on');
      S.saltar = false; $('saltar').hidden = false;
      await esc.hundir(tab, h, bandoH, { cine: true, alGolpe: () => { Sonido.hundido(); if (!S.saltar) gotas(); if (navigator.vibrate) try { navigator.vibrate(mio ? [60] : [120, 60, 220]); } catch (e) {} } });
      $('saltar').hidden = true;
      $('cine').classList.remove('on'); document.body.classList.remove('pelicula');
      aviso(mio ? `Hundiste ${laNave(rival(), h.rol)}` : `Te hundieron ${laNave(S.yo, h.rol)}`, mio ? 'oro' : 'rojo', 3200);
      if (S.saltar) { S.saltar = false; continue; } // saltaron la película: sin la viñeta
      vineta(bandoH, 'hundido', { lado: ladoDe(bandoH), ono: '¡HUNDIDO!', texto: null, dur: 2600 });
      await esperar(900);
    }
    if (ev.hund.length) await esc.volver(.8);
    // avisos solo para los poderes
    if (ev.mina && mio) aviso('¡Mina! Perdés tu próximo turno', 'rojo', 3200);
    if (ev.p && !ev.hund.length) {
      const P = R.PODERES[ev.p].nombre;
      if (mio) aviso(imp ? `${P}: ${imp} impacto${imp > 1 ? 's' : ''}` : `${P}: todo agua`, imp ? 'oro' : '');
      else aviso(`${NombreRival()} usó ${P.toLowerCase()}: ${imp ? imp + ' impacto' + (imp > 1 ? 's' : '') : 'agua'}`, imp ? 'rojo' : '');
    } else if (!mio && !ev.hund.length) aviso(`${NombreRival()} tiró a ${ev.res.map(x => R.nombreCelda(x.r, x.c)).join(', ')}`, '', 2000);
  } else if (ev.k === 'bengala') {
    if (S.vista !== tab) { S.vista = tab; await esc.mirar(tab, false, .9); }
    Sonido.bengala();
    if (mio) aviso(ev.vistos.length ? `La bengala ilumina ${ev.vistos.length} parte${ev.vistos.length > 1 ? 's' : ''} de barco… ¡acordate!` : 'La bengala no muestra nada: agua vacía', 'oro', 4200);
    else aviso(`${NombreRival()} lanzó una bengala sobre tus aguas`, 'rojo', 3500);
    await esc.bengala(tab, ev.r, ev.c, mio ? ev.vistos : []);
    if (mio && ev.vistos.length) await vineta(bandoDe(S.yo), 'catalejo', { lado: 'abajo', dur: 2000 });
  } else if (ev.k === 'sondeo') {
    if (S.vista !== tab) { S.vista = tab; await esc.mirar(tab, false, .9); }
    Sonido.sondeo();
    await esc.sondeo(tab, ev.r, ev.c, ev.h);
    if (mio && ev.cuenta) vineta(bandoDe(S.yo), 'catalejo', { lado: 'abajo', dur: 2000 });
    const linea = ev.h ? `la fila ${fila(ev.r)}` : `la columna ${col(ev.c)}`;
    if (mio) aviso(`Sondaleza: ${ev.cuenta} parte${ev.cuenta === 1 ? '' : 's'} de barco sana${ev.cuenta === 1 ? '' : 's'} en ${linea}`, 'oro', 4500);
    else aviso(`${NombreRival()} sondeó ${linea} de tus aguas`, 'rojo', 3200);
  } else if (ev.k === 'mina') {
    if (mio) { if (S.vista !== 'mio') { S.vista = 'mio'; await esc.mirar('mio', false, .9); } const p = esc.centroCelda('mio', ev.sec.r, ev.sec.c); esc.chorro(p, .3); Sonido.agua(); sincronizar(); aviso(`Mina escondida en ${R.nombreCelda(ev.sec.r, ev.sec.c)}`, 'oro'); await esperar(900); }
    else aviso(`${NombreRival()} escondió una mina en sus aguas`, 'rojo', 3200);
  } else if (ev.k === 'maniobra') {
    if (mio) {
      if (S.vista !== 'mio') { S.vista = 'mio'; await esc.mirar('mio', false, .9); }
      Sonido.maniobra();
      const b = est.mia.barcos[ev.sec.i];
      await esc.maniobrar(ev.sec.i, ev.sec.d, b);
      { const n = laNave(S.yo, b.rol); aviso(`${n[0].toUpperCase() + n.slice(1)} se escabulle en la oscuridad`, 'oro'); }
    } else { Sonido.maniobra(); aviso(`${NombreRival()} maniobró en la oscuridad: perdiste su rastro`, 'rojo', 3500); await esperar(600); }
  }
}

// ---------- el corto del último barco (video con la bandera del bando que se hunde) ----------
const videos = {};
function videoFinal(bando) { // baja el video entero antes, así no se corta al reproducir
  if (!videos[bando]) videos[bando] = fetch(`video/final-${bando}.mp4`).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => URL.createObjectURL(b)).catch(() => { videos[bando] = null; return null; });
  return videos[bando];
}
function precargarFinal() {
  const est = S.est; if (!est || S.fase !== 'combate') return;
  if (est.mia.barcos.filter(b => !b.hundido).length <= 1) videoFinal(bandoDe(S.yo));
  if (est.hundidosRival.length >= est.rolesRival.length - 1) videoFinal(bandoDe(rival()));
}
function reproducirFinal(url, bando) {
  return new Promise(res => {
    const f = $('final');
    f.innerHTML = `<div class="tit">¡SE HUNDE LA ÚLTIMA NAVE!<small>${bando === 'p' ? 'La escuadra patriota se va a pique' : 'La escuadra realista se va a pique'}</small></div>`;
    const v = document.createElement('video');
    v.src = url; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.muted = !A.sonido; v.controls = false; v.disablePictureInPicture = true;
    f.appendChild(v); f.hidden = false; requestAnimationFrame(() => f.classList.add('on'));
    let listo = false;
    const fin = () => { if (listo) return; listo = true; f.classList.remove('on'); setTimeout(() => { f.hidden = true; f.innerHTML = ''; res(); }, 450); };
    v.addEventListener('ended', () => { escribir('pdp-vioFinal', true); fin(); }); v.addEventListener('error', fin);
    if (leer('pdp-vioFinal')) {
      const b = document.createElement('button'); b.className = 'saltar'; b.innerHTML = 'Saltar ⏭';
      b.onclick = () => { try { v.pause(); } catch (e) {} fin(); };
      f.appendChild(b);
    }
    // por las dudas: si en 16 s no terminó (video trabado), seguimos igual
    let ultimo = -1, quieto = 0;
    const vigia = setInterval(() => { if (listo) return clearInterval(vigia); if (v.currentTime === ultimo) { if (++quieto > 8) { clearInterval(vigia); fin(); } } else { quieto = 0; ultimo = v.currentTime; } }, 1000);
    setTimeout(() => v.play().catch(() => { v.muted = true; v.play().catch(fin); }), 350);
  });
}

$('saltar').addEventListener('click', e => { e.stopPropagation(); if (S.saltar) return; S.saltar = true; $('saltar').hidden = true; $('cine').querySelectorAll('.gota').forEach(g => g.remove()); esc.saltar(); });
function gotas() {
  const c = $('cine');
  for (let i = 0; i < 11; i++) {
    const g = document.createElement('div'); g.className = 'gota';
    const t = 14 + Math.random() * 46; g.style.width = t + 'px'; g.style.height = t * (1 + Math.random() * .3) + 'px';
    g.style.left = Math.random() * 92 + 'vw'; g.style.top = 12 + Math.random() * 70 + 'vh'; g.style.animationDelay = Math.random() * .3 + 's';
    c.appendChild(g); setTimeout(() => g.remove(), 3700);
  }
}

// ---------- fin ----------
async function terminar() {
  S.fase = 'fin'; actualizarTodo();
  const gane = S.est.fin === S.yo;
  await esperar(500);
  if (gane) { Sonido.victoria(); vineta(bandoDe(S.yo), 'victoria', { lado: 'abajo', dur: 3200 }); } else { Sonido.derrota(); vineta(bandoDe(rival()), 'victoria', { lado: 'arriba', dur: 3200 }); }
  if (S.modo === 'cpu') { S.rivalFlota = R.reconstruir(S.cfg, 'g', S.flotaCpu, S.log).mia.barcos; esc.revelar(S.rivalFlota, bandoDe(rival())); }
  else if (S.modo === 'local') { S.rivalFlota = R.reconstruir(S.cfg, rival(), S.flotas[rival()], S.log).mia.barcos; esc.revelar(S.rivalFlota, bandoDe(rival())); borrar('pdp-local'); }
  else enviarRevela();
  if (S.tipo === 'parte') registrarParte();
  if (S.tipo === 'mision') registrarMision();
  guardar();
  if (S.vista !== 'rival') { S.vista = 'rival'; esc.mirar('rival'); }
  await esperar(2400);
  mostrarFin();
}
function mostrarFin() {
  const est = S.est; if (!est) return;
  if (S.tipo === 'parte') return mostrarFinParte();
  if (S.tipo === 'mision') return mostrarFinMision();
  const gane = est.fin === S.yo, yo = est.stats[S.yo], el = est.stats[rival()];
  const prec = s => s.tiros ? Math.round(s.aciertos / s.tiros * 100) + '%' : '—';
  // se busca al vigía del bando que perdió, empapado
  const perdedor = gane ? bandoDe(rival()) : bandoDe(S.yo), P = PERSONAJES[perdedor];
  const ganador = gane ? yo : el;
  const premio = (ganador.hundidos * 150 + ganador.aciertos * 25 + Math.max(0, 60 - ganador.tiros) * 5).toLocaleString('es-AR');
  modal(`<div class="cartelSB">
      <b class="sb">SE BUSCA</b>
      <div class="foto"><img src="vigias/${P.id}-hundido.webp" alt=""></div>
      <b class="vivo">VIVO O EMPAPADO</b>
      <b class="nombre">${P.nombre.toUpperCase()}</b>
      <b class="premio">$ ${premio} <small>pesos fuertes</small></b>
      <table>
        <tr><td></td><td>${S.modo === 'local' ? jefe(S.yo) : 'Vos'}</td><td>${S.modo === 'cpu' ? 'Romarate' : S.modo === 'local' ? jefe(rival()) : 'Tu amigo'}</td></tr>
        <tr><td>Tiros</td><td>${yo.tiros}</td><td>${el.tiros}</td></tr>
        <tr><td>Aciertos</td><td>${yo.aciertos} (${prec(yo)})</td><td>${el.aciertos} (${prec(el)})</td></tr>
        <tr><td>Hundidos</td><td>${yo.hundidos}</td><td>${el.hundidos}</td></tr>
      </table>
    </div>
    <div class="finBotones"><button class="btn fuego" data-m="revancha"><span>${icono('fuego')} Revancha</span></button><button class="btn" data-m="ver"><span>Ver el río</span></button>${CAPITAN ? `<button class="btn" data-m="inicio"><span>Volver a la portada</span></button>` : `<button class="btn" data-m="salir"><span>Salir</span></button>`}</div>`, null, 'busca');
}

// =====================================================================
//  CONTRA LA COMPU
// =====================================================================
function cfgNueva(empieza, mapaPrev) {
  const opciones = R.MAPAS.filter(m => m.id !== mapaPrev);
  const mapa = opciones[Math.floor(Math.random() * opciones.length)];
  return { gid: Math.random().toString(36).slice(2, 10), mapa: mapa.id, noche: !!A.noche, empieza: empieza || (Math.random() < .5 ? 'h' : 'g') };
}
function nuevaPartidaCpu(prev) {
  S.modo = 'cpu'; S.tipo = null; S.mision = null; S.yo = 'h'; S.nivel = A.nivel; S.cfg = cfgNueva(prev ? R.otro(prev.empieza) : null, prev && prev.mapa);
  if (prev) S.cfg.noche = prev.noche;
  const mapa = R.mapaPorId(S.cfg.mapa);
  S.flota = R.flotaAlAzar(mapa); S.flotaCpu = R.flotaAlAzar(mapa); S.log = []; S.listo = false; S.rivalListo = true; S.rivalFlota = null; S.pend = null;
  guardar(); empezarArmado();
  aviso(`${mapa.nombre}: ${mapa.texto}`, 'oro', 4500);
}
function reanudarCpu(tipo = null) {
  const g = leer(clavePartida(tipo)); if (!g) return;
  Object.assign(S, { modo: 'cpu', tipo, mision: g.mision || null, fecha: g.fecha || null, yo: 'h', cfg: g.cfg, flota: g.flota, flotaCpu: g.flotaCpu, log: g.log, nivel: g.nivel || S.nivel, listo: g.listo, rivalListo: true, rivalFlota: null, pend: null });
  empezarArmado();
}
let cpuPensando = false;
async function turnoCpuSiToca() {
  if (S.modo !== 'cpu' || S.fase !== 'combate' || cpuPensando) return;
  const est = S.est; if (!est || est.fin || est.turno !== 'g') return;
  cpuPensando = true;
  await esperar(900 + Math.random() * 700);
  cpuPensando = false;
  if (S.modo !== 'cpu' || S.fase !== 'combate' || S.ocupado) return;
  const n = S.log.length;
  const estCpu = R.reconstruir(S.cfg, 'g', S.flotaCpu, S.log);
  if (estCpu.turno !== 'g') return;
  const act = elegirJugada(S.cfg, estCpu, S.nivel);
  let ev;
  if (act.k === 'mina') ev = R.eventoMina(act.r, act.c);
  else if (act.k === 'maniobra') ev = R.eventoManiobra(estCpu.mia, act.i, act.d);
  else ev = R.resolverAtaque(S.cfg, R.reconstruir(S.cfg, 'h', S.flota, S.log).mia, act);
  encolar(R.sellar(ev, n, 'g'));
}

// =====================================================================
//  DOS EN ESTE CEL (sin internet: se pasan el celular)
// =====================================================================
function localViva() {
  const g = leer('pdp-local');
  return !!(g && g.cfg && g.flotas && !(g.listos.h && g.listos.g && R.reconstruir(g.cfg, 'h', g.flotas.h, g.log).fin));
}
function nuevaPartidaLocal(prev) {
  const cfg = cfgNueva(prev ? R.otro(prev.empieza) : null, prev && prev.mapa);
  if (prev) cfg.noche = prev.noche;
  const mapa = R.mapaPorId(cfg.mapa);
  Object.assign(S, { modo: 'local', tipo: null, mision: null, fecha: null, cfg, log: [], pend: null, rivalFlota: null,
    flotas: { h: R.flotaAlAzar(mapa), g: R.flotaAlAzar(mapa) }, listos: { h: false, g: false } });
  S.yo = 'h'; S.flota = S.flotas.h;
  guardar(); $('modal').hidden = true;
  pasarCel('h', `${mapa.nombre}: ${mapa.texto}`);
}
function reanudarLocal() {
  const g = leer('pdp-local'); if (!g) return;
  Object.assign(S, { modo: 'local', tipo: null, mision: null, fecha: null, cfg: g.cfg, flotas: g.flotas, listos: g.listos, log: g.log || [], pend: null, rivalFlota: null });
  const q = !g.listos.h ? 'h' : !g.listos.g ? 'g' : R.reconstruir(g.cfg, 'h', g.flotas.h, g.log).turno;
  S.yo = q; S.flota = S.flotas[q];
  pasarCel(q);
}
function zarparLocal() {
  S.listos[S.yo] = true; guardar();
  if (!S.listos[rival()]) return pasarCel(rival());
  pasarCel(S.cfg.empieza, null, true);
}
// lo que le hizo el otro a tu flota desde tu última jugada
function resumenPara(q) {
  let i = S.log.length - 1;
  while (i >= 0 && S.log[i].by !== q) i--;
  const lineas = [];
  for (const ev of S.log.slice(i + 1)) {
    if (ev.by === q) continue;
    if (ev.k === 'mina') lineas.push('Escondió una mina en sus aguas.');
    else if (ev.k === 'maniobra') lineas.push('Maniobró en la oscuridad: perdiste su rastro.');
    else if (ev.k === 'tiro') {
      const res = ev.res || [];
      const imp = res.filter(x => x.o === 'impacto' || x.o === 'hundido').length;
      const celdas = res.map(x => R.nombreCelda(x.r, x.c)).join(', ');
      if (ev.p) lineas.push(`Usó ${R.PODERES[ev.p].nombre.toLowerCase()}: ${imp ? `${imp} impacto${imp > 1 ? 's' : ''}` : 'todo agua'}.`);
      else if (ev.k === 'tiro' && res.length) lineas.push(`Tiró a ${celdas}: ${imp ? '¡impacto!' : res.some(x => x.o === 'mina') ? '¡pisó tu mina!' : 'agua'}`);
      for (const h of ev.hund || []) lineas.push(`<b>Te hundieron ${laNave(q, h.rol)}.</b>`);
    }
  }
  return lineas;
}
// la pantalla que tapa todo mientras se pasan el cel
function pasarCel(q, nota = null, arranca = false) {
  S.ocupado = true; S.mira = null; S.poder = null; S.sel = null;
  esc.resaltar('rival', []); esc.resaltar('mio', []);
  const t = $('tapa'), B = bandoDe(q), P = PERSONAJES[B];
  const armando = !S.listos[q];
  const lineas = armando ? [] : resumenPara(q);
  const sub = armando ? (q === 'h' ? 'Primero acomodan los patriotas.' : 'Ahora acomodan los realistas.')
    : arranca ? '¡Arranca la batalla! Empiezan ellos.' : '';
  t.className = 'tapa ' + B;
  t.innerHTML = `<div class="caja">
      <img src="vigias/${P.id}-${armando ? 'catalejo' : lineas.some(l => l.includes('hundieron') || l.includes('impacto')) ? 'alarma' : 'neutro'}.webp" alt="">
      <p class="quien">${B === 'p' ? 'Patriotas' : 'Realistas'}</p>
      <h2>Le toca a ${jefe(q)}</h2>
      <p class="sub">${sub ? sub + ' ' : ''}Pasale el cel. Que el otro no mire.</p>
      ${nota ? `<p class="nota">${nota}</p>` : ''}
      ${lineas.length ? `<div class="paso"><b>Mientras no mirabas, ${jefe(R.otro(q))}:</b>${lineas.map(l => `<span>${l}</span>`).join('')}</div>` : ''}
      <button class="btn fuego" id="tapaOk">${icono('ancla')} Listo, soy ${jefe(q)}</button>
      <button class="btn chico" id="tapaSalir"><span>Volver a la portada</span></button>
    </div>`;
  t.hidden = false;
  if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {}
  $('tapaOk').onclick = () => {
    Sonido.desbloquear(); Sonido.tic();
    t.hidden = true; S.ocupado = false;
    S.yo = q; S.flota = S.flotas[q]; S.listo = S.listos[q]; S.rivalListo = S.listos[R.otro(q)]; S.vista = 'mio';
    if (!S.listo) return empezarArmado();
    empezarCombate(true);
    if (S.est && !S.est.fin && S.est.turno === q) { Sonido.turno(); aviso('Tu turno: elegí dónde disparar', 'oro', 2600); }
  };
  $('tapaSalir').onclick = () => { Sonido.tic(); irAlInicio(); };
}

// =====================================================================
//  PARTE DEL DÍA (un río nuevo cada día, igual para todos)
// =====================================================================
const PODERES_PARTE = ['andanada', 'bengala', 'sondeo', 'cruz'];
const DIA0 = Date.UTC(2026, 9, 25); // el parte N.º 1
function hoy(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function ayer(f) { const [y, m, d] = f.split('-').map(Number); return hoy(new Date(y, m - 1, d - 1)); }
function numeroParte(f) { const [y, m, d] = f.split('-').map(Number); return Math.max(1, Math.round((Date.UTC(y, m - 1, d) - DIA0) / 864e5) + 1); }
const fechaLinda = f => { const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }); };
// la fecha es la semilla: el mismo río y la misma escuadra para todos los que juegan ese día
function armarParte(f) {
  const rng = R.rngDesde('pdp-parte-' + f);
  const mapa = R.MAPAS[Math.floor(rng() * R.MAPAS.length)];
  const poder = PODERES_PARTE[Math.floor(rng() * PODERES_PARTE.length)];
  return { cfg: { gid: 'parte-' + f, mapa: mapa.id, noche: false, empieza: 'h', solo: true, poderes: [poder] }, flotaCpu: R.flotaAlAzar(mapa, rng) };
}
function historialParte() { return Object.assign({ racha: 0, mejorRacha: 0, ultima: null, jugados: 0, mejor: null, dias: {} }, leer('pdp-partes', {})); }
function parteDeHoy() { const g = leer('pdp-parte'); return g && g.fecha === hoy() && g.cfg ? g : null; }
function empezarParte() {
  if (parteDeHoy()) return reanudarCpu('parte');
  const f = hoy(), { cfg, flotaCpu } = armarParte(f);
  Object.assign(S, { modo: 'cpu', tipo: 'parte', mision: null, fecha: f, yo: 'h', cfg, flota: [], flotaCpu, log: [], listo: true, rivalListo: true, rivalFlota: null, pend: null, nivel: 'grumete' });
  guardar(); empezarArmado();
  const mapa = R.mapaPorId(cfg.mapa), P = R.PODERES[cfg.poderes[0]];
  modal(`<p class="capN">Parte N.º ${numeroParte(f)} · ${fechaLinda(f)}</p><h2>Parte del día</h2>
    <div class="dialogo">${lineasHTML([{ q: 'p', cara: 'catalejo', t: `Mi capitán: una escuadra realista se esconde en ${mapa.nombre}. ¡Hay que hundirla gastando la menor cantidad de turnos!` }])}</div>
    <div class="regla"><b>Poder del día</b><span>${P.nombre}: ${P.texto} Lo podés usar una vez.</span><b>El parte</b><span>Es el mismo río para todos. Compartí tu resultado y mañana hay otro.</span></div>
    <button class="btn fuego" style="width:100%" data-m="cerrar">${icono('fuego')} ¡A los cañones!</button>`);
}
function tiraParte(log) {
  return log.map(ev => ev.k === 'bengala' ? '🔦' : ev.k === 'sondeo' ? '📏' : ev.hund && ev.hund.length ? '🔥' : ev.res && ev.res.some(x => x.o === 'impacto' || x.o === 'hundido') ? '💥' : '🌊');
}
function registrarParte() {
  const h = historialParte(), f = S.fecha; if (!f || h.dias[f]) return;
  const turnos = S.est.jugadas.h;
  h.racha = h.ultima === ayer(f) ? h.racha + 1 : 1;
  h.ultima = f; h.jugados++; h.mejorRacha = Math.max(h.mejorRacha, h.racha);
  h.mejor = h.mejor === null ? turnos : Math.min(h.mejor, turnos);
  h.dias[f] = turnos;
  const dias = Object.keys(h.dias).sort(); while (dias.length > 90) delete h.dias[dias.shift()];
  escribir('pdp-partes', h);
}
function textoParte() {
  const f = S.fecha, h = historialParte(), est = S.est;
  const tira = tiraParte(S.log), filas = [];
  for (let i = 0; i < tira.length; i += 10) filas.push(tira.slice(i, i + 10).join(''));
  return `⚓ Proa del Plata · Parte N.º ${numeroParte(f)}\nHundí la escuadra realista en ${est.jugadas.h} turnos\n${filas.join('\n')}${h.racha > 1 ? `\n🔥 Racha: ${h.racha} días` : ''}\n${location.origin + location.pathname}`;
}
function compartirParte(via) {
  const t = textoParte();
  if (via === 'whatsapp') window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
  else if (via === 'compartir' && navigator.share) navigator.share({ text: t }).catch(() => {});
  else navigator.clipboard?.writeText(t).then(() => aviso('Resultado copiado', 'oro')).catch(() => {});
}
function mostrarFinParte() {
  registrarParte();
  const est = S.est, f = S.fecha, h = historialParte();
  const tira = tiraParte(S.log);
  modal(`<p class="capN">Parte N.º ${numeroParte(f)} · ${fechaLinda(f)}</p><h2>¡Parte cumplido!</h2>
    <div class="parteNum"><img src="vigias/chirola-victoria.webp" alt=""><div><b>${est.jugadas.h}</b><span>turnos para hundir<br>la escuadra realista</span></div></div>
    <div class="tira">${tira.map(x => `<i>${x}</i>`).join('')}</div>
    <div class="cifras"><span><b>${h.racha}</b>racha</span><span><b>${h.mejorRacha}</b>mejor racha</span><span><b>${h.mejor ?? '—'}</b>récord</span><span><b>${h.jugados}</b>jugados</span></div>
    <div class="pila">
      <button class="btn fuego" data-m="parteCompartir" data-via="whatsapp">Compartir por WhatsApp</button>
      ${navigator.share ? `<button class="btn" data-m="parteCompartir" data-via="compartir">Compartir…</button>` : `<button class="btn" data-m="parteCompartir" data-via="copiar">Copiar el resultado</button>`}
      <button class="btn" data-m="ver">Ver el río</button>
    </div>
    <p class="vuelve">Mañana hay un río nuevo. ¡No cortes la racha!</p>`);
}

// =====================================================================
//  CAMPAÑA DE 1814
// =====================================================================
function progresoCampana() { return Object.assign({ estrellas: {} }, leer('pdp-campana', {})); }
function capAbierto(i) { return i === 0 || (progresoCampana().estrellas[CAPITULOS[i - 1].id] || 0) > 0; }
const estrellasHTML = n => `<span class="estrellas">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;
function lineasHTML(lineas) {
  return lineas.map((l, i) => { const P = PERSONAJES[l.q]; return `<div class="linea ${l.q}" style="animation-delay:${i * .3}s"><img src="vigias/${P.id}-${l.cara}.webp" alt=""><div><b>${P.nombre}</b><span>${l.t}</span></div></div>`; }).join('');
}
function mostrarCampana() {
  const p = progresoCampana(), tot = CAPITULOS.reduce((a, c) => a + (p.estrellas[c.id] || 0), 0);
  modal(`<h2>Campaña de 1814</h2><p class="sub">Brown contra la escuadra de Montevideo · ${tot}/${CAPITULOS.length * 3} ★</p>
    <div class="capitulos">${CAPITULOS.map((c, i) => {
      const ab = capAbierto(i), e = p.estrellas[c.id] || 0;
      return `<button class="capitulo${ab ? '' : ' cerrado'}" data-m="capitulo" data-id="${c.id}" ${ab ? '' : 'disabled'}><span class="num">${c.n}</span><span class="tx"><b>${c.titulo}</b><small>${ab ? c.fecha : 'Ganá el capítulo anterior'}</small></span>${ab ? estrellasHTML(e) : '<span class="candado">🔒</span>'}</button>`;
    }).join('')}</div>
    ${p.estrellas[CAPITULOS[CAPITULOS.length - 1].id] ? `<button class="btn" style="width:100%;margin-top:10px" data-m="epilogo">Ver el final</button>` : ''}`);
}
function mostrarIntro(id) {
  const c = capitulo(id); if (!c) return;
  const metas = textoEstrellas(c), mejor = progresoCampana().estrellas[id] || 0;
  modal(`<p class="capN">Capítulo ${c.n} · ${c.fecha}</p><h2>${c.titulo}</h2>
    <div class="dialogo">${lineasHTML(c.intro)}</div>
    <div class="regla"><b>Regla especial</b><span>${c.regla}</span><b>Objetivo</b><span>${c.objetivo}</span></div>
    <div class="metas">${metas.map((t, i) => `<span class="${i < mejor ? 'logro' : ''}">${estrellasHTML(i + 1)} ${t}</span>`).join('')}</div>
    <p class="rango">Rival: ${c.rival} · ${NIVELES.find(n => n.id === c.nivel).nombre}${c.noche ? ' · de noche' : ''}</p>
    <button class="btn fuego" style="width:100%" data-m="zarparMision" data-id="${c.id}">${icono('ancla')} ¡A zarpar!</button>`);
}
function nuevaMision(id) {
  const c = capitulo(id); if (!c) return;
  const mapa = R.mapaPorId(c.mapa);
  const cfg = { gid: Math.random().toString(36).slice(2, 10), mapa: c.mapa, noche: !!c.noche, empieza: c.empieza || 'h', mision: id };
  if (c.roles) cfg.roles = { h: c.roles };
  if (c.danio) cfg.danio = { h: c.danio };
  if (c.resistir) cfg.resistir = c.resistir;
  if (c.limite) cfg.limite = c.limite;
  Object.assign(S, { modo: 'cpu', tipo: 'mision', mision: id, fecha: null, yo: 'h', cfg, nivel: c.nivel,
    flota: R.flotaAlAzar(mapa, Math.random, R.rolesDe(cfg, 'h')), flotaCpu: R.flotaAlAzar(mapa), log: [], listo: false, rivalListo: true, rivalFlota: null, pend: null });
  guardar(); empezarArmado();
  aviso(`Capítulo ${c.n}: ${c.regla}`, 'oro', 5000);
}
function registrarMision() {
  const c = capitulo(S.mision); if (!c) return;
  const p = progresoCampana(), e = estrellasDe(c, S.est);
  if (e > (p.estrellas[c.id] || 0)) { p.estrellas[c.id] = e; escribir('pdp-campana', p); }
}
function mostrarFinMision() {
  const c = capitulo(S.mision), est = S.est; if (!c) return;
  registrarMision();
  const gane = est.fin === S.yo, e = estrellasDe(c, est), sig = CAPITULOS[CAPITULOS.indexOf(c) + 1];
  const perdidos = est.mia.barcos.filter(b => b.hundido).length;
  const tit = gane ? (est.finPor === 'resistir' ? '¡Resististe!' : '¡Capítulo ganado!') : est.finPor === 'limite' ? 'Se acabaron los víveres' : 'Derrota';
  modal(`<p class="capN">Capítulo ${c.n} · ${c.titulo}</p><h2>${tit}</h2>
    ${gane ? `<div class="estrellasGrandes">${estrellasHTML(e)}</div>` : ''}
    <p class="rango">${est.jugadas.h} turnos · ${est.stats.h.hundidos} hundidos · ${perdidos} barco${perdidos === 1 ? '' : 's'} perdido${perdidos === 1 ? '' : 's'}</p>
    <div class="dialogo">${lineasHTML(gane ? c.gana : c.pierde)}</div>
    <div class="historia"><b>Lo que pasó de verdad</b><span>${c.historia}</span></div>
    <div class="pila">
      ${gane ? (sig ? `<button class="btn fuego" data-m="capitulo" data-id="${sig.id}">${icono('ancla')} Siguiente: ${sig.titulo}</button>` : `<button class="btn fuego" data-m="epilogo">El final de la campaña</button>`) : `<button class="btn fuego" data-m="reintentar">${icono('fuego')} Reintentar</button>`}
      ${gane && e < 3 ? `<button class="btn" data-m="reintentar">Reintentar por más estrellas</button>` : ''}
      <button class="btn" data-m="ver">Ver el río</button><button class="btn" data-m="campana">Campaña</button>
    </div>`);
}
function mostrarEpilogo() {
  modal(`<p class="capN">Fin de la campaña</p><h2>¡Montevideo se rinde!</h2>
    <div class="dialogo">${lineasHTML(EPILOGO)}</div>
    <div class="pila"><button class="btn fuego" data-m="campana">Volver a la campaña</button><button class="btn" data-m="inicio">Portada</button></div>`);
}

// =====================================================================
//  ONLINE
// =====================================================================
function enviar(d) { if (S.red) return S.red.enviar(d); return false; }
function crearSalaOnline() {
  if (!CAPITAN) return pintarProximo();
  S.modo = 'online'; S.yo = 'h'; S.sala = nuevaSala(); S.tokInv = null;
  history.replaceState(null, '', location.pathname + '?sala=' + S.sala + extraLink());
  S.cfg = cfgNueva(); S.flota = R.flotaAlAzar(R.mapaPorId(S.cfg.mapa)); S.log = []; S.listo = false; S.rivalListo = false; S.rivalFlota = null; S.pend = null; S.chat = [];
  guardar(); conectar(); empezarArmado(); mostrarInvitacion();
}
function reanudarSala(sala) {
  const g = leer('pdp-sala-' + sala); if (!g) return entrarComoInvitado(sala);
  Object.assign(S, { modo: 'online', sala, yo: g.yo, cfg: g.cfg, flota: g.flota, log: g.log || [], listo: g.listo, rivalListo: g.rivalListo, pend: g.pend, rivalFlota: g.rivalFlota, chat: g.chat || [], tokInv: g.tokInv || null });
  conectar();
  if (!S.cfg) { S.fase = 'conectando'; prepararSinCfg(); return; }
  empezarArmado();
}
function entrarComoInvitado(sala) {
  S.modo = 'online'; S.yo = 'g'; S.sala = sala; S.cfg = null; S.log = []; S.listo = false; S.rivalListo = false; S.chat = []; S.pend = null; S.rivalFlota = null;
  history.replaceState(null, '', location.pathname + '?sala=' + sala + extraLink());
  S.fase = 'conectando'; prepararSinCfg(); conectar();
}
function prepararSinCfg() {
  esc.portada(false); esc.dormir(false);
  $('arriba').hidden = false; $('abajo').hidden = false; $('portada').hidden = true; $('bChat').hidden = false;
  esc.ponerMapa(R.MAPAS[0]); esc.grilla(true); esc.mirar('mio', true);
  actualizarTodo();
}
function conectar() {
  if (S.red) S.red.cerrar();
  S.conectado = false;
  if (S.yo === 'g' && !leer('pdp-tok-' + S.sala)) escribir('pdp-tok-' + S.sala, crypto.getRandomValues(new Uint32Array(4)).join('-'));
  S.red = crearRed({
    sala: S.sala, rol: S.yo, tok: S.yo === 'g' ? leer('pdp-tok-' + S.sala) : null,
    aceptar: tok => { if (!tok) return false; if (!S.tokInv) { S.tokInv = tok; guardar(); return true; } return tok === S.tokInv; },
    alMensaje: recibir,
    alEstado: (txt, ok) => { S.conectado = !!(S.red && S.red.conectado) || ok; if (S.fase !== 'portada') { if (ok || /desconect|cortó|No cargó/.test(txt)) aviso(txt, ok ? 'oro' : 'rojo', 2600); actualizarTodo(); } },
    alConectar: () => { S.conectado = true; enviarHola(); actualizarTodo(); },
  });
}
function enviarHola() {
  enviar({ t: 'hola', gid: S.cfg ? S.cfg.gid : null, len: S.log.length, listo: S.listo, cfg: S.yo === 'h' ? S.cfg : undefined });
  if (S.pend && S.pend.n === S.log.length) enviar({ t: 'act', gid: S.cfg.gid, n: S.pend.n, act: S.pend.act });
  if (S.est && S.est.fin && !S.rivalFlota) enviarRevela();
}
function adoptarCfg(cfg) {
  S.cfg = cfg; S.flota = R.flotaAlAzar(R.mapaPorId(cfg.mapa)); S.log = []; S.listo = false; S.rivalListo = false; S.rivalFlota = null; S.pend = null;
  guardar(); $('modal').hidden = true; empezarArmado();
  aviso(`${R.mapaPorId(cfg.mapa).nombre}${cfg.noche ? ' · combate nocturno' : ''}`, 'oro', 3500);
}
function enviarRevela() {
  const b = S.est.mia.barcos.map(x => ({ rol: x.rol, h: x.h, r: x.r, c: x.c, hundido: x.hundido }));
  enviar({ t: 'revela', gid: S.cfg.gid, flota: b });
}
function recibir(d) {
  if (d.t === 'chat') return llegaChat(d);
  if (d.t === 'ocupada') { // ya hay dos capitanes en esta sala
    const sala = S.sala; abandonarSala(sala);
    modal(`<h2>Batalla completa</h2><p class="sub">Esta batalla ya tiene dos capitanes. Pedile a quien te invitó un link nuevo.</p><div class="pila"><button class="btn" data-m="salir"><span>Entendido</span></button></div>`);
    return;
  }
  if (d.t === 'abandono') {
    if (!S.cfg || d.gid !== S.cfg.gid) return;
    const sala = S.sala; abandonarSala(sala);
    modal(`<h2>Tu amigo abandonó</h2><p class="sub">La batalla terminó. ${CAPITAN ? 'Podés armar otra con quien quieras.' : ''}</p><div class="pila"><button class="btn fuego" data-m="salir"><span>${CAPITAN ? 'Volver a la portada' : 'Salir'}</span></button></div>`);
    return;
  }
  if (d.t === 'hola') {
    if (S.yo === 'g' && d.cfg && (!S.cfg || S.cfg.gid !== d.cfg.gid)) { adoptarCfg(d.cfg); S.rivalListo = !!d.listo; guardar(); enviarHola(); actualizarTodo(); return; }
    if (!S.cfg || d.gid !== S.cfg.gid) return;
    const antes = S.rivalListo; S.rivalListo = !!d.listo;
    if (d.len < S.log.length) enviar({ t: 'evs', gid: S.cfg.gid, desde: d.len, evs: S.log.slice(d.len).map(R.publico) });
    else if (d.len > S.log.length) enviar({ t: 'sync', gid: S.cfg.gid, len: S.log.length });
    if (S.listo && S.rivalListo && S.fase === 'espera') empezarCombate();
    else { guardar(); actualizarTodo(); }
    return;
  }
  if (!S.cfg) return;
  if (d.t === 'cfg') { if (S.yo === 'g' && d.cfg && d.cfg.gid !== S.cfg.gid) adoptarCfg(d.cfg); return; }
  if (d.gid !== S.cfg.gid) { if (d.t === 'revancha' && S.yo === 'h') { if (S.log.length || S.listo) revanchaAnfitrion(); else enviar({ t: 'cfg', gid: d.gid, cfg: S.cfg }); } return; }
  if (d.t === 'listo') { const nuevo = !S.rivalListo; S.rivalListo = true; guardar(); if (nuevo && S.listo) enviar({ t: 'listo', gid: S.cfg.gid }); if (S.listo && S.fase === 'espera') empezarCombate(); else { aviso('Tu amigo ya tiene su flota lista', 'oro'); actualizarTodo(); } return; }
  if (d.t === 'act') {
    const n = S.log.length;
    if (d.n < n) { const ev = S.log[d.n]; if (ev) enviar({ t: 'ev', gid: S.cfg.gid, ev: R.publico(ev) }); return; }
    if (d.n > n) { enviar({ t: 'sync', gid: S.cfg.gid, len: n }); return; }
    // espero que terminen las animaciones pendientes antes de resolver
    cola = cola.then(() => {
      if (S.log.length !== d.n) return;
      const est = estado();
      if (est.turno !== rival() || est.fin) return;
      const ev = R.sellar(R.resolverAtaque(S.cfg, R.reconstruir(S.cfg, S.yo, S.flota, S.log).mia, d.act), d.n, rival());
      enviar({ t: 'ev', gid: S.cfg.gid, ev: R.publico(ev) });
      return procesar(ev, true);
    }).catch(e => console.error(e));
    return;
  }
  if (d.t === 'ev') {
    const ev = d.ev;
    if (ev.n < S.log.length) return;
    if (ev.n > S.log.length) { enviar({ t: 'sync', gid: S.cfg.gid, len: S.log.length }); return; }
    encolar(ev); return;
  }
  if (d.t === 'sync') { if (d.len < S.log.length) enviar({ t: 'evs', gid: S.cfg.gid, desde: d.len, evs: S.log.slice(d.len).map(R.publico) }); return; }
  if (d.t === 'evs') {
    const faltan = d.evs.filter(ev => ev.n >= S.log.length);
    faltan.forEach((ev, i) => encolar(ev, i === faltan.length - 1));
    return;
  }
  if (d.t === 'revela') { S.rivalFlota = d.flota; guardar(); if (S.fase === 'fin') esc.revelar(S.rivalFlota, bandoDe(rival())); return; }
  if (d.t === 'revancha') { if (S.yo === 'h') revanchaAnfitrion(); return; }
}
function pedirRevancha() {
  if (S.tipo === 'mision') return nuevaMision(S.mision);
  if (S.tipo === 'parte') return mostrarFinParte();
  if (S.modo === 'cpu') return nuevaPartidaCpu(S.cfg);
  if (S.modo === 'local') return nuevaPartidaLocal(S.cfg);
  if (S.yo === 'h') revanchaAnfitrion();
  else { enviar({ t: 'revancha', gid: S.cfg.gid }); aviso('Pediste la revancha. Esperando a tu amigo…', 'oro'); }
}
function revanchaAnfitrion() {
  const prev = S.cfg;
  S.cfg = cfgNueva(R.otro(prev.empieza), prev.mapa); S.cfg.noche = prev.noche;
  S.flota = R.flotaAlAzar(R.mapaPorId(S.cfg.mapa)); S.log = []; S.listo = false; S.rivalListo = false; S.rivalFlota = null; S.pend = null;
  guardar(); $('modal').hidden = true;
  enviar({ t: 'cfg', gid: prev.gid, cfg: S.cfg });
  empezarArmado(); aviso('¡Revancha! Acomodá tu flota', 'oro');
}

// ---------- chat (mensajes en botella) ----------
const FRASES = ['¡Fuego a discreción!', '¡Buen tiro!', '¡Agua, agua!', 'Te tengo en la mira…', '¡Viva la patria!', '¡A los botes!', 'Esa dolió', '¿Revancha?'];
const EMOJIS = ['⚓', '🔥', '💥', '🌊', '😂', '😱', '👏', '🫡'];
$('frases').innerHTML = FRASES.map(f => `<button data-f="${f}">${f}</button>`).join('');
$('emojis').innerHTML = EMOJIS.map(f => `<button data-f="${f}">${f}</button>`).join('');
function pintarChat() {
  $('chatLog').innerHTML = S.chat.map(m => `<div class="msj ${m.mio ? 'mio' : 'suyo'}"></div>`).join('');
  [...$('chatLog').children].forEach((el, i) => { el.textContent = S.chat[i].txt; });
  $('chatLog').scrollTop = 1e6;
  $('chatPunto').hidden = !S.chatNuevo;
}
function mandarChat(txt) {
  txt = (txt || '').trim().slice(0, 140); if (!txt) return;
  const m = { t: 'chat', id: Math.random().toString(36).slice(2), txt };
  S.chat.push({ txt, mio: true }); pintarChat(); guardar();
  enviar(m); Sonido.botella();
}
function llegaChat(d) {
  S.chat.push({ txt: d.txt, mio: false }); guardar();
  if ($('chat').hidden) { S.chatNuevo = true; S.sinLeer = (S.sinLeer || 0) + 1; botellaFlota(d.txt); }
  pintarChat(); Sonido.botella();
}
// la botella queda flotando al costado hasta que la abrís
function botellaFlota(txt) {
  const b = $('botellaMar');
  b.querySelector('.papel').textContent = txt.length > 34 ? txt.slice(0, 32) + '…' : txt;
  b.querySelector('.cuantas').textContent = S.sinLeer > 1 ? S.sinLeer : '';
  b.querySelector('.cuantas').hidden = !(S.sinLeer > 1);
  b.hidden = false; b.classList.remove('llega'); void b.offsetWidth; b.classList.add('llega');
}
function abrirChat() { $('chat').hidden = false; S.chatNuevo = false; S.sinLeer = 0; $('botellaMar').hidden = true; pintarChat(); }
$('bChat').onclick = abrirChat;
$('botellaMar').onclick = () => { Sonido.tic(); abrirChat(); };
$('chatX').onclick = () => { $('chat').hidden = true; };
$('frases').onclick = $('emojis').onclick = e => { const b = e.target.closest('[data-f]'); if (b) mandarChat(b.dataset.f); };
$('chatForm').onsubmit = e => { e.preventDefault(); mandarChat($('chatIn').value); $('chatIn').value = ''; };

// =====================================================================
//  ARRANQUE
// =====================================================================
function arrancar() {
  const sala = params.get('sala');
  if (sala && leer('pdp-sala-' + sala)) reanudarSala(sala);
  else pintarPortada();
  setTimeout(() => { $('cargando').style.opacity = 0; setTimeout(() => $('cargando').remove(), 700); }, 300);
}
precargar();
arrancar();
window.__dbg = { encolar, R, estado, mostrarFin, videoFinal, reproducirFinal, llegaChat, guardar, armarParte, hoy };
window.__listo = true;

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

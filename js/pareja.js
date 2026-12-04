// Modo En pareja: una capa fina de sincronía ENCIMA del reproductor, con Supabase Realtime (Broadcast + Presence).
// Regla de oro: la sesión nunca depende de la conexión. Si se va internet o Supabase, cada móvil sigue su sesión
// sin cortes ni avisos; al volver la conexión, se alinean poco a poco (velocidad ±0,5 % como mucho, nunca saltos).
// Privacidad: por el canal solo viajan mensajes de sincronía (posición, pausa, estado). Nada personal ni textos.
// No hay tablas ni nada guardado: la "sala" es un canal que desaparece cuando los dos salen.
const Pareja = (() => {
  const SERVIDOR = "wss://snilrbxelxzeyztlxfjr.supabase.co/realtime/v1/websocket";
  const CLAVE = "sb_publishable_qoE-YQxhwD3_o6N3aMZTyw_29R5ZfrW";   // clave PÚBLICA (publishable): puede ir en el código
  const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";                 // sin 0/O ni 1/I/L, que se confunden
  const CADA = 10000;        // ms: cada 10 s los móviles se mandan su posición
  const MAX_RITMO = 0.005;   // ±0,5 % de velocidad como mucho
  const MARGEN = 0.03;       // s: por debajo de esta diferencia no se corrige nada
  const yo = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");

  let ws = null, codigo = null, rol = null, unido = false, ref = 0, joinRef = null;
  let latido = null, reintento = null, espera = 1000, intervalo = null, salir_ = false;
  let miMeta = {}, presentes = {};          // presencia: clave -> datos (rol, listo...)
  let muestras = [], desfase = null;        // reloj de la pareja - el mío (ms), con la ida y vuelta más corta
  let oyentes = { cambio: () => {}, inicio: () => {} };
  let ritmoActual = 1, bloqueadoHasta = 0;
  const registro = [];                      // [hora, posición] cada segundo (solo para medir la prueba; no sale del móvil)

  // ---------- Canal (protocolo de Supabase Realtime sobre WebSocket) ----------
  const tema = () => `realtime:ha-sala-${codigo}`;
  function mandar(event, payload, topic = tema()) {
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify({ topic, event, payload, ref: String(++ref), join_ref: topic === "phoenix" ? undefined : joinRef }));
    return true;
  }
  const emitir = (event, payload = {}) => unido && mandar("broadcast", { type: "broadcast", event, payload: { ...payload, de: yo } });

  function conectar() {
    clearTimeout(reintento);
    if (salir_ || !codigo) return;
    if (Date.now() < bloqueadoHasta) return programarReintento();   // solo en la prueba de corte
    try { ws = new WebSocket(`${SERVIDOR}?apikey=${CLAVE}&vsn=1.0.0`); } catch { return programarReintento(); }
    const este = ws;
    ws.onopen = () => {
      espera = 1000;
      joinRef = String(++ref);
      este.send(JSON.stringify({ topic: tema(), event: "phx_join", ref: joinRef, join_ref: joinRef,
        payload: { config: { broadcast: { ack: false, self: false }, presence: { key: yo }, postgres_changes: [], private: false } } }));
      clearInterval(latido);
      latido = setInterval(() => mandar("heartbeat", {}, "phoenix"), 25000);
    };
    ws.onmessage = (m) => { try { recibir(JSON.parse(m.data)); } catch {} };
    ws.onclose = () => {
      if (este !== ws) return;
      unido = false; presentes = {}; clearInterval(latido);
      oyentes.cambio();
      programarReintento();
    };
    ws.onerror = () => {};
  }
  function programarReintento() {
    if (salir_ || !codigo) return;
    reintento = setTimeout(conectar, espera);
    espera = Math.min(espera * 2, 15000);
  }
  // Si el móvil vuelve a tener red o vuelve a la app, se reintenta ya.
  window.addEventListener("online", () => { if (codigo && !unido) { espera = 1000; conectar(); } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && codigo && (!ws || ws.readyState > 1)) { espera = 1000; conectar(); } });

  function recibir(d) {
    if (d.topic !== tema()) return;
    if (d.event === "phx_reply" && d.ref === joinRef) {
      if (d.payload?.status !== "ok") return;
      unido = true;
      mandar("presence", { type: "presence", event: "track", payload: miMeta });
      oyentes.cambio();
      return;
    }
    if (d.event === "presence_state") { presentes = {}; aplicar(d.payload, true); }
    else if (d.event === "presence_diff") { aplicar(d.payload.leaves, false); aplicar(d.payload.joins, true); }
    else if (d.event === "broadcast") mensaje(d.payload.event, d.payload.payload || {});
  }
  function aplicar(lista, entra) {
    for (const [clave, { metas }] of Object.entries(lista || {})) {
      if (entra && metas?.length) presentes[clave] = metas[metas.length - 1]; else if (!entra) delete presentes[clave];
    }
    // Dos personas creando la misma sala a la vez (muy raro): quien llegó después cambia de código.
    const otra = pareja();
    if (rol === "crea" && otra?.rol === "crea") { cambiarCodigo(); return; }
    if (otra && desfase == null) medirReloj();
    oyentes.cambio();
  }
  const pareja = () => { const k = Object.keys(presentes).find((x) => x !== yo); return k ? presentes[k] : null; };
  const conectada = () => unido && !!pareja();

  function marcar(cambios) {
    miMeta = { ...miMeta, ...cambios };
    if (unido) mandar("presence", { type: "presence", event: "track", payload: miMeta });
  }

  // ---------- Reloj común: varios mensajes de ida y vuelta; vale la medida con la ida y vuelta más corta ----------
  function medirReloj() {
    for (let i = 0; i < 8; i++) setTimeout(() => emitir("ping", { a: Date.now() }), i * 150);
  }
  function anotarMuestra(a, b) {
    const c = Date.now(), ida = c - a;
    muestras.push({ ida, off: b - (a + c) / 2 });
    muestras = muestras.slice(-20);
    desfase = muestras.reduce((m, x) => (x.ida < m.ida ? x : m)).off;
    if (rol === "une" && !miMeta.reloj && muestras.length >= 4) marcar({ reloj: true });
  }
  const relojPareja = () => Date.now() + (desfase || 0);

  // ---------- Mensajes ----------
  function mensaje(ev, p) {
    if (p.de === yo) return;
    if (ev === "ping") emitir("pong", { a: p.a, b: Date.now(), para: p.de });
    else if (ev === "pong" && p.para === yo) anotarMuestra(p.a, p.b);
    else if (ev === "inicio" && rol === "une") oyentes.inicio(p.at - (desfase || 0));   // instante en MI reloj
    else if (ev === "pausa") { if (Reproductor.estado === "sonando") Reproductor.pausar({ remoto: true }); }
    else if (ev === "seguir") { if (Reproductor.estado === "pausa") Reproductor.seguir({ remoto: true, p: p.p }); }
    else if (ev === "volver") Reproductor.volverAlCuerpo({ remoto: true });
    else if (ev === "pos") corregir(p);
  }

  // Quien se une sigue a quien creó la sala: si va por delante, va un poco más despacio; si va por detrás, un poco más deprisa.
  function corregir(p) {
    if (rol !== "une" || desfase == null) return;
    if (p.estado !== "sonando" || Reproductor.estado !== "sonando" || Reproductor.enVolver() || p.volver) return ritmo(1);
    const suya = p.pos + Math.max(0, (relojPareja() - p.t) / 1000);   // dónde va AHORA la otra persona
    const dif = Reproductor.posicion() - suya;                        // > 0: voy por delante
    ultimaDif = dif;
    if (Math.abs(dif) < MARGEN) return ritmo(1);
    ritmo(1 - Math.max(-MAX_RITMO, Math.min(MAX_RITMO, dif / 20)));
  }
  let ultimaDif = null;
  function ritmo(r) { if (r !== ritmoActual) { ritmoActual = r; Reproductor.ritmo(r); } }

  function enviarPosicion() {
    emitir("pos", { pos: +Reproductor.posicion().toFixed(3), t: Date.now(), estado: Reproductor.estado, volver: Reproductor.enVolver() });
    if (pareja()) emitir("ping", { a: Date.now() });   // el reloj se va afinando durante la sesión
  }

  // ---------- Sala ----------
  function nuevoCodigo() {
    const r = crypto.getRandomValues(new Uint8Array(6));
    return Array.from(r, (b) => LETRAS[b % LETRAS.length]).join("");
  }
  function entrar(c) {
    salir_ = false; codigo = c; presentes = {}; muestras = []; desfase = null; unido = false;
    if (ws) { const v = ws; ws = null; try { v.close(); } catch {} }
    conectar();
  }
  function cambiarCodigo() { entrar(nuevoCodigo()); oyentes.cambio(); }

  function crear(datos, alCambiar) {
    rol = "crea"; oyentes = { cambio: alCambiar || (() => {}), inicio: () => {} };
    miMeta = { rol, ...datos, listo: false };
    entrar(nuevoCodigo());
    return codigo;
  }
  // Devuelve false si el código no es válido.
  function unirse(c, alCambiar) {
    c = String(c).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (c.length !== 6 || [...c].some((x) => !LETRAS.includes(x))) return false;
    rol = "une"; oyentes = { cambio: alCambiar || (() => {}), inicio: () => {} };
    miMeta = { rol, listo: false };
    entrar(c);
    return true;
  }

  // Quien creó la sala: inicio dentro de 5 s en un instante absoluto (se repite por si se pierde un mensaje).
  function programarInicio() {
    const at = Date.now() + 5000;
    [0, 700, 1600, 2600].forEach((ms) => setTimeout(() => emitir("inicio", { at }), ms));
    return at;
  }

  // Durante la sesión: posición cada 10 s y avisos de pausa/seguir/volver de este móvil.
  function empezarSesion() {
    clearInterval(intervalo);
    Reproductor.alGesto((tipo, datos) => emitir(tipo, datos));
    intervalo = setInterval(() => {
      registro.push([Date.now(), +Reproductor.posicion().toFixed(3)]);
      if (registro.length > 4000) registro.shift();
      if (registro.length % (CADA / 1000) === 0) enviarPosicion();
    }, 1000);
  }

  function salir() {
    salir_ = true; clearInterval(intervalo); clearInterval(latido); clearTimeout(reintento);
    Reproductor.alGesto(null);
    if (ws) { mandar("phx_leave", {}); const v = ws; ws = null; setTimeout(() => { try { v.close(); } catch {} }, 200); }
    codigo = null; rol = null; unido = false; presentes = {}; ritmoActual = 1;
    oyentes = { cambio: () => {}, inicio: () => {} };
  }

  return {
    crear, unirse, salir, marcar, programarInicio, empezarSesion, conectada, pareja,
    alInicio: (fn) => { oyentes.inicio = fn; }, alCambio: (fn) => { oyentes.cambio = fn; },
    get codigo() { return codigo; }, get rol() { return rol; }, get relojListo() { return desfase != null; },
    _prueba: () => ({ yo, unido, desfase, muestras: muestras.length, ultimaDif, ritmo: ritmoActual, registro }),   // solo para comprobaciones
    _cortar: (seg = 60) => { bloqueadoHasta = Date.now() + seg * 1000; espera = 1000; if (ws) ws.close(); },   // prueba: sin conexión durante seg
  };
})();

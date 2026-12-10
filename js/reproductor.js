// Reproductor de sesiones. Regla de oro: todo el audio se descarga ANTES de empezar y todo el horario
// queda fijado en el reloj de audio (nada de temporizadores que el móvil frena con la pantalla bloqueada).
// Dos técnicas para comparar en el móvil:
//   "a" = mezclador de audio del navegador (Web Audio): cada frase programada en el reloj de audio.
//   "b" = pista continua: un único MP3 con las frases y los silencios dentro, que suena con <audio>.
// En las dos, el sonido pasa por dos controles de volumen: "voz" y "ambiente" (fondo + frecuencia, paso 5).
// Pausa, Seguir y "Volver al cuerpo" nunca cortan de golpe: bajan o suben el volumen con curvas suaves.
const Reproductor = (() => {
  const BAJADA = 1;          // s: pausa y entrada en "Volver al cuerpo"
  const SUBIDA_AMBIENTE = 3; // s: el fondo y la frecuencia suben desde cero al seguir
  const SUBIDA_VOZ = 2;      // s: la voz entra subiendo
  const ESPERA_VOZ = 1.5;    // s: la voz no entra hasta que el fondo ya suena
  const ESPERA_MAX = 6;      // s: al pulsar Seguir, la voz vuelve como mucho a los 6 s
  const REAJUSTE = 20;       // s: si el círculo no cuadra con la voz, se reajusta despacio en este tiempo
  const CICLO = 10;          // s: una respiración del círculo (4 + 6)
  const MARGEN = 0.2;        // s: tras bajar a cero se espera un poco antes de detener (detener en seco chasquea)
  const SALIDA = 0.5;        // s: al terminar la sesión, todo baja a cero en este tiempo
  const SILENCIO_FINAL = 1;  // s: y después se espera en silencio antes de apagar el sonido

  let tec, plan, vb, estado = "parado", alTerminar = () => {}, alCambiar = () => {};
  let ctx = null, vozG = null, ambG = null, vozNivel = null, capas = null;
  let c0 = 0;                // instante del reloj de audio en que el círculo marcó 0
  let ajuste = null;         // {t0, t1, d}: el círculo gana o pierde d segundos poco a poco entre t0 y t1
  let retomaHasta = 0;       // hasta este instante se muestra "Retomando…"
  let tramos = [];           // [{cual: "plan"|"vb", p: segundo de la pista, T: instante en que empieza}]
  let posGuardada = 0;       // segundo de la sesión al que se vuelve tras "Volver al cuerpo"
  let pausa = null;          // {cual, pos, fin} mientras está en pausa
  let avisos = [];           // marcas en el reloj de audio que avisan al programa
  let A = null, B = null;
  let gesto = null;          // En pareja: avisa de lo que se hace en ESTE móvil (pausa, seguir, volver)
  let reanudando = null;     // segundo de la pausa mientras el reloj de audio vuelve a arrancar (al pulsar Seguir)

  // ---------- Tope de volumen ----------
  // Con la voz al 100 % (unos +6 dB) algunas frases pasarían de 0 dB y sonarían rotas.
  // Un compresor rápido baja solo los picos que pasan de -3 dB. El compresor sube un poco todo por su cuenta
  // ("ganancia de compensación"); esa subida se quita después, así que por debajo de -3 dB todo suena igual que antes.
  // Al final, un tope fijo: nada sale por encima de -1 dB de pico, aunque un pico se escape en el primer milisegundo.
  const TOPE_DB = -1, UMBRAL_DB = -3, RATIO = 20;
  function limitador(ctx) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = UMBRAL_DB; comp.knee.value = 0; comp.ratio.value = RATIO;
    comp.attack.value = 0.001; comp.release.value = 0.15;
    const compensa = ctx.createGain();
    compensa.gain.value = Math.pow(10, (0.6 * UMBRAL_DB * (1 - 1 / RATIO)) / 20);   // deshace la compensación del compresor
    const tope = ctx.createWaveShaper(), a = Math.pow(10, TOPE_DB / 20), N = 4097;
    tope.curve = Float32Array.from({ length: N }, (_, i) => Math.max(-a, Math.min(a, -1 + (2 * i) / (N - 1))));
    comp.connect(compensa).connect(tope).connect(ctx.destination);
    return comp;
  }

  // ---------- Descarga (queda guardada en el móvil por el service worker) ----------
  async function descargar(urls, progreso) {
    const unicas = [...new Set(urls)], datos = new Map();
    let hechas = 0;
    await Promise.all(unicas.map(async (u) => {
      const r = await fetch(u);
      if (!r.ok) throw new Error("falta " + u);
      datos.set(u, await r.arrayBuffer());
      progreso(++hechas / unicas.length);
    }));
    return datos;
  }

  // sonido (programas): {fondo, binaural, apagarFinal, audio: "voz_sonido"|"solo_voz"|"solo_sonido", niveles: {voz, fondo, bin}}
  async function preparar(planSesion, planVolver, tecnica, progreso = () => {}, sonido = null) {
    parar();
    tec = tecnica; plan = planSesion; vb = planVolver;
    const urls = [...plan.items, ...vb.items].map((i) => i.url).concat("audio/silencio.mp3");
    const datos = await descargar(urls, progreso);
    ctx = new AudioContext({ latencyHint: "playback" });
    const salida = limitador(ctx);                                    // voz y ambiente pasan por el tope de volumen
    vozNivel = ctx.createGain(); vozNivel.connect(salida);            // volumen de la voz que elige la persona
    vozG = ctx.createGain(); vozG.connect(vozNivel);                  // curvas suaves de pausa, seguir, etc.
    ambG = ctx.createGain(); ambG.connect(salida);                    // fondo y frecuencia (con las mismas curvas)
    // Fondo en MP3 del programa (si se descargó): se descodifica aquí, antes de empezar. Si falla, el fondo de siempre.
    const bufferMp3 = sonido?.mp3 ? await Fondo.prepararMp3(ctx, sonido.mp3).catch(() => null) : null;
    if (sonido && sonido.audio !== "solo_voz") capas = Fondo.montar(ctx, ambG, { ...sonido, bufferMp3, total: plan.total });
    if (sonido?.audio === "solo_sonido") vozNivel.gain.value = 0;
    const n = sonido?.niveles;
    if (n) { if (sonido.audio !== "solo_sonido") vozNivel.gain.value = n.voz; capas?.nivel("fondo", n.fondo); capas?.nivel("bin", n.bin); }
    if (tec === "a") await prepararA(datos); else prepararB(datos);
  }

  // Volumen de cada capa ("voz", "fondo", "bin"), con un cambio suave.
  function nivel(cual, valor) {
    if (!ctx) return;
    if (cual === "voz") vozNivel.gain.setTargetAtTime(valor, ctx.currentTime, 0.05);
    else capas?.nivel(cual, valor);
  }

  // En pareja: el móvil empieza solo al acabar la cuenta atrás (sin toque). Con este toque previo
  // ("Empezar" / "Estoy listo") el navegador ya permite sonar después. No suena nada: voz y ambiente a cero.
  function desbloquear() {
    if (!ctx) return;
    aCero(vozG.gain); aCero(ambG.gain);
    ctx.resume().catch(() => {});
    if (B) B.principal.play().then(() => { if (estado === "parado") B.principal.pause(); }).catch(() => {});
    if (A) A.vivo.play().then(() => { if (estado === "parado") A.vivo.pause(); }).catch(() => {});
  }
  // En pareja: velocidad casi imperceptible (1 ± 0,005) para alinearse con la otra persona. Solo en la pista continua.
  function ritmo(r) { if (B) { B.principal.preservesPitch = true; B.principal.playbackRate = r; } }

  // ---------- Curvas de volumen (siempre continuas: sin saltos = sin chasquidos) ----------
  function curva(param, desde, hasta, t, dur) {
    const n = 128, c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = desde + (hasta - desde) * (0.5 - 0.5 * Math.cos(Math.PI * i / (n - 1)));
    param.setValueCurveAtTime(c, t, dur);
  }
  // Parte del valor que tenga ahora mismo (aunque esté a mitad de otra curva).
  function fundirDesdeAhora(param, hasta, t, dur) {
    const ahora = ctx.currentTime, v = param.value;
    param.cancelScheduledValues(ahora);
    param.setValueAtTime(v, ahora);
    curva(param, v, hasta, Math.max(t, ahora + 0.01), dur);
  }
  // Silencio absoluto desde ya (solo cuando no está sonando nada).
  function aCero(param) { param.cancelScheduledValues(ctx.currentTime); param.setValueAtTime(0, ctx.currentTime); }

  // Aviso en el reloj de audio (sigue funcionando con la pantalla bloqueada).
  function enReloj(t, fn) {
    const s = ctx.createConstantSource(), g = ctx.createGain();
    g.gain.value = 0; s.connect(g).connect(ctx.destination);
    s.onended = () => { avisos = avisos.filter((x) => x !== s); fn(); };
    s.start(); s.stop(Math.max(t, ctx.currentTime + 0.005));
    avisos.push(s);
  }
  function quitarAvisos() { avisos.forEach((s) => { s.onended = null; try { s.stop(); } catch {} }); avisos = []; }

  // Primer instante ≥ tMin en que el círculo está en la misma fase que el segundo p de la sesión.
  // Así el círculo nunca salta y las frases de "suelta el aire" siguen cayendo al exhalar.
  const mod = (x, m) => ((x % m) + m) % m;
  const alinear = (tMin, p) => tMin + mod(p - (tMin - c0), CICLO);

  // Reajuste suave del círculo: en vez de saltar, respira un poco más rápido o más lento unos segundos.
  const desvio = (t) => (!ajuste || t <= ajuste.t0 ? 0 : t >= ajuste.t1 ? ajuste.d : ajuste.d * (t - ajuste.t0) / (ajuste.t1 - ajuste.t0));
  function fijarAjuste() {           // deja el círculo donde está y olvida lo que faltaba por reajustar
    if (!ajuste || !ctx) return;
    c0 -= desvio(ctx.currentTime); ajuste = null;
  }
  // Instante para que vuelva la voz (entre 1,5 y 6 s): el que deja el círculo más cerca de su sitio.
  function elegirT(t0, p, ahora) {
    const ini = t0 + ESPERA_VOZ, fin = Math.max(ini, ahora + ESPERA_MAX);
    let mejor = { T: ini, d: Infinity };
    for (let T = ini; T <= fin + 1e-9; T += 0.05) {
      let d = mod(p - (T - c0), CICLO); if (d > CICLO / 2) d -= CICLO;
      if (Math.abs(d) < Math.abs(mejor.d) - 1e-6) mejor = { T, d };
    }
    return mejor;
  }

  // Principio de la frase que sonaba (o que iba a empezar durante la bajada): nunca a mitad de palabra.
  function rebobinar(pl, pos) {
    const it = pl.items.find((i) => i.t < pos + BAJADA && pos < i.t + i.dur);
    return it ? Math.min(it.t, pos) : pos;
  }

  // Segundos desde p hasta que vuelve a sonar voz (0 si p ya está dentro de una frase).
  // La subida de la voz empieza ahí, para que no se gaste en un silencio.
  function hastaVoz(pl, p) {
    const it = pl.items.find((i) => i.t + i.dur > p);
    return it ? Math.max(0, it.t - p) : 0;
  }
  function subirVoz(pl, p, T) {
    const t = T + hastaVoz(pl, p);
    vozG.gain.setValueAtTime(0, t - 0.005);
    curva(vozG.gain, 0, 1, t, SUBIDA_VOZ);
  }

  // ---------- Técnica A: Web Audio ----------
  async function prepararA(datos) {
    const buffers = new Map();
    for (const [u, ab] of datos) if (!u.endsWith("silencio.mp3")) buffers.set(u, await ctx.decodeAudioData(ab.slice(0)));
    // Audio silencioso en bucle: mantiene viva la sesión con la pantalla bloqueada y activa los controles del móvil.
    const vivo = new Audio(URL.createObjectURL(new Blob([datos.get("audio/silencio.mp3")], { type: "audio/mpeg" })));
    vivo.loop = true;
    A = { buffers, vivo, fuentes: [] };
  }

  // ---------- Técnica B: pista continua ----------
  // Lee las "tramas" de un MP3 (trozos de 24 ms) sin cabeceras, para poder empalmar archivos y silencios.
  function tramas(ab) {
    const b = new Uint8Array(ab), lista = [];
    let i = 0, primera = true, seg = 0;
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
    while (i + 4 <= b.length) {
      if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) { i++; continue; }
      const ver = (b[i + 1] >> 3) & 3, mpeg1 = ver === 3;
      const br = (mpeg1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
                        : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[b[i + 2] >> 4];
      const sr = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }[ver]?.[(b[i + 2] >> 2) & 3];
      if (!br || !sr) { i++; continue; }
      const largo = Math.floor(((mpeg1 ? 144 : 72) * br * 1000) / sr) + ((b[i + 2] >> 1) & 1);
      const trama = b.subarray(i, i + largo);
      seg = (mpeg1 ? 1152 : 576) / sr;
      if (primera) {   // la primera trama puede ser una cabecera ("Xing"/"Info") sin sonido: se salta
        primera = false;
        const cab = String.fromCharCode(...b.subarray(i + 4, i + 40));
        if (cab.includes("Xing") || cab.includes("Info")) { i += largo; continue; }
      }
      lista.push(trama);
      i += largo;
    }
    return { lista, seg };
  }

  function montar(p, datos, silencio, ganancia = 1) {
    const partes = [], tramaSeg = silencio.seg;
    let cursor = 0;
    const meter = (t) => { partes.push(t); cursor++; };
    for (const it of p.items) {
      const objetivo = Math.round(it.t / tramaSeg);
      while (cursor < objetivo) meter(silencio.lista[cursor % silencio.lista.length]);
      const tr = tramas(datos.get(it.url));
      if (Math.abs(tr.seg - tramaSeg) > 1e-6) throw new Error("formato distinto en " + it.url);
      tr.lista.forEach(meter);
    }
    while (cursor * tramaSeg < p.total) meter(silencio.lista[cursor % silencio.lista.length]);
    const el = new Audio(URL.createObjectURL(new Blob(partes, { type: "audio/mpeg" })));
    el.preload = "auto";
    const g = ctx.createGain(); g.gain.value = ganancia;   // "Volver al cuerpo" en Dormir: algo más bajo
    ctx.createMediaElementSource(el).connect(g).connect(vozG);   // la pista pasa por el control de volumen de la voz
    return el;
  }

  function prepararB(datos) {
    const silencio = tramas(datos.get("audio/silencio.mp3"));
    const principal = montar(plan, datos, silencio), volver = montar(vb, datos, silencio, vb.ganancia ?? 1);
    principal.onended = () => { if (estado === "sonando" && tramoActual()?.cual === "plan") cerrarSuave(); };
    // Si el móvil corta el sonido por su cuenta (una llamada, etc.), se pasa a pausa y aparece "Seguir".
    const vigilar = (el, cual) => el.onpause = () => {
      const tr = tramoActual();
      if (estado === "sonando" && !el.ended && tr?.cual === cual && ctx.currentTime > tr.T + 0.3) marcarCortado();
    };
    vigilar(principal, "plan"); vigilar(volver, "vb");
    B = { principal, volver };
  }
  const elDe = (cual) => (cual === "plan" ? B.principal : B.volver);

  // ---------- Programar un tramo: la pista "cual" sonará desde su segundo p en el instante T ----------
  function programarTramo(cual, p, T, { yaMismo = false } = {}) {
    tramos.push({ cual, p, T });
    const pl = cual === "plan" ? plan : vb;
    if (tec === "a") {
      for (const it of pl.items) {
        if (it.t + it.dur <= p) continue;
        const s = ctx.createBufferSource(); s.buffer = A.buffers.get(it.url);
        const g = ctx.createGain(); g.gain.value = it.ganancia; s.connect(g).connect(vozG);
        s.start(T + Math.max(0, it.t - p), Math.max(0, p - it.t));
        A.fuentes.push(s);
      }
      if (cual === "plan") enReloj(T + pl.total - p, cerrarSuave);
    }
    if (cual === "plan") capas?.situar(T - p);   // frecuencia, apagado final y cuencos, a la altura de la sesión
    if (tec !== "a") {
      const el = elDe(cual), otro = elDe(cual === "plan" ? "vb" : "plan");
      if (el.paused) el.currentTime = p;
      const arrancar = () => { otro.pause(); if (Math.abs(el.currentTime - p) > 0.05) el.currentTime = p; el.play().catch(() => {}); };
      if (yaMismo) arrancar(); else enReloj(T, arrancar);
    }
  }

  // Corta todo lo que suena en el instante t (para entonces el volumen ya está a cero).
  function cortarEn(t) {
    quitarAvisos();
    tramos = [];
    if (tec === "a") { A.fuentes.forEach((s) => { try { s.stop(t); } catch {} }); A.fuentes = []; }
    else enReloj(t, () => { B.principal.pause(); B.volver.pause(); });
  }

  // Tras los 40 s de "Volver al cuerpo", la sesión sigue desde la frase guardada, con la voz subiendo.
  function programarRegreso(Tv, pv) {
    fijarAjuste();
    const finVb = Tv + (vb.total - pv);                 // a partir de aquí "Volver al cuerpo" ya está en silencio
    const T2 = alinear(finVb + 0.3, posGuardada);
    vozG.gain.setValueAtTime(0, finVb);
    subirVoz(plan, posGuardada, T2);
    programarTramo("plan", posGuardada, T2);
    return T2;
  }

  function tramoActual() {
    if (!tramos.length) return null;
    const ahora = ctx.currentTime;
    let tr = tramos[0];
    for (const x of tramos) if (x.T <= ahora) tr = x;
    return tr;
  }
  const posEnTramo = (tr) => tr.p + Math.max(0, ctx.currentTime - tr.T);

  // ---------- Controles ----------
  // retraso (En pareja): segundos hasta el instante común de inicio. Se programa en el reloj de audio,
  // que no se frena aunque la pantalla se apague durante la cuenta atrás.
  function empezar(onFin, onCambio, retraso = 0) {
    alTerminar = onFin || (() => {}); alCambiar = onCambio || (() => {});
    estado = "sonando";
    ctx.resume();
    if (A) A.vivo.play().catch(() => {});
    const ahora = ctx.currentTime, T = ahora + Math.max(0.3, retraso);
    c0 = T;
    vozG.gain.setValueAtTime(1, ahora);
    aCero(ambG.gain); curva(ambG.gain, 0, 1, Math.max(ahora + 0.01, T - 0.3), SUBIDA_AMBIENTE);
    capas?.empezar(T);   // el oleaje empieza con el círculo: la ola sube al tomar aire
    programarTramo("plan", 0, T, { yaMismo: tec === "b" && retraso <= 0 });
    Medida.inicio(tec === "b" && retraso <= 0 ? 0 : -(T - ahora));
    sesionMedia(); actualizarSesionMedia();
  }

  // Segundo de la sesión principal (quieto en pausa y mientras suena "Volver al cuerpo").
  function posicion() {
    if (!ctx || !plan) return 0;
    if (estado === "pausa") return pausa.cual === "plan" ? pausa.pos : posGuardada;
    if (reanudando != null) return reanudando;
    const tr = tramoActual();
    if (!tr) return posGuardada;
    if (tr.cual === "vb") return posGuardada;
    if (tec === "b" && ctx.currentTime >= tr.T + 0.3 && !B.principal.paused) return B.principal.currentTime;
    return Math.min(plan.total, posEnTramo(tr));
  }

  // Reloj del círculo: avanza siempre que suena y se para en pausa. Nunca salta.
  function relojRespiracion() {
    if (!ctx) return 0;
    const t = ctx.currentTime;
    if (ajuste && t >= ajuste.t1) fijarAjuste();
    return t - c0 + desvio(t);
  }
  const retomando = () => !!ctx && estado === "sonando" && ctx.currentTime < retomaHasta;

  function enVolver() {
    if (!ctx) return false;
    if (estado === "pausa") return pausa.cual === "vb";
    return tramoActual()?.cual === "vb";
  }

  // Pausa: todo baja en 1 s con curva suave y después se detiene.
  function pausar({ remoto = false } = {}) {
    if (estado !== "sonando") return;
    ritmo(1);
    const tr = tramoActual(), ahora = ctx.currentTime;
    pausa = { cual: tr?.cual || "plan", pos: tr ? posEnTramo(tr) : posGuardada, fin: ahora + BAJADA + MARGEN + 0.05 };
    if (tec === "b" && tr?.cual === "plan" && !B.principal.paused) pausa.pos = B.principal.currentTime;
    Medida.reanclar(posicion(), false);
    fijarAjuste(); retomaHasta = 0;
    estado = "pausa";
    fundirDesdeAhora(vozG.gain, 0, ahora, BAJADA);
    fundirDesdeAhora(ambG.gain, 0, ahora, BAJADA);
    cortarEn(ahora + BAJADA + MARGEN);
    if (!remoto) gesto?.("pausa", { pos: +pausa.pos.toFixed(3) });
    const esta = pausa;
    enReloj(pausa.fin, () => {
      if (pausa !== esta || estado !== "pausa") return;
      esta.fin = null;                 // la bajada ya terminó
      ctx.suspend();                   // el reloj se para: el círculo queda quieto donde estaba
      if (A) A.vivo.pause();
    });
    actualizarSesionMedia(); alCambiar();
  }

  // Seguir: primero sube el ambiente (3 s); la voz entra después, subiendo en 2 s,
  // desde el principio de la frase que sonaba.
  // remoto: lo pidió la otra persona (En pareja) y p es el segundo desde el que sigue ella, para seguir juntos.
  async function seguir({ aVolver = false, remoto = false, p: pPareja = null } = {}) {
    if (estado !== "pausa") return;
    ritmo(1);
    const p0 = pausa; pausa = null;
    estado = "sonando";
    reanudando = p0.cual === "plan" ? p0.pos : null;
    if (ctx.state !== "running") await ctx.resume().finally(() => { reanudando = null; });
    reanudando = null;
    if (A) A.vivo.play().catch(() => {});
    const ahora = ctx.currentTime;
    const t0 = p0.fin ? Math.max(ahora, p0.fin) : ahora;     // si la bajada no había terminado, se espera a que acabe
    if (p0.fin) fundirDesdeAhora(ambG.gain, 1, ahora, SUBIDA_AMBIENTE);
    else { aCero(ambG.gain); curva(ambG.gain, 0, 1, ahora + 0.01, SUBIDA_AMBIENTE); }
    if (!p0.fin) aCero(vozG.gain);                             // (si no, la curva de bajada termina en 0 ella sola)
    cortarEn(t0);
    let cual = p0.cual, p;
    if (aVolver && plan.saltoVolver != null) {
      cual = "plan"; p = Math.max(plan.saltoVolver, p0.cual === "plan" ? rebobinar(plan, p0.pos) : posGuardada);
    } else if (aVolver) {
      if (p0.cual === "plan") posGuardada = rebobinar(plan, p0.pos);
      cual = "vb"; p = 0;
    } else if (pPareja != null && cual === "plan") p = pPareja;
    else p = rebobinar(cual === "plan" ? plan : vb, p0.pos);
    if (!remoto && !aVolver) gesto?.("seguir", { p: cual === "plan" ? +p.toFixed(3) : null });
    let T = t0 + ESPERA_VOZ;
    if (cual === "plan") {
      fijarAjuste();
      const e = elegirT(t0, p, ahora);
      T = e.T;
      if (Math.abs(e.d) > 0.01) ajuste = { t0: ahora, t1: T + REAJUSTE, d: e.d };
    }
    retomaHasta = T;
    subirVoz(cual === "plan" ? plan : vb, p, T);
    programarTramo(cual, p, T);
    const reanuda = cual === "vb" ? programarRegreso(T, p) : T;
    Medida.reanclar(cual === "plan" ? p - (T - ahora) : posGuardada - (reanuda - ahora), true);
    actualizarSesionMedia(); alCambiar();
  }

  // "Volver al cuerpo": la voz baja en 1 s, suenan 40 s de anclaje (entrando suave) y la sesión
  // vuelve, también subiendo, desde el principio de la frase que sonaba. El ambiente no se toca.
  function volverAlCuerpo({ remoto = false } = {}) {
    if ((estado !== "sonando" && estado !== "pausa") || enVolver()) return;
    if (!remoto) gesto?.("volver", {});
    ritmo(1);
    if (estado === "pausa") { seguir({ aVolver: true, remoto: true }); return; }
    if (plan.saltoVolver != null) { saltar(plan.saltoVolver); return; }
    const tr = tramoActual(), ahora = ctx.currentTime;
    const pos = tr ? (tr.cual === "plan" ? posicion() : posGuardada) : posGuardada;
    Medida.reanclar(posicion(), true);
    posGuardada = rebobinar(plan, pos);
    retomaHasta = 0;
    fundirDesdeAhora(vozG.gain, 0, ahora, BAJADA);
    cortarEn(ahora + BAJADA + MARGEN);
    const Tv = ahora + BAJADA + MARGEN + 0.3;
    subirVoz(vb, 0, Tv);
    programarTramo("vb", 0, Tv);
    const T2 = programarRegreso(Tv, 0);
    Medida.reanclar(posGuardada - (T2 - ahora), true, true);
    alCambiar();
  }

  // Observarte: "Volver al cuerpo" salta a la frase 36. La voz baja en 1 s y la frase 36 entra subiendo,
  // con el círculo sin saltos. Si la sesión ya va por ahí o más allá, no hace nada.
  function saltar(destino) {
    if (posicion() >= destino - 0.5) return;
    const ahora = ctx.currentTime;
    Medida.reanclar(posicion(), true);
    fijarAjuste(); retomaHasta = 0;
    fundirDesdeAhora(vozG.gain, 0, ahora, BAJADA);
    cortarEn(ahora + BAJADA + MARGEN);
    const T = alinear(ahora + BAJADA + MARGEN + 0.3, destino);
    subirVoz(plan, destino, T);
    programarTramo("plan", destino, T);
    Medida.reanclar(destino - (T - ahora), true, true);
    alCambiar();
  }

  // Si el móvil cortó el sonido por su cuenta: se trata como una pausa ya terminada.
  function marcarCortado() {
    ritmo(1);
    const tr = tramoActual();
    pausa = { cual: tr?.cual || "plan", pos: tr?.cual === "plan" && tec === "b" ? B.principal.currentTime : (tr ? posEnTramo(tr) : posGuardada), fin: null };
    estado = "pausa";
    quitarAvisos(); tramos = [];
    if (A) { A.fuentes.forEach((s) => { try { s.stop(); } catch {} }); A.fuentes = []; A.vivo.pause(); }
    else { B.principal.pause(); B.volver.pause(); }
    ctx.suspend();
    gesto?.("pausa", { pos: +pausa.pos.toFixed(3) });   // En pareja: la otra persona también queda en pausa
    actualizarSesionMedia(); alCambiar();
  }

  // Botón grande "Seguir" al volver a la app tras un corte.
  function recuperar() { if (estado === "sonando" && cortado()) marcarCortado(); seguir(); }

  function terminar() { const f = alTerminar; parar(); f(); }

  // Final natural de la sesión: baja todo en 0,5 s, espera 1 s en silencio y apaga por partes
  // (primero la pista, luego el reloj de audio, al final el audio silencioso), nunca todo de golpe.
  function cerrarSuave() {
    if (estado !== "sonando") return;
    estado = "cerrando";
    quitarAvisos();
    const ahora = ctx.currentTime;
    fundirDesdeAhora(vozG.gain, 0, ahora, SALIDA);
    fundirDesdeAhora(ambG.gain, 0, ahora, SALIDA);
    enReloj(ahora + SALIDA + SILENCIO_FINAL, async () => {
      if (estado !== "cerrando") return;
      if (B) { B.principal.pause(); B.volver.pause(); }
      await ctx.suspend().catch(() => {});
      if (A) A.vivo.pause();
      terminar();
    });
  }

  let ultimaMedida = null;
  function parar() {
    if (estado !== "parado" && ctx) ultimaMedida = Medida.resultado();
    if (ctx) quitarAvisos();
    capas?.parar(); capas = null;
    if (A) { A.fuentes.forEach((s) => { try { s.stop(); } catch {} }); A.vivo.pause(); URL.revokeObjectURL(A.vivo.src); }
    if (B) [B.principal, B.volver].forEach((e) => { e.onpause = e.onended = null; e.pause(); URL.revokeObjectURL(e.src); });
    if (ctx) ctx.close().catch(() => {});
    A = B = ctx = null; tramos = []; pausa = null; reanudando = null; ajuste = null; retomaHasta = 0; estado = "parado";
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "none";
  }

  // ¿Se ha parado el sonido sin que la persona lo pidiera? (al volver a la app)
  function cortado() {
    if (estado !== "sonando") return false;
    if (ctx.state !== "running") return true;
    if (tec === "b") {
      const tr = tramoActual();
      return !!tr && ctx.currentTime > tr.T + 0.5 && elDe(tr.cual).paused;
    }
    return false;
  }

  // ---------- Controles en la pantalla bloqueada ----------
  function sesionMedia() {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: plan.nombre || "Sesión", artist: "Hacia adentro",
      artwork: [{ src: "iconos/icono-192.png", sizes: "192x192", type: "image/png" },
                { src: "iconos/icono-512.png", sizes: "512x512", type: "image/png" }],
    });
    navigator.mediaSession.setActionHandler("play", () => { seguir(); });
    navigator.mediaSession.setActionHandler("pause", () => { pausar(); });
    ["seekbackward", "seekforward", "previoustrack", "nexttrack"].forEach((a) => {
      try { navigator.mediaSession.setActionHandler(a, null); } catch {}
    });
  }
  function actualizarSesionMedia() {
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = estado === "pausa" ? "paused" : "playing";
  }

  // ---------- Medida para la prueba con pantalla bloqueada ----------
  // Compara el tiempo real que ha pasado sonando con lo que ha avanzado la sesión.
  // Si el móvil cortó el audio a escondidas, la diferencia crece. Los saltos queridos
  // (volver al principio de una frase, esperas) no cuentan: se "reancla" la cuenta.
  const Medida = (() => {
    let acum = 0, anc = null, ocultoMs = 0, ocultoDesde = null;
    const ahora = () => performance.now();
    const esperada = () => (anc ? anc.pos + (anc.corre ? (ahora() - anc.wall) / 1000 : 0) : 0);
    document.addEventListener("visibilitychange", () => {
      if (estado === "parado") return;
      if (document.hidden) ocultoDesde = ahora();
      else if (ocultoDesde) { ocultoMs += ahora() - ocultoDesde; ocultoDesde = null; }
    });
    return {
      inicio(pos) { acum = 0; anc = { pos, wall: ahora(), corre: true }; ocultoMs = 0; ocultoDesde = document.hidden ? ahora() : null; },
      // sinSumar: el segundo cambio de un mismo gesto (ya se sumó la diferencia justo antes).
      reanclar(pos, corre, sinSumar = false) {
        if (anc && !sinSumar) acum += esperada() - posicion();
        anc = { pos, wall: ahora(), corre };
      },
      resultado() {
        const oculto = ocultoMs + (ocultoDesde ? ahora() - ocultoDesde : 0);
        return { desfase: +(acum + esperada() - posicion()).toFixed(2), bloqueadaSeg: Math.round(oculto / 1000) };
      },
    };
  })();

  return {
    preparar, nivel, empezar, pausar, seguir: (o) => seguir(o), volverAlCuerpo, desbloquear, ritmo, alGesto: (fn) => { gesto = fn; }, recuperar, parar, posicion, relojRespiracion, retomando, enVolver, cortado,
    medida: () => (estado === "parado" ? ultimaMedida : Medida.resultado()),
    _interno: () => ({ ctx, vozG, ambG, vozNivel, capas, A, B, tramos }),   // solo para comprobaciones
    get estado() { return estado; }, get total() { return plan ? plan.total : 0; },
  };
})();

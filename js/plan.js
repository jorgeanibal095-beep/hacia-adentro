// Calcula el "plan" de una sesión: qué frase suena y en qué segundo exacto.
// Todo el horario se decide antes de empezar; el reproductor solo lo sigue.
const Plan = (() => {
  // Voces de la guía (carpetas en audio/voces/), con nombres genéricos. La elegida se guarda en el móvil.
  const TODAS = { espana_chica: "Voz 1", espana_chico_a: "Voz 2", espana_chico_b: "Voz 3", meribau: "Voz 4", jaid: "Voz 5", carmen: "Voz 6" };
  const VOCES = Object.fromEntries(Object.entries(TODAS).filter(([id]) => !CONFIG.voces || CONFIG.voces.includes(id)));   // config.js
  const DESCRIPCION = { espana_chica: "Chica · España", espana_chico_a: "Chico · España · ritmo fluido", espana_chico_b: "Chico · España · más pausada",
                        meribau: "Chica", jaid: "Chico", carmen: "Chica · España · solo en Juntos, Dormir y Ansiedad" };
  // Voces que solo existen en algunos programas (Voz 6, ElevenLabs, uso personal). En los demás programas
  // no cuenta como elegida: la sesión suena con la Voz 1, sin aviso.
  const SOLO_EN = { carmen: ["juntos", "dormir", "ansiedad"] };
  const valeAqui = (voz, tipo, modoId) => !SOLO_EN[voz] || (tipo === "programa" && SOLO_EN[voz].includes(modoId));
  // Regla: UNA sola voz por sesión, de la primera frase al último clip de "Volver al cuerpo".
  // Es la elegida si tiene todos los audios de esa sesión; si no, la Voz 1 entera (y si tampoco, la Voz 4 entera).
  const RESERVAS = ["espana_chica", "meribau"].filter((v) => VOCES[v]);
  // La Voz 6 (Carmen) solo cuenta si sus audios privados están en este móvil (js/vozprivada.js); si no, la Voz 1.
  const vozElegida = () => { const v = ajustes().vozGuia; return VOCES[v] && (v !== "carmen" || VozPrivada.activa()) ? v : "espana_chica"; };
  const RESPIRA = { inhala: 4, exhala: 6 };    // el círculo y las frases de exhalación usan este ritmo
  const CICLO = RESPIRA.inhala + RESPIRA.exhala;
  const SILENCIO_MIN = 2;                      // nunca menos de 2 s entre frases
  const ENTRADA = 3;                           // unos segundos de calma antes de la primera frase

  let datos = null;        // {modos, programas, voz: la de la sesión, indice: SOLO de esa voz}
  const leerIndice = (voz) => fetch(`audio/voces/${voz}/indice.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  async function cargarDatos() {
    if (datos) return datos;
    const [modos, programas] = await Promise.all([
      fetch("audio/modos.json").then((r) => r.json()),
      fetch("audio/programas.json").then((r) => r.json()),
    ]);
    datos = { modos, programas, voz: null, indice: {} };
    return datos;
  }

  // Frases [carpeta, id] que necesita una sesión, incluidos los clips de "Volver al cuerpo".
  function necesarias(tipo, modoId, minutos, enPareja = false) {
    const vb = datos.modos.volver_al_cuerpo.pasos.map(([id]) => ["volver_al_cuerpo", id]);
    const dos = enPareja ? [["pareja", "pareja_inicio"]] : [];   // "pareja_final" ya no suena (repetía el "Gracias" del programa)
    if (tipo === "programa") return [...programa(modoId).orden[String(minutos)].map((id) => [modoId, id]), ...dos, ...vb];
    const m = datos.modos[modoId];
    const ids = m.pasos ? m.pasos.map(([id]) => id) : m.fases.flatMap((f) => f.frases);
    return [...ids.map((id) => [modoId, id]), ...vb];
  }
  const tieneTodo = (ind, lista) => lista.every(([c, id]) => ind[c]?.[id]);

  // Fija la voz de la sesión que se va a preparar (se llama una vez, antes de crear el plan).
  // Cambiar la voz en Ajustes después no toca esta sesión: vale para la siguiente.
  // forzada (En pareja): la voz de la sala; si este móvil no la tiene completa, la Voz 1.
  async function fijarVoz(tipo, modoId, minutos, enPareja = false, forzada = null) {
    await cargarDatos();
    let elegida = forzada || vozElegida();
    if (!valeAqui(elegida, tipo, modoId)) elegida = "espana_chica";
    const candidatas = forzada ? [...new Set([elegida, "espana_chica"])].filter((v) => VOCES[v]) : [...new Set([elegida, ...RESERVAS])];
    const indices = await Promise.all(candidatas.map(leerIndice));
    const lista = necesarias(tipo, modoId, minutos, enPareja);
    const k = candidatas.findIndex((_, i) => tieneTodo(indices[i], lista));
    if (k < 0) throw new Error("Ninguna voz tiene todos los audios de esta sesión");
    const voz = candidatas[k], indice = {};
    for (const [modo, frases] of Object.entries(indices[k])) {
      if (modo.startsWith("_")) continue;
      indice[modo] = {};
      for (const [id, f] of Object.entries(frases)) indice[modo][id] = { ...f, archivo: `${voz}/${f.archivo}` };
    }
    datos.voz = voz; datos.indice = indice;
    return { voz, elegida, completa: voz === elegida };
  }

  // ¿Tiene esta voz todos los audios de los 7 programas y de "Volver al cuerpo"? (aviso en Ajustes)
  async function vozCompleta(voz) {
    await cargarDatos();
    const ind = await leerIndice(voz);
    return datos.programas.programas.filter((p) => valeAqui(voz, "programa", p.id)).every((p) => tieneTodo(ind, necesarias("programa", p.id, 20)));
  }

  const url = (archivo) => `audio/voces/${archivo}`;

  // Pasos [id, silencio] de un modo. La "Sesión completa" reparte el tiempo por fases.
  function pasosDe(modoId, segundos, suave) {
    const { modos, indice } = datos;
    const m = modos[modoId], dur = (id) => indice[modoId][id].duracion;
    if (!m.fases) {
      const natural = m.pasos.reduce((s, [id, sil]) => s + dur(id) + sil, 0);
      const habla = m.pasos.reduce((s, [id]) => s + dur(id), 0);
      const silTotal = m.pasos.reduce((s, [, sil]) => s + sil, 0);
      // Se estiran o encogen los silencios (no la voz) para cuadrar la duración elegida.
      const k = silTotal > 0 ? Math.max(0.3, (segundos - ENTRADA - habla) / silTotal) : 1;
      return { pasos: m.pasos.map(([id, sil]) => [id, Math.max(sil ? SILENCIO_MIN : 0, sil * k)]), natural };
    }
    const fases = m.fases.filter((f) => !(suave && f.suave_omite));
    const pesoTotal = fases.reduce((s, f) => s + f.peso, 0);
    const pasos = [];
    for (const f of fases) {
      const frases = f.frases.filter((id) => !(suave && (f.suave_omite_frases || []).includes(id)));
      const tiempoFase = ((segundos - ENTRADA) * f.peso) / pesoTotal;
      const habla = frases.reduce((s, id) => s + dur(id), 0);
      const sil = Math.max(SILENCIO_MIN, (tiempoFase - habla) / frases.length);
      frases.forEach((id) => pasos.push([id, sil]));
    }
    return { pasos };
  }

  // Coloca cada frase en el tiempo. Las frases de "exhalación" esperan al inicio de una exhalación
  // del círculo; el tiempo de espera se descuenta de los silencios siguientes.
  function colocar(modoId, pasos, opciones = {}) {
    const { modos, indice } = datos;
    const exhala = new Set(opciones.exhala || modos.exhalacion || []), susurro = new Set(opciones.susurro || modos.susurro || []);
    const inhala = new Set(opciones.inhala || []);
    const items = [];
    let t = opciones.entrada ?? ENTRADA, deuda = 0;
    for (const [id, sil] of pasos) {
      const info = indice[modoId][id];
      if ((exhala.has(id) || inhala.has(id)) && !opciones.sinAlinear) {
        const fase = ((t % CICLO) + CICLO) % CICLO;
        const objetivo = exhala.has(id) ? RESPIRA.inhala : 0;      // empieza al soltar el aire, o al tomarlo
        const espera = (objetivo - fase + CICLO) % CICLO;
        t += espera; deuda += espera;
      }
      // El interruptor "voz más suave al cerrar" apagado devuelve a esas frases sus 3 dB.
      const ganancia = susurro.has(id) && !ajustes().susurro ? Math.pow(10, 3 / 20) : 1;
      items.push({ id, url: url(info.archivo), t, dur: info.duracion, ganancia });
      const pago = Math.min(deuda, Math.max(0, sil - SILENCIO_MIN));
      deuda -= pago;
      t += info.duracion + sil - pago;
    }
    return { items, total: t };
  }

  async function crear(modoId, minutos, { suave = false } = {}) {
    await cargarDatos();
    const { pasos } = pasosDe(modoId, minutos * 60, suave);
    return colocar(modoId, pasos);
  }

  // ===== Programas (de guiones/guiones_v2.md, con las reglas de "Sonido y ritmo" en programas.json) =====
  // Frases que deben coincidir con el círculo: al tomar aire o al soltarlo.
  const ALINEAR_PROG = { inhala: ["p1_7", "p2_7"], exhala: ["p1_8"] };
  const CIERRE = 4;          // s de silencio tras la última frase (Dormir: la "cola" de su bloque)

  const programa = (id) => datos.programas.programas.find((p) => p.id === id);
  const num = (id) => +id.split("_")[1];

  // Tipo de silencio tras cada frase: fijo (s), entre dos valores (rango) o la pausa media (que se estira o encoge).
  function silencios(p, ids, m) {
    return ids.map((id, i) => {
      if (i === ids.length - 1) return { fijo: p.final?.cola ?? CIERRE, cierre: true };
      const sig = num(ids[i + 1]);
      for (const r of p.pausas || []) if (r.antes === sig && r.s[m] != null) return { fijo: r.s[m] };
      for (const r of p.pausas || []) {
        if (!r.tras?.includes(num(id)) || (r.solo && !r.solo.includes(m))) continue;
        if (r.rango) return { rango: r.rango };
        if (r.s[m] != null) return { fijo: r.s[m] };
      }
      return { media: true };
    });
  }

  // Duración exacta: se respetan las pausas fijas y el resto se reparte alrededor de la pausa media
  // (todas las pausas medias se multiplican por el mismo factor k; las de rango, sin salirse de su rango).
  function cuadrar(tipos, media, libre) {
    const valor = (x, k) => (x.media ? Math.min(TOPE_MEDIA, Math.max(SILENCIO_MIN, media * k))
      : x.rango ? Math.min(x.rango[1], Math.max(x.rango[0], media * k)) : x.fijo);
    const variable = (k) => tipos.reduce((s, x) => s + (x.fijo != null ? 0 : valor(x, k)), 0);
    let lo = 0, hi = 50;
    for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2; if (variable(k) < libre) lo = k; else hi = k; }
    const k = (lo + hi) / 2;
    return { k, valor: (x) => valor(x, k) };
  }

  // En pareja: "pareja_inicio" antes de la primera frase, DENTRO de la misma duración exacta
  // (los silencios medios se encogen un poco para hacerle sitio). El final es el del programa, sin frase de pareja.
  const PAREJA_TRAS = 2;     // s de silencio tras "pareja_inicio"
  // "Solo voz": estas frases hablan de las olas o de la lluvia, que no suenan. Se quitan antes de calcular,
  // así que su tiempo se reparte entre las pausas medias (todas crecen en la misma proporción) sin dejar hueco.
  // Las pausas fijas, los rangos y los silencios diseñados no cambian. Ninguna pausa media pasa de TOPE_MEDIA.
  const NOMBRAN_FONDO = new Set(["p1_6", "p1_36", "p1_39", "p2_14", "p3_18", "p3_19", "p3_20", "p3_21", "p6_6"]);
  const TOPE_MEDIA = 60;     // s: ninguna pausa media pasa de aquí
  async function crearPrograma(progId, minutos, { enPareja = false, soloVoz = false } = {}) {
    await cargarDatos();
    const p = programa(progId), m = String(minutos), objetivo = minutos * 60;
    const info = (id) => (id.startsWith("pareja_") ? datos.indice.pareja[id] : datos.indice[progId][id]);
    const dur = (id) => info(id).duracion;
    let ids = soloVoz ? p.orden[m].filter((id) => !NOMBRAN_FONDO.has(id)) : p.orden[m];
    let tipos = silencios(p, ids, m);
    if (enPareja) {
      tipos = [{ fijo: PAREJA_TRAS }, ...tipos];
      ids = ["pareja_inicio", ...ids];
    }
    const fijos = tipos.reduce((s, x) => s + (x.fijo || 0), 0);
    const libre = objetivo - ENTRADA - ids.reduce((s, id) => s + dur(id), 0) - fijos;
    const { k, valor } = cuadrar(tipos, p.pausa_media[m], libre);
    // Colocar: las frases de respiración esperan al círculo; esa espera se descuenta solo de pausas medias.
    const items = [], inhala = new Set(ALINEAR_PROG.inhala), exhala = new Set(ALINEAR_PROG.exhala);
    let t = ENTRADA, deuda = 0;
    ids.forEach((id, i) => {
      if (inhala.has(id) || exhala.has(id)) {
        const fase = ((t % CICLO) + CICLO) % CICLO, espera = ((exhala.has(id) ? RESPIRA.inhala : 0) - fase + CICLO) % CICLO;
        t += espera; deuda += espera;
      }
      const f = info(id);
      items.push({ id, url: url(f.archivo), t, dur: f.duracion, ganancia: 1 });
      let sil = valor(tipos[i]);
      if (tipos[i].media || tipos[i].cierre) {
        const pago = Math.min(deuda, Math.max(0, sil - (tipos[i].cierre ? 1 : SILENCIO_MIN)));
        deuda -= pago; sil -= pago;
      }
      t += f.duracion + sil;
    });
    // Momento en que empieza la frase n (o la siguiente que exista en esta versión).
    const inicio = (n) => (items.find((x) => num(x.id) >= n) || { t }).t;
    const segundo = (a) => (a.t != null ? a.t * t : a.s != null ? a.s : inicio(a.f) + (a.mas || 0));
    const plan = { items, total: t, nombre: p.nombre, pausaMedia: p.pausa_media[m], factorPausa: k };
    plan.sonido = {
      fondo: p.fondo,
      binaural: { puntos: p.binaural.puntos.map(([a, hz]) => [segundo(a), hz]), apagar: p.binaural.apagar },
      apagarFondo: p.final?.apagar_fondo || 0,
      cuencos: (p.cuencos || []).map((n) => inicio(n)).filter((x) => x < t),
    };
    if (p.volver_salta_a) plan.saltoVolver = inicio(p.volver_salta_a);
    if (p.anim_quieta_desde) plan.animQuieta = inicio(p.anim_quieta_desde);
    if (p.final?.sin_pregunta) plan.sinPregunta = true;
    if (p.voz.bajar_volumen) plan.gananciaVolver = 1 - p.voz.bajar_volumen;   // "Volver al cuerpo" nunca más alto que la voz
    return plan;
  }

  // "Volver al cuerpo": 40 s fijos, sin alinear (la persona lo pide en cualquier momento).
  async function volverAlCuerpo({ ganancia = 1 } = {}) {
    await cargarDatos();
    const m = datos.modos.volver_al_cuerpo;
    const { pasos } = pasosDe("volver_al_cuerpo", m.segundos, false);
    const p = colocar("volver_al_cuerpo", pasos, { entrada: 0.5, sinAlinear: true });
    p.total = m.segundos;
    p.ganancia = ganancia; p.items.forEach((it) => { it.ganancia *= ganancia; });
    return p;
  }

  // ¿Inhalando o exhalando en el segundo t? Devuelve 0..1 de tamaño del círculo y la fase.
  function respiracion(t) {
    const f = ((t % CICLO) + CICLO) % CICLO;
    // p = 0..1 dentro de la fase (la pantalla de cada programa suelta las hojas de Estrés al soltar el aire)
    if (f < RESPIRA.inhala) return { fase: "inhala", tam: suave01(f / RESPIRA.inhala), p: f / RESPIRA.inhala };
    return { fase: "exhala", tam: 1 - suave01((f - RESPIRA.inhala) / RESPIRA.exhala), p: (f - RESPIRA.inhala) / RESPIRA.exhala };
  }
  const suave01 = (x) => 0.5 - Math.cos(Math.PI * x) / 2;

  return { crear, crearPrograma, volverAlCuerpo, respiracion, cargarDatos, fijarVoz, vozCompleta, VOCES, DESCRIPCION, vozElegida };
})();

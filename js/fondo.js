// Sonido de fondo y frecuencia binaural de cada programa (bloque "Sonido y ritmo" de guiones_v2).
// Todo se genera en el propio móvil al preparar la sesión: no hay que descargar nada y los bucles no tienen saltos.
// Cuelga del control "ambiente" del reproductor, así que entra y sale con las mismas curvas suaves que ya tiene
// (sube 3 s al empezar y al seguir, baja 1 s en pausa, 0,5 s al terminar). Además, cada programa apaga su frecuencia
// (y Dormir también el fondo) al final, como dice su bloque.
const Fondo = (() => {
  const PORTADORA = 216;   // Hz: tono base de la frecuencia binaural (una octava por debajo de 432; es solo gusto, no promete nada)
  const NIVEL_BIN = 0.02;   // amplitud de cada oído (unos 17 dB por debajo de la voz)
  const NIVEL_FONDO = 0.028; // nivel medio (RMS) del fondo: unos 11 dB por debajo de la voz (antes del volumen de la persona)

  // Azar repetible: el mismo programa suena igual cada vez.
  function azar(semilla) {
    let a = semilla >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const blanco = (r) => r() * 2 - 1;

  // El final del bucle se funde con su principio (1 s), para que al dar la vuelta no se note el empalme.
  function cerrarBucle(x, sr, largo) {
    const n = Math.round(largo * sr), f = sr;   // x tiene n + f muestras
    const y = x.subarray(0, n);
    for (let i = 0; i < f; i++) {
      const k = i / f, a = Math.sin(k * Math.PI / 2), b = Math.cos(k * Math.PI / 2);
      y[i] = y[i] * a + x[n + i] * b;
    }
    return y;
  }
  function normalizar(x, rms) {
    let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i];
    const g = rms / Math.sqrt(e / x.length || 1);
    for (let i = 0; i < x.length; i++) x[i] *= g;
    return x;
  }

  // Oleaje: una ola cada 10 s (6 por minuto). Sube 4 s (al tomar aire) y baja 6 s (al soltarlo), como el círculo.
  function oleaje(sr) {
    const largo = 60, n = (largo + 1) * sr, x = new Float32Array(n), r = azar(11);
    let lp = 0, lp2 = 0, hp = 0, prev = 0;
    for (let i = 0; i < n; i++) {
      const t = (i / sr) % 10;
      const e = t < 4 ? 0.5 - 0.5 * Math.cos(Math.PI * t / 4) : 0.5 + 0.5 * Math.cos(Math.PI * (t - 4) / 6);
      const env = 0.18 + 0.82 * e;
      const w = blanco(r);
      lp += (0.015 + 0.09 * e) * (w - lp);       // cuerpo del agua: más brillante en la cresta
      lp2 += 0.3 * (lp - lp2);
      hp = 0.97 * (hp + w - prev); prev = w;      // espuma: siseo suave solo arriba de la ola
      x[i] = env * lp2 * 3 + hp * 0.05 * e * e;
    }
    return normalizar(cerrarBucle(x, sr, largo), NIVEL_FONDO);
  }

  // Lluvia ligera: siseo suave y gotas finas que empiezan sin golpe (1 ms de subida).
  function lluvia(sr) {
    const largo = 30, n = (largo + 1) * sr, x = new Float32Array(n), r = azar(23);
    let lp = 0, hp = 0, prev = 0;
    for (let i = 0; i < n; i++) {
      const w = blanco(r);
      lp += 0.25 * (w - lp);
      hp = 0.9 * (hp + lp - prev); prev = lp;
      x[i] = hp * 0.5;
    }
    const gotas = Math.round(n / sr * 28);
    for (let g = 0; g < gotas; g++) {
      const i0 = Math.floor(r() * (n - sr * 0.05)), f = 1800 + r() * 4200, dec = 0.002 + r() * 0.006, amp = 0.04 + r() * 0.12;
      const sube = Math.round(sr * 0.001), largoG = Math.round(sr * dec * 6);
      for (let k = 0; k < largoG; k++) {
        const a = k < sube ? k / sube : Math.exp(-(k - sube) / (sr * dec));
        x[i0 + k] += amp * a * Math.sin(2 * Math.PI * f * k / sr);
      }
    }
    return normalizar(cerrarBucle(x, sr, largo), NIVEL_FONDO * 0.8);
  }

  // Ruido rosa muy suave (Dormir): sin gotas ni olas; los agudos, recortados para que no sisee.
  function rosa(sr) {
    const largo = 30, n = (largo + 1) * sr, x = new Float32Array(n), r = azar(31);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, lp = 0;
    const corte = 1 - Math.exp(-2 * Math.PI * 2500 / sr);
    for (let i = 0; i < n; i++) {   // filtro de Paul Kellet: blanco -> rosa
      const w = blanco(r);
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      const v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
      lp += corte * (v - lp);
      x[i] = lp;
    }
    return normalizar(cerrarBucle(x, sr, largo), NIVEL_FONDO * 0.7);
  }

  // Tono suave (Observarte): un tono grave continuo, muy bajo, con un poco de aire.
  // Las frecuencias dan vueltas enteras en los 30 s del bucle, así que el empalme no se nota.
  function tono(sr) {
    const largo = 30, n = largo * sr, r = azar(59);
    const aire = new Float32Array(n + sr);
    let lp = 0, lp2 = 0;
    for (let i = 0; i < n + sr; i++) { lp += 0.02 * (blanco(r) - lp); lp2 += 0.05 * (lp - lp2); aire[i] = lp2; }
    const x = cerrarBucle(aire, sr, largo);
    normalizar(x, 0.25);
    for (let i = 0; i < n; i++) {
      const t = i / sr, respira = 0.85 + 0.15 * Math.sin(2 * Math.PI * t / 10);   // una ola lentísima cada 10 s
      x[i] = x[i] * 0.35 + respira * (Math.sin(2 * Math.PI * 108 * t) + 0.35 * Math.sin(2 * Math.PI * 162 * t) + 0.12 * Math.sin(2 * Math.PI * 216 * t));
    }
    return normalizar(x, NIVEL_FONDO * 0.6);
  }

  // Cuencos y campanillas muy suaves y espaciados: un golpe cada 25-35 s; las colas dan la vuelta al bucle (sin empalme).
  const PARCIALES = [[1, 1, 14], [2.76, 0.45, 9], [5.4, 0.2, 5], [8.93, 0.08, 3]];   // [proporción, fuerza, segundos]
  function cuencos(sr) {
    const largo = 120, n = largo * sr, x = new Float32Array(n), r = azar(47);
    const NOTAS = [PORTADORA, PORTADORA * 9 / 8, PORTADORA * 4 / 3, PORTADORA * 3 / 2];
    // Seno y caída calculados por multiplicación (rápido también en el móvil).
    const tono = (t0, f, amp, d, ataque, largoG) => {
      const w = 2 * Math.PI * f / sr, c2 = 2 * Math.cos(w), caida = Math.exp(-1 / (sr * d));
      let s1 = -Math.sin(w), s2 = -Math.sin(2 * w), env = amp, j = t0 % n;   // sin(-w) y sin(-2w): así la primera muestra es sin(0)
      for (let k = 0; k < largoG; k++) {
        const s = c2 * s1 - s2; s2 = s1; s1 = s;
        const subida = k < ataque ? 0.5 - 0.5 * Math.cos(Math.PI * k / ataque) : 1;
        x[j] += env * subida * s; env *= caida;
        if (++j === n) j = 0;
      }
    };
    const golpe = (t0, f0, fuerza) => {
      for (const [p, a, d] of PARCIALES) for (const des of [-0.35, 0.35])   // dos tonos casi iguales: el "temblor" del cuenco
        tono(t0, f0 * p + des, fuerza * a * 0.5, d, sr * 0.03, Math.min(n, Math.round(sr * d * 3.5)));
    };
    for (let t = 8; t < largo - 10; t += 25 + r() * 10) golpe(Math.round(t * sr), NOTAS[Math.floor(r() * NOTAS.length)], 0.8 + r() * 0.2);
    for (let c = 0; c < 5; c++) {   // campanillas: notas agudas, cortas y muy flojas
      tono(Math.round(r() * n), 1400 + r() * 1600, 0.05, 0.7, sr * 0.004, sr * 3);
    }
    return normalizar(x, NIVEL_FONDO * 0.75);
  }

  // Un golpe de cuenco suelto (Gratitud: al empezar las frases 6, 12 y 22). Suave: como los del fondo.
  function golpeSuelto(sr) {
    const n = 30 * sr, x = new Float32Array(n), f0 = PORTADORA, ataque = sr * 0.03;
    for (const [p, a, d] of PARCIALES) for (const des of [-0.35, 0.35]) {
      const w = 2 * Math.PI * (f0 * p + des) / sr, caida = Math.exp(-1 / (sr * d));
      let env = a * 0.5;
      for (let k = 0; k < n; k++) {
        const subida = k < ataque ? 0.5 - 0.5 * Math.cos(Math.PI * k / ataque) : 1;
        x[k] += env * subida * Math.sin(w * k); env *= caida;
      }
    }
    let pico = 0; for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(x[i]));
    const g = (NIVEL_FONDO * 4) / (pico || 1);   // pico parecido al de los golpes del bucle
    for (let i = 0; i < n; i++) x[i] *= g;
    return x;
  }

  const GENERADORES = { oleaje, lluvia, rosa, tono, cuencos };

  // ---------- Fondo en MP3 (audio/fondo/<programa>.mp3), si existe: sustituye al fondo generado ----------
  // Nivel: 20 dB por debajo de la voz (voz a -20 LUFS: unos 0,1 de RMS) con el deslizador "Fondo" en su punto (70).
  // Subir el deslizador no lo pasa de ahí (nivel(): tope 1). Bucle sin empalme: los últimos segundos se funden con el principio.
  const NIVEL_MP3 = 0.1 * Math.pow(10, -20 / 20), PICO_MP3 = 0.5, FUNDIDO_MP3 = 3;
  async function prepararMp3(ctx, datos) {
    const b = await ctx.decodeAudioData(datos.slice(0));
    const n = b.length, sr = b.sampleRate, X = Math.min(Math.round(FUNDIDO_MP3 * sr), Math.floor(n / 4)), L = n - X;
    if (L < sr) throw new Error("MP3 de fondo demasiado corto");
    const canales = [];
    let suma = 0, pico = 0;
    for (let c = 0; c < b.numberOfChannels; c++) {
      const d = b.getChannelData(c), o = new Float32Array(L);
      o.set(d.subarray(0, L));
      for (let i = 0; i < X; i++) { const a = (i / X) * Math.PI / 2; o[i] = d[i] * Math.sin(a) + d[L + i] * Math.cos(a); }
      for (let i = 0; i < L; i++) { suma += o[i] * o[i]; pico = Math.max(pico, Math.abs(o[i])); }
      canales.push(o);
    }
    const rms = Math.sqrt(suma / (L * canales.length)) || 1;
    const g = Math.min(NIVEL_MP3 / rms, PICO_MP3 / (pico || 1));
    const salida = ctx.createBuffer(canales.length, L, sr);
    canales.forEach((o, c) => { for (let i = 0; i < L; i++) o[i] *= g; salida.copyToChannel(o, c); });
    return salida;
  }

  // Monta las capas en el contexto de audio.
  // config = {fondo, binaural: {puntos: [[segundo, Hz]...], apagar}, apagarFondo, cuencos: [segundos], total}
  // Los segundos son de la sesión. situar(origen) los coloca en el reloj de audio (origen = instante del segundo 0);
  // el reproductor lo llama cada vez que la sesión sigue desde otro punto (Seguir, Volver al cuerpo, saltos).
  function montar(ctx, destino, config) {
    const fondoNivel = ctx.createGain(), binNivel = ctx.createGain();
    const fondoFin = ctx.createGain(), binFin = ctx.createGain();     // apagado final de cada capa
    fondoFin.connect(fondoNivel).connect(destino);
    binFin.connect(binNivel).connect(destino);
    let fuentes = [], osciladores = [], golpes = [];
    const crear = (datos) => { const b = ctx.createBuffer(1, datos.length, ctx.sampleRate); b.copyToChannel(datos, 0); return b; };
    const mp3 = config.bufferMp3 || null;                               // ya preparado (prepararMp3)
    const datos = mp3 ? null : GENERADORES[config.fondo]?.(ctx.sampleRate);
    const buffer = mp3 || (datos ? crear(datos) : null);
    const golpeBuf = config.cuencos?.length ? crear(golpeSuelto(ctx.sampleRate)) : null;
    const bin = config.binaural, total = config.total;
    const tieneBin = !!bin?.puntos?.length;

    // Hz en el segundo s de la sesión (entre dos puntos, línea recta).
    function hzEn(s) {
      const P = bin.puntos;
      if (s <= P[0][0]) return P[0][1];
      for (let i = 1; i < P.length; i++) if (s <= P[i][0]) {
        const [s0, h0] = P[i - 1], [s1, h1] = P[i];
        return s1 > s0 ? h0 + (h1 - h0) * (s - s0) / (s1 - s0) : h1;
      }
      return P[P.length - 1][1];
    }
    // Nivel 1 -> 0 en los últimos "dur" segundos, con curva suave (coseno).
    function apagado(g, dur, origen) {
      const ahora = ctx.currentTime, fin = origen + total, ini = fin - dur;
      const nivel = (t) => (t <= ini ? 1 : t >= fin ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (t - ini) / dur));
      g.cancelScheduledValues(ahora);
      g.setValueAtTime(nivel(ahora), ahora);
      const desde = Math.max(ahora + 0.02, ini);
      if (fin > desde + 0.1) {
        const c = new Float32Array(64).map((_, i) => nivel(desde + (fin - desde) * i / 63));
        g.setValueCurveAtTime(c, desde, fin - desde);
      }
    }

    function situar(origen) {
      const ahora = ctx.currentTime;
      if (tieneBin) {
        osciladores.forEach(({ o, lado }) => {
          const f = o.frequency;
          f.cancelScheduledValues(ahora);
          f.setValueAtTime(PORTADORA + lado * hzEn(ahora - origen) / 2, ahora);
          for (const [s, hz] of bin.puntos) if (origen + s > ahora + 0.01) f.linearRampToValueAtTime(PORTADORA + lado * hz / 2, origen + s);
        });
        if (bin.apagar) apagado(binFin.gain, bin.apagar, origen);
      }
      const apagarFondo = mp3 ? Math.max(FUNDIDO_MP3, config.apagarFondo || 0) : config.apagarFondo;   // MP3: baja en 3 s al final
      if (apagarFondo) apagado(fondoFin.gain, apagarFondo, origen);
      if (golpeBuf) {
        // Los golpes que ya sonaron no se repiten; los pendientes se recolocan.
        golpes.forEach((x) => { if (x.cuando <= ahora) x.hecho = true; else { try { x.fuente.stop(); } catch {} x.fuente = null; } });
        config.cuencos.forEach((s, i) => {
          const x = golpes[i] || (golpes[i] = { hecho: false });
          if (x.hecho) return;
          x.cuando = origen + s;
          if (x.cuando <= ahora + 0.05) { x.hecho = true; return; }
          const f = ctx.createBufferSource(); f.buffer = golpeBuf; f.connect(fondoFin); f.start(x.cuando);
          x.fuente = f; fuentes.push(f);
        });
      }
    }

    function empezar(T) {
      if (buffer) {
        const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true;
        s.connect(fondoFin); s.start(T); fuentes.push(s);
      }
      if (tieneBin) {
        const unir = ctx.createChannelMerger(2); unir.connect(binFin);
        [-1, 1].forEach((lado, canal) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          g.gain.value = NIVEL_BIN;
          o.frequency.value = PORTADORA + lado * hzEn(0) / 2;
          o.connect(g).connect(unir, 0, canal); o.start(T); fuentes.push(o); osciladores.push({ o, lado });
        });
      }
      situar(T);
    }
    function parar() { fuentes.forEach((s) => { try { s.stop(); } catch {} }); fuentes = []; osciladores = []; golpes = []; }
    // Volumen de la persona: cambios suaves (unos 0,15 s), nunca de golpe.
    function nivel(cual, valor) {
      const g = (cual === "fondo" ? fondoNivel : binNivel).gain;
      if (cual === "fondo" && mp3) valor = Math.min(valor, 1);   // el MP3 nunca a menos de 20 dB de la voz
      g.setTargetAtTime(valor, ctx.currentTime, 0.05);
    }
    return { empezar, situar, parar, nivel, tieneFondo: !!buffer, fondoMp3: !!mp3, tieneBinaural: tieneBin, _hzEn: tieneBin ? hzEn : null };
  }

  return { montar, prepararMp3, PORTADORA };
})();

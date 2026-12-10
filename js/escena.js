// Pantalla de meditación de cada programa: foto de fondo con su escena suave encima, y la animación de respiración.
// Datos: orden_meditacion/programas.json (diseño aprobado), con el ritmo de la VOZ: 4 s tomar aire, 6 s soltarlo
// (Observarte: libre, con el anillo del guion). La animación NO tiene reloj propio: la mueve el mismo reloj que el
// círculo de antes (Plan.respiracion), así va siempre con la voz, se para en pausa y sigue igual en pareja.
// Reglas: solo transform y opacity; con "reducir movimiento", todo quieto; fotos decorativas (alt="").
const Escena = (() => {
  const P = [
    {"id": "estres", "tag": "Estrés", "name": "Soltar el estrés", "meaning": "Soltar la tensión, como el aire al exhalar.", "phase": "Soltar", "acc": "#B9CDB4", "pat": "Exhala largo · 4–6", "why": "Soltar el aire más despacio ayuda a calmar el cuerpo.", "sound": "Viento entre pinos", "end": "Lo que no necesitabas, ya se fue."},
    {"id": "ansiedad", "tag": "Ansiedad", "name": "Ansiedad", "meaning": "Apoyarte en lo firme: el cuerpo y el suelo.", "phase": "Llegar", "acc": "#AFC3D6", "pat": "Soltar largo · 4–6", "why": "El agua se mueve; las piedras siguen firmes. Tú también.", "sound": "Olas suaves en la orilla", "end": "Estás aquí. Todo está bien."},
    {"id": "concentracion", "tag": "Enfoque", "name": "Concentración", "meaning": "Una sola cosa, quieta como el lago.", "phase": "Enfocar", "acc": "#BDB6D6", "pat": "Respiración tranquila · 4–6", "why": "Contar cada vez que sueltas el aire deja la mente en una sola cosa.", "sound": "Agua quieta y un cuenco", "end": "La mente vuelve a estar en un solo sitio."},
    {"id": "dormir", "tag": "Para dormir", "name": "Dormir", "meaning": "Dejar que la noche haga el resto.", "phase": "Descansar", "acc": "#C9CFE6", "pat": "Exhala despacio · 4–6", "why": "Un ritmo muy lento que prepara el cuerpo para el sueño.", "sound": "Noche y grillos lejanos", "end": "No hace falta hacer nada más. Descansa."},
    {"id": "gratitud", "tag": "Gratitud", "name": "Gratitud y felicidad", "meaning": "Amanecer con las manos abiertas.", "phase": "Agradecer", "acc": "#E6C3BE", "pat": "Respira abriendo · 4–6", "why": "La flor se abre contigo, como abrir las manos.", "sound": "Pájaros al amanecer", "end": "Llévate eso pequeño que estuvo bien."},
    {"id": "juntos", "tag": "En pareja", "name": "Juntos", "meaning": "Dos personas, una misma respiración.", "phase": "Respirar a la vez", "acc": "#E3C2CF", "pat": "Juntos · 4–6", "why": "Un ritmo de referencia, igual en los dos móviles. Cada uno respira como necesite.", "sound": "Brisa suave", "end": "Habéis respirado juntos. Quedaos un momento así."},
    {"id": "observarte", "tag": "Conciencia", "name": "Observarte", "meaning": "Mirar pasar la niebla sin perseguirla.", "phase": "Observar", "acc": "#CFD3D6", "pat": "Respiración libre", "why": "Sin contar. Las nubes pasan; tú solo miras.", "sound": "Lluvia fina", "end": "Has mirado sin perseguir. Eso ya es mucho."}
  ];
  const porId = (id) => P.find((p) => p.id === id);
  // Nombre del sonido que suena de verdad si no hay MP3 en audio/fondo/ (el que genera la app: fondo.js).
  const FONDO_ACTUAL = { oleaje: "Olas suaves", lluvia: "Lluvia ligera", rosa: "Ruido suave", cuencos: "Cuencos suaves", tono: "Tono suave" };
  // Fondo que genera la app en cada programa (audio/programas.json → "fondo").
  const FONDO_APP = { estres: "oleaje", ansiedad: "oleaje", concentracion: "lluvia", dormir: "rosa", gratitud: "cuencos", juntos: "oleaje", observarte: "tono" };
  const ENCUADRE = { ansiedad: "32% 50%" };
  // Ancho real de cada foto (las 3 de ElevenLabs son horizontales y no se amplían).
  const ANCHO = { estres: [1290, 1376], ansiedad: [1290, 1376], concentracion: [1290, 1376] };
  const quieta = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Números pseudoaleatorios fijos (la misma escena cada vez).
  const azar = (semilla) => { let s = semilla; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

  // ---------- Foto + escena (niebla, destellos, estrellas...) ----------
  function foto(id) {
    const [a720, a1080] = ANCHO[id] || [720, 1080];
    const base = `img/escenas/${id}`;
    return `<picture>
      <source type="image/webp" srcset="${base}-720.webp ${a720}w, ${base}-1080.webp ${a1080}w" sizes="100vw">
      <img class="esc-foto" src="${base}.jpg" alt="" decoding="async" style="object-position:${ENCUADRE[id] || "50% 50%"}"></picture>`;
  }

  function capasEscena(id) {
    const r = azar(12345);
    let extra = "";
    if (id === "estres") extra = `
      <g class="e-niebla"><ellipse cx="120" cy="250" rx="150" ry="14" fill="#F4F7F0" opacity=".38" filter="url(#e-bl)"/></g>
      <g class="e-niebla2"><ellipse cx="190" cy="330" rx="160" ry="18" fill="#F4F7F0" opacity=".3" filter="url(#e-bl)"/></g>
      <g class="e-niebla"><ellipse cx="90" cy="410" rx="150" ry="20" fill="#F4F7F0" opacity=".26" filter="url(#e-bl)"/></g>
      <g opacity=".14"><ellipse class="e-luz" cx="150" cy="120" rx="120" ry="70" fill="#FFF3D8" filter="url(#e-bl)"/></g>`;
    else if (id === "ansiedad") extra = `
      <g opacity=".35"><ellipse class="e-luz" cx="220" cy="246" rx="90" ry="16" fill="#FFD2B0" filter="url(#e-bl)"/></g>
      <g stroke="#FFE9D6" stroke-width="1.3" stroke-linecap="round" opacity=".45"><g class="e-ola"><path d="M200 262 h38 M180 274 h70 M215 288 h30 M170 302 h50 M232 318 h28"/></g></g>
      <g class="e-niebla2"><ellipse cx="150" cy="246" rx="190" ry="9" fill="#FFE8D6" opacity=".28" filter="url(#e-bl2)"/></g>`;
    else if (id === "concentracion") extra = `
      <g fill="#fff"><circle class="e-brillo" cx="70" cy="60" r="1.1"/><circle class="e-brillo" cx="230" cy="90" r="1" style="animation-delay:-1.4s"/><circle class="e-brillo" cx="200" cy="40" r="1.3" style="animation-delay:-2.6s"/><circle class="e-brillo" cx="110" cy="120" r=".9" style="animation-delay:-3s"/><circle class="e-brillo" cx="40" cy="150" r="1" style="animation-delay:-.8s"/></g>
      <g opacity=".8"><circle class="e-luz" cx="150" cy="70" r="16" fill="url(#e-sol)"/></g>
      <g stroke="#DDE0F5" stroke-width="1" stroke-linecap="round" opacity=".35"><g class="e-ola"><path d="M80 380 h50 M170 392 h60 M110 412 h40 M60 430 h34 M190 440 h50"/></g></g>
      <g class="e-niebla"><ellipse cx="150" cy="352" rx="180" ry="7" fill="#C9CCF0" opacity=".3" filter="url(#e-bl2)"/></g>`;
    else if (id === "dormir") {
      const est = [];
      for (let i = 0; i < 90; i++) {
        const banda = i < 55, t = r();
        const x = banda ? -10 + t * 320 : r() * 300, y = banda ? 400 - t * 320 + (r() - 0.5) * 80 : r() * 430;
        est.push(`<circle class="e-brillo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.5 + r() * 1.1).toFixed(1)}" style="animation-delay:-${(r() * 4).toFixed(1)}s"/>`);
      }
      extra = `<g fill="#F4F1FF" opacity=".7">${est.join("")}</g>
      <g opacity=".12"><ellipse class="e-luz" cx="170" cy="200" rx="70" ry="120" fill="#B9C8FF" filter="url(#e-bl)" transform="rotate(-25 170 200)"/></g>
      <g class="e-fugaz"><path d="M90 110 l-26 -14" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".9"/></g>`;
    } else if (id === "gratitud") {
      const motas = Array.from({ length: 14 }, () =>
        `<circle class="e-mota" cx="${Math.round(20 + r() * 260)}" cy="${Math.round(400 + r() * 100)}" r="${(0.8 + r() * 1.4).toFixed(1)}" style="animation-delay:-${(r() * 8).toFixed(1)}s"/>`);
      extra = `<g opacity=".45"><circle class="e-luz" cx="140" cy="285" r="90" fill="url(#e-sol)"/></g>
      <g stroke="#FFE9D6" stroke-width="1.2" stroke-linecap="round" opacity=".35"><g class="e-ola"><path d="M60 330 h50 M150 342 h70 M90 360 h40 M190 372 h50 M40 388 h44"/></g></g>
      <g fill="#FFE9D2">${motas.join("")}</g>`;
    } else if (id === "juntos") extra = `
      <g fill="#fff"><circle class="e-brillo" cx="52" cy="60" r="1"/><circle class="e-brillo" cx="248" cy="44" r="1.2" style="animation-delay:-2s"/><circle class="e-brillo" cx="196" cy="98" r=".9" style="animation-delay:-3s"/><circle class="e-brillo" cx="110" cy="34" r="1" style="animation-delay:-1s"/></g>
      <g opacity=".28"><ellipse class="e-luz" cx="115" cy="405" rx="110" ry="40" fill="#FFC9A0" filter="url(#e-bl)"/></g>
      <g opacity=".18"><circle class="e-luz" cx="85" cy="370" r="26" fill="#E3C2CF" filter="url(#e-bl2)"/></g><g opacity=".18"><circle class="e-luz" cx="140" cy="368" r="26" fill="#F0CFB4" filter="url(#e-bl2)" style="animation-delay:-3.5s"/></g>`;
    else if (id === "observarte") extra = `
      <g class="e-niebla"><ellipse cx="120" cy="300" rx="160" ry="22" fill="#EEF1F2" opacity=".35" filter="url(#e-bl)"/></g>
      <g class="e-niebla2"><ellipse cx="190" cy="380" rx="170" ry="24" fill="#EEF1F2" opacity=".3" filter="url(#e-bl)"/></g>
      <g class="e-niebla"><ellipse cx="90" cy="460" rx="150" ry="20" fill="#EEF1F2" opacity=".25" filter="url(#e-bl)"/></g>`;
    return `<svg class="esc-capa" viewBox="0 0 300 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <filter id="e-bl"><feGaussianBlur stdDeviation="7"/></filter><filter id="e-bl2"><feGaussianBlur stdDeviation="3"/></filter>
        <radialGradient id="e-vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
        <radialGradient id="e-sol"><stop offset="0" stop-color="#FFF6DC"/><stop offset="1" stop-color="#FFF6DC" stop-opacity="0"/></radialGradient>
      </defs>${extra}
      <rect width="300" height="540" fill="url(#e-vig)"/></svg>`;
  }

  // Fondo completo: foto, escena y los dos degradados oscuros (arriba y abajo) para que se lea el texto.
  // "Animaciones suaves" apagado en Ajustes: la escena queda quieta (la respiración sí se mueve: es la guía).
  function fondo(id) {
    const suaves = ajustes().animaciones !== false;
    return `<div class="esc-fondo${suaves ? "" : " esc-sin-anim"}" aria-hidden="true">${foto(id)}${capasEscena(id)}
      <div class="esc-deg-arriba"></div><div class="esc-deg-abajo"></div><div class="esc-final"></div></div>`;
  }

  // ---------- Animación de respiración (Breath del diseño), sin reloj propio ----------
  const RESP = {
    estres: (acc) => {
      const r = azar(777), hojas = [];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r() * 0.4, d = 120 + r() * 40;
        hojas.push(`<ellipse class="r-hoja" cx="140" cy="140" rx="5" ry="2.6" fill="#DCE8D6" data-dx="${Math.round(Math.cos(a) * d)}" data-dy="${Math.round(Math.sin(a) * d - 30)}" data-retraso="${(r() * 0.2).toFixed(3)}"/>`);
      }
      return `<g class="r-o" data-r="respira"><circle cx="140" cy="140" r="118" fill="url(#r-halo)"/><circle cx="140" cy="140" r="96" fill="none" stroke="#C8D9C2" stroke-opacity=".75" stroke-width="1.5"/><circle cx="140" cy="140" r="70" fill="${acc}" fill-opacity=".16"/></g>${hojas.join("")}`;
    },
    ansiedad: () => `<circle cx="140" cy="140" r="118" fill="url(#r-halo)"/>
      <g clip-path="url(#r-disco)"><rect x="40" y="40" width="200" height="200" fill="#AFC3D6" fill-opacity=".08"/>
        <g data-r="marea"><path d="M30 150 Q70 142 110 150 T190 150 T270 150 V260 H30 Z" fill="#AFC3D6" fill-opacity=".32"/><path d="M30 150 Q70 142 110 150 T190 150 T270 150" fill="none" stroke="#DCE6EF" stroke-opacity=".7" stroke-width="1.2"/></g>
        <ellipse cx="140" cy="214" rx="38" ry="13" fill="#5F6E7C"/><ellipse cx="140" cy="191" rx="28" ry="11" fill="#77889A"/><ellipse cx="141" cy="171" rx="19" ry="9" fill="#93A4B5"/><ellipse cx="140" cy="155" rx="11" ry="6" fill="#B3C2D0"/></g>
      <circle cx="140" cy="140" r="96" fill="none" stroke="#DCE6EF" stroke-opacity=".6" stroke-width="1.5"/>`,
    concentracion: (acc) => `<circle cx="140" cy="140" r="118" fill="url(#r-halo)"/>
      ${[0, 1, 2].map((i) => `<g class="r-o" data-r="onda" data-i="${i}"><circle cx="140" cy="140" r="100" fill="none" stroke="#D6D1EA" stroke-width="1.2"/></g>`).join("")}
      <g class="r-o" data-r="respira"><rect x="62" y="62" width="156" height="156" rx="44" fill="none" stroke="${acc}" stroke-opacity=".8" stroke-width="1.5"/></g>
      <circle cx="140" cy="140" r="9" fill="${acc}" filter="url(#r-suave)"/><circle cx="140" cy="140" r="4.5" fill="#F1EEFA"/>`,
    dormir: (acc) => {
      const r = azar(777), est = [];
      for (let i = 0; i < 16; i++) {
        const a = r() * Math.PI * 2, d = 95 + r() * 40;
        est.push(`<circle data-r="estrella" data-f="${(r() * 5).toFixed(2)}" cx="${Math.round(140 + Math.cos(a) * d)}" cy="${Math.round(140 + Math.sin(a) * d)}" r="${(0.6 + r()).toFixed(1)}" fill="#E8ECF8" opacity=".5"/>`);
      }
      return `${est.join("")}<g class="r-o" data-r="respira"><circle cx="140" cy="140" r="112" fill="url(#r-halo)"/><circle cx="140" cy="140" r="64" fill="${acc}" fill-opacity=".9"/><circle cx="166" cy="124" r="58" fill="#0E1530"/><circle cx="140" cy="140" r="64" fill="none" stroke="#E1E6F5" stroke-opacity=".35" stroke-width="1"/></g>`;
    },
    gratitud: (acc) => `<circle cx="140" cy="140" r="118" fill="url(#r-halo)"/>
      ${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse class="r-o" data-r="petalo" data-a="${a}" cx="140" cy="112" rx="18" ry="34" fill="${acc}" fill-opacity=".42" stroke="#F3DCD6" stroke-opacity=".7" stroke-width="1"/>`).join("")}
      <circle cx="140" cy="140" r="15" fill="#F2D9C4"/><circle cx="140" cy="140" r="26" fill="#F2D9C4" fill-opacity=".25" filter="url(#r-suave)"/>`,
    juntos: (acc) => `<circle cx="140" cy="140" r="118" fill="url(#r-halo)"/>
      <g style="mix-blend-mode:screen">
        <g data-r="halo-tu"><circle cx="140" cy="140" r="58" fill="${acc}" fill-opacity=".38" stroke="#F1DCE4" stroke-opacity=".8" stroke-width="1.3"/></g>
        <g data-r="halo-pareja"><circle cx="140" cy="140" r="58" fill="#F0CFB4" fill-opacity=".38" stroke="#F7E2D2" stroke-opacity=".8" stroke-width="1.3"/></g></g>
      <text x="92" y="232" text-anchor="middle" font-size="12" fill="#F4EBDD" fill-opacity=".85">Tú</text>
      <text x="188" y="232" text-anchor="middle" font-size="12" fill="#F4EBDD" fill-opacity=".85">Pareja</text>`,
    observarte: (acc) => `<g class="r-o" data-r="anillo"><circle cx="140" cy="140" r="96" fill="none" stroke="${acc}" stroke-opacity=".75" stroke-width="1.2"/><circle cx="140" cy="140" r="96" fill="${acc}" fill-opacity=".05"/></g>
      <g clip-path="url(#r-disco)">
        <g data-r="nube" data-f="0"><ellipse cx="140" cy="110" rx="46" ry="9" fill="#E4E7E9" fill-opacity=".55" filter="url(#r-suave2)"/></g>
        <g data-r="nube" data-f="6"><ellipse cx="140" cy="150" rx="60" ry="11" fill="#E4E7E9" fill-opacity=".5" filter="url(#r-suave2)"/></g>
        <g data-r="nube" data-f="12"><ellipse cx="140" cy="182" rx="38" ry="8" fill="#E4E7E9" fill-opacity=".5" filter="url(#r-suave2)"/></g></g>
      <circle cx="140" cy="140" r="2.5" fill="#F4F5F6"/>`,
  };
  const DESCRIPCION = { estres: "Círculo que respira; al soltar el aire se sueltan hojas", ansiedad: "Piedras firmes mientras el agua sube y baja",
    concentracion: "Un punto quieto con ondas y un cuadrado que respira", dormir: "Luna que respira muy despacio",
    gratitud: "Flor que se abre al tomar aire", juntos: "Dos halos, Tú y Pareja, que se acercan al tomar aire", observarte: "Nubes que cruzan un círculo quieto" };

  function respiracion(id) {
    const p = porId(id);
    return `<svg class="esc-respira" viewBox="0 0 280 280" role="img" aria-label="${esc(DESCRIPCION[id] || "")}">
      <defs>
        <radialGradient id="r-halo"><stop offset="0" stop-color="${p.acc}" stop-opacity=".55"/><stop offset=".6" stop-color="${p.acc}" stop-opacity=".14"/><stop offset="1" stop-color="${p.acc}" stop-opacity="0"/></radialGradient>
        <filter id="r-suave"><feGaussianBlur stdDeviation="4"/></filter><filter id="r-suave2"><feGaussianBlur stdDeviation="9"/></filter>
        <clipPath id="r-disco"><circle cx="140" cy="140" r="96"/></clipPath>
      </defs>${RESP[id](p.acc)}</svg>`;
  }

  // Texto de la fase, con las palabras del diseño (sin "Sostén": la voz no pide aguantar el aire).
  const FASES = { estres: ["Inhala", "Suelta despacio"], gratitud: ["Abre", "Recibe"], dormir: ["Inhala", "Exhala despacio"] };
  const textoFase = (id, fase) => (id === "observarte" ? "Solo mira" : (FASES[id] || ["Inhala", "Exhala"])[fase === "inhala" ? 0 : 1]);

  // Mueve la animación. t = reloj de la respiración (no avanza en pausa), r = {fase, tam 0..1, p 0..1 dentro de la fase},
  // avance = 0..1 del anillo de Observarte (crece hasta la frase 25 y se queda quieto).
  function montarRespiracion(raiz, id) {
    const piezas = [...raiz.querySelectorAll("[data-r]")];
    const por = (n) => piezas.filter((x) => x.dataset.r === n);
    const respira = por("respira"), hojas = [...raiz.querySelectorAll(".r-hoja")];
    let fijo = false;
    return function mover(t, r, avance = 0) {
      if (quieta()) {   // "reducir movimiento": una imagen fija, a medio respirar, sin hojas ni ondas
        if (fijo) return; fijo = true; t = 0; r = { fase: "inhala", tam: 0.5, p: 0.5 };
        hojas.forEach((h) => { h.style.opacity = 0; });
      }
      const esc_ = 0.62 + 0.38 * r.tam;
      respira.forEach((g) => { g.style.transform = `scale(${esc_.toFixed(4)})`; });
      if (id === "estres") hojas.forEach((h) => {
        const p = r.fase === "exhala" ? Math.min(1, Math.max(0, (r.p - +h.dataset.retraso) / (1 - +h.dataset.retraso))) : 0;
        h.style.transform = `translate(${(+h.dataset.dx * p).toFixed(1)}px,${(+h.dataset.dy * p).toFixed(1)}px)`;
        h.style.opacity = quieta() ? 0 : (p <= 0 ? 0 : p < 0.13 ? (p / 0.13) * 0.9 : 0.9 * (1 - (p - 0.13) / 0.87)).toFixed(3);
      });
      else if (id === "ansiedad") por("marea").forEach((g) => { g.style.transform = `translateY(${(22 - 28 * r.tam).toFixed(2)}px)`; });
      else if (id === "concentracion") por("onda").forEach((g) => {
        const f = (((t / 8) + (+g.dataset.i) / 3) % 1 + 1) % 1;
        g.style.transform = `scale(${(0.15 + 1.1 * f).toFixed(4)})`; g.style.opacity = (0.9 * (1 - f)).toFixed(3);
      });
      else if (id === "dormir") por("estrella").forEach((c) => {
        c.style.opacity = (0.15 + 0.75 * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t + +c.dataset.f) / 5))).toFixed(3);
      });
      else if (id === "gratitud") por("petalo").forEach((e) => {
        e.style.transform = `rotate(${e.dataset.a}deg) translateY(${(-6 - 24 * r.tam).toFixed(2)}px) scale(${(0.55 + 0.45 * r.tam).toFixed(4)})`;
      });
      else if (id === "juntos") {
        por("halo-tu").forEach((g) => { g.style.transform = `translateX(${(-34 + 20 * r.tam).toFixed(2)}px)`; });
        por("halo-pareja").forEach((g) => { g.style.transform = `translateX(${(34 - 20 * r.tam).toFixed(2)}px)`; });
      } else if (id === "observarte") {
        por("anillo").forEach((g) => { g.style.transform = `scale(${(0.86 + 0.14 * avance).toFixed(4)})`; });
        por("nube").forEach((g) => {
          const f = ((((t + +g.dataset.f) / 18) % 1) + 1) % 1;
          g.style.transform = `translateX(${(-200 + 400 * f).toFixed(1)}px)`;
          g.style.opacity = (f < 0.15 ? f / 0.15 : f > 0.85 ? (1 - f) / 0.15 : 1) * 0.7;
        });
      }
    };
  }

  // ---------- "Antes de empezar" (pantalla #programa/<id>) ----------
  const ICONO_SONIDO = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>`;
  const DURACION = [[5, "Respiro"], [10, "Pausa"], [20, "A fondo"]];

  function antes(id, { dur, audio, forma }) {
    const p = porId(id), fondoApp = FONDO_APP[id];
    const opcion = (nombre, valor, texto, marcado) =>
      `<label class="esc-opcion"><input type="radio" name="${nombre}" value="${valor}" ${marcado ? "checked" : ""}><span>${texto}</span></label>`;
    return `<div class="esc esc-antes" style="--acc:${p.acc}">
      ${fondo(id)}
      <div class="esc-arriba">
        <a class="esc-redondo" href="#explorar" aria-label="Volver a Explorar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>
        <span class="esc-tag">${esc(p.tag)}</span><span class="esc-hueco"></span>
      </div>
      <div class="esc-cuerpo">
        <div class="esc-info">
          <h1>${esc(p.name)}</h1>
          <p class="esc-significado">${esc(p.meaning)}</p>
          <div class="esc-chips">
            <span class="esc-chip esc-chip-ritmo"><span class="esc-punto"></span>${esc(p.pat)}</span>
            <span class="esc-chip" id="esc-sonido" data-fondo-app="${esc(FONDO_ACTUAL[fondoApp] || "")}">${ICONO_SONIDO}<span>${esc(FONDO_ACTUAL[fondoApp] || p.sound)}</span></span>
          </div>
        </div>
        <section class="esc-tarjeta">
          <p class="esc-por-que">${esc(p.why)}</p>
          <fieldset class="esc-grupo esc-duracion"><legend class="oculto">Duración</legend>
            ${DURACION.map(([m, n]) => `<label class="esc-dur"><input type="radio" name="dur" value="${m}" ${dur === m ? "checked" : ""}><span>${n}<small>${m} min</small></span></label>`).join("")}
          </fieldset>
          <fieldset class="esc-grupo"><legend>Audio</legend>
            ${opcion("audio", "voz_sonido", "Voz y sonido", !["solo_voz", "solo_sonido"].includes(audio))}
            ${opcion("audio", "solo_voz", "Solo voz", audio === "solo_voz")}
            ${opcion("audio", "solo_sonido", "Solo sonido", audio === "solo_sonido")}
          </fieldset>
          <fieldset class="esc-grupo"><legend>Forma</legend>
            ${opcion("forma", "solo", "Solo", forma !== "pareja")}
            ${opcion("forma", "pareja", "En pareja", forma === "pareja")}
            <small class="esc-nota">En pareja: los dos móviles a la vez. Uno crea la sala y el otro se une con el código.</small>
          </fieldset>
          <button class="esc-empezar" id="empezar-programa" data-programa="${id}">Empezar</button>
        </section>
      </div>
    </div>`;
  }

  // Si hay un MP3 en audio/fondo/<id>.mp3, la etiqueta dice el sonido del diseño (ese MP3 sustituye al fondo de la app).
  function comprobarSonido(id) {
    const chip = document.querySelector("#esc-sonido span");
    if (!chip) return;
    fetch(`audio/fondo/${id}.mp3`, { method: "HEAD" })
      .then((r) => { if (r.ok && chip.isConnected) chip.textContent = porId(id).sound; })
      .catch(() => {});
  }

  return { P, porId, fondo, respiracion, montarRespiracion, textoFase, antes, comprobarSonido, FONDO_ACTUAL };
})();

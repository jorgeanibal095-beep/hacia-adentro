// Animación sutil de fondo en la pantalla de sesión, distinta en cada programa.
// Reglas: movimiento muy lento, poco brillo, sin destellos; colores del tema morado; pocas imágenes por segundo
// (ahorra batería); quieta si el móvil pide "reducir movimiento"; parada en pausa (usa el reloj del círculo,
// que no avanza en pausa); entra y sale con un fundido suave. Se apaga en Ajustes → "Animaciones suaves".
const Animacion = (() => {
  const FPS = 15, ENTRADA = 3, SALIDA = 4;   // s de fundido al empezar y al acabar la sesión
  const LILA = "168,145,240", ROSA = "214,150,212", CALIDA = "242,200,196", LUNA = "214,208,246";
  const quieta = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Números pseudoaleatorios fijos (siempre la misma escena para cada programa).
  function azar(semilla) {
    let a = semilla >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const brillo = (g, x, y, r, color, a) => {
    const d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, `rgba(${color},${a})`); d.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = d; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };

  // Cada escena: dibujar(g, t, tam, medidas). t = segundos de sesión, tam = 0..1 del círculo que respira.
  const ESCENAS = {
    // Olas lentas que suben al tomar aire y bajan al soltarlo.
    estres(g, t, tam, { W, H }) {
      [[0.80, 12, 0.055, 0.010, 0], [0.85, 9, 0.045, 0.013, 2], [0.90, 7, 0.04, 0.017, 4]].forEach(([y0, A, a, k, f]) => {
        const base = H * y0 - tam * H * 0.035;
        g.fillStyle = `rgba(${LILA},${a})`; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) g.lineTo(x, base + A * Math.sin(x * k + f + t * 0.18) + A * 0.5 * Math.sin(x * k * 0.5 - t * 0.11));
        g.lineTo(W, H); g.closePath(); g.fill();
      });
    },
    // Un halo muy suave alrededor del círculo (el círculo también es más tenue en este programa).
    ansiedad(g, t, tam, { cx, cy, R }) {
      brillo(g, cx, cy, R * (1.0 + 0.3 * tam), LILA, 0.07);
    },
    // Un punto de luz casi quieto y lluvia muy tenue.
    concentracion(g, t, tam, { W, H, cx, cy, gotas }) {
      g.strokeStyle = `rgba(${LUNA},0.06)`; g.lineWidth = 1; g.beginPath();
      for (const d of gotas) {
        const y = ((d.y * (H + 40) + t * d.v) % (H + 40)) - 20, x = d.x * W - (y * 0.08);
        g.moveTo(x, y); g.lineTo(x - 1.2, y + d.l);
      }
      g.stroke();
      const px = cx + 2 * Math.sin(t * 0.05), py = cy + 2 * Math.cos(t * 0.04);
      brillo(g, px, py, 26, LUNA, 0.22); brillo(g, px, py, 5, LUNA, 0.7);
    },
    // Motas de luz cálida que flotan despacio hacia arriba.
    gratitud(g, t, tam, { W, H, motas }) {
      for (const m of motas) {
        const y = H - (((m.y * (H + 60)) + t * m.v) % (H + 60)) + 30;
        const x = m.x * W + 14 * Math.sin(t * m.o + m.f);
        brillo(g, x, y, m.r * 5, CALIDA, 0.10 + 0.08 * Math.sin(t * 0.2 + m.f));
        brillo(g, x, y, m.r, CALIDA, 0.30);
      }
    },
    // Dos círculos que se acercan al tomar aire (se solapan) y se separan al soltarlo.
    juntos(g, t, tam, { cx, cy, R }) {
      const r = R * (0.42 + 0.22 * tam), d = R * (0.95 - 0.75 * tam);
      g.globalCompositeOperation = "lighter";
      for (const [x, c] of [[cx - d / 2, LILA], [cx + d / 2, ROSA]]) {
        const gr = g.createRadialGradient(x, cy * 0.98, 0, x, cy, r);
        gr.addColorStop(0, `rgba(${c},0.30)`); gr.addColorStop(0.7, `rgba(${c},0.10)`); gr.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(x, cy, r, 0, Math.PI * 2); g.fill();
      }
      g.globalCompositeOperation = "source-over";
    },
    // Una luz que respira despacio, como una luna entre nubes. La más tenue.
    dormir(g, t, tam, { W, H, nubes }) {
      const lx = W * 0.7, ly = H * 0.13;   // arriba, a un lado del círculo
      brillo(g, lx, ly, 130, LUNA, 0.035 + 0.02 * tam);
      brillo(g, lx, ly, 26, LUNA, 0.10 + 0.04 * tam);
      for (const n of nubes) {   // nubes del color del fondo que tapan la luz a ratos
        const x = (((n.x * (W + 400)) + t * n.v) % (W + 400)) - 200;
        brillo(g, x, ly + n.dy, n.r, "7,8,15", 0.75);
      }
    },
    // Un anillo fino que se ensancha muy despacio con la sesión y se queda quieto desde la frase 25.
    observarte(g, t, tam, { cx, cy, R, avance }) {
      const r = R * (1.0 + 0.45 * avance);
      g.strokeStyle = `rgba(${LUNA},0.20)`; g.lineWidth = 1.5;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    },
  };

  function montar(capa, programa, reloj, { quietaDesde } = {}) {
    const dibujar = ESCENAS[programa];
    if (!dibujar || ajustes().animaciones === false) return null;
    const lienzo = document.createElement("canvas");
    lienzo.className = "s-anim"; lienzo.setAttribute("aria-hidden", "true");
    capa.prepend(lienzo); capa.classList.add("anim-" + programa);
    const g = lienzo.getContext("2d");
    const r = azar(programa.length * 7919);
    const m = {
      gotas: Array.from({ length: 36 }, () => ({ x: r() * 1.1, y: r(), v: 30 + 20 * r(), l: 10 + 8 * r() })),
      motas: Array.from({ length: 14 }, () => ({ x: r(), y: r(), v: 4 + 5 * r(), o: 0.05 + 0.08 * r(), f: r() * 6, r: 1.4 + 1.6 * r() })),
      nubes: Array.from({ length: 4 }, () => ({ x: r(), v: 2 + 2 * r(), dy: -30 + 60 * r(), r: 70 + 50 * r() })),
    };
    function medir() {
      const c = capa.getBoundingClientRect(), resp = capa.querySelector(".respira")?.getBoundingClientRect();
      lienzo.width = Math.round(c.width); lienzo.height = Math.round(c.height);   // sin multiplicar píxeles: gasta menos
      Object.assign(m, { W: lienzo.width, H: lienzo.height,
        cx: resp ? resp.left - c.left + resp.width / 2 : c.width / 2, cy: resp ? resp.top - c.top + resp.height / 2 : c.height / 2,
        R: resp ? resp.width / 2 : 120 });
    }
    medir(); addEventListener("resize", medir);
    const t0 = reloj();
    let ultimo = -1, tPintado = null;

    // Se llama en cada vuelta de la animación del círculo; solo pinta 15 veces por segundo y nada si no cambia.
    // pos = segundo de la sesión (Observarte: el anillo crece hasta quietaDesde y ahí se para).
    function cuadro(t, tam, restante, pos = 0) {
      const ahora = performance.now();
      if (ahora - ultimo < 1000 / FPS || t === tPintado) return;
      if (quieta() && tPintado !== null) return;   // "reducir movimiento": una imagen fija
      ultimo = ahora; tPintado = t;
      const tt = quieta() ? 0 : t, ttam = quieta() ? 0.5 : tam;
      const fundido = quieta() ? 1 : Math.min(1, (t - t0) / ENTRADA, Math.max(0, restante) / SALIDA);
      g.clearRect(0, 0, m.W, m.H);
      g.globalAlpha = Math.max(0, fundido);
      m.avance = quietaDesde ? Math.min(1, Math.max(0, pos) / quietaDesde) : 0;
      dibujar(g, tt, ttam, m);
      g.globalAlpha = 1;
    }
    // Fundido al salir antes de tiempo (Terminar).
    const salir = () => new Promise((ok) => { lienzo.style.opacity = "0"; setTimeout(ok, quieta() ? 0 : 700); });
    const quitar = () => { removeEventListener("resize", medir); lienzo.remove(); capa.classList.remove("anim-" + programa); };
    return { cuadro, salir, quitar };
  }

  return { montar };
})();

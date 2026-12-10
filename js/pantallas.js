// Cada función devuelve el HTML de una pantalla.
const Pantallas = (() => {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function saludo(h = new Date().getHours()) {
    if (h >= 6 && h < 12) return "Buenos días";
    if (h >= 12 && h < 20) return "Buenas tardes";
    return "Buenas noches";
  }

  function sugerencia() {
    const t = document.body.dataset.tema;
    const id = { manana: "concentracion", dia: "estres", nublado: "estres", tarde: "estres", noche: "dormir" }[t] || "estres";
    const frase = {
      concentracion: "Para empezar el día con la mente clara.",
      estres: "Una pausa para soltar el estrés.",
      dormir: "Para dejar el día atrás y descansar.",
    }[id];
    return { prog: programaPorId(id), frase };
  }

  // Dibujo del cielo: sol, nubes, atardecer o luna según el tema (lo decide el CSS).
  const CIELO = `
    <svg class="cielo" viewBox="0 0 320 140" aria-hidden="true">
      <g class="estrellas"><circle cx="40" cy="30" r="1.6"/><circle cx="90" cy="60" r="1.2"/><circle cx="150" cy="22" r="1.4"/>
        <circle cx="210" cy="50" r="1.1"/><circle cx="280" cy="26" r="1.5"/><circle cx="250" cy="95" r="1"/><circle cx="60" cy="100" r="1"/></g>
      <g class="sol"><circle cx="250" cy="62" r="30"/><circle class="halo" cx="250" cy="62" r="46"/></g>
      <g class="luna"><circle cx="252" cy="60" r="28"/><circle class="sombra" cx="266" cy="50" r="24"/></g>
      <g class="nubes"><path d="M60 98a18 18 0 0 1 34-8 14 14 0 0 1 26 8z"/><path d="M170 74a14 14 0 0 1 26-6 11 11 0 0 1 20 6z"/></g>
      <path class="colinas" d="M0 140V112c50-18 90-18 140-4s110 10 180-14v46z"/>
    </svg>`;

  function tarjeta(m) {
    const dur = m.min.length > 1 ? `${m.min[0]}–${m.min[m.min.length - 1]} min` : `${m.min[0]} min`;
    return `<a class="tarjeta ${m.grupo}" href="#modo/${m.id}">
      ${icono(m.icono)}<span class="t-nombre">${esc(m.nombre)}</span><span class="t-min">${dur}</span></a>`;
  }

  function inicio() {
    const s = sugerencia();
    return `
      <header class="cabecera">
        <p class="saludo">${saludo()}</p>
        <a class="boton-ajustes" href="#ajustes" aria-label="Ajustes">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path stroke-linejoin="round" d="M9.9 5.1 L10.4 2.5 L13.6 2.5 L14.1 5.1 L15.4 5.6 L17.5 4.2 L19.8 6.5 L18.4 8.6 L18.9 9.9 L21.5 10.4 L21.5 13.6 L18.9 14.1 L18.4 15.4 L19.8 17.5 L17.5 19.8 L15.4 18.4 L14.1 18.9 L13.6 21.5 L10.4 21.5 L9.9 18.9 L8.6 18.4 L6.5 19.8 L4.2 17.5 L5.6 15.4 L5.1 14.1 L2.5 13.6 L2.5 10.4 L5.1 9.9 L5.6 8.6 L4.2 6.5 L6.5 4.2 L8.6 5.6Z"/></svg>
        </a>
      </header>
      <section class="destacada">
        ${CIELO}
        <h1>${esc(s.prog.nombre)}</h1>
        <p class="d-frase">${esc(s.frase)}</p>
        <a class="boton-grande" href="#programa/${s.prog.id}">Empezar</a>
      </section>
      <h2>Programas</h2>
      <div class="catalogo">${PROGRAMAS.map(tarjetaPrograma).join("")}</div>`;
  }

  // Tarjeta de un programa: color propio y dibujo. Todas a lo ancho, iguales; "Juntos" lleva además "para dos".
  function tarjetaPrograma(p) {
    return `<a class="programa c-${p.color}" href="#programa/${p.id}">
      <span class="p-dibujo">${icono(p.icono)}</span>
      <span class="p-nombre">${esc(p.nombre)}</span>
      <span class="p-texto">${esc(p.texto)}</span>${p.pareja ? `
      <span class="p-min">para dos</span>` : ""}</a>`;
  }

  function explorar() {
    return `
      <h1 class="titulo">Explorar</h1>
      <p class="suave intro">Elige un programa. Todos tienen versión de 5, 10 y 20 minutos.</p>
      <div class="catalogo">${PROGRAMAS.map(tarjetaPrograma).join("")}</div>`;
  }

  // Ficha de un programa: duración, audio y forma. Recuerda la última elección.
  // "Antes de empezar": foto del programa a pantalla completa (escena.js). Mismas opciones que antes
  // (duración, audio y forma), con los mismos nombres: app.js las lee igual al pulsar Empezar.
  function programa(id) {
    const p = programaPorId(id);
    if (!p) return explorar();
    const ult = Almacen.leer("eleccion", {});
    if (Escena.porId(id)) return Escena.antes(id, { dur: [5, 10, 20].includes(ult.dur) ? ult.dur : 10, audio: ult.audio, forma: ult.forma });
    const dur = ult.dur || 10;
    const opcion = (nombre, valor, texto, marcado, inactiva = false) =>
      `<label class="opcion${inactiva ? " inactiva" : ""}"><input type="radio" name="${nombre}" value="${valor}" ${marcado ? "checked" : ""} ${inactiva ? "disabled" : ""}><span>${texto}</span></label>`;
    return `
      <a class="volver" href="#explorar">‹ Explorar</a>
      <section class="ficha c-${p.color}">
        <span class="p-dibujo">${icono(p.icono)}</span>
        <h1>${esc(p.nombre)}</h1>
        <p>${esc(p.texto)}</p>
      </section>
      <section class="panel">
        <fieldset class="opciones"><legend>Duración</legend>
          ${[5, 10, 20].map((m) => opcion("dur", m, `${m} min`, dur === m)).join("")}</fieldset>
        <fieldset class="opciones"><legend>Audio</legend>
          ${opcion("audio", "voz_sonido", "Voz y sonido", !["solo_voz", "solo_sonido"].includes(ult.audio))}
          ${opcion("audio", "solo_voz", "Solo voz", ult.audio === "solo_voz")}
          ${opcion("audio", "solo_sonido", "Solo sonido", ult.audio === "solo_sonido")}
          <small class="aviso-opcion">El volumen de cada sonido se cambia durante la sesión.</small></fieldset>
        <fieldset class="opciones"><legend>Forma</legend>
          ${opcion("forma", "solo", "Solo", ult.forma !== "pareja")}
          ${opcion("forma", "pareja", "En pareja", ult.forma === "pareja")}
          <small class="aviso-opcion">En pareja: los dos móviles a la vez. Uno crea la sala y el otro se une con el código.</small></fieldset>
        <button class="boton-grande" id="empezar-programa" data-programa="${p.id}">Empezar</button>
      </section>`;
  }

  function sesiones() {
    const fila = (m) => `<a class="fila ${m.grupo}" href="#modo/${m.id}">${icono(m.icono)}
      <span><strong>${esc(m.nombre)}</strong><small>${esc(m.texto)}</small></span>
      <span class="f-min">${m.min.join(" / ")} min</span></a>`;
    return `
      <h1 class="titulo">Sesiones</h1>
      <h2>A solas</h2>${MODOS.filter((m) => m.grupo === "solo").map(fila).join("")}
      <h2>En pareja</h2>${MODOS.filter((m) => m.grupo === "pareja").map(fila).join("")}`;
  }

  function diario() {
    const hace7 = Date.now() - 7 * 864e5;
    const semana = registro().filter((r) => r.fecha >= hace7);
    const n = semana.length;
    const lista = semana.slice(-10).reverse().map((r) => {
      const d = new Date(r.fecha).toLocaleDateString("es-ES", { weekday: "long", day: "numeric" });
      const cambio = r.antes && r.despues ? ` · ${r.antes} → ${r.despues}` : "";
      return `<li><strong>${esc(programaPorId(r.modo)?.nombre || modoPorId(r.modo)?.nombre || r.modo)}</strong><small>${esc(d)}${cambio}</small>${r.nota ? `<p>${esc(r.nota)}</p>` : ""}</li>`;
    }).join("");
    return `
      <h1 class="titulo">Diario</h1>
      <section class="panel">
        <p class="grande">Esta semana: ${n} ${n === 1 ? "sesión" : "sesiones"}</p>
        <p class="suave">Sin rachas ni metas. Solo un registro para ti.</p>
      </section>
      ${lista ? `<ul class="diario">${lista}</ul>` : `<p class="suave centrado">Cuando hagas una sesión, aparecerá aquí cómo estabas antes y después.</p>`}
      <p class="suave centrado">Todo esto se guarda solo en este móvil.</p>`;
  }

  const LISTOS = ["ancla", "sesion_completa"];   // sesiones que ya suenan

  function modo(id) {
    const m = modoPorId(id);
    if (!m) return inicio();
    const duraciones = m.min.map((x, i) => `<label class="opcion"><input type="radio" name="dur" value="${x}" ${i === 0 ? "checked" : ""}><span>${x} min</span></label>`).join("");
    const pareja = m.grupo === "pareja"
      ? `<fieldset class="opciones"><legend>¿Cómo?</legend>
          <label class="opcion"><input type="radio" name="como" value="juntos" checked><span>Con mi pareja</span></label>
          <label class="opcion"><input type="radio" name="como" value="solo"><span>A solas</span></label></fieldset>` : "";
    return `
      <a class="volver" href="#inicio">‹ Volver</a>
      <section class="panel modo">
        ${icono(m.icono)}
        <h1>${esc(m.nombre)}</h1>
        <p>${esc(m.texto)}</p>
        ${m.min.length > 1 ? `<fieldset class="opciones"><legend>Duración</legend>${duraciones}</fieldset>` : ""}
        ${pareja}
        ${LISTOS.includes(m.id)
          ? `<button class="boton-grande" id="empezar" data-modo="${m.id}">Empezar</button>`
          : `<button class="boton-grande" disabled>Empezar</button><p class="suave centrado">Esta sesión se activa más adelante.</p>`}
      </section>`;
  }

  // Resultado de la última sesión: ¿avanzó el sonido igual que el reloj?
  function pruebaTexto() {
    const p = Almacen.leer("prueba", null);
    if (!p) return "";
    const forma = p.tecnica === "a" ? "Forma 2" : "Forma 1";
    const bien = Math.abs(p.desfase) < 1.5;
    const hora = new Date(p.fecha).toLocaleString("es-ES", { weekday: "short", hour: "2-digit", minute: "2-digit" });
    return `<div class="resultado ${bien ? "bien" : "mal"}">
      <strong>Última sesión (${esc(hora)}) · ${forma}</strong>
      <span>${p.minutos} min sonando, ${Math.floor(p.bloqueadaSeg / 60)} min ${p.bloqueadaSeg % 60} s con la pantalla apagada o fuera de la app.</span>
      <span>${bien ? "Sin cortes: el sonido avanzó igual que el reloj." : `Se cortó: el sonido se quedó ${Math.abs(p.desfase).toFixed(1)} s por detrás del reloj.`}</span>
      <small>Diferencia medida: ${p.desfase.toFixed(2)} s</small></div>`;
  }

  function ajustesPantalla() {
    const a = ajustes();
    const temas = ["auto", "manana", "dia", "nublado", "tarde", "noche"].map((t) =>
      `<option value="${t}" ${a.tema === t ? "selected" : ""}>${t === "auto" ? "Automático (hora y tiempo)" : Tema.NOMBRES[t]}</option>`).join("");
    return `
      <a class="volver" href="#inicio">‹ Volver</a>
      <h1 class="titulo">Ajustes</h1>
      <section class="panel">
        <label class="campo">Colores<select id="aj-tema">${temas}</select></label>
        <label class="interruptor"><input type="checkbox" id="aj-tiempo" ${a.usarTiempo ? "checked" : ""}>
          <span>Adaptar los colores al tiempo<small>Usa tu ubicación aproximada solo para saber si hace sol o llueve. No se guarda.</small></span></label>
        <label class="interruptor"><input type="checkbox" id="aj-anim" ${a.animaciones ? "checked" : ""}>
          <span>Animaciones suaves<small>Un fondo que se mueve muy despacio en cada programa. Se queda quieto si tu móvil tiene activado reducir movimiento.</small></span></label>
      </section>
      <div id="zona-prueba" hidden>   <!-- herramienta de pruebas: sale al tocar 5 veces la versión, abajo -->
      <h2>Prueba con pantalla bloqueada</h2>
      <section class="panel">
        <label class="campo">Forma de reproducir el sonido<select id="aj-tecnica">
          <option value="b" ${a.tecnica === "b" ? "selected" : ""}>Forma 1: pista continua</option>
          <option value="a" ${a.tecnica === "a" ? "selected" : ""}>Forma 2: mezclador de audio</option></select></label>
        <p class="suave">Prueba una sesión con cada forma y la pantalla bloqueada. Nos quedaremos con la que no se corte.</p>
        ${pruebaTexto()}
      </section>
      </div>
      <h2>Voz de la guía</h2>
      <section class="panel" role="radiogroup" aria-label="Voz de la guía">
        ${Object.entries(Plan.VOCES).filter(([id]) => id !== VozPrivada.VOZ || VozPrivada.activa()).map(([id, n]) => `
        <div class="voz-fila">
          <label class="voz-elegir"><input type="radio" name="aj-voz" value="${id}" ${Plan.vozElegida() === id ? "checked" : ""}>
            <span><strong>${esc(n)}</strong><small>${esc(Plan.DESCRIPCION[id])}${id === "espana_chica" ? " · predeterminada" : ""}</small>${id === "carmen" ? "<small>Voz: ElevenLabs</small>" : ""}</span></label>
          <button class="voz-probar" data-voz="${id}" aria-label="Probar ${esc(n)}">Probar</button>
        </div>`).join("")}
        <p class="suave" id="aj-voz-aviso" aria-live="polite"></p>
      </section>
      ${Plan.VOCES[VozPrivada.VOZ] ? panelVozPrivada() : ""}
      <a class="fila" href="#voces"><span></span><span>Probar voces<small>La misma frase con cada voz, una detrás de otra.</small></span><span class="f-min">›</span></a>
      <p class="suave centrado" id="version-app">Hacia adentro</p>`;
  }

  // Voz Carmen (privada): entrar con la cuenta una vez descarga sus audios a este móvil; cerrar sesión los borra.
  function panelVozPrivada() {
    const e = VozPrivada.estado();
    return `
      <h2>Voz Carmen</h2>
      <section class="panel" id="vp-panel">
        ${e ? `
        <p>Carmen está guardada en este móvil (${e.audios} audios) y suena sin conexión.<small class="suave"> Cuenta: ${esc(e.email)}</small></p>
        <p class="suave">Ya puedes elegirla arriba como Voz 6. Suena en Juntos, Dormir y Ansiedad.</p>
        <button class="boton-grande" id="vp-salir">Cerrar sesión y borrar la voz de este móvil</button>` : `
        <p class="suave">Voz privada. Entra con tu cuenta una vez: se descarga en este móvil (unos 3 MB) y después suena sin conexión.</p>
        <form id="vp-form" class="vp-form">
          <label class="campo">Correo<input type="email" id="vp-correo" autocomplete="username" required></label>
          <label class="campo">Contraseña<input type="password" id="vp-clave" autocomplete="current-password" required></label>
          <button class="boton-grande" id="vp-entrar" type="submit">Entrar y descargar</button>
        </form>`}
        <p class="suave" id="vp-estado" aria-live="polite"></p>
      </section>`;
  }

  // "Probar voces": se rellena al abrir (lista en audio/probar_voces/lista.json). No cambia la voz de los programas.
  function voces() {
    return `
      <a class="volver" href="#ajustes">‹ Ajustes</a>
      <h1 class="titulo">Probar voces</h1>
      <p class="suave">La misma frase corta con cada voz de la guía. Ponte los auriculares.</p>
      <button class="boton-grande" id="voces-todas">Escuchar todas</button>
      <ul class="diario voces" id="voces-lista"><li>Cargando…</li></ul>
      <p class="suave">La voz de las sesiones se elige en Ajustes → Voz de la guía.</p>`;
  }

  return { inicio, sesiones, explorar, programa, diario, modo, voces, ajustes: ajustesPantalla };
})();

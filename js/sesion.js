// Flujo de una sesión: ¿Cómo estás? → preparar audio → sesión (círculo, voz, pausa, Volver al cuerpo) → ¿Y ahora?
const Sesion = (() => {
  const capa = document.createElement("div");
  capa.id = "sesion"; capa.hidden = true;
  document.body.appendChild(capa);

  let s = null;           // datos de la sesión en curso
  let dibujo = null;      // animación del círculo
  let anim = null;        // animación de fondo del programa (animacion.js)
  let bloqueo = null;     // "wake lock": mantiene la pantalla encendida mientras suena

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mmss = (seg) => { seg = Math.max(0, Math.ceil(seg)); return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`; };

  function mostrar(html, clase = "") {
    capa.className = clase; capa.innerHTML = html; capa.hidden = false;
    // Pantallas de un programa (durante y al terminar): el color del programa para la barra, el botón y el brillo final
    const acc = clase.split(" ").includes("esc") && s ? Escena.porId(s.modo.id)?.acc : null;
    if (acc) capa.style.setProperty("--acc", acc); else capa.style.removeProperty("--acc");
    document.body.classList.add("en-sesion");
    document.querySelector('meta[name="theme-color"]').content = clase.includes("s-oscura") ? "#07080F" : "#0B0C18";
  }

  function cerrar(destino = "#inicio") {
    cancelAnimationFrame(dibujo); dibujo = null; anim?.quitar(); anim = null;
    Reproductor.parar(); soltarPantalla(); Pareja.salir();
    capa.hidden = true; capa.innerHTML = ""; document.body.classList.remove("en-sesion"); Tema.aplicar();
    s = null;
    if (location.hash === destino) window.dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = destino;
  }

  // ---------- 1. ¿Cómo estás? ----------
  const ESCALA = (pregunta, id) => `
    <div class="escala" role="group" aria-label="${esc(pregunta)}">
      ${[1, 2, 3, 4, 5].map((n) => `<button class="nivel" data-nivel="${n}" id="${id}-${n}">${n}</button>`).join("")}
    </div>
    <div class="escala-extremos"><span>Mucha tensión</span><span>En calma</span></div>`;

  // Sesión de los modos antiguos (Ancla, Sesión completa).
  function abrir(modoId, minutos) {
    const m = modoPorId(modoId);
    empezarFlujo({ modo: { id: m.id, nombre: m.nombre }, tipo: "modo", minutos, volverA: `#modo/${m.id}` });
  }

  // Programa de Explorar. Todos (también Dormir) usan la misma pantalla de sesión.
  function abrirPrograma(progId, minutos, eleccion = {}) {
    const p = programaPorId(progId);
    empezarFlujo({ modo: { id: p.id, nombre: p.nombre }, tipo: "programa", minutos, volverA: `#programa/${p.id}`,
                   audio: eleccion.audio || "voz_sonido", pareja: eleccion.forma === "pareja" });
  }

  function empezarFlujo(datos) {
    s = { ...datos, antes: null, despues: null };
    const m = s.modo, minutos = s.minutos;
    mostrar(`
      <button class="cerrar" aria-label="Salir">✕</button>
      <div class="s-centro">
        <p class="s-etiqueta">${esc(m.nombre)} · ${minutos} min</p>
        <h1>¿Cómo estás ahora?</h1>
        ${ESCALA("¿Cómo estás ahora?", "antes")}
        <button class="enlace" id="saltar">Saltar</button>
      </div>`, "s-pregunta s-calma");
    capa.querySelector(".cerrar").onclick = () => cerrar(s.volverA);
    const seguir = () => (s.pareja ? sala() : preparar());
    capa.querySelectorAll(".nivel").forEach((b) => b.onclick = () => { s.antes = +b.dataset.nivel; seguir(); });
    capa.querySelector("#saltar").onclick = seguir;
  }

  // ---------- En pareja: crear una sala o unirse con su código ----------
  const etiquetaPareja = () => `<p class="s-etiqueta">${esc(s.modo.nombre)} · ${s.minutos} min · en pareja</p>`;
  const punto = () => `<span class="punto" aria-hidden="true"></span>`;
  function sala() {
    mostrar(`
      <button class="cerrar" aria-label="Salir">✕</button>
      <div class="s-centro">
        ${etiquetaPareja()}
        <h1>En pareja</h1>
        <p>Los dos móviles hacen la misma sesión, a la vez.</p>
        <button class="boton-grande" id="crear-sala">Crear sala</button>
        <p class="suave s-o">o</p>
        <label class="campo s-unirse">¿Tu pareja ya ha creado la sala? Escribe su código
          <input id="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" placeholder="Código de 6"></label>
        <button class="boton-grande" id="unirme">Unirme</button>
        <p class="suave" id="sala-error" aria-live="polite"></p>
      </div>`, "s-pregunta s-calma");
    capa.querySelector(".cerrar").onclick = () => cerrar(s.volverA);
    capa.querySelector("#crear-sala").onclick = () => { Pareja.crear({ prog: s.modo.id, min: s.minutos, soloVoz: s.audio === "solo_voz" }, pintarSala); preparar(); };
    capa.querySelector("#unirme").onclick = () => {
      if (!Pareja.unirse(capa.querySelector("#codigo").value, pintarSala)) {
        capa.querySelector("#sala-error").textContent = "Ese código no es válido: son 6 letras o números.";
        return;
      }
      buscarSala();
    };
  }

  // Quien se une hace la sesión que eligió quien creó la sala (mismo programa y duración: mismo plan y frecuencia).
  function buscarSala() {
    mostrar(`
      <button class="cerrar" aria-label="Salir">✕</button>
      <div class="s-centro">
        <p class="s-etiqueta">En pareja</p>
        <h1>Buscando la sala…</h1>
        <p class="s-codigo">${esc(Pareja.codigo)}</p>
        <p class="suave" id="sala-estado" aria-live="polite">Conectando…</p>
      </div>`, "s-pregunta s-calma");
    capa.querySelector(".cerrar").onclick = () => cerrar(s.volverA);
    const aviso = setTimeout(() => { const e = capa.querySelector("#sala-estado"); if (e) e.textContent = "Aún no la encuentro. Comprueba el código con tu pareja."; }, 10000);
    Pareja.alCambio(() => {
      const otra = Pareja.pareja(), p = otra?.rol === "crea" && otra.voz && programaPorId(otra.prog);
      if (!p || !s) return;
      clearTimeout(aviso);
      s.modo = { id: p.id, nombre: p.nombre }; s.minutos = otra.min; s.volverA = `#programa/${p.id}`;
      s.vozSala = otra.voz;   // la voz de quien creó la sala (si aquí no está, la Voz 1)
      // "Solo voz" también lo decide la sala (cambia el horario de las frases). Vale solo para esta sesión:
      // no toca lo guardado en este móvil. "Solo sonido" sí es personal (el horario es el mismo).
      if (otra.soloVoz) s.audio = "solo_voz"; else if (s.audio === "solo_voz") s.audio = "voz_sonido";
      Pareja.alCambio(pintarSala);
      preparar();
    });
  }

  // Punto de presencia (verde = tu pareja está conectada) y, antes de empezar, una línea de estado.
  function pintarSala() {
    if (!s?.pareja) return;
    const con = Pareja.conectada(), otra = Pareja.pareja(), crea = Pareja.rol === "crea";
    // La otra persona no tiene la voz de la sala: los dos pasan a la Voz 1 (se prepara de nuevo el audio aquí).
    if (crea && otra?.voz && otra.voz !== s.voz && !s.preparando && !s.contando) { s.vozSala = otra.voz; preparar(); return; }
    capa.querySelectorAll(".punto").forEach((x) => x.classList.toggle("on", con));
    const txt = capa.querySelector("#estado-pareja span:not(.punto)");   // el texto, no el punto de presencia
    if (txt) txt.textContent = !con ? (crea ? "Esperando a tu pareja…" : "Sin conexión con tu pareja")
      : crea ? (otra?.listo && otra?.reloj ? "Tu pareja está lista" : "Tu pareja está conectada. Esperando a que esté lista…")
      : (s.listoPareja ? "Esperando a que tu pareja pulse Empezar" : "Conectado con tu pareja");
    const b = capa.querySelector("#empezar-ya");
    if (b && crea) b.disabled = !(con && otra?.listo && otra?.reloj && otra?.voz === s.voz);
  }

  function salaLista() {
    const crea = Pareja.rol === "crea";
    mostrar(`
      <button class="cerrar" aria-label="Salir">✕</button>
      <div class="s-centro">
        ${etiquetaPareja()}
        ${crea ? `<p class="suave s-codigo-tit">Código de la sala</p><p class="s-codigo">${esc(Pareja.codigo)}</p>` : `<h1>Todo listo</h1>`}
        <p class="s-pareja" id="estado-pareja">${punto()}<span></span></p>
        ${crea ? `<p class="suave s-voz">Voz de la sesión: ${esc(Plan.VOCES[s.voz] || s.voz)}${s.audio === "solo_voz" ? " · Solo voz" : ""}, igual en los dos móviles</p>`
               : `<p class="suave s-voz">Elegido por la sala: ${esc(Plan.VOCES[s.voz] || s.voz)}${s.audio === "solo_voz" ? " · Solo voz" : ""}</p>`}
        ${s.sonido?.binaural?.puntos?.length && s.sonido.audio !== "solo_voz" ? `<p class="aviso-auriculares">Para esta práctica, usa auriculares.</p>` : ""}
        <p>Busca una postura cómoda.</p>
        ${crea ? `<button class="boton-grande" id="empezar-ya" disabled>Empezar</button>`
               : `<button class="boton-grande" id="listo-ya">Estoy listo</button>`}
      </div>`, "s-pregunta s-calma");
    capa.querySelector(".cerrar").onclick = () => cerrar(s.volverA);
    if (crea) {
      Pareja.marcar({ listo: true, voz: s.voz });
      capa.querySelector("#empezar-ya").onclick = () => { Reproductor.desbloquear(); cuentaAtras(Pareja.programarInicio()); };
    } else {
      Pareja.marcar({ voz: s.voz });
      if (s.listoPareja) capa.querySelector("#listo-ya").hidden = true;
      capa.querySelector("#listo-ya").onclick = (e) => {   // este toque permite al móvil sonar al acabar la cuenta atrás
        Reproductor.desbloquear(); Pareja.marcar({ listo: true }); s.listoPareja = true; e.target.hidden = true; pintarSala();
      };
      Pareja.alInicio((at) => { if (s && s.listoPareja && !s.contando) cuentaAtras(at); });
    }
    Pareja.alCambio(pintarSala);
    pintarSala();
  }

  // Cuenta atrás de 5 s; los dos móviles arrancan en el mismo instante (at, ya en el reloj de este móvil).
  function cuentaAtras(at) {
    s.contando = true;
    mostrar(`
      <div class="s-centro">
        ${etiquetaPareja()}
        <p class="s-cuenta" id="cuenta" aria-live="polite">5</p>
        <p class="suave">Empezáis a la vez.</p>
      </div>`, "s-pregunta s-calma");
    const paso = () => {
      if (!s) return;
      const falta = at - Date.now();
      if (falta <= 2000) { sonar(Math.max(0, falta / 1000)); return; }   // el último tramo lo cuenta el reloj de audio
      const c = capa.querySelector("#cuenta"); if (c) c.textContent = Math.ceil(falta / 1000);
      setTimeout(paso, 100);
    };
    paso();
  }

  // ---------- 2. Preparar (descargar todo antes de empezar) ----------
  async function preparar() {
    const datos = await Plan.cargarDatos().catch(() => null);
    const tieneSuave = s.tipo === "modo" && !!datos?.modos[s.modo.id]?.fases?.some((f) => f.suave_omite);
    s.suave = s.antes === 1 && tieneSuave;
    mostrar(`
      <div class="s-centro">
        <p class="s-etiqueta">${esc(s.modo.nombre)} · ${s.minutos} min</p>
        <h1>Preparando el audio…</h1>
        ${s.pareja && Pareja.rol === "crea" ? `<p class="suave s-codigo-tit">Código de la sala</p><p class="s-codigo">${esc(Pareja.codigo)}</p>` : ""}
        <div class="barra"><span id="barra"></span></div>
        <p class="suave">Se guarda en el móvil para que suene sin cortes, aunque se vaya internet.</p>
      </div>`, "s-pregunta s-calma");
    try {
      // Una sola voz para toda la sesión (también "Volver al cuerpo"). Se decide aquí y ya no cambia.
      s.preparando = true;
      const voz = await Plan.fijarVoz(s.tipo, s.modo.id, s.minutos, s.pareja, s.pareja ? s.vozSala : null);
      s.voz = voz.voz;
      s.avisoVoz = voz.completa ? "" : `La ${Plan.VOCES[voz.elegida]} aún no tiene todos los audios de esta sesión: hoy suena entera con la ${Plan.VOCES[voz.voz]}.`;
      const plan = s.tipo === "programa" ? await Plan.crearPrograma(s.modo.id, s.minutos, { enPareja: s.pareja, soloVoz: s.audio === "solo_voz" })
                                         : await Plan.crear(s.modo.id, s.minutos, { suave: s.suave });
      plan.nombre = s.modo.nombre;
      const volver = await Plan.volverAlCuerpo({ ganancia: plan.gananciaVolver ?? 1 });
      s.tecnica = s.pareja ? "b" : ajustes().tecnica;   // En pareja, siempre la pista continua (se alinea con la velocidad)
      s.sonido = null;
      s.sinPregunta = !!plan.sinPregunta;    // Dormir: sin pregunta final
      s.animQuieta = plan.animQuieta;        // Observarte: el anillo se queda quieto desde la frase 25
      if (s.tipo === "programa") {   // fondo y frecuencia del programa (bloque "Sonido y ritmo")
        s.sonido = { ...plan.sonido, audio: s.audio, niveles: ganancias() };
        // audio/fondo/<programa>.mp3: si está, sustituye al fondo que genera la app. Si falta, sigue el de siempre, sin aviso.
        if (s.audio !== "solo_voz") s.sonido.mp3 = await fetch(`audio/fondo/${s.modo.id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
      }
      await Reproductor.preparar(plan, volver, s.tecnica, (p) => {
        const b = capa.querySelector("#barra"); if (b) b.style.width = Math.round(p * 100) + "%";
      }, s.sonido);
      s.preparando = false;
      if (s.pareja) salaLista(); else listo();
    } catch (e) {
      console.error(e);
      mostrar(`
        <div class="s-centro">
          <h1>No se ha podido preparar el audio</h1>
          <p>Comprueba la conexión y vuelve a intentarlo. La sesión no empieza hasta tenerlo todo.</p>
          <button class="boton-grande" id="reintentar">Volver a intentarlo</button>
          <button class="enlace" id="salir">Salir</button>
        </div>`, "s-pregunta s-calma");
      capa.querySelector("#reintentar").onclick = preparar;
      capa.querySelector("#salir").onclick = () => cerrar(s.volverA);
    }
  }

  // Qué voz va a sonar (la que de verdad se ha preparado, que puede no ser la elegida si le faltan audios).
  const vozQueSuena = () => (s.voz && s.audio !== "solo_sonido" ? `<p class="suave">Voz: ${esc(Plan.VOCES[s.voz] || "")} · ${esc(Plan.DESCRIPCION[s.voz] || "")}</p>` : "");

  function listo() {
    mostrar(`
      <button class="cerrar" aria-label="Salir">✕</button>
      <div class="s-centro">
        <p class="s-etiqueta">${esc(s.modo.nombre)} · ${s.minutos} min</p>
        <h1>Todo listo</h1>
        ${s.suave ? `<p>Hoy haremos una versión más suave.</p>` : ""}
        ${s.avisoVoz ? `<p class="suave">${esc(s.avisoVoz)}</p>` : ""}
        ${vozQueSuena()}
        ${s.sonido?.binaural?.puntos?.length && s.sonido.audio !== "solo_voz" ? `<p class="aviso-auriculares">Para esta práctica, usa auriculares.</p>` : ""}
        <p>Busca una postura cómoda.</p>
        <button class="boton-grande" id="empezar-ya">Empezar</button>
      </div>`, "s-pregunta s-calma");
    capa.querySelector(".cerrar").onclick = () => cerrar(s.volverA);
    capa.querySelector("#empezar-ya").onclick = () => sonar();   // el toque permite al móvil sonar
  }

  // ---------- Volumen de voz, fondo y frecuencia (se recuerda para la próxima vez) ----------
  // Deslizador de 0 a 100; en 70 suena al nivel previsto. Cada capa tiene su botón de silencio.
  const NIVELES = { voz: 70, fondo: 70, bin: 70, vozMudo: false, fondoMudo: false, binMudo: false };
  const niveles = () => ({ ...NIVELES, ...Almacen.leer("niveles", {}) });
  const ganancia = (n, c) => (n[c + "Mudo"] ? 0 : Math.pow(n[c] / 70, 2));
  const ganancias = () => { const n = niveles(); return { voz: ganancia(n, "voz"), fondo: ganancia(n, "fondo"), bin: ganancia(n, "bin") }; };

  function panelSonido() {
    const n = niveles(), so = s.sonido;
    const filas = [];
    if (!so || so.audio !== "solo_sonido") filas.push(["voz", "Voz", ""]);
    if (so && so.audio !== "solo_voz") {
      filas.push(["fondo", so.fondo === "tono" ? "Tono suave" : "Sonido de fondo", ""]);
      if (so.binaural?.puntos?.length) filas.push(["bin", "Frecuencia binaural", "Solo se nota con auriculares."]);
    }
    return `<div class="s-panel" id="panel-sonido" hidden>
      ${filas.map(([c, nombre, nota]) => `
        <div class="s-fila">
          <label for="nivel-${c}">${nombre}${nota ? `<small>${nota}</small>` : ""}</label>
          <div class="s-ajuste">
            <input type="range" id="nivel-${c}" data-capa="${c}" min="0" max="100" value="${n[c]}">
            <button class="s-mudo" data-capa="${c}" data-mudo="${n[c + "Mudo"]}">${n[c + "Mudo"] ? "Activar sonido" : "Silenciar"}</button>
          </div>
        </div>`).join("")}
      <button class="s-boton" id="cerrar-sonido">Listo</button>
    </div>`;
  }
  function conectarPanel() {
    const panel = capa.querySelector("#panel-sonido");
    capa.querySelector("#abrir-sonido").onclick = () => { panel.hidden = !panel.hidden; };
    capa.querySelector("#cerrar-sonido").onclick = () => { panel.hidden = true; };
    const aplicar = (c) => { const n = niveles(); Reproductor.nivel(c, ganancia(n, c)); };
    panel.querySelectorAll("input[type=range]").forEach((r) => r.oninput = () => {
      const c = r.dataset.capa; Almacen.guardar("niveles", { ...niveles(), [c]: +r.value }); aplicar(c);
    });
    panel.querySelectorAll(".s-mudo").forEach((b) => b.onclick = () => {
      const c = b.dataset.capa, mudo = !niveles()[c + "Mudo"];
      Almacen.guardar("niveles", { ...niveles(), [c + "Mudo"]: mudo });
      b.dataset.mudo = mudo; b.textContent = mudo ? "Activar sonido" : "Silenciar";   // el texto dice siempre lo que hace el botón
      aplicar(c);
    });
  }

  // ---------- 3. La sesión ----------
  // Pantalla de un programa durante la sesión (escena.js). Mismos botones e ids que la de siempre.
  const PAUSA_SVG = `<svg viewBox="0 0 24 24"><path class="i-pausa" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5l11 7-11 7z"/></svg>`;
  function pantallaPrograma() {
    const p = Escena.porId(s.modo.id);
    return `${Escena.fondo(s.modo.id)}
      <div class="esc-arriba">
        <span class="esc-hueco"></span>
        <span class="esc-tag">${esc(p.tag)}${s.pareja ? ` ${punto()}` : ""}</span>
        <button class="esc-redondo" id="abrir-sonido" aria-label="Sonido"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg></button>
      </div>
      ${panelSonido()}
      <div class="esc-centro">
        ${Escena.respiracion(s.modo.id)}
        <p class="esc-fase" id="fase" aria-live="off">&nbsp;</p>
        <p class="esc-tiempo" id="tiempo" aria-label="Tiempo que queda"></p>
        <button class="seguir-grande" id="seguir-grande" hidden>Seguir</button>
      </div>
      <div class="esc-tarjeta esc-controles">
        <div class="esc-progreso" aria-hidden="true"><span id="progreso"></span></div>
        <div class="esc-botones">
          <button class="esc-pausa" id="pausa" aria-label="Pausa">${PAUSA_SVG}</button>
          <button class="esc-boton" id="volver">Volver al cuerpo</button>
          <button class="esc-boton esc-terminar" id="terminar" aria-live="polite">Terminar</button>
        </div>
      </div>`;
  }
  const conEscena = () => s.tipo === "programa" && !!Escena.porId(s.modo.id);

  function sonar(retraso = 0) {
    if (conEscena()) mostrar(pantallaPrograma(), "esc esc-durante");
    else mostrar(`
      <button class="s-sonido" id="abrir-sonido">Sonido</button>
      ${panelSonido()}
      <p class="s-etiqueta">${esc(s.modo.nombre)}${s.pareja ? ` ${punto()}` : ""}</p>
      <div class="respira" aria-hidden="true"><div class="circulo" id="circulo"></div></div>
      <p class="s-fase" id="fase" aria-live="off">&nbsp;</p>
      <p class="s-tiempo" id="tiempo" aria-label="Tiempo que queda"></p>
      <button class="seguir-grande" id="seguir-grande" hidden>Seguir</button>
      <div class="s-controles">
        <button class="s-boton" id="volver">Volver al cuerpo</button>
        <button class="s-pausa" id="pausa" aria-label="Pausa">
          <svg viewBox="0 0 24 24"><path class="i-pausa" d="M8 5v14M16 5v14"/><path class="i-play" d="M8 5l11 7-11 7z"/></svg>
        </button>
        <button class="s-boton s-terminar" id="terminar" aria-live="polite">Terminar</button>
      </div>`, "s-oscura");
    conectarPanel();
    capa.querySelector("#pausa").onclick = () => Reproductor.estado === "pausa" ? Reproductor.seguir() : Reproductor.pausar();
    capa.querySelector("#seguir-grande").onclick = (e) => { e.target.hidden = true; Reproductor.recuperar(); };
    capa.querySelector("#volver").onclick = () => Reproductor.volverAlCuerpo();
    const fin = (completa) => (conEscena() ? terminado(completa) : s.sinPregunta ? terminarCallado(completa) : despues(completa));
    // Terminar pide confirmación: el primer toque solo avisa; un segundo toque en 4 s termina. Si no, vuelve a "Terminar".
    const terminar = capa.querySelector("#terminar");
    let confirmar = null;
    terminar.onclick = async () => {
      if (!confirmar) {
        terminar.textContent = "Toca otra vez para terminar"; terminar.classList.add("confirmar");
        confirmar = setTimeout(() => { confirmar = null; terminar.textContent = "Terminar"; terminar.classList.remove("confirmar"); }, 4000);
        return;
      }
      clearTimeout(confirmar); confirmar = null;
      await anim?.salir(); fin(false);
    };
    s.inicio = Date.now();
    Reproductor.empezar(() => fin(true), pintarEstado, retraso);
    if (s.pareja) { Pareja.empezarSesion(); Pareja.alCambio(pintarSala); pintarSala(); }
    anim = conEscena() ? salidaEscena() : s.tipo === "programa" ? Animacion.montar(capa, s.modo.id, Reproductor.relojRespiracion, { quietaDesde: s.animQuieta }) : null;
    mantenerPantalla();
    pintarEstado();
    animar();
  }

  function pintarEstado() {
    if (!s) return;
    const pausa = Reproductor.estado === "pausa";
    capa.classList.toggle("pausada", pausa);
    const b = capa.querySelector("#pausa");
    if (b) b.setAttribute("aria-label", pausa ? "Seguir" : "Pausa");
  }

  function animar() {
    const circulo = capa.querySelector("#circulo"), fase = capa.querySelector("#fase"), tiempo = capa.querySelector("#tiempo");
    const svg = capa.querySelector(".esc-respira"), barra = capa.querySelector("#progreso");
    const mover = svg ? Escena.montarRespiracion(svg, s.modo.id) : null, vivo = circulo || svg;
    const paso = () => {
      if (!s || !vivo.isConnected) return;
      const reloj = Reproductor.relojRespiracion(), r = Plan.respiracion(reloj), pos = Reproductor.posicion();
      if (mover) {   // Observarte: el anillo se ensancha despacio hasta la frase 25 y ahí se queda quieto
        mover(reloj, r, s.animQuieta ? Math.min(1, Math.max(0, pos) / s.animQuieta) : 0);
        if (barra) barra.style.transform = `scaleX(${Math.min(1, Math.max(0, pos / Reproductor.total)).toFixed(4)})`;
      } else {
        anim?.cuadro(reloj, r.tam, Reproductor.total - pos, pos);
        circulo.style.transform = `scale(${0.55 + 0.45 * r.tam})`;
      }
      const volviendo = Reproductor.enVolver();
      const retomando = Reproductor.retomando();
      fase.classList.toggle("tenue", retomando);
      fase.textContent = Reproductor.estado === "pausa" ? "En pausa" : retomando ? "Retomando…" : volviendo ? "Volviendo al cuerpo"
        : mover ? Escena.textoFase(s.modo.id, r.fase) : (r.fase === "inhala" ? "Toma aire" : "Suelta el aire");
      tiempo.textContent = mmss(Reproductor.total - pos);
      dibujo = requestAnimationFrame(paso);
    };
    dibujo = requestAnimationFrame(paso);
  }

  // ---------- Pantalla encendida y vuelta a la app ----------
  async function mantenerPantalla() {
    try { if ("wakeLock" in navigator && !document.hidden) bloqueo = await navigator.wakeLock.request("screen"); } catch {}
  }
  function soltarPantalla() { try { bloqueo?.release(); } catch {} bloqueo = null; }

  document.addEventListener("visibilitychange", () => {
    if (!s || document.hidden || Reproductor.estado === "parado") return;
    mantenerPantalla();   // el móvil lo suelta al bloquear: se vuelve a pedir
    const seguir = capa.querySelector("#seguir-grande");
    if (seguir) seguir.hidden = !Reproductor.cortado();
  });

  // Fundido de la respiración al pulsar Terminar (como hacía la animación de fondo).
  function salidaEscena() {
    return { cuadro() {}, quitar() {},
      salir: () => new Promise((ok) => { capa.classList.add("esc-saliendo"); setTimeout(ok, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 700); }) };
  }

  // ---------- 4. Al terminar un programa ----------
  // La sesión se apunta en el diario al llegar aquí. "Anotar cómo estoy" abre la pregunta de siempre y completa esa misma entrada.
  // Dormir (sin pregunta final): solo el botón para volver; la pantalla ya puede apagarse.
  function terminado(completa) {
    if (!s) return;
    s.completa = completa;
    cancelAnimationFrame(dibujo); anim?.quitar(); anim = null;
    Reproductor.parar(); soltarPantalla(); Pareja.salir();
    s.medida = Reproductor.medida();
    registrar("");
    const p = Escena.porId(s.modo.id);
    mostrar(`${Escena.fondo(s.modo.id)}
      <div class="esc-fin">
        <div class="esc-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
        <p class="esc-frase-fin">${esc(p.end)}</p>
      </div>
      <div class="esc-pie">
        <button class="esc-empezar" id="fin-volver">Volver a Explorar</button>
        ${s.sinPregunta ? "" : `<button class="esc-enlace" id="fin-anotar">Anotar cómo estoy</button>`}
      </div>`, "esc esc-terminado");
    capa.querySelector("#fin-volver").onclick = () => cerrar("#explorar");
    capa.querySelector("#fin-anotar")?.addEventListener("click", preguntaDespues);
  }

  // ---------- 4. Dormir: sin pregunta final. Se apunta en el diario y se vuelve a Inicio (la pantalla ya puede apagarse). ----------
  function terminarCallado(completa) {
    if (!s) return;
    s.completa = completa;
    cancelAnimationFrame(dibujo); anim?.quitar(); anim = null;
    Reproductor.parar(); soltarPantalla(); Pareja.salir();
    s.medida = Reproductor.medida();
    registrar("");
    cerrar("#inicio");
  }

  // ---------- 4. ¿Y ahora? ----------
  function despues(completa) {
    if (!s) return;
    s.completa = completa;
    cancelAnimationFrame(dibujo); anim?.quitar(); anim = null;
    Reproductor.parar(); soltarPantalla(); Pareja.salir();
    s.medida = Reproductor.medida();
    preguntaDespues();
  }
  function preguntaDespues() {
    mostrar(`
      <div class="s-centro">
        <h1>¿Y ahora, cómo estás?</h1>
        ${ESCALA("¿Y ahora, cómo estás?", "despues")}
        <label class="campo nota">Si quieres, escribe una nota
          <textarea id="nota" rows="3" maxlength="500" placeholder="Solo se guarda en este móvil"></textarea></label>
        <button class="boton-grande" id="guardar">Guardar</button>
      </div>`, "s-pregunta s-calma");
    capa.querySelectorAll(".nivel").forEach((b) => b.onclick = () => {
      s.despues = +b.dataset.nivel;
      capa.querySelectorAll(".nivel").forEach((x) => x.toggleAttribute("aria-pressed", x === b));
    });
    capa.querySelector("#guardar").onclick = guardar;
  }

  function registrar(nota) {
    const minutosReales = Math.round((Date.now() - s.inicio) / 60000);
    if (minutosReales >= 1 || s.completa) {
      s.fechaRegistro = s.fechaRegistro || Date.now();
      Almacen.guardar("registro", [...registro().filter((r) => r.fecha !== s.fechaRegistro), {
        fecha: s.fechaRegistro, modo: s.modo.id, min: s.minutos, antes: s.antes, despues: s.despues, nota, suave: s.suave || undefined,
      }].slice(-500));
    }
    if (s.medida && !s.pruebaGuardada) {
      s.pruebaGuardada = true;
      Almacen.guardar("prueba", { fecha: Date.now(), tecnica: s.tecnica, minutos: minutosReales, completa: s.completa, ...s.medida });
    }
  }

  function guardar() {
    registrar(capa.querySelector("#nota").value.trim());
    mostrar(`
      <div class="s-centro">
        <h1>Gracias por darte este tiempo</h1>
        <button class="boton-grande" id="fin">Ver mi diario</button>
      </div>`, "s-pregunta s-calma");
    capa.querySelector("#fin").onclick = () => cerrar("#diario");
  }

  return { abrir, abrirPrograma };
})();

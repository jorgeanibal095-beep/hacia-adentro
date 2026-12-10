// Arranque y navegación entre pantallas (por la parte "#..." de la dirección).
(() => {
  const pantalla = document.getElementById("pantalla");

  function mostrar() {
    const [ruta, param] = (location.hash.slice(1) || "inicio").split("/");
    const html = { inicio: Pantallas.inicio, sesiones: Pantallas.sesiones, explorar: Pantallas.explorar, diario: Pantallas.diario,
                   ajustes: Pantallas.ajustes, voces: Pantallas.voces, modo: () => Pantallas.modo(param), programa: () => Pantallas.programa(param) }[ruta] || Pantallas.inicio;
    pantalla.innerHTML = html();
    pantalla.scrollTop = 0; window.scrollTo(0, 0);
    // Pantalla de un programa: a pantalla completa, sin la barra de abajo (escena.js)
    const escena = ruta === "programa" && !!pantalla.querySelector(".esc-antes");
    document.body.classList.toggle("en-escena", escena);
    if (escena) Escena.comprobarSonido(param);
    const activa = ["explorar", "diario"].includes(ruta) ? ruta : (["programa", "modo", "sesiones"].includes(ruta) ? "explorar" : "inicio");
    document.querySelectorAll(".pestanas a").forEach((a) =>
      a.toggleAttribute("aria-current", a.dataset.pestana === activa));
    if (ruta === "ajustes") conectarAjustes();
    if (ruta === "voces") conectarVoces();
    else pararVoces();
    const empezarProg = document.getElementById("empezar-programa");
    if (empezarProg) empezarProg.onclick = () => {
      const valor = (n) => document.querySelector(`input[name="${n}"]:checked`)?.value;
      const eleccion = { dur: +valor("dur"), audio: valor("audio"), forma: valor("forma") };
      Almacen.guardar("eleccion", eleccion);   // se recuerda para la próxima vez
      Sesion.abrirPrograma(empezarProg.dataset.programa, eleccion.dur, eleccion);
    };
    const empezar = document.getElementById("empezar");
    if (empezar) empezar.onclick = () => {
      const dur = document.querySelector('input[name="dur"]:checked')?.value || modoPorId(empezar.dataset.modo).min[0];
      Sesion.abrir(empezar.dataset.modo, +dur);
    };
  }

  function conectarAjustes() {
    document.getElementById("aj-tema").onchange = (e) => { guardarAjuste("tema", e.target.value); Tema.aplicar(); };
    document.getElementById("aj-tecnica").onchange = (e) => guardarAjuste("tecnica", e.target.value);
    document.getElementById("aj-anim").onchange = (e) => guardarAjuste("animaciones", e.target.checked);
    // Voz Carmen (privada): entrar descarga sus audios a este móvil; cerrar sesión los borra. Luego se repinta Ajustes.
    const vpEstado = document.getElementById("vp-estado"), repintar = () => window.dispatchEvent(new HashChangeEvent("hashchange"));
    const vpForm = document.getElementById("vp-form");
    if (vpForm) vpForm.onsubmit = async (ev) => {
      ev.preventDefault();
      const boton = document.getElementById("vp-entrar"); boton.disabled = true; vpEstado.textContent = "Entrando…";
      try {
        await VozPrivada.entrar(document.getElementById("vp-correo").value.trim(), document.getElementById("vp-clave").value,
          (n, total) => { vpEstado.textContent = `Descargando la voz… ${Math.round((100 * n) / total)} %`; });
        guardarAjuste("vozGuia", VozPrivada.VOZ);
        repintar();
      } catch (e) { vpEstado.textContent = e.message; boton.disabled = false; }
    };
    const vpSalir = document.getElementById("vp-salir");
    if (vpSalir) vpSalir.onclick = async () => { await VozPrivada.salir(); repintar(); };
    // Versión (el nombre de la copia guardada en el móvil). Tocarla 5 veces seguidas muestra la prueba con pantalla bloqueada.
    const version = document.getElementById("version-app");
    caches.keys().then((ks) => { const v = ks.find((k) => k.startsWith("ha-v")); if (v) version.textContent = `Hacia adentro · ${v.slice(3)}`; }).catch(() => {});
    let toques = 0, olvido = null;
    version.onclick = () => {
      clearTimeout(olvido); olvido = setTimeout(() => { toques = 0; }, 2000);
      if (++toques >= 5) { toques = 0; document.getElementById("zona-prueba").hidden = false; }
    };
    // La voz nueva vale para la próxima sesión. Si aún le faltan audios, se avisa en una línea.
    const avisoVoz = async (id) => {
      const completa = await Plan.vozCompleta(id).catch(() => true);
      const p = document.getElementById("aj-voz-aviso");
      if (p && Plan.vozElegida() === id) p.textContent = completa ? "" :
        `La ${Plan.VOCES[id]} aún no tiene todos los audios. Hasta que los tenga, las sesiones sonarán enteras con la Voz 1.`;
    };
    document.querySelectorAll('input[name="aj-voz"]').forEach((r) => r.onchange = () => { guardarAjuste("vozGuia", r.value); avisoVoz(r.value); });
    avisoVoz(Plan.vozElegida());
    document.querySelectorAll(".voz-probar").forEach((b) => b.onclick = () => {
      const ya = b.classList.contains("sonando");
      pararVoces();
      if (!ya) sonarVoz(muestra(b.dataset.voz));
    });
    document.getElementById("aj-tiempo").onchange = async (e) => {
      guardarAjuste("usarTiempo", e.target.checked);
      Almacen.guardar("tiempo", null);
      if (e.target.checked) await Tema.actualizarTiempo();
      Tema.aplicar();
    };
  }

  // ---------- Probar voces: un único reproductor; "Escuchar todas" las encadena con 1,5 s entre una y otra ----------
  const voz = new Audio();
  let colaVoces = [], esperaVoz = null;
  // Muestra corta de cada voz de la guía: audio/probar_voces/guia_<voz>.mp3
  const muestra = (id) => ({ id, nombre: Plan.VOCES[id], archivo: `audio/probar_voces/guia_${id}.mp3` });
  const marcar = (id) => document.querySelectorAll(".voces li, .voz-probar").forEach((x) => {
    x.classList.toggle("sonando", x.dataset.voz === id);
    if (x.classList.contains("voz-probar")) x.textContent = x.dataset.voz === id ? "Parar" : "Probar";
  });
  function pararVoces() {
    colaVoces = []; clearTimeout(esperaVoz); voz.pause();
    marcar(null);
  }
  function sonarVoz(v) {
    marcar(v.id);
    voz.src = v.archivo; voz.play().catch(() => {});
  }
  voz.onended = () => {
    marcar(null);
    if (colaVoces.length) esperaVoz = setTimeout(() => sonarVoz(colaVoces.shift()), 1500);
  };
  function conectarVoces() {
    const ul = document.getElementById("voces-lista");
    const lista = Object.keys(Plan.VOCES).map(muestra);
    ul.innerHTML = lista.map((v) => `<li data-voz="${v.id}"><button class="voz-boton" data-voz="${v.id}">
      <span class="voz-nombre">${v.nombre}</span><small>${Plan.DESCRIPCION[v.id]}</small></button></li>`).join("");
    ul.querySelectorAll(".voz-boton").forEach((b) => b.onclick = () => { pararVoces(); sonarVoz(lista.find((v) => v.id === b.dataset.voz)); });
    document.getElementById("voces-todas").onclick = () => { pararVoces(); colaVoces = lista.slice(1); sonarVoz(lista[0]); };
  }

  window.addEventListener("hashchange", mostrar);
  VozPrivada.revisar();   // si el navegador borró la voz privada, se vuelve a la Voz 1
  window.addEventListener("cambio-tema", () => { if (!location.hash || location.hash === "#inicio") mostrar(); });
  Tema.iniciar();
  mostrar();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();

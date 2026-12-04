// Tema según la hora local y (si la persona lo permite) el tiempo de Open-Meteo (gratis, sin clave).
const Tema = (() => {
  const NOMBRES = { manana: "Mañana", dia: "Día con sol", nublado: "Lluvia o nublado", tarde: "Tarde", noche: "Noche" };
  const COLOR_BARRA = { manana: "#FBF1DF", dia: "#FFF6E0", nublado: "#DDE3EC", tarde: "#F6D9C6", noche: "#14163A" };

  function porHora(h = new Date().getHours()) {
    if (h >= 6 && h < 11) return "manana";
    if (h >= 11 && h < 17) return "dia";
    if (h >= 17 && h < 20) return "tarde";
    return "noche";
  }

  // Códigos de tiempo de Open-Meteo: 0-1 despejado, 2 algo de nubes, 3+ cubierto, niebla, lluvia, nieve, tormenta.
  const esGris = (codigo) => codigo >= 3;

  function elegir(tiempo) {
    const forzado = ajustes().tema;
    if (forzado !== "auto") return { tema: forzado, sol: false };
    const base = porHora();
    if (!tiempo || base === "noche") return { tema: base, sol: false };
    if (esGris(tiempo.codigo)) return { tema: "nublado", sol: false };
    return { tema: base, sol: tiempo.codigo <= 1 };
  }

  function aplicar() {
    const { tema, sol } = elegir(Almacen.leer("tiempo", null)?.datos);
    const cambia = document.body.dataset.tema !== tema;
    document.body.dataset.tema = tema;
    if (cambia) window.dispatchEvent(new Event("cambio-tema"));   // la pantalla de inicio actualiza su sugerencia
    document.body.dataset.sol = sol ? "1" : "0";
    document.querySelector('meta[name="theme-color"]').content = COLOR_BARRA[tema];
    return tema;
  }

  // Pide el tiempo como mucho cada 30 min. Si no hay permiso o internet, se queda con la hora.
  async function actualizarTiempo() {
    if (!ajustes().usarTiempo || !("geolocation" in navigator)) return;
    const guardado = Almacen.leer("tiempo", null);
    if (guardado && Date.now() - guardado.hora < 30 * 60 * 1000) return;
    try {
      const pos = await new Promise((ok, mal) =>
        navigator.geolocation.getCurrentPosition(ok, mal, { maximumAge: 3 * 3600e3, timeout: 10000, enableHighAccuracy: false }));
      // Ubicación aproximada: se redondea a ~10 km y no se guarda.
      const lat = pos.coords.latitude.toFixed(1), lon = pos.coords.longitude.toFixed(1);
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code`);
      const j = await r.json();
      Almacen.guardar("tiempo", { hora: Date.now(), datos: { codigo: j.current.weather_code } });
      aplicar();
    } catch { /* sin permiso o sin conexión: tema solo por hora */ }
  }

  function iniciar() {
    aplicar();
    actualizarTiempo();
    setInterval(() => { aplicar(); actualizarTiempo(); }, 5 * 60 * 1000);   // revisa cada 5 min
  }

  return { iniciar, aplicar, actualizarTiempo, porHora, NOMBRES };
})();

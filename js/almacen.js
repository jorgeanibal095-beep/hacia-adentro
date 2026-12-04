// Guardado SOLO en este móvil (localStorage). Nada de esto sale del teléfono.
const Almacen = {
  leer(clave, porDefecto) {
    try {
      const v = localStorage.getItem("ha_" + clave);
      return v === null ? porDefecto : JSON.parse(v);
    } catch { return porDefecto; }
  },
  guardar(clave, valor) {
    try { localStorage.setItem("ha_" + clave, JSON.stringify(valor)); } catch { /* modo privado: se ignora */ }
  },
};

const AJUSTES_INICIALES = {
  tema: "auto",          // auto | manana | dia | nublado | tarde | noche
  usarTiempo: false,     // ¿consultar el tiempo con la ubicación aproximada?
  susurro: true,         // frases de cierre suaves
  tecnica: "b",          // forma de reproducir: "a" mezclador de audio, "b" pista continua (se elige tras probar en el móvil)
  vozGuia: "espana_chica",
  animaciones: true,       // animación suave de fondo en cada programa   // carpeta en audio/voces/ (Ajustes → Voz de la guía)
  volVoz: 0.9, volFrecuencia: 0.35, voz: true, frecuencia: true, tono: 432,
};
const ajustes = () => ({ ...AJUSTES_INICIALES, ...Almacen.leer("ajustes", {}) });
const guardarAjuste = (clave, valor) => Almacen.guardar("ajustes", { ...ajustes(), [clave]: valor });

// Registro de sesiones: [{fecha, modo, min, antes, despues, nota}]
const registro = () => Almacen.leer("registro", []);

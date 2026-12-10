// Voz 6 (Carmen), privada: sus audios NO están en la web pública.
// Están en un bucket PRIVADO de Supabase ("carmen") que solo pueden leer las cuentas con sesión (dos personas;
// el registro público está desactivado en Supabase). Al entrar una vez, se descargan todos y se guardan en una
// caché aparte de este móvil ("ha-carmen"); después suenan sin conexión. El service worker los sirve desde ahí.
// No se guarda ninguna contraseña ni token: tras la descarga se cierra la sesión en Supabase.
// "Cerrar sesión" aquí borra esa caché y la app vuelve a la Voz 1. Sin la caché, nunca falta voz: suena la Voz 1.
const VozPrivada = (() => {
  const SUPABASE = "https://snilrbxelxzeyztlxfjr.supabase.co";   // el mismo proyecto que el modo En pareja
  const CLAVE = "sb_publishable_qoE-YQxhwD3_o6N3aMZTyw_29R5ZfrW";   // clave PÚBLICA (publishable), la misma de pareja.js
  const BUCKET = "carmen", CACHE = "ha-carmen", VOZ = "carmen";
  const ruta = (rel) => new URL(rel, document.baseURI).href;      // misma dirección que pide el reproductor

  const estado = () => Almacen.leer("vozPrivada", null);          // { email, audios, fecha } o null
  const activa = () => !!estado();

  async function entrar(email, clave, alAvanzar = () => {}) {
    // 1. Iniciar sesión (Supabase Auth, correo y contraseña)
    const r = await fetch(`${SUPABASE}/auth/v1/token?grant_type=password`, {
      method: "POST", headers: { apikey: CLAVE, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: clave }),
    }).catch(() => null);
    if (!r) throw new Error("Sin conexión. Prueba otra vez con internet.");
    if (!r.ok) throw new Error(r.status === 400 ? "Correo o contraseña incorrectos." : "No se ha podido entrar ahora. Prueba más tarde.");
    const { access_token: token } = await r.json();
    const cab = { apikey: CLAVE, Authorization: `Bearer ${token}` };
    const bajar = (rel) => fetch(`${SUPABASE}/storage/v1/object/authenticated/${BUCKET}/${rel}`, { headers: cab });
    try {
      // 2. Descargar el índice y cada audio, y guardarlos en la caché privada de este móvil
      const ri = await bajar("indice.json");
      if (!ri.ok) throw new Error("La cuenta no tiene acceso a la voz.");
      const textoIndice = await ri.text(), indice = JSON.parse(textoIndice);
      const archivos = Object.values(indice).filter((v) => v && typeof v === "object")
        .flatMap((frases) => Object.values(frases).map((f) => f.archivo));
      await caches.delete(CACHE);
      const cache = await caches.open(CACHE);
      const total = archivos.length + 1;
      let hechos = 0;
      const uno = async (rel, destino) => {
        const resp = await bajar(rel.split("?")[0]);
        if (!resp.ok) throw new Error("Falta un audio de la voz en el servidor.");
        await cache.put(ruta(destino), new Response(await resp.blob(), { headers: { "Content-Type": "audio/mpeg" } }));
        alAvanzar(++hechos, total);
      };
      for (let i = 0; i < archivos.length; i += 6)                  // de 6 en 6
        await Promise.all(archivos.slice(i, i + 6).map((a) => uno(a, `audio/voces/${VOZ}/${a}`)));
      await uno("guia_carmen.mp3", "audio/probar_voces/guia_carmen.mp3").catch(() => alAvanzar(++hechos, total));   // la muestra es opcional
      // El índice, lo último: si algo falla antes, no queda una voz a medias
      await cache.put(ruta(`audio/voces/${VOZ}/indice.json`), new Response(textoIndice, { headers: { "Content-Type": "application/json" } }));
      Almacen.guardar("vozPrivada", { email, audios: archivos.length, fecha: Date.now() });
    } catch (e) {
      await caches.delete(CACHE);
      throw e.message ? e : new Error("No se ha podido descargar la voz.");
    } finally {
      // 3. Cerrar la sesión en Supabase: el móvil ya tiene los audios y no guarda ningún token
      fetch(`${SUPABASE}/auth/v1/logout?scope=local`, { method: "POST", headers: cab }).catch(() => {});
    }
  }

  async function salir() {
    await caches.delete(CACHE).catch(() => {});
    Almacen.guardar("vozPrivada", null);
    if (ajustes().vozGuia === VOZ) guardarAjuste("vozGuia", "espana_chica");
  }

  // Si la caché se borró por fuera (el navegador libera espacio), se olvida la marca y vuelve la Voz 1.
  async function revisar() {
    if (!activa()) return false;
    const ok = await caches.open(CACHE).then((c) => c.match(ruta(`audio/voces/${VOZ}/indice.json`))).catch(() => null);
    if (!ok) await salir();
    return !!ok;
  }

  return { VOZ, activa, estado, entrar, salir, revisar };
})();

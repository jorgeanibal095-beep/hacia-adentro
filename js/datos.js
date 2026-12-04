// Catálogo de modos que ve la persona. El orden de frases de cada modo está en audio/modos.json.
const MODOS = [
  { id: "ancla", nombre: "Ancla", min: [5], grupo: "solo", icono: "ola",
    texto: "Respiración lenta para el estrés del momento." },
  { id: "presencia", nombre: "Presencia", min: [3], grupo: "solo", icono: "punto",
    texto: "Un minuto para volver al aquí y ahora." },
  { id: "soltar_dormir", nombre: "Soltar y dormir", min: [15, 20], grupo: "solo", icono: "luna",
    texto: "Repaso del cuerpo para descansar." },
  { id: "sesion_completa", nombre: "Sesión completa", min: [20, 30, 45], grupo: "solo", icono: "flor",
    texto: "Respirar, cuerpo, mente, gratitud y sentido." },
  { id: "respirar_juntos", nombre: "Respirar juntos", min: [10], grupo: "pareja", icono: "dos",
    texto: "El mismo ritmo en los dos móviles." },
  { id: "gratitud_juntos", nombre: "Gratitud juntos", min: [10], grupo: "pareja", icono: "corazon",
    texto: "Cogidos de la mano, cada uno en silencio." },
  { id: "mirarse", nombre: "Mirarse en silencio", min: [5], grupo: "pareja", icono: "ojos",
    texto: "La voz solo guía el inicio y el final." },
  { id: "volver_conectar", nombre: "Volver a conectar", min: [15], grupo: "pareja", icono: "manos",
    texto: "Después de un mal día. Calma primero, cercanía después." },
];

const modoPorId = (id) => MODOS.find((m) => m.id === id);

// Pequeños dibujos propios para las tarjetas (trazos simples).
const ICONOS = {
  ola: '<path d="M3 14c3 0 3-3 6-3s3 3 6 3 3-3 6-3"/><path d="M3 18c3 0 3-3 6-3s3 3 6 3 3-3 6-3" opacity=".5"/>',
  punto: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" opacity=".5"/>',
  luna: '<path d="M16 4a8 8 0 1 0 4 12 7 7 0 0 1-4-12z"/>',
  flor: '<circle cx="12" cy="12" r="2.5"/><path d="M12 3c2 3 2 5 0 7-2-2-2-4 0-7zM12 21c-2-3-2-5 0-7 2 2 2 4 0 7zM3 12c3-2 5-2 7 0-2 2-4 2-7 0zM21 12c-3 2-5 2-7 0 2-2 4-2 7 0z"/>',
  dos: '<circle cx="8.5" cy="12" r="5"/><circle cx="15.5" cy="12" r="5"/>',
  corazon: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  ojos: '<path d="M2 12s3-5 10-5 10 5 10 5-3 5-10 5S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>',
  manos: '<path d="M7 13c-2-2-2-5 0-7l5 5 5-5c2 2 2 5 0 7l-5 5z"/>',
};
const icono = (n) => `<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n] || ""}</svg>`;

// ===== Programas (pantalla Explorar). El texto de cada uno está en audio/programas.json (de guiones/guiones.md). =====
const PROGRAMAS = [
  { id: "estres", num: 1, nombre: "Soltar el estrés", icono: "ola", color: "agua",
    texto: "Respiración lenta y el cuerpo, poco a poco, más suelto." },
  { id: "ansiedad", num: 2, nombre: "Ansiedad", icono: "hoja", color: "salvia",
    texto: "Apoyarte en el cuerpo y dar espacio a lo que sientes." },
  { id: "concentracion", num: 3, nombre: "Concentración", icono: "punto", color: "cielo",
    texto: "Entrenar la atención y elegir tu primer paso." },
  { id: "dormir", num: 4, nombre: "Dormir", icono: "luna", color: "noche",
    texto: "Relajar el cuerpo y soltar el día. Termina en silencio." },
  { id: "gratitud", num: 5, nombre: "Gratitud y felicidad", icono: "sol", color: "miel",
    texto: "Mirar con calma lo que sí hay en tu vida." },
  { id: "juntos", num: 6, nombre: "Juntos", icono: "dos", color: "rosa", pareja: true,
    texto: "Para los dos, cada uno con su móvil y sus auriculares." },
  { id: "observarte", num: 7, nombre: "Observarte", icono: "anillo", color: "lavanda",
    texto: "Mirar lo que aparece por dentro, sin cambiar nada." },
];
const programaPorId = (id) => PROGRAMAS.find((p) => p.id === id);
ICONOS.anillo = '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5" opacity=".45"/>';
ICONOS.hoja = '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l8-8"/>';
ICONOS.sol = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>';


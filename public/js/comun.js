'use strict';

// Utilidades compartidas por el panel y el editor.
const Comun = (() => {
  /** Llama a la API JSON. Lanza un Error con el mensaje del servidor si falla. */
  async function api(ruta, { metodo = 'GET', cuerpo } = {}) {
    const res = await fetch(ruta, {
      method: metodo,
      headers: cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      credentials: 'same-origin',
    });
    if (res.status === 401) { location.href = '/ingresar'; throw new Error('Sesión cerrada.'); }
    const datos = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new Error((datos && datos.error) || `Error ${res.status}`);
    return datos;
  }

  /** Color estable para cada usuario (según su id). */
  function color(id) {
    let h = 0;
    for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h} 65% 45%)`;
  }

  function iniciales(nombre) {
    return String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  }

  /** Crea el círculo con las iniciales de un usuario. */
  function avatar(usuario, clase = 'avatar') {
    const span = document.createElement('span');
    span.className = clase;
    span.textContent = iniciales(usuario.nombre);
    span.style.background = color(usuario.id);
    span.title = usuario.nombre;
    return span;
  }

  // Avatares que vienen en el HTML (barra superior).
  document.querySelectorAll('.avatar[data-nombre]').forEach((el) => {
    el.textContent = iniciales(el.dataset.nombre);
    el.style.background = color(el.dataset.id);
  });

  const fecha = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });
  const hora = new Intl.DateTimeFormat('es', { timeStyle: 'short' });

  return { api, color, iniciales, avatar, fecha: (d) => fecha.format(new Date(d)), hora: (d) => hora.format(new Date(d)) };
})();

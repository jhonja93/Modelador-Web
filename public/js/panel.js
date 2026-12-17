'use strict';

/* global Comun */
(() => {
  const propios = document.getElementById('propios');
  const compartidos = document.getElementById('compartidos');
  const plantilla = document.getElementById('plantilla-diagrama');
  const mensaje = document.getElementById('mensaje-panel');

  function mostrarError(err) {
    mensaje.textContent = err.message;
    mensaje.hidden = false;
  }

  function boton(texto, clase, accion) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `boton ${clase}`;
    b.textContent = texto;
    b.addEventListener('click', async () => {
      mensaje.hidden = true;
      try {
        await accion();
      } catch (err) {
        mostrarError(err);
      }
    });
    return b;
  }

  function tarjeta(d) {
    const nodo = plantilla.content.firstElementChild.cloneNode(true);
    nodo.querySelector('.diagrama-abrir').href = `/diagramas/${d.id}`;
    nodo.querySelector('.diagrama-nombre').textContent = d.nombre;
    const partes = [
      `${d.entidades} ${d.entidades === 1 ? 'entidad' : 'entidades'}`,
      `editado ${Comun.fecha(d.actualizado)}`,
    ];
    if (!d.esDueno) partes.unshift(`de ${d.dueno.nombre}`);
    else if (d.colaboradores) partes.push(`${d.colaboradores} ${d.colaboradores === 1 ? 'colaborador' : 'colaboradores'}`);
    nodo.querySelector('.diagrama-detalle').textContent = partes.join(' · ');

    const acciones = nodo.querySelector('.diagrama-acciones');
    if (d.esDueno) {
      acciones.append(
        boton('Renombrar', 'boton-texto', async () => {
          const nombre = prompt('Nuevo nombre del diagrama:', d.nombre);
          if (nombre === null || !nombre.trim()) return;
          await Comun.api(`/api/diagramas/${d.id}`, { metodo: 'PATCH', cuerpo: { nombre } });
          await cargar();
        }),
        boton('Eliminar', 'boton-texto peligro', async () => {
          if (!confirm(`¿Eliminar "${d.nombre}"? Se borrará para todos los colaboradores y no se puede deshacer.`)) return;
          await Comun.api(`/api/diagramas/${d.id}`, { metodo: 'DELETE' });
          await cargar();
        }),
      );
    } else {
      acciones.append(boton('Dejar de colaborar', 'boton-texto peligro', async () => {
        if (!confirm(`¿Dejar de colaborar en "${d.nombre}"?`)) return;
        await Comun.api(`/api/diagramas/${d.id}/colaboradores/${document.querySelector('.avatar[data-id]').dataset.id}`, { metodo: 'DELETE' });
        await cargar();
      }));
    }
    return nodo;
  }

  function llenar(contenedor, lista, vacio) {
    contenedor.replaceChildren();
    if (!lista.length) {
      const p = document.createElement('p');
      p.className = 'vacio';
      p.textContent = vacio;
      contenedor.append(p);
      return;
    }
    contenedor.append(...lista.map(tarjeta));
  }

  async function cargar() {
    try {
      const { propios: p, compartidos: c } = await Comun.api('/api/diagramas');
      llenar(propios, p, 'Todavía no tienes diagramas. Crea el primero arriba.');
      llenar(compartidos, c, 'Nadie ha compartido un diagrama contigo todavía.');
    } catch (err) {
      mostrarError(err);
    }
  }

  document.getElementById('form-nuevo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = e.target.nombre.value.trim();
    if (!nombre) return;
    try {
      const d = await Comun.api('/api/diagramas', { metodo: 'POST', cuerpo: { nombre } });
      location.href = `/diagramas/${d.id}`;
    } catch (err) {
      mostrarError(err);
    }
  });

  cargar();
})();

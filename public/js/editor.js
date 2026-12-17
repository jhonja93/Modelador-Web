'use strict';

/* global joint, io, Comun, ER */
(() => {
  const $ = (id) => document.getElementById(id);
  const raiz = $('editor');
  const diagramaId = raiz.dataset.diagrama;
  const esDueno = raiz.dataset.esDueno === 'true';
  const miId = raiz.dataset.usuario;
  const REMOTA = { remota: true };

  // ---------------------------------------------------------------- lienzo
  const graph = new joint.dia.Graph({}, { cellNamespace: joint.shapes });
  const paper = new joint.dia.Paper({
    el: $('lienzo'),
    model: graph,
    cellViewNamespace: joint.shapes,
    width: '100%',
    height: '100%',
    gridSize: 10,
    drawGrid: { name: 'dot', args: { color: '#c3cad6' } },
    background: { color: '#f7f9fc' },
    clickThreshold: 5,
    linkPinning: false,
    markAvailable: true,
    snapLinks: { radius: 30 },
    defaultLink: () => new ER.Relacion(),
    defaultConnectionPoint: { name: 'boundary', args: { selector: 'body' } },
    // Las relaciones se unen a la entidad completa, no al círculo de conexión.
    connectionStrategy: (fin) => ({ id: fin.id }),
    validateConnection: (vOrigen, mOrigen, vDestino) => vOrigen !== vDestino && vDestino.model.isElement(),
    interactive: { labelMove: false },
  });

  // ------------------------------------------------------------ selección
  let seleccion = null;
  const formEntidad = $('form-entidad');
  const formRelacion = $('form-relacion');

  for (const sel of [formRelacion.origen, formRelacion.destino]) {
    for (const [valor, { texto }] of Object.entries(ER.CARDINALIDADES)) sel.add(new Option(texto, valor));
  }

  function seleccionar(cell) {
    if (seleccion) {
      const vista = paper.findViewByModel(seleccion);
      if (vista) {
        joint.dia.HighlighterView.remove(vista, 'seleccion');
        vista.removeTools();
      }
    }
    seleccion = cell && graph.getCell(cell.id) ? cell : null;
    if (seleccion) {
      const vista = paper.findViewByModel(seleccion);
      joint.highlighters.mask.add(vista, seleccion.isLink() ? 'linea' : 'body', 'seleccion', {
        padding: 4, attrs: { stroke: '#f59e0b', 'stroke-width': 3, 'stroke-linejoin': 'round' },
      });
      if (seleccion.isLink()) {
        vista.addTools(new joint.dia.ToolsView({
          tools: [new joint.linkTools.Vertices(), new joint.linkTools.SourceArrowhead(), new joint.linkTools.TargetArrowhead()],
        }));
      }
    }
    $('btn-eliminar').disabled = !seleccion;
    llenarPropiedades(true);
  }

  /** Llena el panel. Sin "forzar", no toca el campo que se está editando. */
  function llenarPropiedades(forzar = false) {
    const enFoco = document.activeElement;
    const poner = (campo, valor) => { if (forzar || campo !== enFoco) campo.value = valor; };
    formEntidad.hidden = !(seleccion && seleccion.isElement());
    formRelacion.hidden = !(seleccion && seleccion.isLink());
    $('sin-seleccion').hidden = !!seleccion;
    if (!seleccion) return;
    if (seleccion.isElement()) {
      poner(formEntidad.nombre, seleccion.get('nombre'));
      poner(formEntidad.atributos, (seleccion.get('atributos') || []).join('\n'));
      poner(formEntidad.color, seleccion.get('color'));
    } else {
      poner(formRelacion.nombre, seleccion.get('nombre') || '');
      poner(formRelacion.origen, seleccion.get('origen'));
      poner(formRelacion.destino, seleccion.get('destino'));
      const nombreDe = (fin) => { const c = fin.id && graph.getCell(fin.id); return c ? `(${c.get('nombre')})` : ''; };
      $('nombre-origen').textContent = nombreDe(seleccion.source());
      $('nombre-destino').textContent = nombreDe(seleccion.target());
    }
  }

  formEntidad.addEventListener('input', () => {
    if (!seleccion || !seleccion.isElement()) return;
    seleccion.set({
      nombre: formEntidad.nombre.value.trim() || 'Entidad',
      atributos: formEntidad.atributos.value.split('\n').map((a) => a.trim()).filter(Boolean).slice(0, 60),
      color: formEntidad.color.value,
    });
    seleccion.actualizar();
  });

  formRelacion.addEventListener('input', () => {
    if (!seleccion || !seleccion.isLink()) return;
    seleccion.set({
      nombre: formRelacion.nombre.value,
      origen: formRelacion.origen.value,
      destino: formRelacion.destino.value,
    });
    seleccion.actualizar();
  });
  formEntidad.addEventListener('submit', (e) => e.preventDefault());
  formRelacion.addEventListener('submit', (e) => e.preventDefault());

  paper.on('cell:pointerclick', (vista) => seleccionar(vista.model));
  paper.on('blank:pointerclick', () => seleccionar(null));
  paper.on('element:pointerdblclick', (vista) => {
    seleccionar(vista.model);
    formEntidad.nombre.focus();
    formEntidad.nombre.select();
  });
  // Tras el clic que suelta la relación, se selecciona la relación nueva.
  paper.on('link:connect', (vista) => setTimeout(() => seleccionar(vista.model), 0));

  // ---------------------------------------------------- crear y eliminar
  let contador = 0;
  function crearEntidad(x, y) {
    contador += 1;
    const entidad = new ER.Entidad({
      position: { x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10 },
      nombre: `Entidad${contador}`,
      atributos: ['*id'],
    }).actualizar();
    graph.addCell(entidad);
    seleccionar(entidad);
    formEntidad.nombre.focus();
    formEntidad.nombre.select();
  }

  paper.on('blank:pointerdblclick', (evt, x, y) => crearEntidad(x - 80, y - 25));
  $('btn-entidad').addEventListener('click', () => {
    const area = paper.el.getBoundingClientRect();
    const centro = paper.clientToLocalPoint({ x: area.left + area.width / 2, y: area.top + area.height / 2 });
    crearEntidad(centro.x - 80 + (contador % 5) * 20, centro.y - 40 + (contador % 5) * 20);
  });

  function eliminarSeleccion() {
    if (!seleccion) return;
    const cell = seleccion;
    seleccionar(null);
    cell.remove();
  }
  $('btn-eliminar').addEventListener('click', eliminarSeleccion);
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, dialog')) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); eliminarSeleccion(); }
    if (e.key === 'Escape') seleccionar(null);
  });

  // ------------------------------------------------- zoom y desplazamiento
  function zoom(escala, cx, cy) {
    const nueva = Math.min(3, Math.max(0.2, escala));
    const { sx } = paper.scale();
    const { tx, ty } = paper.translate();
    if (cx === undefined) { cx = paper.el.clientWidth / 2; cy = paper.el.clientHeight / 2; }
    const mx = (cx - tx) / sx;
    const my = (cy - ty) / sx;
    paper.scale(nueva, nueva);
    paper.translate(cx - mx * nueva, cy - my * nueva);
    mostrarZoom();
  }
  const mostrarZoom = () => { $('btn-zoom').textContent = `${Math.round(paper.scale().sx * 100)} %`; };

  $('btn-acercar').addEventListener('click', () => zoom(paper.scale().sx * 1.2));
  $('btn-alejar').addEventListener('click', () => zoom(paper.scale().sx / 1.2));
  $('btn-zoom').addEventListener('click', () => zoom(1));
  $('btn-ajustar').addEventListener('click', ajustar);
  function ajustar() {
    if (!graph.getElements().length) return;
    paper.transformToFitContent({ padding: 50, maxScale: 1.2, minScale: 0.2 });
    mostrarZoom();
  }

  paper.el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = paper.el.getBoundingClientRect();
    zoom(paper.scale().sx * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  let arrastre = null;
  paper.on('blank:pointerdown', (evt) => {
    arrastre = { x: evt.clientX, y: evt.clientY, ...paper.translate() };
    paper.el.classList.add('moviendo');
  });
  document.addEventListener('pointermove', (e) => {
    if (arrastre) paper.translate(arrastre.tx + e.clientX - arrastre.x, arrastre.ty + e.clientY - arrastre.y);
  });
  document.addEventListener('pointerup', () => { arrastre = null; paper.el.classList.remove('moviendo'); });

  // ---------------------------------------------- sincronización en vivo
  const socket = io({ transports: ['websocket', 'polling'] });
  const conocidas = new Set();      // celdas que el servidor ya tiene
  const pendientes = new Map();     // id → temporizador (agrupa cambios seguidos)
  let unido = false;

  function enviarCambio(cell) {
    if (pendientes.has(cell.id)) return;
    pendientes.set(cell.id, setTimeout(() => {
      pendientes.delete(cell.id);
      if (graph.getCell(cell.id) && conocidas.has(cell.id)) socket.emit('celda:cambiar', cell.toJSON());
    }, 50));
  }

  function enviarAgregar(cell) {
    if (conocidas.has(cell.id)) return;
    conocidas.add(cell.id);
    socket.emit('celda:agregar', cell.toJSON());
  }

  graph.on('add', (cell, coleccion, opt) => {
    actualizarAyuda();
    if (opt.remota || !unido) return;
    // Una relación nueva se envía cuando queda conectada (link:connect).
    if (cell.isElement()) enviarAgregar(cell);
  });
  paper.on('link:connect', (vista) => { if (unido) enviarAgregar(vista.model); });

  graph.on('change', (cell, opt) => {
    if (opt.remota || !unido) return;
    if (cell === seleccion && cell.isLink() && (cell.hasChanged('source') || cell.hasChanged('target'))) llenarPropiedades();
    enviarCambio(cell);
  });

  graph.on('remove', (cell, coleccion, opt) => {
    actualizarAyuda();
    if (cell === seleccion) seleccionar(null);
    clearTimeout(pendientes.get(cell.id));
    pendientes.delete(cell.id);
    if (opt.remota || !conocidas.has(cell.id)) return;
    conocidas.delete(cell.id);
    if (unido) socket.emit('celda:eliminar', cell.id);
  });

  /** Aplica una celda recibida: los atributos visuales se recalculan aquí. */
  function datosDe(json) {
    const { attrs, labels, ...resto } = json;   // eslint-disable-line no-unused-vars
    return resto;
  }

  socket.on('celda:agregar', (json) => {
    if (graph.getCell(json.id)) return;
    conocidas.add(json.id);
    graph.addCell(datosDe(json), REMOTA);
    graph.getCell(json.id).actualizar(REMOTA);
  });

  socket.on('celda:cambiar', (json) => {
    const cell = graph.getCell(json.id);
    if (!cell) return;
    cell.set(datosDe(json), REMOTA);
    cell.actualizar(REMOTA);
    if (cell === seleccion) llenarPropiedades();
  });

  socket.on('celda:eliminar', (id) => {
    const cell = graph.getCell(id);
    conocidas.delete(id);
    if (cell) cell.remove(REMOTA);
  });

  function cargarCeldas(celdas) {
    seleccionar(null);
    conocidas.clear();
    graph.resetCells(celdas.map(datosDe), REMOTA);
    graph.getCells().forEach((c) => { conocidas.add(c.id); c.actualizar(REMOTA); });
    contador = graph.getElements().length;
    actualizarAyuda();
  }

  const estado = $('estado-conexion');
  function mostrarEstado(texto, clase) {
    estado.textContent = texto;
    estado.className = `estado-conexion ${clase}`;
  }

  let primeraVez = true;
  socket.on('connect', async () => {
    mostrarEstado('Abriendo…', '');
    const r = await socket.timeout(10000).emitWithAck('unirse', diagramaId).catch(() => ({ error: 'El servidor no respondió.' }));
    if (r.error) {
      mostrarEstado('Error', 'error');
      return avisar(r.error, true);
    }
    cargarCeldas(r.celdas);
    mostrarPresentes(r.presentes);
    $('mensajes').replaceChildren();
    r.mensajes.forEach(agregarMensaje);
    unido = true;
    paper.setInteractivity({ labelMove: false });
    mostrarEstado('En línea', 'ok');
    if (primeraVez) { primeraVez = false; ajustar(); }
  });

  socket.on('disconnect', () => {
    unido = false;
    paper.setInteractivity(false);
    mostrarEstado('Sin conexión, reconectando…', 'error');
  });
  socket.on('connect_error', () => mostrarEstado('Sin conexión, reconectando…', 'error'));

  socket.on('acceso:revocado', () => {
    socket.disconnect();
    avisar('El dueño dejó de compartir este diagrama contigo.', true);
  });
  socket.on('diagrama:eliminado', () => {
    socket.disconnect();
    avisar('El dueño eliminó este diagrama.', true);
  });
  socket.on('diagrama:renombrado', ({ nombre }) => mostrarNombre(nombre));

  // ------------------------------------------------------------- presencia
  socket.on('presencia', mostrarPresentes);
  function mostrarPresentes(lista) {
    $('presentes').replaceChildren(...lista.map((u) => {
      const li = document.createElement('li');
      li.append(Comun.avatar(u), ` ${u.nombre}${u.id === miId ? ' (tú)' : ''}`);
      return li;
    }));
  }

  // ------------------------------------------------------------------ chat
  const lista = $('mensajes');
  function agregarMensaje(m) {
    const li = document.createElement('li');
    li.className = m.autor.id === miId ? 'mensaje propio' : 'mensaje';
    const cabecera = document.createElement('div');
    cabecera.className = 'mensaje-cabecera';
    const quien = document.createElement('strong');
    quien.textContent = m.autor.id === miId ? 'Tú' : m.autor.nombre;
    const cuando = document.createElement('time');
    cuando.dateTime = m.fecha;
    cuando.textContent = Comun.hora(m.fecha);
    cabecera.append(Comun.avatar(m.autor, 'avatar avatar-chico'), quien, cuando);
    const texto = document.createElement('p');
    texto.textContent = m.texto;
    li.append(cabecera, texto);
    lista.append(li);
    lista.scrollTop = lista.scrollHeight;
  }
  socket.on('chat:mensaje', agregarMensaje);

  $('form-chat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const campo = e.target.texto;
    const texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    const r = await socket.timeout(5000).emitWithAck('chat:enviar', texto).catch(() => ({ error: 'No se pudo enviar.' }));
    if (r.error) { campo.value = texto; avisar(r.error); }
  });

  // ---------------------------------------------------------------- nombre
  const titulo = $('nombre-diagrama');
  function mostrarNombre(nombre) {
    titulo.textContent = nombre;
    document.title = `${nombre} · Draw-ER`;
  }
  mostrarNombre(raiz.dataset.nombre);
  if (esDueno) {
    titulo.title = 'Clic para renombrar';
    titulo.classList.add('editable');
    titulo.addEventListener('click', async () => {
      const nombre = prompt('Nuevo nombre del diagrama:', titulo.textContent);
      if (nombre === null || !nombre.trim()) return;
      try {
        const r = await Comun.api(`/api/diagramas/${diagramaId}`, { metodo: 'PATCH', cuerpo: { nombre } });
        mostrarNombre(r.nombre);
      } catch (err) {
        avisar(err.message);
      }
    });
  }

  // ------------------------------------------------------------- compartir
  if (esDueno) {
    const dialogo = $('dialogo-compartir');
    const errorCompartir = $('error-compartir');

    async function cargarColaboradores() {
      const d = await Comun.api(`/api/diagramas/${diagramaId}`);
      const items = d.colaboradores.map((u) => {
        const li = document.createElement('li');
        const quitar = document.createElement('button');
        quitar.className = 'boton boton-texto peligro';
        quitar.textContent = 'Quitar';
        quitar.addEventListener('click', async () => {
          await Comun.api(`/api/diagramas/${diagramaId}/colaboradores/${u.id}`, { metodo: 'DELETE' });
          cargarColaboradores();
        });
        const datos = document.createElement('span');
        datos.innerHTML = '<strong></strong><br><small></small>';
        datos.querySelector('strong').textContent = u.nombre;
        datos.querySelector('small').textContent = u.email;
        li.append(Comun.avatar(u), datos, quitar);
        return li;
      });
      if (!items.length) {
        const li = document.createElement('li');
        li.className = 'nota';
        li.textContent = 'Todavía no lo has compartido con nadie.';
        items.push(li);
      }
      $('colaboradores').replaceChildren(...items);
    }

    $('btn-compartir').addEventListener('click', async () => {
      errorCompartir.hidden = true;
      dialogo.showModal();
      try { await cargarColaboradores(); } catch (err) { errorCompartir.textContent = err.message; errorCompartir.hidden = false; }
    });

    $('form-compartir').addEventListener('submit', async (e) => {
      e.preventDefault();
      errorCompartir.hidden = true;
      try {
        await Comun.api(`/api/diagramas/${diagramaId}/colaboradores`, { metodo: 'POST', cuerpo: { email: e.target.email.value } });
        e.target.reset();
        await cargarColaboradores();
      } catch (err) {
        errorCompartir.textContent = err.message;
        errorCompartir.hidden = false;
      }
    });
  }

  // -------------------------------------------------------------- exportar
  function nombreArchivo(ext) {
    const base = titulo.textContent.trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-') || 'diagrama';
    return `${base}.${ext}`;
  }

  function descargar(blob, nombre) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Copia el SVG del lienzo recortado al contenido, sin selección ni zoom. */
  function svgDelDiagrama() {
    if (!graph.getElements().length) { avisar('El diagrama está vacío.'); return null; }
    const anterior = seleccion;
    seleccionar(null);
    const caja = graph.getBBox().inflate(40);
    const svg = paper.svg.cloneNode(true);
    seleccionar(anterior);
    svg.querySelectorAll(':scope > g').forEach((g) => g.removeAttribute('transform'));
    // Sin cuadrícula, herramientas ni círculos de conexión.
    svg.querySelectorAll('.joint-grid-layer, .joint-tools-layer, .joint-front-layer, [joint-selector="conector"]').forEach((n) => n.remove());
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('viewBox', `${caja.x} ${caja.y} ${caja.width} ${caja.height}`);
    svg.setAttribute('width', caja.width);
    svg.setAttribute('height', caja.height);
    svg.removeAttribute('style');
    const fondo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    Object.entries({ x: caja.x, y: caja.y, width: caja.width, height: caja.height, fill: '#ffffff' })
      .forEach(([k, v]) => fondo.setAttribute(k, v));
    svg.insertBefore(fondo, svg.firstChild);
    return { texto: new XMLSerializer().serializeToString(svg), caja };
  }

  $('btn-svg').addEventListener('click', () => {
    const r = svgDelDiagrama();
    if (r) descargar(new Blob([r.texto], { type: 'image/svg+xml' }), nombreArchivo('svg'));
  });

  $('btn-png').addEventListener('click', () => {
    const r = svgDelDiagrama();
    if (!r) return;
    const img = new Image();
    img.onload = () => {
      const factor = 2;   // el doble de resolución para que se vea nítido
      const canvas = document.createElement('canvas');
      canvas.width = r.caja.width * factor;
      canvas.height = r.caja.height * factor;
      const ctx = canvas.getContext('2d');
      ctx.scale(factor, factor);
      ctx.drawImage(img, 0, 0, r.caja.width, r.caja.height);
      canvas.toBlob((blob) => descargar(blob, nombreArchivo('png')), 'image/png');
    };
    img.onerror = () => avisar('No se pudo generar la imagen.');
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(r.texto)}`;
  });

  // ---------------------------------------------------------------- avisos
  function actualizarAyuda() {
    $('ayuda-lienzo').hidden = graph.getElements().length > 0;
  }

  let temporizadorAviso;
  function avisar(texto, fatal = false) {
    const aviso = $('aviso');
    aviso.textContent = texto;
    aviso.hidden = false;
    clearTimeout(temporizadorAviso);
    if (fatal) {
      paper.setInteractivity(false);
      aviso.append(' Volviendo a tus diagramas…');
      setTimeout(() => { location.href = '/'; }, 3000);
    } else {
      temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, 4000);
    }
  }

  actualizarAyuda();
})();

'use strict';

const mongoose = require('mongoose');
const Diagrama = require('../models/Diagrama');
const Mensaje = require('../models/Mensaje');
const Usuario = require('../models/Usuario');

const ESPERA_GUARDADO_MS = 800;   // se guarda a lo más ~1 vez por segundo por diagrama
const MAX_CELDAS = 2000;
const MAX_MENSAJES_HISTORIAL = 50;

const esCelda = (c) => c && typeof c === 'object' && !Array.isArray(c)
  && typeof c.id === 'string' && c.id.length <= 64 && typeof c.type === 'string';

/**
 * Estado en memoria de un diagrama abierto. El servidor es la fuente de
 * verdad: aplica cada cambio que recibe, lo reenvía a los demás y guarda
 * en MongoDB con un pequeño retraso para agrupar cambios seguidos (por
 * ejemplo, al arrastrar una entidad).
 */
class Sala {
  constructor(id, celdas) {
    this.id = id;
    this.celdas = new Map(celdas.filter(esCelda).map((c) => [c.id, c]));   // conserva el orden
    this.temporizador = null;
    this.guardando = Promise.resolve();
  }

  programarGuardado() {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.guardar(), ESPERA_GUARDADO_MS);
  }

  guardar() {
    clearTimeout(this.temporizador);
    this.temporizador = null;
    const celdas = [...this.celdas.values()];
    this.guardando = this.guardando
      .then(() => Diagrama.updateOne({ _id: this.id }, { $set: { celdas } }))
      .catch((err) => console.error(`No se pudo guardar el diagrama ${this.id}:`, err));
    return this.guardando;
  }
}

/**
 * Configura la colaboración en tiempo real sobre Socket.io.
 *
 * Protocolo (cliente → servidor):
 *   unirse(diagramaId, ack)  → ack({ ok, celdas, presentes, mensajes } | { error })
 *   celda:agregar(celda)     celda:cambiar(celda)     celda:eliminar(id)
 *   chat:enviar(texto, ack)
 * Servidor → clientes de la sala:
 *   celda:agregar | celda:cambiar | celda:eliminar, presencia(lista),
 *   chat:mensaje(m), diagrama:renombrado, diagrama:eliminado, acceso:revocado
 */
function configurarColaboracion(io) {
  const salas = new Map();          // diagramaId → Sala
  const cargando = new Map();       // diagramaId → Promise<Sala> (evita cargas duplicadas)

  // Solo usuarios con sesión iniciada (la sesión de Express se comparte con Socket.io).
  io.use(async (socket, next) => {
    try {
      const id = socket.request.session && socket.request.session.passport && socket.request.session.passport.user;
      const usuario = id && await Usuario.findById(id);
      if (!usuario) return next(new Error('no autenticado'));
      socket.data.usuario = usuario.publico();
      next();
    } catch (err) {
      next(err);
    }
  });

  async function obtenerSala(id) {
    if (salas.has(id)) return salas.get(id);
    if (!cargando.has(id)) {
      cargando.set(id, Diagrama.findById(id).select('celdas').lean().then((d) => {
        const sala = new Sala(id, (d && d.celdas) || []);
        salas.set(id, sala);
        cargando.delete(id);
        return sala;
      }, (err) => { cargando.delete(id); throw err; }));
    }
    return cargando.get(id);
  }

  async function presentes(id) {
    const sockets = await io.in(id).fetchSockets();
    const unicos = new Map(sockets.map((s) => [s.data.usuario.id, s.data.usuario]));
    return [...unicos.values()];
  }

  async function avisarPresencia(id) {
    io.to(id).emit('presencia', await presentes(id));
  }

  /** Si ya no queda nadie en la sala, la guarda y la libera de memoria. */
  async function liberarSiVacia(id) {
    const sala = salas.get(id);
    if (!sala) return;
    if ((await io.in(id).fetchSockets()).length > 0) return;
    salas.delete(id);
    await sala.guardar();
  }

  io.on('connection', (socket) => {
    const usuario = socket.data.usuario;

    socket.on('unirse', async (diagramaId, ack) => {
      if (typeof ack !== 'function') return;
      try {
        if (!mongoose.isValidObjectId(diagramaId)) return ack({ error: 'Diagrama no válido.' });
        const diagrama = await Diagrama.findById(diagramaId).select('dueno colaboradores');
        if (!diagrama || !diagrama.tieneAcceso(usuario.id)) return ack({ error: 'No tienes acceso a este diagrama.' });

        // Un socket edita un solo diagrama a la vez.
        if (socket.data.diagramaId && socket.data.diagramaId !== diagramaId) {
          const anterior = socket.data.diagramaId;
          socket.leave(anterior);
          avisarPresencia(anterior);
          liberarSiVacia(anterior);
        }
        const sala = await obtenerSala(diagramaId);
        socket.data.diagramaId = diagramaId;
        socket.join(diagramaId);

        const mensajes = await Mensaje.find({ diagrama: diagramaId })
          .sort({ fecha: -1 }).limit(MAX_MENSAJES_HISTORIAL).populate('autor', 'nombre');
        ack({
          ok: true,
          celdas: [...sala.celdas.values()],
          presentes: await presentes(diagramaId),
          mensajes: mensajes.reverse().map((m) => m.publico()),
        });
        socket.to(diagramaId).emit('presencia', await presentes(diagramaId));
      } catch (err) {
        console.error(err);
        ack({ error: 'No se pudo abrir el diagrama.' });
      }
    });

    /** Aplica un cambio a la sala del socket y lo reenvía a los demás. */
    function cambio(evento, aplicar) {
      socket.on(evento, (dato) => {
        const sala = salas.get(socket.data.diagramaId);
        if (!sala || !socket.rooms.has(sala.id)) return;
        if (aplicar(sala, dato) === false) return;
        socket.to(sala.id).emit(evento, dato);
        sala.programarGuardado();
      });
    }

    cambio('celda:agregar', (sala, celda) => {
      if (!esCelda(celda) || sala.celdas.size >= MAX_CELDAS) return false;
      sala.celdas.set(celda.id, celda);
    });
    cambio('celda:cambiar', (sala, celda) => {
      if (!esCelda(celda) || !sala.celdas.has(celda.id)) return false;
      sala.celdas.set(celda.id, celda);
    });
    cambio('celda:eliminar', (sala, id) => {
      if (typeof id !== 'string' || !sala.celdas.delete(id)) return false;
    });

    socket.on('chat:enviar', async (texto, ack) => {
      const id = socket.data.diagramaId;
      const limpio = typeof texto === 'string' ? texto.trim().slice(0, 1000) : '';
      if (!id || !limpio || !socket.rooms.has(id)) return typeof ack === 'function' && ack({ error: 'Mensaje vacío.' });
      try {
        const m = await Mensaje.create({ diagrama: id, autor: usuario.id, texto: limpio });
        const publico = { id: m.id, texto: m.texto, fecha: m.fecha, autor: { id: usuario.id, nombre: usuario.nombre } };
        io.to(id).emit('chat:mensaje', publico);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        console.error(err);
        if (typeof ack === 'function') ack({ error: 'No se pudo enviar.' });
      }
    });

    socket.on('disconnect', () => {
      const id = socket.data.diagramaId;
      if (!id) return;
      avisarPresencia(id);
      liberarSiVacia(id);
    });
  });

  return {
    /** Envía un evento a todos los que tienen abierto el diagrama. */
    avisar(id, evento, datos) {
      io.to(id).emit(evento, datos);
    },

    /** Saca de la sala a un usuario al que le quitaron el acceso. */
    async expulsar(id, usuarioId) {
      // Sockets locales (no copias), para poder cambiar sus datos.
      for (const s of io.sockets.sockets.values()) {
        if (s.data.usuario.id !== usuarioId || !s.rooms.has(id)) continue;
        s.emit('acceso:revocado');
        s.leave(id);
        s.data.diagramaId = null;
      }
      await avisarPresencia(id);
      await liberarSiVacia(id);
    },

    /** Cierra la sala sin guardar (el diagrama se va a eliminar). */
    async cerrarSala(id, evento) {
      const sala = salas.get(id);
      if (sala) clearTimeout(sala.temporizador);
      salas.delete(id);
      if (evento) io.to(id).emit(evento);
      io.in(id).socketsLeave(id);
    },

    /** Guarda todas las salas abiertas (al apagar el servidor). */
    guardarTodo() {
      return Promise.all([...salas.values()].map((s) => s.guardar()));
    },
  };
}

module.exports = { configurarColaboracion };

'use strict';

const express = require('express');
const mongoose = require('mongoose');
const Diagrama = require('../models/Diagrama');
const Usuario = require('../models/Usuario');
const Mensaje = require('../models/Mensaje');
const { requiereSesionApi, soloJson } = require('./middleware');

const router = express.Router();
router.use(requiereSesionApi, soloJson);

const error = (res, estado, mensaje) => res.status(estado).json({ error: mensaje });

function validarNombre(nombre) {
  const n = typeof nombre === 'string' ? nombre.trim() : '';
  return n.length >= 1 && n.length <= 80 ? n : null;
}

function resumen(d, usuarioId) {
  return {
    id: d.id,
    nombre: d.nombre,
    esDueno: d.esDueno(usuarioId),
    dueno: { id: d.dueno.id, nombre: d.dueno.nombre },
    colaboradores: d.colaboradores.length,
    entidades: d.celdas.filter((c) => c && c.type === 'er.Entidad').length,
    actualizado: d.updatedAt,
  };
}

/**
 * Carga el diagrama de :id y verifica el acceso. Con soloDueno, además
 * exige que el usuario sea el dueño. Responde 404 si no existe o no tiene
 * acceso (para no revelar qué ids existen) y 403 si no es el dueño.
 */
function cargar({ soloDueno = false } = {}) {
  return async (req, res, next) => {
    try {
      const d = mongoose.isValidObjectId(req.params.id) ? await Diagrama.findById(req.params.id) : null;
      if (!d || !d.tieneAcceso(req.user.id)) return error(res, 404, 'El diagrama no existe o no tienes acceso.');
      if (soloDueno && !d.esDueno(req.user.id)) return error(res, 403, 'Solo el dueño puede hacer esto.');
      req.diagrama = d;
      next();
    } catch (err) {
      next(err);
    }
  };
}

const colaboracion = (req) => req.app.get('colaboracion');

// Diagramas propios y compartidos conmigo.
router.get('/diagramas', async (req, res, next) => {
  try {
    const diagramas = await Diagrama.find({ $or: [{ dueno: req.user.id }, { colaboradores: req.user.id }] })
      .populate('dueno', 'nombre')
      .sort({ updatedAt: -1 });
    const lista = diagramas.map((d) => resumen(d, req.user.id));
    res.json({ propios: lista.filter((d) => d.esDueno), compartidos: lista.filter((d) => !d.esDueno) });
  } catch (err) {
    next(err);
  }
});

router.post('/diagramas', async (req, res, next) => {
  const nombre = validarNombre(req.body.nombre);
  if (!nombre) return error(res, 400, 'El nombre debe tener entre 1 y 80 caracteres.');
  try {
    const d = await Diagrama.create({ nombre, dueno: req.user.id });
    res.status(201).json({ id: d.id, nombre: d.nombre });
  } catch (err) {
    next(err);
  }
});

router.get('/diagramas/:id', cargar(), async (req, res, next) => {
  try {
    const d = await req.diagrama.populate([
      { path: 'dueno', select: 'nombre email foto' },
      { path: 'colaboradores', select: 'nombre email foto' },
    ]);
    res.json({
      id: d.id,
      nombre: d.nombre,
      esDueno: d.esDueno(req.user.id),
      dueno: d.dueno.publico(),
      colaboradores: d.colaboradores.map((c) => c.publico()),
      actualizado: d.updatedAt,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/diagramas/:id', cargar({ soloDueno: true }), async (req, res, next) => {
  const nombre = validarNombre(req.body.nombre);
  if (!nombre) return error(res, 400, 'El nombre debe tener entre 1 y 80 caracteres.');
  try {
    req.diagrama.nombre = nombre;
    await req.diagrama.save();
    colaboracion(req)?.avisar(req.diagrama.id, 'diagrama:renombrado', { nombre });
    res.json({ id: req.diagrama.id, nombre });
  } catch (err) {
    next(err);
  }
});

router.delete('/diagramas/:id', cargar({ soloDueno: true }), async (req, res, next) => {
  try {
    const id = req.diagrama.id;
    await colaboracion(req)?.cerrarSala(id, 'diagrama:eliminado');
    await Mensaje.deleteMany({ diagrama: id });
    await req.diagrama.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// Compartir: agrega un colaborador por su correo.
router.post('/diagramas/:id/colaboradores', cargar({ soloDueno: true }), async (req, res, next) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) return error(res, 400, 'Escribe el correo de la persona.');
  try {
    const usuario = await Usuario.findOne({ email });
    if (!usuario) return error(res, 404, 'No hay ninguna cuenta con ese correo. Pídele que se registre primero.');
    if (req.diagrama.esDueno(usuario.id)) return error(res, 400, 'Ya eres el dueño del diagrama.');
    if (!req.diagrama.colaboradores.some((c) => String(c) === usuario.id)) {
      req.diagrama.colaboradores.push(usuario.id);
      await req.diagrama.save();
    }
    res.status(201).json(usuario.publico());
  } catch (err) {
    next(err);
  }
});

// Quitar un colaborador (el dueño), o dejar de colaborar (uno mismo).
router.delete('/diagramas/:id/colaboradores/:usuarioId', cargar(), async (req, res, next) => {
  const { usuarioId } = req.params;
  if (!req.diagrama.esDueno(req.user.id) && usuarioId !== req.user.id) {
    return error(res, 403, 'Solo el dueño puede quitar a otros colaboradores.');
  }
  try {
    req.diagrama.colaboradores = req.diagrama.colaboradores.filter((c) => String(c) !== usuarioId);
    await req.diagrama.save();
    colaboracion(req)?.expulsar(req.diagrama.id, usuarioId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;

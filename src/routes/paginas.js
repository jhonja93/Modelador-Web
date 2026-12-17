'use strict';

const express = require('express');
const mongoose = require('mongoose');
const Diagrama = require('../models/Diagrama');
const { requiereSesion } = require('./middleware');

const router = express.Router();

// Panel con los diagramas del usuario.
router.get('/', requiereSesion, (req, res) => {
  res.render('panel', { usuario: req.user.publico() });
});

// Editor de un diagrama (solo dueño o colaboradores).
router.get('/diagramas/:id', requiereSesion, async (req, res, next) => {
  try {
    const diagrama = mongoose.isValidObjectId(req.params.id)
      ? await Diagrama.findById(req.params.id).select('nombre dueno colaboradores')
      : null;
    if (!diagrama || !diagrama.tieneAcceso(req.user.id)) {
      return res.status(404).render('error', { mensaje: 'El diagrama no existe o no tienes acceso.' });
    }
    res.render('editor', {
      usuario: req.user.publico(),
      diagrama: { id: diagrama.id, nombre: diagrama.nombre, esDueno: diagrama.esDueno(req.user.id) },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

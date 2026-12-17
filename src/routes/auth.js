'use strict';

const express = require('express');
const passport = require('../auth/passport');
const config = require('../config');
const Usuario = require('../models/Usuario');

const router = express.Router();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function vista(res, nombre, datos = {}) {
  res.render(nombre, { google: config.google.habilitado, error: null, valores: {}, ...datos });
}

/** Inicia la sesión regenerando el id (evita fijación de sesión). */
function iniciarSesion(req, usuario) {
  return new Promise((resolve, reject) => req.login(usuario, (err) => (err ? reject(err) : resolve())));
}

router.get('/ingresar', (req, res) => {
  if (req.user) return res.redirect('/');
  vista(res, 'ingresar');
});

router.post('/ingresar', (req, res, next) => {
  passport.authenticate('local', async (err, usuario, info) => {
    if (err) return next(err);
    if (!usuario) {
      res.status(401);
      return vista(res, 'ingresar', { error: info && info.message, valores: { email: req.body.email } });
    }
    try {
      await iniciarSesion(req, usuario);
      res.redirect('/');
    } catch (e) {
      next(e);
    }
  })(req, res, next);
});

router.get('/registro', (req, res) => {
  if (req.user) return res.redirect('/');
  vista(res, 'registro');
});

router.post('/registro', async (req, res, next) => {
  const nombre = String(req.body.nombre || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const confirmacion = String(req.body.confirmacion || '');
  const valores = { nombre, email };

  let error = null;
  if (!nombre || nombre.length > 80) error = 'Escribe tu nombre (máximo 80 caracteres).';
  else if (!EMAIL.test(email)) error = 'El correo no es válido.';
  else if (password.length < 8) error = 'La contraseña debe tener al menos 8 caracteres.';
  else if (password !== confirmacion) error = 'Las contraseñas no coinciden.';
  if (error) return res.status(400).render('registro', { google: config.google.habilitado, error, valores });

  try {
    if (await Usuario.exists({ email })) {
      return res.status(409).render('registro', {
        google: config.google.habilitado, error: 'Ya existe una cuenta con ese correo.', valores,
      });
    }
    const usuario = new Usuario({ nombre, email });
    await usuario.definirPassword(password);
    await usuario.save();
    await iniciarSesion(req, usuario);
    res.redirect('/');
  } catch (e) {
    next(e);
  }
});

router.post('/salir', (req, res, next) => {
  req.logout((err) => (err ? next(err) : res.redirect('/ingresar')));
});

if (config.google.habilitado) {
  router.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  router.get('/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/ingresar' }),
    (req, res) => res.redirect('/'));
}

module.exports = router;

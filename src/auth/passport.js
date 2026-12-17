'use strict';

const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const config = require('../config');
const Usuario = require('../models/Usuario');

// Cuenta local: correo y contraseña.
passport.use(new LocalStrategy({ usernameField: 'email', passwordField: 'password' },
  async (email, password, done) => {
    try {
      const usuario = await Usuario.findOne({ email: String(email).toLowerCase().trim() });
      if (!usuario || !(await usuario.verificarPassword(password))) {
        return done(null, false, { message: 'Correo o contraseña incorrectos.' });
      }
      return done(null, usuario);
    } catch (err) {
      return done(err);
    }
  }));

// Google (opcional): solo si se configuraron GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET.
if (config.google.habilitado) {
  const GoogleStrategy = require('passport-google-oauth20').Strategy;
  passport.use(new GoogleStrategy({
    clientID: config.google.clientId,
    clientSecret: config.google.clientSecret,
    callbackURL: `${config.urlBase}/auth/google/callback`,
  }, async (accessToken, refreshToken, perfil, done) => {
    try {
      const email = perfil.emails && perfil.emails[0] && perfil.emails[0].value;
      const foto = perfil.photos && perfil.photos[0] && perfil.photos[0].value;
      let usuario = await Usuario.findOne({ googleId: perfil.id });
      if (!usuario && email) {
        // Si ya tenía cuenta con el mismo correo, se vincula.
        usuario = await Usuario.findOne({ email: email.toLowerCase() });
        if (usuario) usuario.googleId = perfil.id;
      }
      if (!usuario) {
        if (!email) return done(null, false, { message: 'Google no compartió el correo.' });
        usuario = new Usuario({ nombre: perfil.displayName || email, email, googleId: perfil.id });
      }
      if (foto) usuario.foto = foto;
      await usuario.save();
      return done(null, usuario);
    } catch (err) {
      return done(err);
    }
  }));
}

// En la sesión solo se guarda el id del usuario.
passport.serializeUser((usuario, done) => done(null, usuario.id));
passport.deserializeUser(async (id, done) => {
  try {
    done(null, await Usuario.findById(id));
  } catch (err) {
    done(err);
  }
});

module.exports = passport;

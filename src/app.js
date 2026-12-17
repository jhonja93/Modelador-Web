'use strict';

const path = require('path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const passport = require('./auth/passport');

/**
 * Crea la aplicación Express. Devuelve también el middleware de sesión,
 * porque Socket.io lo necesita para saber qué usuario está conectado.
 *
 * @param {object} opciones
 * @param {session.Store} [opciones.almacenSesiones] por defecto, memoria (solo desarrollo y pruebas)
 */
function crearApp({ almacenSesiones } = {}) {
  const app = express();
  app.set('views', path.join(__dirname, 'views'));
  app.set('view engine', 'ejs');
  if (config.produccion) app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        // JointJS asigna estilos en línea a los elementos SVG.
        'style-src': ["'self'", "'unsafe-inline'"],
        'connect-src': ["'self'"],
        'upgrade-insecure-requests': config.produccion ? [] : null,
      },
    },
  }));
  if (config.entorno !== 'test') app.use(morgan(config.produccion ? 'combined' : 'dev'));

  app.use(express.static(path.join(__dirname, '..', 'public')));
  // JointJS desde node_modules (ya no se usa Bower).
  app.use('/vendor/joint', express.static(path.join(__dirname, '..', 'node_modules', '@joint', 'core', 'dist')));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  const sesion = session({
    name: 'drawer.sid',
    secret: config.secretoSesion,
    store: almacenSesiones,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.produccion,
      maxAge: 1000 * 60 * 60 * 24 * 14,   // 14 días
    },
  });
  app.use(sesion);
  app.use(passport.session());

  app.use(require('./routes/auth'));
  app.use('/api', require('./routes/api'));
  app.use(require('./routes/paginas'));

  // 404
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'No encontrado.' });
    res.status(404).render('error', { mensaje: 'La página no existe.' });
  });

  // Errores
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const estado = err.status || err.statusCode || 500;
    if (estado >= 500) console.error(err);
    const mensaje = estado >= 500 ? 'Ocurrió un error en el servidor.' : err.message;
    if (req.path.startsWith('/api/')) return res.status(estado).json({ error: mensaje });
    res.status(estado).render('error', { mensaje });
  });

  return { app, sesion };
}

module.exports = { crearApp };

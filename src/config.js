'use strict';

// Configuración leída de variables de entorno (o de un archivo .env).
// Ver .env.example para la lista completa.
require('dotenv').config({ quiet: true });

const entorno = process.env.NODE_ENV || 'development';

const config = {
  entorno,
  produccion: entorno === 'production',
  puerto: Number(process.env.PORT) || 3000,
  urlBase: process.env.BASE_URL || `http://localhost:${Number(process.env.PORT) || 3000}`,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/drawer',
  secretoSesion: process.env.SESSION_SECRET || 'solo-para-desarrollo-cambiar-en-produccion',
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  },
};

config.google.habilitado = Boolean(config.google.clientId && config.google.clientSecret);

if (config.produccion && !process.env.SESSION_SECRET) {
  throw new Error('En producción hay que definir SESSION_SECRET.');
}

module.exports = config;

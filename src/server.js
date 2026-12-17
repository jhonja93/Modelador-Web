'use strict';

const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const MongoStore = require('connect-mongo').default || require('connect-mongo');
const config = require('./config');
const { crearApp } = require('./app');
const { configurarColaboracion } = require('./realtime/colaboracion');

/**
 * Arranca el servidor web y Socket.io sobre una base MongoDB.
 * Devuelve { servidor, url, cerrar } (lo usan también las pruebas).
 */
async function iniciar({ puerto = config.puerto, mongoUri = config.mongoUri, sesionesEnMemoria = false } = {}) {
  await mongoose.connect(mongoUri);

  const almacenSesiones = sesionesEnMemoria
    ? undefined
    : MongoStore.create({ client: mongoose.connection.getClient(), collectionName: 'sesiones', touchAfter: 3600 });
  const { app, sesion } = crearApp({ almacenSesiones });

  const servidor = http.createServer(app);
  const io = new Server(servidor, { maxHttpBufferSize: 1e6 });
  io.engine.use(sesion);
  const colaboracion = configurarColaboracion(io);
  app.set('colaboracion', colaboracion);

  await new Promise((resolve) => servidor.listen(puerto, resolve));
  const url = `http://localhost:${servidor.address().port}`;

  async function cerrar() {
    await colaboracion.guardarTodo();
    io.close();
    await new Promise((resolve) => servidor.close(() => resolve()));
    if (almacenSesiones && almacenSesiones.close) await almacenSesiones.close().catch(() => {});
    await mongoose.disconnect();
  }

  return { servidor, url, cerrar, colaboracion };
}

if (require.main === module) {
  iniciar().then(({ url, cerrar }) => {
    console.log(`Draw-ER escuchando en ${url}`);
    const apagar = async () => {
      console.log('Guardando diagramas abiertos y cerrando...');
      await cerrar();
      process.exit(0);
    };
    process.on('SIGINT', apagar);
    process.on('SIGTERM', apagar);
  }).catch((err) => {
    console.error('No se pudo iniciar el servidor:', err.message);
    console.error(`¿Está corriendo MongoDB en ${config.mongoUri}?`);
    process.exit(1);
  });
}

module.exports = { iniciar };

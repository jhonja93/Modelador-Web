'use strict';

// Utilidades de las pruebas: levantan el servidor real contra una base de
// pruebas y crean usuarios con su cookie de sesión.
process.env.NODE_ENV = 'test';

const request = require('supertest');
const { io } = require('socket.io-client');
const mongoose = require('mongoose');
const { iniciar } = require('../src/server');

const MONGO_PRUEBAS = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/drawer-test';

async function levantar() {
  const srv = await iniciar({ puerto: 0, mongoUri: MONGO_PRUEBAS, sesionesEnMemoria: true });
  await mongoose.connection.dropDatabase();
  await mongoose.syncIndexes();
  return srv;
}

let contador = 0;

/** Registra un usuario nuevo y devuelve { cookie, email, nombre, id, api }. */
async function crearUsuario(url, nombre = 'Usuario') {
  contador += 1;
  const email = `usuario${contador}.${Date.now()}@prueba.test`;
  const res = await request(url).post('/registro').type('form')
    .send({ nombre, email, password: 'clave-segura-123', confirmacion: 'clave-segura-123' });
  if (res.status !== 302) throw new Error(`Registro falló: ${res.status} ${res.text}`);
  const cookie = res.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
  const api = {
    get: (ruta) => request(url).get(ruta).set('Cookie', cookie),
    post: (ruta, cuerpo) => request(url).post(ruta).set('Cookie', cookie).send(cuerpo),
    patch: (ruta, cuerpo) => request(url).patch(ruta).set('Cookie', cookie).send(cuerpo),
    delete: (ruta) => request(url).delete(ruta).set('Cookie', cookie),
  };
  const yo = await mongoose.model('Usuario').findOne({ email });
  return { cookie, email, nombre, id: yo.id, api };
}

/** Conecta un cliente Socket.io con la sesión del usuario. */
function conectar(url, usuario) {
  return new Promise((resolve, reject) => {
    const socket = io(url, {
      transports: ['websocket'],
      extraHeaders: usuario ? { Cookie: usuario.cookie } : {},
      reconnection: false,
      forceNew: true,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

/** Espera el próximo evento (con límite de tiempo). */
function esperar(socket, evento, ms = 2000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`No llegó "${evento}"`)), ms);
    socket.once(evento, (dato) => { clearTimeout(t); resolve(dato); });
  });
}

/** Espera los próximos n eventos del mismo tipo. */
function recibir(socket, evento, n, ms = 2000) {
  return new Promise((resolve, reject) => {
    const datos = [];
    const t = setTimeout(() => { socket.off(evento, f); reject(new Error(`Llegaron ${datos.length} de ${n} "${evento}"`)); }, ms);
    function f(d) {
      datos.push(d);
      if (datos.length === n) { clearTimeout(t); socket.off(evento, f); resolve(datos); }
    }
    socket.on(evento, f);
  });
}

/** Verifica que un evento NO llegue en el tiempo dado. */
function noLlega(socket, evento, ms = 300) {
  return new Promise((resolve, reject) => {
    const f = () => reject(new Error(`Llegó "${evento}" y no debía`));
    socket.once(evento, f);
    setTimeout(() => { socket.off(evento, f); resolve(); }, ms);
  });
}

const unirse = (socket, id) => socket.timeout(2000).emitWithAck('unirse', id);
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { levantar, crearUsuario, conectar, esperar, recibir, noLlega, unirse, pausa, request };

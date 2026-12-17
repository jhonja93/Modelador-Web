'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { levantar, crearUsuario, conectar, esperar, recibir, noLlega, unirse, pausa } = require('./ayuda');

let srv;
before(async () => { srv = await levantar(); });
after(async () => { await srv.cerrar(); });

const entidad = (id, nombre, x = 10) => ({
  id, type: 'er.Entidad', position: { x, y: 20 }, size: { width: 160, height: 80 }, nombre, atributos: ['*id'],
});

async function diagramaCompartido() {
  const ana = await crearUsuario(srv.url, 'Ana');
  const beto = await crearUsuario(srv.url, 'Beto');
  const { id } = (await ana.api.post('/api/diagramas', { nombre: 'Colaborativo' })).body;
  await ana.api.post(`/api/diagramas/${id}/colaboradores`, { email: beto.email });
  return { ana, beto, id };
}

const sockets = [];
async function abrir(usuario) {
  const s = await conectar(srv.url, usuario);
  sockets.push(s);
  return s;
}
after(() => sockets.forEach((s) => s.disconnect()));

test('sin sesión no se puede conectar', async () => {
  await assert.rejects(conectar(srv.url, null), /no autenticado/);
});

test('los cambios de uno llegan al otro y se guardan', async () => {
  const { ana, beto, id } = await diagramaCompartido();
  const sa = await abrir(ana);
  const sb = await abrir(beto);

  const ra = await unirse(sa, id);
  assert.equal(ra.ok, true);
  assert.deepEqual(ra.celdas, []);

  const presenciaEnAna = esperar(sa, 'presencia');
  const rb = await unirse(sb, id);
  assert.deepEqual(rb.presentes.map((u) => u.nombre).sort(), ['Ana', 'Beto']);
  assert.equal((await presenciaEnAna).length, 2);

  // Agregar
  const llegaAgregar = esperar(sb, 'celda:agregar');
  const yoNoRecibo = noLlega(sa, 'celda:agregar');
  sa.emit('celda:agregar', entidad('e1', 'Cliente'));
  assert.equal((await llegaAgregar).nombre, 'Cliente');
  await yoNoRecibo;   // el emisor no recibe su propio cambio

  // Cambiar
  const llegaCambio = esperar(sa, 'celda:cambiar');
  sb.emit('celda:cambiar', { ...entidad('e1', 'Cliente'), position: { x: 300, y: 200 } });
  assert.deepEqual((await llegaCambio).position, { x: 300, y: 200 });

  // Otra entidad y una relación entre ambas (llegan en orden)
  const dos = recibir(sb, 'celda:agregar', 2);
  sa.emit('celda:agregar', entidad('e2', 'Pedido', 400));
  sa.emit('celda:agregar', { id: 'r1', type: 'er.Relacion', source: { id: 'e1' }, target: { id: 'e2' } });
  assert.deepEqual((await dos).map((c) => c.id), ['e2', 'r1']);

  // Datos inválidos: se ignoran
  sa.emit('celda:agregar', { sinId: true });
  sa.emit('celda:cambiar', entidad('no-existe', 'X'));
  await noLlega(sb, 'celda:agregar');

  // Se guarda en MongoDB (con un pequeño retraso)
  await pausa(1200);
  const guardado = await mongoose.model('Diagrama').findById(id).lean();
  assert.deepEqual(guardado.celdas.map((c) => c.id), ['e1', 'e2', 'r1']);
  assert.deepEqual(guardado.celdas[0].position, { x: 300, y: 200 });

  // Eliminar
  const llegaEliminar = esperar(sb, 'celda:eliminar');
  sa.emit('celda:eliminar', 'r1');
  assert.equal(await llegaEliminar, 'r1');

  // Quien entra después recibe el estado actual
  const sa2 = await abrir(ana);
  const r = await unirse(sa2, id);
  assert.deepEqual(r.celdas.map((c) => c.id), ['e1', 'e2']);
});

test('chat: los mensajes llegan a todos y quedan en el historial', async () => {
  const { ana, beto, id } = await diagramaCompartido();
  const sa = await abrir(ana);
  const sb = await abrir(beto);
  await unirse(sa, id);
  await unirse(sb, id);

  const enBeto = esperar(sb, 'chat:mensaje');
  const enAna = esperar(sa, 'chat:mensaje');
  const ack = await sa.timeout(2000).emitWithAck('chat:enviar', '  Hola, ¿agregamos la tabla Pedido?  ');
  assert.equal(ack.ok, true);
  const m = await enBeto;
  assert.equal(m.texto, 'Hola, ¿agregamos la tabla Pedido?');
  assert.equal(m.autor.nombre, 'Ana');
  await enAna;   // también le llega a quien lo envió

  assert.ok((await sa.timeout(2000).emitWithAck('chat:enviar', '   ')).error);

  const sb2 = await abrir(beto);
  const r = await unirse(sb2, id);
  assert.deepEqual(r.mensajes.map((x) => x.texto), ['Hola, ¿agregamos la tabla Pedido?']);
});

test('sin acceso no se puede unir ni editar', async () => {
  const { ana, id } = await diagramaCompartido();
  const intruso = await crearUsuario(srv.url, 'Intruso');
  const sa = await abrir(ana);
  const si = await abrir(intruso);
  await unirse(sa, id);

  assert.ok((await unirse(si, id)).error);
  assert.ok((await unirse(si, 'no-es-un-id')).error);

  // Aunque emita cambios, no llegan a nadie
  si.emit('celda:agregar', entidad('x1', 'Hackeo'));
  await noLlega(sa, 'celda:agregar');
});

test('al quitar a un colaborador se le cierra el diagrama', async () => {
  const { ana, beto, id } = await diagramaCompartido();
  const sa = await abrir(ana);
  const sb = await abrir(beto);
  await unirse(sa, id);
  const llegaBeto = esperar(sa, 'presencia');
  await unirse(sb, id);
  await llegaBeto;

  const revocado = esperar(sb, 'acceso:revocado');
  const presencia = esperar(sa, 'presencia');
  assert.equal((await ana.api.delete(`/api/diagramas/${id}/colaboradores/${beto.id}`)).status, 204);
  await revocado;
  assert.deepEqual((await presencia).map((u) => u.nombre), ['Ana']);

  // Sus cambios ya no llegan
  sb.emit('celda:agregar', entidad('z1', 'Tarde'));
  await noLlega(sa, 'celda:agregar');
});

test('renombrar y eliminar avisan a quienes tienen el diagrama abierto', async () => {
  const { ana, beto, id } = await diagramaCompartido();
  const sb = await abrir(beto);
  await unirse(sb, id);

  const renombrado = esperar(sb, 'diagrama:renombrado');
  await ana.api.patch(`/api/diagramas/${id}`, { nombre: 'Nuevo nombre' });
  assert.equal((await renombrado).nombre, 'Nuevo nombre');

  const eliminado = esperar(sb, 'diagrama:eliminado');
  await ana.api.delete(`/api/diagramas/${id}`);
  await eliminado;
  assert.equal(await mongoose.model('Diagrama').exists({ _id: id }), null);
});

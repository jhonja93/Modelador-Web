'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { levantar, crearUsuario, request } = require('./ayuda');

let srv;
before(async () => { srv = await levantar(); });
after(async () => { await srv.cerrar(); });

test('registro, ingreso y salida', async () => {
  const ana = await crearUsuario(srv.url, 'Ana');
  assert.equal((await ana.api.get('/')).status, 200);

  // Correo repetido
  const repetido = await request(srv.url).post('/registro').type('form')
    .send({ nombre: 'Otra', email: ana.email, password: '12345678', confirmacion: '12345678' });
  assert.equal(repetido.status, 409);

  // Contraseña corta
  const corta = await request(srv.url).post('/registro').type('form')
    .send({ nombre: 'X', email: 'x@prueba.test', password: '123', confirmacion: '123' });
  assert.equal(corta.status, 400);

  // Ingreso
  const mal = await request(srv.url).post('/ingresar').type('form').send({ email: ana.email, password: 'otra-clave' });
  assert.equal(mal.status, 401);
  const bien = await request(srv.url).post('/ingresar').type('form').send({ email: ana.email.toUpperCase(), password: 'clave-segura-123' });
  assert.equal(bien.status, 302);
  assert.equal(bien.headers.location, '/');

  // Sin sesión
  assert.equal((await request(srv.url).get('/')).headers.location, '/ingresar');
  assert.equal((await request(srv.url).get('/api/diagramas')).status, 401);

  // Salir
  const salir = await ana.api.post('/salir');
  assert.equal(salir.status, 302);
  assert.equal((await ana.api.get('/api/diagramas')).status, 401);
});

test('crear, listar, renombrar y eliminar diagramas', async () => {
  const ana = await crearUsuario(srv.url, 'Ana');
  assert.equal((await ana.api.post('/api/diagramas', { nombre: '' })).status, 400);

  const creado = await ana.api.post('/api/diagramas', { nombre: '  Biblioteca  ' });
  assert.equal(creado.status, 201);
  assert.equal(creado.body.nombre, 'Biblioteca');
  const id = creado.body.id;

  const lista = await ana.api.get('/api/diagramas');
  assert.equal(lista.body.propios.length, 1);
  assert.equal(lista.body.propios[0].dueno.nombre, 'Ana');
  assert.equal(lista.body.compartidos.length, 0);

  assert.equal((await ana.api.patch(`/api/diagramas/${id}`, { nombre: 'Biblioteca v2' })).body.nombre, 'Biblioteca v2');
  assert.equal((await ana.api.get(`/diagramas/${id}`)).status, 200);   // página del editor

  assert.equal((await ana.api.delete(`/api/diagramas/${id}`)).status, 204);
  assert.equal((await ana.api.get(`/api/diagramas/${id}`)).status, 404);
  assert.equal((await ana.api.get('/api/diagramas/no-es-un-id')).status, 404);
});

test('compartir y permisos', async () => {
  const ana = await crearUsuario(srv.url, 'Ana');
  const beto = await crearUsuario(srv.url, 'Beto');
  const carla = await crearUsuario(srv.url, 'Carla');
  const { id } = (await ana.api.post('/api/diagramas', { nombre: 'Tienda' })).body;

  // Sin compartir, Beto no lo ve ni puede abrirlo
  assert.equal((await beto.api.get(`/api/diagramas/${id}`)).status, 404);
  assert.equal((await beto.api.get(`/diagramas/${id}`)).status, 404);

  // Compartir
  assert.equal((await ana.api.post(`/api/diagramas/${id}/colaboradores`, { email: 'nadie@prueba.test' })).status, 404);
  const agregado = await ana.api.post(`/api/diagramas/${id}/colaboradores`, { email: beto.email.toUpperCase() });
  assert.equal(agregado.status, 201);
  assert.equal(agregado.body.nombre, 'Beto');
  await ana.api.post(`/api/diagramas/${id}/colaboradores`, { email: beto.email });   // no se duplica
  assert.equal((await ana.api.get(`/api/diagramas/${id}`)).body.colaboradores.length, 1);

  const deBeto = await beto.api.get('/api/diagramas');
  assert.equal(deBeto.body.compartidos.length, 1);
  assert.equal(deBeto.body.compartidos[0].dueno.nombre, 'Ana');

  // Beto colabora, pero no puede renombrar, eliminar ni compartir
  assert.equal((await beto.api.patch(`/api/diagramas/${id}`, { nombre: 'X' })).status, 403);
  assert.equal((await beto.api.delete(`/api/diagramas/${id}`)).status, 403);
  assert.equal((await beto.api.post(`/api/diagramas/${id}/colaboradores`, { email: carla.email })).status, 403);
  assert.equal((await beto.api.delete(`/api/diagramas/${id}/colaboradores/${ana.id}`)).status, 403);

  // Beto deja de colaborar por su cuenta
  assert.equal((await beto.api.delete(`/api/diagramas/${id}/colaboradores/${beto.id}`)).status, 204);
  assert.equal((await beto.api.get(`/api/diagramas/${id}`)).status, 404);
});

test('la API rechaza envíos que no son JSON (protección CSRF)', async () => {
  const ana = await crearUsuario(srv.url, 'Ana');
  const res = await request(srv.url).post('/api/diagramas').set('Cookie', ana.cookie)
    .type('form').send({ nombre: 'Desde otro sitio' });
  assert.equal(res.status, 415);
});

'use strict';

/** Páginas: redirige al ingreso si no hay sesión. */
function requiereSesion(req, res, next) {
  if (req.user) return next();
  res.redirect('/ingresar');
}

/** API: responde 401 en JSON si no hay sesión. */
function requiereSesionApi(req, res, next) {
  if (req.user) return next();
  res.status(401).json({ error: 'Debes iniciar sesión.' });
}

/**
 * Protección CSRF de la API, además de la cookie SameSite=Lax: POST, PUT y
 * PATCH deben enviar JSON. Otro sitio no puede mandar application/json (ni
 * un DELETE) sin pasar por CORS, que aquí no está habilitado.
 */
function soloJson(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return res.status(415).json({ error: 'Se esperaba JSON.' });
  }
  next();
}

module.exports = { requiereSesion, requiereSesionApi, soloJson };

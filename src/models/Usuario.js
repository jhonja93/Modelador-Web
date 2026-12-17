'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const usuarioSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String },          // vacío si solo entra con Google
  googleId: { type: String, index: { unique: true, sparse: true } },
  foto: { type: String },
}, { timestamps: true });

usuarioSchema.methods.definirPassword = async function (password) {
  this.passwordHash = await bcrypt.hash(password, 12);
};

usuarioSchema.methods.verificarPassword = function (password) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(password, this.passwordHash);
};

/** Datos que se pueden mostrar a otros usuarios. */
usuarioSchema.methods.publico = function () {
  return { id: this.id, nombre: this.nombre, email: this.email, foto: this.foto || null };
};

module.exports = mongoose.model('Usuario', usuarioSchema);

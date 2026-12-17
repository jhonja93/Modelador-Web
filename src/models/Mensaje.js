'use strict';

const mongoose = require('mongoose');

// Mensajes del chat de un diagrama.
const mensajeSchema = new mongoose.Schema({
  diagrama: { type: mongoose.Schema.Types.ObjectId, ref: 'Diagrama', required: true, index: true },
  autor: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
  texto: { type: String, required: true, trim: true, maxlength: 1000 },
}, { timestamps: { createdAt: 'fecha', updatedAt: false } });

mensajeSchema.methods.publico = function () {
  const autor = this.autor && this.autor.nombre ? this.autor : null;
  return {
    id: this.id,
    texto: this.texto,
    fecha: this.fecha,
    autor: autor ? { id: autor.id, nombre: autor.nombre } : { id: String(this.autor) },
  };
};

module.exports = mongoose.model('Mensaje', mensajeSchema);

'use strict';

const mongoose = require('mongoose');

const diagramaSchema = new mongoose.Schema({
  nombre: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
  dueno: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
  colaboradores: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', index: true }],
  // Celdas de JointJS (entidades y relaciones) tal como las da graph.toJSON().
  celdas: { type: [mongoose.Schema.Types.Mixed], default: [] },
}, { timestamps: true });

/** ¿El usuario puede ver y editar el diagrama? (dueño o colaborador) */
diagramaSchema.methods.tieneAcceso = function (usuarioId) {
  const id = String(usuarioId);
  return String(this.dueno._id || this.dueno) === id
    || this.colaboradores.some((c) => String(c._id || c) === id);
};

diagramaSchema.methods.esDueno = function (usuarioId) {
  return String(this.dueno._id || this.dueno) === String(usuarioId);
};

module.exports = mongoose.model('Diagrama', diagramaSchema);

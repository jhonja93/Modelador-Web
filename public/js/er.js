'use strict';

/* global joint */
// Figuras del diagrama entidad-relación para JointJS 4:
//   er.Entidad  – caja con el nombre y la lista de atributos
//   er.Relacion – línea con notación "pata de gallo" en cada extremo
const ER = (() => {
  const FUENTE = 'Segoe UI, system-ui, Arial, sans-serif';
  const COLOR_LINEA = '#4b5b73';
  const ALTO_TITULO = 32;
  const ALTO_LINEA = 19;

  const Entidad = joint.dia.Element.define('er.Entidad', {
    size: { width: 160, height: 70 },
    nombre: 'Entidad',
    atributos: [],
    color: '#2d7ff9',
    attrs: {
      body: {
        width: 'calc(w)', height: 'calc(h)', rx: 6, ry: 6,
        fill: '#ffffff', stroke: '#2d7ff9', strokeWidth: 2,
      },
      cabecera: { width: 'calc(w)', height: ALTO_TITULO, rx: 6, ry: 6, fill: '#2d7ff9' },
      cabeceraBase: { y: ALTO_TITULO - 8, width: 'calc(w)', height: 8, fill: '#2d7ff9' },
      titulo: {
        x: 'calc(0.5*w)', y: ALTO_TITULO / 2, textAnchor: 'middle', textVerticalAnchor: 'middle',
        fontSize: 14, fontWeight: 'bold', fontFamily: FUENTE, fill: '#ffffff', text: 'Entidad',
      },
      lista: {
        x: 12, y: ALTO_TITULO + 9, textVerticalAnchor: 'top', lineHeight: ALTO_LINEA,
        fontSize: 13, fontFamily: FUENTE, fill: '#1f2937', text: '',
      },
      // Punto desde el que se arrastra para crear una relación.
      conector: {
        magnet: true, r: 7, cx: 'calc(w)', cy: 'calc(0.5*h)',
        fill: '#2d7ff9', stroke: '#ffffff', strokeWidth: 2, cursor: 'crosshair',
      },
    },
  }, {
    markup: [
      { tagName: 'rect', selector: 'body' },
      { tagName: 'rect', selector: 'cabecera' },
      { tagName: 'rect', selector: 'cabeceraBase' },
      { tagName: 'text', selector: 'titulo' },
      { tagName: 'text', selector: 'lista' },
      { tagName: 'circle', selector: 'conector' },
    ],

    /** Recalcula textos, colores y tamaño a partir de nombre, atributos y color. */
    actualizar(opt = {}) {
      const nombre = this.get('nombre') || 'Entidad';
      const atributos = this.get('atributos') || [];
      const color = this.get('color') || '#2d7ff9';
      const lineas = atributos.map((a) => (a.startsWith('*') ? `🔑 ${a.slice(1).trim()}` : a));
      const largo = Math.max(nombre.length * 8.5 + 32, ...lineas.map((l) => l.length * 7.4 + 30), 150);
      this.resize(Math.round(largo), ALTO_TITULO + Math.max(lineas.length, 1) * ALTO_LINEA + 16, opt);
      this.attr({
        body: { stroke: color },
        cabecera: { fill: color },
        cabeceraBase: { fill: color },
        conector: { fill: color },
        titulo: { text: nombre },
        lista: { text: lineas.length ? lineas.join('\n') : ' ' },
      }, opt);
      return this;
    },
  });

  // Cardinalidades en notación pata de gallo. El origen (0,0) del trazo es el
  // punto donde la línea toca la entidad; +x avanza a lo largo de la línea.
  const circulo = (cx) => `M ${cx + 6} 0 a 6 6 0 1 0 -12 0 a 6 6 0 1 0 12 0`;
  const PATA = 'M 0 -9 L 14 0 L 0 9 M 0 0 H 14';
  const CARDINALIDADES = {
    'uno': { texto: 'Uno y solo uno (1)', d: 'M 0 0 H 18 M 9 -9 V 9 M 15 -9 V 9' },
    'cero-uno': { texto: 'Cero o uno (0..1)', d: `M 0 0 H 12 M 9 -9 V 9 ${circulo(20)}` },
    'uno-muchos': { texto: 'Uno o muchos (1..N)', d: `${PATA} H 22 M 19 -9 V 9` },
    'cero-muchos': { texto: 'Cero o muchos (0..N)', d: `${PATA} ${circulo(22)}` },
    'muchos': { texto: 'Muchos (N)', d: PATA },
  };

  function marcador(tipo) {
    const c = CARDINALIDADES[tipo] || CARDINALIDADES.uno;
    return { type: 'path', d: c.d, fill: '#ffffff', stroke: COLOR_LINEA, 'stroke-width': 2 };
  }

  const Relacion = joint.dia.Link.define('er.Relacion', {
    origen: 'uno',
    destino: 'cero-muchos',
    nombre: '',
    labels: [],
    connector: { name: 'rounded' },
    attrs: {
      linea: {
        connection: true, stroke: COLOR_LINEA, strokeWidth: 2, fill: 'none',
        sourceMarker: marcador('uno'), targetMarker: marcador('cero-muchos'),
      },
      // Área invisible más ancha para que sea fácil hacer clic en la línea.
      zona: { connection: true, stroke: 'transparent', strokeWidth: 14, fill: 'none', cursor: 'pointer' },
    },
  }, {
    markup: [
      { tagName: 'path', selector: 'zona' },
      { tagName: 'path', selector: 'linea', attributes: { 'pointer-events': 'none' } },
    ],
    defaultLabel: {
      markup: [{ tagName: 'rect', selector: 'fondo' }, { tagName: 'text', selector: 'texto' }],
      attrs: {
        texto: {
          fill: '#1f2937', fontSize: 12, fontFamily: FUENTE, fontStyle: 'italic',
          textAnchor: 'middle', textVerticalAnchor: 'middle', pointerEvents: 'none',
        },
        fondo: {
          ref: 'texto', x: 'calc(x-5)', y: 'calc(y-3)', width: 'calc(w+10)', height: 'calc(h+6)',
          rx: 4, ry: 4, fill: '#ffffff', stroke: '#cbd5e1',
        },
      },
      position: { distance: 0.5 },
    },

    /** Aplica nombre y cardinalidades a las marcas y la etiqueta. */
    actualizar(opt = {}) {
      const nombre = (this.get('nombre') || '').trim();
      this.attr('linea/sourceMarker', marcador(this.get('origen')), { ...opt, rewrite: true });
      this.attr('linea/targetMarker', marcador(this.get('destino')), { ...opt, rewrite: true });
      this.set('labels', nombre ? [{ attrs: { texto: { text: nombre } } }] : [], opt);
      return this;
    },
  });

  // Registro explícito en el espacio de nombres de JointJS.
  joint.shapes.er = Object.assign(joint.shapes.er || {}, { Entidad, Relacion });

  return { Entidad, Relacion, CARDINALIDADES };
})();

# Draw-ER

Editor web de **diagramas entidad-relación** para trabajar en equipo y en tiempo real: varias personas abren el mismo diagrama, ven los cambios de los demás al instante y conversan en un chat junto al lienzo.

Proyecto de la materia **Desarrollo de Aplicaciones Web** (ESPOL, 2016), modernizado y terminado en 2026.

## Funciones

- **Cuentas** con correo y contraseña, y opcionalmente inicio de sesión con Google.
- **Editor ER**
  - Entidades con nombre, atributos y color. La clave se marca con `*` y se muestra con 🔑.
  - Relaciones en notación **pata de gallo** con cinco cardinalidades: 1, 0..1, 1..N, 0..N y N.
  - Doble clic en el lienzo para crear una entidad. Para relacionar dos entidades, arrastra desde el círculo de una hasta la otra.
  - Zoom con la rueda del ratón, desplazamiento arrastrando el fondo y botón para ajustar el diagrama a la pantalla.
- **Colaboración en tiempo real** con Socket.io: los cambios llegan a los demás mientras se hacen, se ve quién está conectado y hay un chat con historial por diagrama.
- **Compartir** un diagrama con otras cuentas por su correo. El dueño puede quitar colaboradores, y un colaborador puede dejar de serlo.
- **Exportar** a PNG (a doble resolución) o a SVG.
- **Guardado automático** en MongoDB, sin botón de guardar.

## Requisitos

- [Node.js](https://nodejs.org/) 20 o superior.
- [MongoDB](https://www.mongodb.com/try/download/community) 6 o superior, local o en la nube (por ejemplo, MongoDB Atlas).

En Windows se pueden instalar con:

```powershell
winget install OpenJS.NodeJS.LTS MongoDB.Server
```

## Instalación

```bash
npm install
cp .env.example .env     # en Windows: copy .env.example .env
npm start
```

Luego abre <http://localhost:3000> y crea una cuenta.

Para desarrollo, `npm run dev` reinicia el servidor al guardar cambios.

### Configuración (`.env`)

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `PORT` | Puerto del servidor | `3000` |
| `BASE_URL` | Dirección pública; se usa para el regreso desde Google | `http://localhost:3000` |
| `MONGODB_URI` | Conexión a MongoDB | `mongodb://127.0.0.1:27017/drawer` |
| `SESSION_SECRET` | Firma las cookies de sesión. **Obligatorio en producción** | uno de desarrollo |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Activan el botón "Continuar con Google" | vacíos (desactivado) |

Para el inicio de sesión con Google, crea credenciales OAuth en la [consola de Google Cloud](https://console.cloud.google.com/apis/credentials) con esta URI de redirección: `BASE_URL/auth/google/callback`.

## Pruebas

```bash
npm test
```

Las pruebas levantan el servidor real contra la base `drawer-test`, que se borra al empezar, y cubren:

- Registro, ingreso y permisos.
- La API de diagramas y la función de compartir.
- La colaboración en tiempo real: sincronización, guardado, chat, expulsión de un colaborador y avisos al renombrar o eliminar.

Para usar otra base de pruebas, define `MONGODB_URI_TEST`.

## Estructura

```
src/
  server.js              arranque: HTTP + Socket.io + MongoDB
  app.js                 aplicación Express (seguridad, sesiones, rutas)
  config.js              lee la configuración del entorno
  auth/passport.js       estrategias de inicio de sesión
  models/                Usuario, Diagrama, Mensaje (Mongoose)
  routes/                páginas, autenticación y API JSON
  realtime/colaboracion.js   salas, sincronización y chat en tiempo real
  views/                 plantillas EJS
public/
  js/er.js               figuras ER para JointJS (entidad y relación)
  js/editor.js           editor: lienzo, panel de propiedades, chat, exportar
  js/panel.js            lista de diagramas
  css/app.css
test/                    pruebas con node:test, supertest y socket.io-client
```

### Cómo funciona la colaboración

El servidor mantiene en memoria cada diagrama abierto y es la fuente de verdad:

1. Cada cliente envía los cambios que hace: `celda:agregar`, `celda:cambiar` y `celda:eliminar`.
2. El servidor valida el cambio, lo aplica y lo reenvía a los demás de la sala.
3. Unos 800 ms después del último cambio, guarda el diagrama en MongoDB.

Así, arrastrar una entidad no genera una escritura en la base por cada movimiento. Cuando el último usuario sale, o el servidor se apaga, se guarda todo lo pendiente.

Socket.io comparte la sesión de Express, así que solo se conectan usuarios autenticados. Antes de entrar a una sala se verifica que el usuario tenga acceso al diagrama.

## Cambios respecto de la versión de 2016

| 2016 | 2026 |
|---|---|
| Express 4, Mongoose 4, Socket.io 1, Bower | Express 5, Mongoose 9, Socket.io 4, todo con npm |
| JointJS 0.9 copiado en el repositorio | `@joint/core` 4 desde npm |
| Registro con el servicio SOAP de la ESPOL, Facebook y Twitter | Correo y contraseña (bcrypt), con Google opcional |
| Guardar escribía en una carpeta `tmp/` inexistente | Guardado automático en MongoDB |
| No había forma de abrir un diagrama guardado | Panel con diagramas propios y compartidos |
| Sin servidor de Socket.io (el chat no funcionaba) | Colaboración y chat en tiempo real |
| "Compartir" no funcionaba; los diagramas compartidos eran imágenes de ejemplo | Compartir por correo, con permisos de dueño y colaborador |
| Exportar sin conectar a ningún botón | Exportar a PNG y SVG |
| Claves de OAuth y secreto de sesión escritos en el código | Variables de entorno (`.env`) |
| Sin pruebas | Pruebas automatizadas del servidor y del tiempo real |

> **Nota de seguridad:** las versiones anteriores de este repositorio incluían claves de OAuth de Facebook, Twitter y Google en `config/auth.js`. Ya no se usan y deben considerarse comprometidas: si esas aplicaciones siguen existiendo, hay que revocar o regenerar sus claves en la consola de cada plataforma.

## Autores

- Jhon Barreiro
- Daniel Izquierdo

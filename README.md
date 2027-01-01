<p align="center">
  <img src="public/img/puriqay-plus-by-puriqay.png" alt="Puriqay+" width="320">
</p>

# Puriqay+

Plataforma web para gestionar el voluntariado de [Puriqay](https://app.puriqay.org), una organización peruana de voluntariado universitario. Reúne en un solo lugar las jornadas, las inscripciones, la asistencia y los datos del equipo.

**En producción desde noviembre de 2026:** [app.puriqay.org](https://app.puriqay.org) (requiere una cuenta).

## Qué permite hacer

**A cada voluntario**

- Ver las próximas jornadas e indicar si asistirá.
- Mostrar un código QR personal para que el equipo registre su asistencia.
- Consultar sus horas y su historial de asistencias.
- Instalar la app en el celular.

**Al equipo interno, según su rol y área**

- Crear jornadas y administrar los lugares donde se realizan.
- Escanear el QR de los asistentes el día de la jornada.
- Ver quién asistirá, quién no y quién falta responder, y descargar la lista en Excel.
- Corregir asistencias y registrar incidencias, con historial de cambios.
- Gestionar los roles y las áreas de los voluntarios.
- Planificar las publicaciones del área de comunicación en un calendario.

## Tecnologías

| Parte | Herramientas |
|---|---|
| Interfaz | React 19, TypeScript, Tailwind CSS 4, React Router 7 |
| Datos y autenticación | Supabase (PostgreSQL y Auth) |
| Mapas y QR | Leaflet con OpenStreetMap, `react-qr-code`, `@yudiel/react-qr-scanner` |
| App instalable | `vite-plugin-pwa` |
| Construcción y calidad | Vite 8, Oxlint, Playwright |
| Despliegue | GitHub Actions y Cloudflare Pages |

## Cómo está organizado

Este repositorio contiene solo la interfaz. La app se comunica directamente con Supabase desde el navegador. El esquema de la base de datos y sus migraciones están en un repositorio privado.

- **Permisos:** dependen del rol (`ADMIN`, `COORDINADOR` o `VOLUNTARIO`) y del área. La interfaz oculta lo que no corresponde, pero las reglas las aplica la base de datos con políticas RLS.
- **Datos personales:** la app instalada guarda en caché solo sus propios archivos, nunca las respuestas de Supabase.

```text
src/
  components/   Pantallas y piezas de la interfaz
  lib/          Supabase, permisos, fechas, validaciones y Excel
scripts/        Despliegue, capturas, íconos y pruebas
docs/           Sistema de diseño y notas técnicas
```

## Ejecutar en local

Requiere Node.js 22.

```bash
git clone https://github.com/Puriqay/puriqay-web.git
cd puriqay-web
npm ci
npm run dev
```

El archivo `.env` apunta a la base de **producción**. Para desarrollar con datos de prueba, crea un `.env.local` con los valores de un Supabase local:

```bash
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | Inicia el servidor de desarrollo |
| `npm run build` | Revisa los tipos y construye la app |
| `npm run lint` | Revisa el código con Oxlint |
| `npm run preview` | Sirve la versión construida |
| `npm run prueba:talento` | Prueba de punta a punta de Talento Humano, solo contra un Supabase local |

## Contribuir

1. Crea una rama desde `main`.
2. Antes de cambiar la interfaz, lee el [sistema de diseño](docs/sistema-de-diseno.md).
3. Abre un pull request. GitHub Actions revisa el código y la construcción.
4. Al fusionarlo en `main`, se publica automáticamente en app.puriqay.org.

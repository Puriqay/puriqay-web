# Animación de bienvenida de Markus

Markus navideño aparece centrado en el nivel inferior de la pantalla al entrar a **Inicio** (con su chimenea y animación en Lottie). El componente es [`src/components/DragonPeek.tsx`](../src/components/DragonPeek.tsx), se muestra desde `Inicio.tsx`, y la regla de "ya la vio" está en [`src/lib/bienvenida.ts`](../src/lib/bienvenida.ts).

## Qué se ve (~10 s)

- Animación Lottie (`dragon_navidad_v2.json`, 368×346 a 30 fps, 301 cuadros).
- Aparece en el nivel inferior (centrado horizontalmente) solo en Inicio.
- Es decorativa: `pointer-events: none` y `position: fixed`, así que no bloquea clics ni mueve el layout.
- Se reproduce completa una sola vez y desaparece al terminar.

## Cuándo se reproduce sola

Una única vez por cada versión de la animación: la primera vez que la persona entra a Inicio después de que se publica. Después ya no aparece sola: ni en sus siguientes sesiones, ni al volver a Inicio desde otra sección, ni al recargar. Desde ahí, se ve solo con el botón.

No aparece sola si:

1. Ya la vio en esa versión, en ese navegador.
2. Tiene **ahorro de datos** activado o una red **2G/3G** (Network Information API; solo la informan Chrome, Edge y Android).
3. No logra empezar en **5 segundos** por conexión lenta. Esto también cubre Safari y Firefox.

Con **reducir movimiento** (`prefers-reduced-motion`) activado sí aparece sola, a propósito: es una sola vez y breve.

En los casos 2 y 3 no se marca como vista: en la siguiente visita lo vuelve a intentar sola.

## El botón del ojo

- Círculo `pq-brand` con un ojo blanco, dibujado en SVG, abajo a la derecha y solo en Inicio.
- Al pulsarlo reproduce la animación completa, siempre, aunque ya la haya visto, porque es una acción de la persona.
- Mientras la animación se ve, el botón se oculta y reaparece al terminar.
- Con internet lento, el botón late mientras la animación se descarga y no acepta otro clic.
- Se puede usar con teclado; los lectores de pantalla lo anuncian como "Ver la animación de Markus".

## Archivo de animación

Está en `public/media/dragon/dragon_navidad_v2.json` (~3,9 MB) y queda fuera del precache del service worker de la PWA (`vite.config.ts` solo precachea `js,css,html,png,svg`). Se descarga bajo demanda la primera vez que se reproduce y queda cacheado en memoria para repeticiones con el botón.

## Publicar una animación nueva

1. Reemplazar el archivo en `public/media/dragon/` y actualizar `RUTA_ANIMACION` en `DragonPeek.tsx`.
2. Cambiar el texto de `VERSION_ANIMACION` en `src/lib/bienvenida.ts` (por ejemplo `'2026-12-dragon-navidad'`).

Con eso, todas las personas la verán sola una vez más.

## Limitaciones

- "Ya la vio" se guarda en `localStorage`, por usuario y por navegador. Desde otro dispositivo, o tras borrar los datos del navegador, la persona la verá sola una vez más. Para que sea una sola vez en total habría que guardarlo en la base de datos, con una migración en el repositorio del backend.

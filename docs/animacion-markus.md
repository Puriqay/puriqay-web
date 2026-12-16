# Animación de bienvenida de Markus

Markus navideño (con gorro de Santa y suéter navideño) cruza la parte inferior de **Inicio** de izquierda a derecha sobre fondo transparente y saluda. El componente es [`src/components/DragonPeek.tsx`](../src/components/DragonPeek.tsx), se muestra desde `Inicio.tsx`, y la regla de "ya la vio" está en [`src/lib/bienvenida.ts`](../src/lib/bienvenida.ts).

## Qué se ve (8,1 s)

| Tiempo | Fase |
|---|---|
| 0,0 – 0,6 s | **Espera inicial:** lienzo vacío (Markus aparece en el cuadro 16). |
| 0,6 – 2,0 s | **Entrada:** entra por el borde izquierdo y se detiene mirando al frente, un poco a la izquierda del centro. |
| 2,0 – 3,5 s | **Gestos:** pequeños gestos con brazos y puños, sonriendo. |
| 4,0 – 5,5 s | **Giro:** gira de perfil y vuelve a mirar al frente, animado. |
| 6,0 – 7,0 s | **Saludo:** guiña un ojo, levanta la mano para saludar y abre los brazos. |
| 7,3 – 8,0 s | **Salida:** sale por el borde derecho, de perfil. |
| 8,0 – 8,1 s | **Cierre:** cuadro totalmente transparente (100 ms en el WebP; en el WebM, 3 cuadros, hasta 8,125 s). Al cumplirse la duración (`8099 ms` en WebP o `ended` en WebM) el componente se oculta. |

- Aparece solo en Inicio.
- Es decorativa: `pointer-events: none`, `position: fixed` y fondo transparente, así que deja ver la página de Inicio detrás, no bloquea clics ni mueve el layout.
- Tamaño y posición: cuadro `16:9` con `aspect-ratio: 16 / 9`, sin recortar el video. En celular queda centrado abajo (`bottom: 0`) con `width: min(80%, calc(50dvh * 16 / 9))`: el 80 % deja a Markus de una altura parecida a la de las animaciones anteriores en la esquina (en un celular de 390 px, unos 129 px de alto frente a los 138 de antes), para que tape menos las tarjetas. Como el cuadro ya no llega a los bordes de la pantalla, en celular sus extremos se desvanecen (`mask-image` con un degradado del 12 % a cada lado), así Markus se funde al entrar y salir en vez de cortarse en una línea. En escritorio (`>= 768 px`) arranca alineado al borde izquierdo del contenido de Inicio ("Próximas Jornadas") y a la altura inferior de "Cerrar Sesión" (`bottom-4`, o `bottom-3` en pantallas bajas `<= 800 px`), limitado también al ancho del contenedor de Inicio. Tanto en celular como en computadora el alto visible no supera la mitad de la pantalla (`50dvh`): en celular vertical (`390×844`) mide unos `312×176 px`; en laptop (`1366×768`), unos `683×384 px`; y en escritorio (`1920×1080`), `960×540 px`.

## Cuándo se reproduce sola

Una única vez por cada versión de la animación: la primera vez que la persona entra a Inicio después de que se publica. Después ya no aparece sola: ni en sus siguientes sesiones, ni al volver a Inicio desde otra sección, ni al recargar. Desde ahí, se ve solo con el botón.

No aparece sola si:

1. Ya la vio en esa versión, en ese navegador.
2. Tiene **ahorro de datos** activado o una red **2G/3G** (Network Information API; solo la informan Chrome, Edge y Android).
3. No logra empezar en **4 segundos** por conexión lenta. Esto también cubre Safari y Firefox.

Con **reducir movimiento** (`prefers-reduced-motion`) activado sí aparece sola, a propósito: es una sola vez por versión, dura unos 8 s y después solo se ve con el botón.

En los casos 2 y 3 no se marca como vista: en la siguiente visita lo vuelve a intentar sola. El video arranca en `canplaythrough`, es decir, cuando el navegador estima que puede reproducirlo completo sin trabarse.

## El botón del ojo

- Círculo `pq-brand` con un ojo blanco, dibujado en SVG, abajo a la derecha y solo en Inicio.
- Al pulsarlo reproduce la animación completa, siempre, aunque ya la haya visto, porque es una acción de la persona.
- Mientras la animación se ve, el botón se oculta y reaparece al terminar.
- Con internet lento, el botón late mientras la animación se descarga y no acepta otro clic.
- Se puede usar con teclado; los lectores de pantalla lo anuncian como "Ver la animación de Markus".

## Archivos por navegador

Están en `public/media/dragon/`. Cada persona descarga solo el que le corresponde, y al repetir con el botón no se vuelve a descargar.

| Navegador | Archivo | Peso |
|---|---|---|
| Chrome, Edge, Firefox | `dragon-esquina.webm`: VP9 con transparencia, 960×540 | 2,47 MB |
| Safari en pantalla grande (Mac) | `dragon-esquina.webp`: WebP animado, 960×540 | 4,16 MB |
| iPhone, iPad y celulares con Safari | `dragon-esquina-movil.webp`: WebP animado, 640×360 | 2,51 MB |

Safari no muestra el canal alfa de WebM, y en iOS todos los navegadores usan su motor; por eso ahí va el WebP.

## Publicar una animación nueva

1. Reemplazar los archivos de `public/media/dragon/`, con los mismos nombres y la proporción 16:9 (960×540 en escritorio, 640×360 en móvil). Al exportarlos:
   - Los WebP deben reproducirse **una sola vez** (`loop = 1`, no `0`, que es infinito), con color de fondo transparente.
   - El **último cuadro** de los tres archivos debe ser **totalmente transparente**, así Markus termina fuera de cuadro y no desaparece de golpe. En los WebP ese cuadro debe cubrir todo el lienzo sin mezclarse con el anterior.
   - Se puede comprobar con `webpinfo` (o leyendo la cabecera `ANIM`) y con `ffprobe` para el WebM.
2. Cambiar el texto de `VERSION_ANIMACION` en `src/lib/bienvenida.ts`, por ejemplo de `'2026-12-dragon-navidad'` a `'2027-02-dragon-verano'` (formato `AAAA-MM-dragon-temporada`).

Con eso, todas las personas la verán sola una vez más. Si la nueva tiene otra duración, ajustar también `DURACION_MS` en `DragonPeek.tsx` a la suma real de los tiempos de cuadro del WebP en milisegundos, incluido el cuadro vacío final (en la actual, `8099` ms), porque el WebP no avisa cuándo termina. Si el temporizador se atrasa, el WebP se queda en su último cuadro, vacío, hasta que se oculta.

## Limitaciones

- "Ya la vio" se guarda en `localStorage`, por usuario y por navegador. Desde otro dispositivo, o tras borrar los datos del navegador, la persona la verá sola una vez más. Para que sea una sola vez en total habría que guardarlo en la base de datos, con una migración en el repositorio del backend.
- No se probó en un Safari ni en un iPhone reales; ese comportamiento se verificó simulando el navegador desde Edge.

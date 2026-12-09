# Apertura temática (Navidad)

Recurso independiente para probar y ajustar la apertura animada antes o aparte de `src/`: **no entra en el build** de la aplicación.

Es una animación de apertura centrada en la pantalla usando `logo-animado-navideno.svg`: sobre el color sólido de inicio, aparece el círculo de Puriqay, se dibuja el isotipo P, se encienden las guirnaldas de luces, cae la estrella navideña y pasa un destello final antes de desvanecerse sobre la vista siguiente. Dura unos 6,4 s a velocidad normal, y con "reducir movimiento" activado muestra el logo estático un instante y se desvanece.

- `logo-animado-navideno.svg`: el logotipo navideño animado en SVG.
- `apertura.js` y `apertura.css`: la animación de apertura (`PuriqayApertura.mostrar({ tema })`).
- `demo.html`: un marco de celular con un inicio de sesión simulado, para probarla con tres temas (`claro`, `navidad`, `noche`) y a distintas velocidades. Se abre servida por HTTP desde la raíz del repo (por ejemplo `npx serve .` → `/recursos/apertura-tematica/demo.html`); abierta como archivo (`file://`) no puede cargar el SVG.

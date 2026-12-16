# Apertura temática (Navidad)

Recurso independiente para probar y ajustar la apertura animada antes o aparte de `src/`: **no entra en el build** de la aplicación.

Es una animación de apertura centrada en la pantalla usando `regalo-logo-animado.svg`: sobre el color sólido de inicio, aparece un regalo navideño, se agita, abre la tapa y revela el logotipo de Puriqay con guirnaldas de luces, estrella y destello final antes de desvanecerse sobre la vista siguiente. Dura unos 8,2 s a velocidad normal, y con "reducir movimiento" activado muestra la escena estática un instante y se desvanece.

- `regalo-logo-animado.svg`: la animación del regalo navideño con el logotipo en SVG. La app usa su copia en `src/assets/regalo-logo-animado.svg`, igual salvo que esta conserva los metadatos de origen (C2PA); si se cambia la animación, actualizar las dos.
- `apertura.js` y `apertura.css`: la animación de apertura (`PuriqayApertura.mostrar({ tema })`).
- `demo.html`: un marco de celular con un inicio de sesión simulado, para probarla con tres temas (`claro`, `navidad`, `noche`) y a distintas velocidades. Se abre servida por HTTP desde la raíz del repo (por ejemplo `npx serve .` → `/recursos/apertura-tematica/demo.html`); abierta como archivo (`file://`) no puede cargar el SVG.

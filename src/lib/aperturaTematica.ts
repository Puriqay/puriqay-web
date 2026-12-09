// Apertura temática navideña de la app instalada. Sigue a la pantalla de inicio que
// dibuja el sistema (fondo blanco del manifest): muestra el logo animado navideño
// centrado en la pantalla (círculo, isotipo P, guirnaldas de luces, estrella y destello)
// y al terminar se desvanece suavemente sobre la app.
// El recurso independiente, con temas y página de prueba, está en
// recursos/apertura-tematica/.
import './aperturaTematica.css';
import logoNavidenoSvg from '../assets/logo-animado-navideno.svg?raw';

// Momentos de la animación en ms, coordinados con logo-animado-navideno.svg.
const T = {
  salida: 5900, // se desvanece sobre la app tras el destello final
  fin: 6400,    // se quita la apertura
};

// Pone la apertura centrada encima de la app y la quita sola al terminar.
export function mostrarApertura(): Promise<void> {
  const ancho = window.innerWidth;
  const alto = window.innerHeight;
  const tamano = Math.round(Math.min(340, Math.max(200, Math.min(ancho, alto) * 0.68)));
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const raiz = document.createElement('div');
  raiz.className = 'pq-apertura';
  raiz.setAttribute('aria-hidden', 'true');

  const logoCont = document.createElement('div');
  logoCont.className = 'pq-ap-logo';
  logoCont.style.width = `${tamano}px`;
  logoCont.style.height = `${tamano}px`;
  logoCont.innerHTML = logoNavidenoSvg;

  raiz.append(logoCont);
  document.body.append(raiz);

  const salir = 'cubic-bezier(.4,0,.2,1)';

  return new Promise((resolver) => {
    const terminar = (ms: number) => setTimeout(() => { raiz.remove(); resolver(); }, ms);

    if (reducir) {
      raiz.animate([{ opacity: 1 }, { opacity: 0 }], {
        fill: 'forwards',
        delay: 800,
        duration: 300,
        easing: salir,
      });
      terminar(1150);
      return;
    }

    raiz.animate([{ opacity: 1 }, { opacity: 0 }], {
      fill: 'forwards',
      delay: T.salida,
      duration: T.fin - T.salida,
      easing: salir,
    });
    // Desde aquí la app ya se puede tocar.
    setTimeout(() => { raiz.style.pointerEvents = 'none'; }, T.salida);
    terminar(T.fin);
  });
}

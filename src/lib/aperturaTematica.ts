// Apertura temática navideña de la app instalada. Sigue a la pantalla de inicio que
// dibuja el sistema (fondo blanco del manifest): muestra el regalo navideño que se abre
// y revela el logo animado centrado en la pantalla, y al terminar se desvanece sobre la app.
// El recurso independiente, con temas y página de prueba, está en
// recursos/apertura-tematica/.
import './aperturaTematica.css';
import regaloLogoSvg from '../assets/regalo-logo-animado.svg?raw';

// Momentos de la animación en ms, coordinados con regalo-logo-animado.svg.
const T = {
  salida: 7700, // se desvanece sobre la app tras el destello final
  fin: 8200,    // se quita la apertura
};

// Pone la apertura centrada encima de la app y la quita sola al terminar.
export function mostrarApertura(): Promise<void> {
  const ancho = window.innerWidth;
  const alto = window.innerHeight;
  const altoLogo = Math.round(Math.min(440, Math.max(250, Math.min(alto * 0.54, (ancho * 0.72) * (364 / 250)))));
  const anchoLogo = Math.round(altoLogo * (250 / 364));
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const raiz = document.createElement('div');
  raiz.className = 'pq-apertura';
  raiz.setAttribute('aria-hidden', 'true');

  const logoCont = document.createElement('div');
  logoCont.className = 'pq-ap-logo';
  logoCont.style.width = `${anchoLogo}px`;
  logoCont.style.height = `${altoLogo}px`;
  logoCont.innerHTML = regaloLogoSvg;

  raiz.append(logoCont);
  document.body.append(raiz);

  const salir = 'cubic-bezier(.4,0,.2,1)';

  return new Promise((resolver) => {
    let quitada = false;
    const quitar = () => {
      if (quitada) return;
      quitada = true;
      window.removeEventListener('keydown', saltarConTecla);
      raiz.remove();
      resolver();
    };
    const terminar = (ms: number) => setTimeout(quitar, ms);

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

    const salida = raiz.animate([{ opacity: 1 }, { opacity: 0 }], {
      fill: 'forwards',
      delay: T.salida,
      duration: T.fin - T.salida,
      easing: salir,
    });
    // Desde aquí la app ya se puede tocar y ya no se puede saltar: está desapareciendo.
    const tocable = setTimeout(() => {
      raiz.style.pointerEvents = 'none';
      window.removeEventListener('keydown', saltarConTecla);
    }, T.salida);
    const fin = terminar(T.fin);

    // Un toque, clic o Enter/Espacio/Escape la salta: se desvanece en 300 ms. Se usa
    // `click` y no `pointerdown` para que el gesto termine entero sobre la apertura:
    // con un toque largo, el `click` caería en lo que hay debajo si ya se hubiera quitado.
    let saltada = false;
    const saltar = () => {
      if (saltada || quitada) return;
      saltada = true;
      window.removeEventListener('keydown', saltarConTecla);
      clearTimeout(tocable);
      clearTimeout(fin);
      salida.cancel();
      raiz.animate([{ opacity: 1 }, { opacity: 0 }], { fill: 'forwards', duration: 300, easing: salir });
      terminar(300);
    };
    function saltarConTecla(e: KeyboardEvent) {
      // Los atajos (Ctrl+R, Ctrl+C, …) y las demás teclas siguen llegando a la app.
      if (e.ctrlKey || e.metaKey || e.altKey || !['Enter', ' ', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      saltar();
    }
    raiz.addEventListener('click', saltar);
    window.addEventListener('keydown', saltarConTecla);
  });
}

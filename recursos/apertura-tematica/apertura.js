/*
 * Apertura temática de Puriqay (Navidad): muestra el archivo `regalo-logo-animado.svg`
 * centrado en la pantalla sobre el fondo de inicio y luego se desvanece sobre la vista
 * siguiente.
 *
 * Uso:
 *   <link rel="stylesheet" href="apertura.css">
 *   <script src="apertura.js"></script>
 *   PuriqayApertura.mostrar({ tema: 'claro' }).then(() => { ... });
 *
 * La vista siguiente (p. ej. el inicio de sesión) debe estar ya dibujada debajo:
 * la apertura se pone encima y se quita sola al terminar.
 */
(function () {
  const SCRIPT_SRC = document.currentScript ? document.currentScript.src : window.location.href;
  const SVG_URL = new URL('regalo-logo-animado.svg', SCRIPT_SRC).href;

  // Colores de cada tema. `fondo` es el degradado al que pasa el color sólido.
  const TEMAS = {
    claro: {
      fondo: 'linear-gradient(180deg, #FFFFFF 0%, #FDF8EC 55%, #E3F4F2 100%)',
    },
    navidad: {
      fondo: 'linear-gradient(180deg, #062B2A 0%, #093D3B 60%, #05201F 100%)',
    },
    noche: {
      fondo: 'linear-gradient(180deg, #164645 0%, #0B2223 55%, #050B0B 100%)',
    },
  };

  // Momentos de la animación en ms (a velocidad 1), coordinados con regalo-logo-animado.svg.
  const T = {
    tema: 350,    // el color sólido empieza a pasar al degradado del tema
    salida: 7700, // todo se desvanece sobre la app (después del destello final)
    fin: 8200,    // se quita la apertura
  };

  let cacheSvg = null;
  function cargarLogo() {
    if (!cacheSvg) {
      cacheSvg = fetch(SVG_URL).then((r) => {
        if (!r.ok) throw new Error('No se pudo cargar ' + SVG_URL);
        return r.text();
      }).catch((err) => {
        cacheSvg = null;
        throw err;
      });
    }
    return cacheSvg;
  }

  const crear = (clase) => {
    const el = document.createElement('div');
    el.className = clase;
    return el;
  };

  function mostrar(opciones) {
    const o = Object.assign({
      tema: 'claro',
      velocidad: 1,               // 0.5 = a la mitad de velocidad, para revisarla
      colorFondoInicial: '#ffffff',
      contenedor: document.body,
    }, opciones);
    const tema = TEMAS[o.tema] || TEMAS.claro;
    const k = 1 / o.velocidad;
    const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cont = o.contenedor;
    const ancho = cont === document.body ? window.innerWidth : cont.clientWidth;
    const alto = cont === document.body ? window.innerHeight : cont.clientHeight;
    const altoLogo = Math.round(Math.min(440, Math.max(250, Math.min(alto * 0.54, (ancho * 0.72) * (364 / 250)))));
    const anchoLogo = Math.round(altoLogo * (250 / 364));

    const raiz = crear('pq-apertura' + (cont === document.body ? ' pq-ap-fija' : ''));
    raiz.setAttribute('role', 'presentation');
    raiz.style.setProperty('--pq-ap-base', o.colorFondoInicial);
    raiz.style.setProperty('--pq-ap-fondo', tema.fondo);

    const capaFondo = crear('pq-ap-capa');
    const base = crear('pq-ap-capa pq-ap-base');
    const degradado = crear('pq-ap-capa pq-ap-tema');
    capaFondo.append(base, degradado);

    const capaLogo = crear('pq-ap-centro');
    const logoCont = crear('pq-ap-logo');
    logoCont.style.width = anchoLogo + 'px';
    logoCont.style.height = altoLogo + 'px';
    capaLogo.append(logoCont);

    raiz.append(capaFondo, capaLogo);
    cont.append(raiz);

    const anim = (el, cuadros, op) => el.animate(cuadros, Object.assign({ fill: 'forwards' }, op, {
      delay: (op.delay || 0) * k,
      duration: op.duration * k,
    }));
    const salir = 'cubic-bezier(.4,0,.2,1)';

    return cargarLogo().then((svgMarkup) => {
      logoCont.innerHTML = svgMarkup;
      const svg = logoCont.querySelector('svg');
      if (svg && !reducir && o.velocidad !== 1 && typeof svg.getAnimations === 'function') {
        svg.getAnimations({ subtree: true }).forEach((a) => {
          a.playbackRate = o.velocidad;
        });
      }

      return new Promise((resolver) => {
        if (reducir) {
          anim(degradado, [{ opacity: 0 }, { opacity: 1 }], { delay: 150, duration: 250 });
          anim(raiz, [{ opacity: 1 }, { opacity: 0 }], { delay: 800, duration: 300 });
          setTimeout(() => { raiz.remove(); resolver(); }, 1150 * k);
          return;
        }

        anim(degradado, [{ opacity: 0 }, { opacity: 1 }], { delay: T.tema, duration: 450, easing: 'ease-out' });
        anim(raiz, [{ opacity: 1 }, { opacity: 0 }], { delay: T.salida, duration: T.fin - T.salida, easing: salir });

        setTimeout(() => { raiz.style.pointerEvents = 'none'; }, T.salida * k);
        setTimeout(() => { raiz.remove(); resolver(); }, T.fin * k);
      });
    }).catch(() => {
      raiz.remove();
    });
  }

  window.PuriqayApertura = { mostrar, temas: Object.keys(TEMAS) };
})();

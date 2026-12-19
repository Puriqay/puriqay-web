import { useCallback, useEffect, useRef, useState } from 'react';
import { animacionVista, marcarAnimacion } from '../lib/bienvenida';

// Markus navideño cruza el cuadro de izquierda a derecha sobre fondo transparente
// en Inicio: entra por la izquierda, hace gestos, gira, guiña un ojo, saluda y
// sale por la derecha. Se reproduce sola solo la primera vez que la persona ve
// esta versión (ver bienvenida.ts) y si su conexión alcanza; si no, o después,
// con el botón del ojo. La animación es decorativa: no recibe clics
// (pointer-events: none) y, al ser position: fixed, no mueve el layout.
const RUTA = '/media/dragon/dragon-esquina';
// Suma de los tiempos de cuadro del WebP, incluido el cuadro vacío final de 100 ms.
const DURACION_MS = 8099;
// Si sola no logra empezar en este tiempo (conexión lenta), se cancela sin marcarla
// como vista: queda el botón y se vuelve a intentar sola en la siguiente visita.
const ESPERA_AUTOMATICA_MS = 4000;

// Safari no muestra el canal alfa de WebM: ahí va el WebP animado. En iPhone/iPad
// todos los navegadores usan el motor de Safari (también Chrome o Firefox para iOS).
const usaWebP = () => {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);
  return ios || safari;
};

// Ahorro de datos activado o red 2G/3G. Solo Chrome/Edge (y Android) lo informan;
// en Safari y Firefox lo cubre ESPERA_AUTOMATICA_MS.
const conexionLenta = () => {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType ?? ''));
};

// El cuadro es 16:9 (960×540 escritorio, 640×360 móvil) con fondo transparente y
// Markus cruza de izquierda a derecha. Tanto en celular como en computadora su
// alto nunca supera la mitad del alto de la pantalla (50dvh) sin recortar el video.
// En celular queda centrado abajo y ocupa como máximo el 80 % del ancho, para que
// Markus no sea más alto que en las animaciones anteriores y tape menos las tarjetas.
// Como así el cuadro ya no llega a los bordes de la pantalla, sus extremos se
// desvanecen (mask-image) para que Markus se funda al entrar y salir en vez de
// cortarse en una línea;
// en escritorio (md:) arranca en el borde izquierdo de Inicio ("Próximas Jornadas")
// y a la altura inferior de "Cerrar Sesión".
const estilo = {
  height: 'auto',
  aspectRatio: '16 / 9',
  pointerEvents: 'none',
  zIndex: 30,
} as const;

const posicionYTamano =
  'fixed left-1/2 bottom-0 -translate-x-1/2 md:left-auto md:translate-x-0 md:bottom-4 pantalla-baja:md:bottom-3 w-[min(80%,calc(50dvh*16/9))] max-md:[mask-image:linear-gradient(to_right,transparent,#000_12%,#000_88%,transparent)] md:w-[min(var(--ancho-inicio,100%),calc(50dvh*16/9))]';

// El WebP se descarga una vez (el de 640×360 en pantallas chicas, el de 960×540
// en las demás); cada repetición usa una URL blob nueva para que empiece desde el principio.
let webp: Promise<Blob> | null = null;
const cargarWebP = () => (webp ??= fetch(
  window.matchMedia('(max-width: 639px)').matches ? `${RUTA}-movil.webp` : `${RUTA}.webp`,
).then(r => {
  if (!r.ok) throw new Error(String(r.status));
  return r.blob();
}).catch(e => { webp = null; throw e; }));

type PropsAnimacion = { automatica: boolean; onEmpieza: () => void; onTerminar: () => void };

function Animacion({ automatica, onEmpieza, onTerminar }: PropsAnimacion) {
  const [modo] = useState(() => (usaWebP() ? 'webp' : 'video'));
  const video = useRef<HTMLVideoElement>(null);
  const imagen = useRef<HTMLImageElement>(null);
  const [blob, setBlob] = useState<string | null>(null);
  const empezo = useRef(false);

  // En escritorio el cuadro se alinea al ancho del contenedor de Inicio para no
  // desbordar en pantallas medianas (p. ej. 768–1023 px con menú abierto).
  useEffect(() => {
    const el = video.current ?? imagen.current;
    const padre = el?.parentElement;
    if (!el || !padre) return;
    const actualizar = () => el.style.setProperty('--ancho-inicio', `${padre.clientWidth}px`);
    actualizar();
    const ro = new ResizeObserver(actualizar);
    ro.observe(padre);
    return () => ro.disconnect();
  }, [blob]);

  const empezar = useCallback(() => {
    if (empezo.current) return;
    empezo.current = true;
    onEmpieza();
  }, [onEmpieza]);

  // Sola, si no empieza a tiempo se abandona.
  useEffect(() => {
    if (!automatica) return;
    const t = setTimeout(() => { if (!empezo.current) onTerminar(); }, ESPERA_AUTOMATICA_MS);
    return () => clearTimeout(t);
  }, [automatica, onTerminar]);

  // El video arranca cuando el navegador estima que puede reproducirlo completo sin
  // detenerse (canplaythrough), no apenas tiene el primer cuadro. React no escribe
  // el atributo `muted` en el HTML y sin él se puede bloquear: se fija la propiedad.
  const reproducir = () => {
    const v = video.current;
    if (!v || empezo.current) return;
    v.muted = true;
    v.play().then(empezar).catch(onTerminar);
  };

  useEffect(() => {
    if (modo !== 'webp') return;
    let url: string | null = null;
    let vivo = true;
    cargarWebP()
      .then(b => { if (vivo) { url = URL.createObjectURL(b); setBlob(url); empezar(); } })
      .catch(() => { if (vivo) onTerminar(); });
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [modo, empezar, onTerminar]);

  // El WebP no avisa cuando termina: se espera lo que dura desde que se muestra.
  // Se reproduce una sola vez (loop = 1) y su último cuadro es transparente, así que
  // si este temporizador se atrasa (pestaña en segundo plano, equipo ocupado) solo
  // queda un cuadro vacío en pantalla un poco más; Markus no vuelve a cruzar.
  useEffect(() => {
    if (!blob) return;
    const t = setTimeout(onTerminar, DURACION_MS);
    return () => clearTimeout(t);
  }, [blob, onTerminar]);

  if (modo === 'video') {
    return (
      <video
        ref={video}
        src={`${RUTA}.webm`}
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        aria-hidden="true"
        tabIndex={-1}
        onCanPlayThrough={reproducir}
        onEnded={onTerminar}
        onError={onTerminar}
        className={posicionYTamano}
        style={estilo}
      />
    );
  }
  if (!blob) return null;
  return <img ref={imagen} src={blob} alt="" aria-hidden="true" draggable={false} className={posicionYTamano} style={estilo} />;
}

// Botón del ojo (color del logo, pq-brand), dibujado en SVG para que se vea nítido.
// Mientras la animación se descarga tras pulsarlo, late y no acepta otro clic.
export function BotonVerAnimacion({ cargando, onClick }: { cargando: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={cargando}
      aria-busy={cargando}
      aria-label={cargando ? 'Cargando la animación de Markus' : 'Ver la animación de Markus'}
      title={cargando ? 'Cargando la animación…' : 'Ver la animación de Markus'}
      className={`fixed right-4 bottom-4 z-30 w-12 h-12 rounded-full shadow-pq-card transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:shadow-pq-focus ${cargando ? 'animate-pulse cursor-wait' : ''}`}
    >
      <svg viewBox="0 0 48 48" className="w-full h-full" aria-hidden="true">
        <circle cx="24" cy="24" r="24" className="fill-pq-brand" />
        <path d="M6 24 C12 14.2 36 14.2 42 24 C36 33.8 12 33.8 6 24 Z" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="24" cy="24" r="8.6" fill="none" stroke="#fff" strokeWidth="2.4" />
        <circle cx="24" cy="24" r="3.7" fill="#fff" />
        <circle cx="25.7" cy="22.3" r="1.5" className="fill-pq-brand" />
      </svg>
    </button>
  );
}

type Estado = 'quieto' | 'cargando' | 'en_curso';

export default function DragonPeek({ userId }: { userId: string }) {
  // Sola, solo si esta versión es nueva para la persona y su conexión no es lenta.
  // También con "reducir movimiento", a propósito: se reproduce sola una sola vez por
  // versión (unos 8 s cruzando la parte inferior) y luego solo con el botón.
  // Con el botón se reproduce siempre: es una acción suya.
  const [automatica, setAutomatica] = useState(
    () => !animacionVista(userId) && !conexionLenta());
  const [ronda, setRonda] = useState(automatica ? 1 : 0);
  const [estado, setEstado] = useState<Estado>(automatica ? 'cargando' : 'quieto');

  // Se da por vista solo cuando de verdad empezó sola.
  const empieza = useCallback(() => {
    setEstado('en_curso');
    if (automatica) marcarAnimacion(userId);
  }, [automatica, userId]);
  const terminar = useCallback(() => setEstado('quieto'), []);

  const verDeNuevo = () => {
    setAutomatica(false);
    setRonda(r => r + 1);
    setEstado('cargando');
  };

  return (
    <>
      {estado !== 'quieto' && (
        <Animacion key={ronda} automatica={automatica} onEmpieza={empieza} onTerminar={terminar} />
      )}
      {(estado === 'quieto' || (estado === 'cargando' && !automatica)) && (
        <BotonVerAnimacion cargando={estado === 'cargando'} onClick={verDeNuevo} />
      )}
    </>
  );
}

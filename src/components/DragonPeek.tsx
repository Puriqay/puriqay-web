import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnimationItem } from 'lottie-web';
import { animacionVista, marcarAnimacion } from '../lib/bienvenida';

// Markus navideño aparece en el nivel inferior de la pantalla al entrar a Inicio, usando la
// animación Lottie (`dragon_navidad_v2.json`). Se reproduce sola solo la primera vez
// que la persona ve esta versión (ver bienvenida.ts) y si su conexión alcanza; si no,
// o después, con el botón del ojo. La animación es decorativa: no recibe clics
// (pointer-events: none) y, al ser position: fixed, no mueve el layout.
const RUTA_ANIMACION = '/media/dragon/dragon_navidad_v2.json';
// Si sola no logra empezar en este tiempo (conexión lenta), se cancela sin marcarla
// como vista: queda el botón y se vuelve a intentar sola en la siguiente visita.
const ESPERA_AUTOMATICA_MS = 8000;

// Ahorro de datos activado o red 2G/3G. Solo Chrome/Edge (y Android) lo informan;
// en Safari y Firefox lo cubre ESPERA_AUTOMATICA_MS.
const conexionLenta = () => {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType ?? ''));
};

// El JSON se descarga una vez y se guarda como texto; cada reproducción lo parsea
// limpio porque lottie-web modifica el objeto de animación al cargarlo.
let jsonTexto: Promise<string> | null = null;
const cargarAnimacion = () => (jsonTexto ??= fetch(RUTA_ANIMACION)
  .then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.text();
  })
  .catch((e) => { jsonTexto = null; throw e; }));

type PropsAnimacion = { automatica: boolean; onEmpieza: () => void; onTerminar: () => void };

function Animacion({ automatica, onEmpieza, onTerminar }: PropsAnimacion) {
  const contenedor = useRef<HTMLDivElement>(null);
  const empezo = useRef(false);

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

  useEffect(() => {
    let vivo = true;
    let anim: AnimationItem | null = null;

    Promise.all([cargarAnimacion(), import('lottie-web/build/player/lottie_light_canvas')])
      .then(([texto, lottieMod]) => {
        if (!vivo || !contenedor.current) return;
        const animationData = JSON.parse(texto) as object;
        anim = lottieMod.default.loadAnimation({
          container: contenedor.current,
          renderer: 'canvas',
          loop: false,
          autoplay: false,
          animationData,
          rendererSettings: {
            clearCanvas: true,
            preserveAspectRatio: 'xMidYMid meet',
            dpr: Math.min(window.devicePixelRatio || 1, 2),
          },
        });

        const iniciar = () => {
          if (!vivo || !anim || empezo.current) return;
          empezar();
          anim.play();
        };

        anim.addEventListener('loaded_images', iniciar);
        anim.addEventListener('complete', () => { if (vivo) onTerminar(); });
        anim.addEventListener('error', () => { if (vivo) onTerminar(); });
      })
      .catch(() => { if (vivo) onTerminar(); });

    return () => {
      vivo = false;
      anim?.destroy();
    };
  }, [empezar, onTerminar]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-center pointer-events-none px-4"
    >
      <div
        ref={contenedor}
        className="w-[clamp(220px,60vw,368px)] max-h-[55vh]"
        style={{ aspectRatio: '368 / 346' }}
      />
    </div>
  );
}

// Botón del ojo (color del logo, pq-brand), dibujado en SVG para que se vea nítido.
// Mientras la animación se descarga tras pulsarlo, late y no acepta otro clic.
function BotonVerAnimacion({ cargando, onClick }: { cargando: boolean; onClick: () => void }) {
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
  // También con "reducir movimiento": es una sola vez, breve y sin bloquear clics.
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
    setRonda((r) => r + 1);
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

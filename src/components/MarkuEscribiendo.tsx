import { useEffect, useState } from 'react';
import { BotonVerAnimacion } from './DragonPeek';

const DURACION_MS = 6000;
const IMAGEN = '/img/marku-pc.gif';
export default function MarkuEscribiendo() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => setVisible(false), DURACION_MS);
    return () => clearTimeout(t);
  }, [visible]);

  if (!visible) return <BotonVerAnimacion cargando={false} onClick={() => setVisible(true)} />;

  return (
    <>
      <style>{`
        .mk { animation: mk-pasar ${DURACION_MS}ms ease-in-out both; }
        @keyframes mk-pasar { 0% { transform: translateY(110%); } 15%, 85% { transform: translateY(0); } 100% { transform: translateY(110%); } }
      `}</style>
      <img src={IMAGEN} alt="" aria-hidden="true" className="mk fixed right-0 bottom-0 z-30 w-40 sm:w-72 pointer-events-none" />
    </>
  );
}
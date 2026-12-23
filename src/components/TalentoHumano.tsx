import { useCallback, useEffect, useState } from 'react';
import { ListChecks, ShieldAlert, Plus, Calendar, User } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { EncabezadoPagina, BotonPrimario } from './JornadaUI';
import AsistenciasTH from './AsistenciasTH';
import VoluntariosTH from './VoluntariosTH';
import IncidenciasTH from './IncidenciasTH';
import NuevaIncidenciaModal from './NuevaIncidenciaModal';
import toast from 'react-hot-toast';
import MarkuEscribiendo from './MarkuEscribiendo';

type Sub = 'asistencias' | 'incidencias';
type Vista = 'jornada' | 'voluntario';

export default function TalentoHumano({ puedeEditar, veDatosPersonales }: {
  puedeEditar: boolean; veDatosPersonales: boolean;
}) {
  const [sub, setSub] = useState<Sub>('asistencias');
  const [vista, setVista] = useState<Vista>('jornada');
  const [nueva, setNueva] = useState(false);
  const [version, setVersion] = useState(0);
  const [pendientes, setPendientes] = useState(0);

  const contarPendientes = useCallback(async () => {
  const { count, error } = await supabase
    .from('incidencias')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'PENDIENTE');

  if (error) {
    toast.error('No se pudo actualizar el contador de incidencias pendientes.');
    return;
  }

  setPendientes(count ?? 0);
}, []);

  useEffect(() => { contarPendientes(); }, [contarPendientes, version]);

  const tab = (id: Sub) =>
    `inline-flex items-center gap-2 min-h-11 px-4 py-2 rounded-xl font-semibold text-sm transition-colors ${
      sub === id ? 'bg-pq-teal text-white shadow-md shadow-pq-teal/30' : 'bg-pq-cream text-pq-teal-deep hover:bg-pq-cream-dark'
    }`;

  const modo = (id: Vista) =>
    `inline-flex items-center gap-2 min-h-10 px-4 rounded-lg text-sm font-semibold transition-colors ${
      vista === id ? 'bg-pq-teal text-white' : 'text-pq-teal-deep hover:bg-pq-cream'
    }`;

  // pb-20: espacio para que el botón del ojo (fijo abajo a la derecha) no tape los botones.
  return (
    <div className="flex flex-col gap-6 md:gap-7 pb-20">
      <EncabezadoPagina
        titulo="Talento Humano"
        descripcion="Control de asistencias por jornada, seguimiento de voluntarios e incidencias."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Secciones de Talento Humano">
          <button type="button" role="tab" aria-selected={sub === 'asistencias'} onClick={() => setSub('asistencias')} className={tab('asistencias')}>
            <ListChecks size={18} aria-hidden="true" /> Control de asistencias
          </button>
          <button type="button" role="tab" aria-selected={sub === 'incidencias'} onClick={() => setSub('incidencias')} className={tab('incidencias')}>
            <ShieldAlert size={18} aria-hidden="true" /> Incidencias
            {pendientes > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-pq-error-50 text-pq-error text-xs font-bold">{pendientes} pendientes</span>
            )}
          </button>
        </div>
        <BotonPrimario onClick={() => setNueva(true)}>
          <Plus size={16} aria-hidden="true" /> Registrar incidencia
        </BotonPrimario>
      </div>

      {sub === 'asistencias' && (
        <>
          <div className="self-start flex flex-wrap items-center gap-1 bg-white rounded-xl p-1 shadow-pq-card">
            <span className="px-2 text-xs font-bold text-pq-ink-muted">Modo de vista:</span>
            <button type="button" aria-pressed={vista === 'jornada'} onClick={() => setVista('jornada')} className={modo('jornada')}>
              <Calendar size={16} aria-hidden="true" /> Por Jornada
            </button>
            <button type="button" aria-pressed={vista === 'voluntario'} onClick={() => setVista('voluntario')} className={modo('voluntario')}>
              <User size={16} aria-hidden="true" /> Por Voluntario
            </button>
          </div>

          {vista === 'jornada' ? <AsistenciasTH puedeEditar={puedeEditar} /> : <VoluntariosTH />}
        </>
      )}

      {sub === 'incidencias' && <IncidenciasTH version={version} puedeGestionar onCambio={contarPendientes} />}

      {nueva && (
        <NuevaIncidenciaModal
          veDatosPersonales={veDatosPersonales}
          onCerrar={() => setNueva(false)}
          onGuardada={() => { setNueva(false); setSub('incidencias'); setVersion(v => v + 1); }}
        />
      )}

      <MarkuEscribiendo />
    </div>
  );
}

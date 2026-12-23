import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Search, Download, X } from 'lucide-react';
import LoadError from './LoadError';
import { BotonSecundario, inputClass, labelClass } from './JornadaUI';
import { descargarExcel, nombreArchivo } from '../lib/excel';
import {
  ESTADO_INFO, nombreCompleto, iniciales, horaCorta, sinTildes,
  fetchResumenVoluntarios, type ResumenVoluntario, type EstadoAsistencia,
} from '../lib/talentoHumano.ts';

const POR_PAGINA = 8;
const btnPagina = 'min-h-10 px-4 rounded-xl border-[1.5px] border-pq-border bg-white text-sm font-semibold text-pq-teal-deep disabled:opacity-40';

const esFalta = (e: EstadoAsistencia) => e === 'FALTA_JUSTIFICADA' || e === 'FALTA_INJUSTIFICADA';

function resumir(v: ResumenVoluntario) {
  const n = (e: EstadoAsistencia) => v.jornadas.filter(j => j.estado === e).length;
  const asistidas = n('ASISTIO') + n('TARDANZA');
  // Avisar que no irá cuenta como falta, pero recién cuando la jornada terminó.
  const faltas = v.jornadas.filter(j => j.terminada && esFalta(j.estado)).length;
  const cerradas = asistidas + faltas; // las pendientes no cuentan
  const porcentaje = cerradas ? Math.round((asistidas / cerradas) * 100) : 0;
  return {
    asistidas, faltas, cerradas, porcentaje, tardanzas: n('TARDANZA'),
    pct: cerradas ? `${porcentaje}%` : '—',
  };
}

export default function VoluntariosTH() {
  const [lista, setLista] = useState<ResumenVoluntario[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [seleccionId, setSeleccionId] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    const res = await fetchResumenVoluntarios();
    setError(res.error?.message ?? null);
    setLista(res.voluntarios);
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const q = sinTildes(busqueda.trim());
  // Las cuentas inactivas solo salen si tienen jornadas o al buscarlas.
  const filtrados = lista.filter(v => (v.activa || v.jornadas.length > 0 || q !== '') && (
    sinTildes(nombreCompleto(v)).includes(q)
    || sinTildes(v.correo ?? '').includes(q)
    || (v.dni ?? '').includes(q)));
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pag = Math.min(pagina, paginas);
  const seleccion = lista.find(v => v.voluntario_id === seleccionId) ?? null;

  const exportar = async () => {
    try {
      await descargarExcel(nombreArchivo('resumen-voluntarios'), [{
        nombre: 'Voluntarios',
        columnas: [
          { titulo: 'Voluntario', ancho: 28 },
          { titulo: 'DNI', ancho: 16 },
          { titulo: 'Inscripciones/registros', ancho: 24 },
          { titulo: 'Asistidas', ancho: 14 },
          { titulo: 'Tardanzas', ancho: 14 },
          { titulo: 'Faltas', ancho: 14 },
          { titulo: '% asistencia', ancho: 16 },
        ],
        filas: filtrados.map(v => {
          const r = resumir(v);
          return [
            nombreCompleto(v),
            v.dni,
            v.jornadas.length,
            r.asistidas,
            r.tardanzas,
            r.faltas,
            r.pct,
          ];
        }),
      }]);
    } catch (e) {
      toast.error('No se pudo generar el Excel: ' + (e instanceof Error ? e.message : String(e)));
    }
  };

  if (loading) return <p className="p-10 text-center font-bold text-pq-teal-dark animate-pulse">Cargando voluntarios...</p>;
  if (error) return <LoadError message={error} onRetry={cargar} />;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
      <section className="bg-white p-5 md:p-6 rounded-[20px] shadow-pq-card flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-[1_1_260px]">
            <Search className="absolute left-4 top-3.5 text-pq-ink-muted" size={20} aria-hidden="true" />
            <input type="text" aria-label="Buscar voluntario" placeholder="Buscar voluntario..." value={busqueda}
              onChange={e => { setBusqueda(e.target.value); setPagina(1); }} className={`${inputClass} pl-12`} />
          </div>
          <BotonSecundario onClick={exportar} disabled={filtrados.length === 0}>
            <Download size={16} aria-hidden="true" /> Exportar
          </BotonSecundario>
        </div>

        {filtrados.length === 0 && <p className="text-center p-6 text-pq-ink-muted">No hay voluntarios que coincidan.</p>}

        {filtrados.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA).map(v => {
          const activo = v.voluntario_id === seleccionId;
          return (
            <button key={v.voluntario_id} type="button" aria-pressed={activo} onClick={() => setSeleccionId(v.voluntario_id)}
              className={`w-full text-left rounded-2xl px-4 py-3.5 flex items-center gap-3 ${
                activo ? 'border-[1.5px] border-pq-teal bg-pq-teal-50/50' : 'border border-pq-cream-dark hover:bg-pq-cream/50'
              }`}>
              <span className="w-10 h-10 shrink-0 rounded-full bg-pq-teal-50 text-pq-teal-deep flex items-center justify-center text-sm font-bold">{iniciales(v)}</span>
              <span className="flex-1 min-w-0 truncate font-semibold text-pq-ink">{nombreCompleto(v)}</span>
              {!v.activa && <span className="px-2.5 py-0.5 rounded-full bg-pq-error-50 text-xs font-semibold text-pq-error">Inactiva</span>}
              <span className="px-2.5 py-0.5 rounded-full bg-pq-cream text-xs font-semibold text-pq-teal-deep">{resumir(v).pct}</span>
            </button>
          );
        })}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-pq-ink-muted">Página {pag} de {paginas} • {filtrados.length} voluntarios</span>
          <div className="flex gap-2">
            <button type="button" disabled={pag <= 1} onClick={() => setPagina(pag - 1)} className={btnPagina}>Anterior</button>
            <button type="button" disabled={pag >= paginas} onClick={() => setPagina(pag + 1)} className={btnPagina}>Siguiente</button>
          </div>
        </div>
      </section>

      {seleccion ? (
        <PanelResumen voluntario={seleccion} onCerrar={() => setSeleccionId(null)} />
      ) : (
        <section className="bg-white p-6 rounded-[20px] shadow-pq-card text-center">
          <p className="text-pq-ink-muted">Elige un voluntario para ver su resumen.</p>
        </section>
      )}
    </div>
  );
}

function PanelResumen({ voluntario, onCerrar }: { voluntario: ResumenVoluntario; onCerrar: () => void }) {
  const r = resumir(voluntario);
  const datos = [
    ['Asistió', `${r.asistidas} de ${r.cerradas}`],
    ['Tardanzas', r.tardanzas],
    ['Faltas', r.faltas],
    ['Asistencia', r.pct],
  ];

  return (
    <section className="bg-white p-5 md:p-6 rounded-[20px] shadow-pq-card flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 shrink-0 rounded-full bg-pq-teal text-white flex items-center justify-center font-bold">{iniciales(voluntario)}</span>
        <span className="flex-1 min-w-0 flex flex-col">
          <span className="font-bold text-pq-ink">{nombreCompleto(voluntario)}</span>
          {voluntario.dni && <span className="text-xs text-pq-ink-muted">DNI: {voluntario.dni}</span>}
        </span>
        <button type="button" onClick={onCerrar} aria-label="Cerrar panel" className="w-9 h-9 shrink-0 rounded-xl bg-pq-cream text-pq-teal-deep flex items-center justify-center">
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {datos.map(([titulo, valor]) => (
          <div key={titulo} className="bg-pq-cream rounded-xl p-3">
            <p className="text-xs font-bold text-pq-ink-muted">{titulo}</p>
            <p className="font-display text-2xl font-extrabold text-pq-teal-deep">{valor}</p>
          </div>
        ))}
      </div>

      <div className="h-2 rounded-full bg-pq-cream overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-pq-teal" style={{ width: `${r.porcentaje}%` }} />
      </div>

      <div>
        <p className={labelClass}>Sus jornadas ({voluntario.jornadas.length})</p>
        {voluntario.jornadas.length === 0 ? (
          <p className="text-sm text-pq-ink-muted">Aún no está en ninguna jornada.</p>
        ) : (
          <ul className="flex flex-col gap-2 max-h-80 overflow-y-auto">
            {voluntario.jornadas.map(j => (
              <li key={j.id} className="rounded-xl border border-pq-cream-dark p-3 flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-pq-ink">{j.name}</span>
                <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-pq-ink-muted">
                  <span>
                    {new Date(j.date + 'T12:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {j.hora_llegada && ` · ${horaCorta(j.hora_llegada)} hrs`}
                    {!j.terminada && esFalta(j.estado) && ' · aún no cuenta'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full font-semibold ${ESTADO_INFO[j.estado].chip}`}>{ESTADO_INFO[j.estado].label}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

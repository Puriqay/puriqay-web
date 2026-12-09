import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { todayInLima } from '../lib/dates';
import { fechaCorta, fechaLarga, horario } from '../lib/jornadas';
import { BotonPrimario, BotonSecundario, EncabezadoPagina, Modal, inputClass, labelClass } from './JornadaUI';
import ConfirmDialog from './ConfirmDialog';
import LoadError from './LoadError';
import { CalendarDays, CircleCheck, Clock, Search, UserCheck, UserX, Users } from 'lucide-react';

// Asistencia manual, para Gestión Humana y los ADMIN de Gerencia General y TI
// (permisos().gestionaAsistencias; en la base, gestiona_asistencias()). Se elige una
// jornada de hoy o anterior y se marca o desmarca a cualquier persona, inscrita o no.
// Marcar pasa por la función marcar_asistencia_manual, que guarda hora de llegada,
// nota y quién marcó; desmarcar es un delete que la base copia en asistencias_borradas.

type Jornada = { id: string; name: string; date: string; start_time: string; end_time: string; valid_hours: number | null };

type Asistencia = {
  id: string;
  volunteer_id: string;
  created_at: string;
  metodo: 'QR' | 'MANUAL';
  hora_llegada: string | null;
  nota: string | null;
  registrado_por: string | null;
};

// Fila de la vista perfiles_basicos: la lee todo el equipo interno.
type Persona = { id: string; first_name: string | null; last_name: string | null; role: string | null; area: string | null; is_active: boolean | null };

type Pestana = 'INSCRITOS' | 'NO_INSCRITOS' | 'ASISTIERON';

const ROLES: Record<string, string> = { ADMIN: 'Admin', COORDINADOR: 'Coordinador', VOLUNTARIO: 'Voluntario externo' };
const MIN_NOTA = 5;

const nombreCompleto = (p?: Persona) => `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Persona sin nombre';
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });

export default function AsistenciaManual() {
  const [jornadas, setJornadas] = useState<Jornada[]>([]);
  const [jornadaId, setJornadaId] = useState('');
  const [personas, setPersonas] = useState<Record<string, Persona>>({});
  const [asistencias, setAsistencias] = useState<Asistencia[]>([]);
  const [inscripciones, setInscripciones] = useState<Record<string, string>>({});
  // De qué jornada son las asistencias e inscripciones cargadas. Mientras no coincida
  // con la elegida, la lista no se muestra: así nunca se marca ni se quita sobre los
  // datos de la jornada anterior.
  const [listaDe, setListaDe] = useState('');
  const jornadaVigente = useRef('');
  const [cargandoJornadas, setCargandoJornadas] = useState(true);
  const [errorJornadas, setErrorJornadas] = useState<string | null>(null);
  const [errorLista, setErrorLista] = useState<string | null>(null);

  const [pestana, setPestana] = useState<Pestana>('INSCRITOS');
  const [busqueda, setBusqueda] = useState('');

  // Marcar: persona elegida, hora de llegada y nota.
  const [marcando, setMarcando] = useState<Persona | null>(null);
  const [hora, setHora] = useState('');
  const [nota, setNota] = useState('');
  // Desmarcar: la asistencia que se va a quitar.
  const [quitando, setQuitando] = useState<Asistencia | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    cargarJornadas();
    // Al volver a la pestaña se vuelven a pedir las jornadas: si quedó abierta desde
    // ayer, aparece la de hoy sin recargar la página.
    const alVolver = () => { if (document.visibilityState === 'visible') cargarJornadas(true); };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    jornadaVigente.current = jornadaId;
    if (jornadaId) cargarLista(jornadaId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jornadaId]);

  // Las jornadas de hoy y anteriores (hora de Lima), de la más reciente a la más
  // antigua; las futuras no se pueden marcar. `silencioso`: refresco al volver a la
  // pestaña, sin pantalla de carga y sin reemplazar lo que ya se ve si falla.
  const cargarJornadas = async (silencioso = false) => {
    if (!silencioso) {
      setCargandoJornadas(true);
      setErrorJornadas(null);
    }
    const [jor, per] = await Promise.all([
      supabase.from('jornadas')
        .select('id, name, date, start_time, end_time, valid_hours')
        .lte('date', todayInLima())
        .order('date', { ascending: false })
        .order('start_time', { ascending: true }),
      supabase.from('perfiles_basicos').select('id, first_name, last_name, role, area, is_active'),
    ]);
    const error = jor.error || per.error;
    if (error) {
      if (!silencioso) setErrorJornadas(error.message);
    } else {
      const lista = (jor.data || []) as Jornada[];
      setJornadas(lista);
      setPersonas(Object.fromEntries((per.data as Persona[]).map(p => [p.id, p])));
      setJornadaId(actual => actual || lista[0]?.id || '');
    }
    if (!silencioso) setCargandoJornadas(false);
  };

  const cargarLista = async (id: string) => {
    setErrorLista(null);
    const [asi, ins] = await Promise.all([
      supabase.from('asistencias')
        .select('id, volunteer_id, created_at, metodo, hora_llegada, nota, registrado_por')
        .eq('jornada_id', id),
      supabase.from('inscripciones').select('volunteer_id, status').eq('jornada_id', id),
    ]);
    // Si mientras tanto se eligió otra jornada, esta respuesta ya no sirve.
    if (jornadaVigente.current !== id) return;
    const error = asi.error || ins.error;
    if (error) {
      setErrorLista(error.message);
    } else {
      setAsistencias((asi.data || []) as Asistencia[]);
      setInscripciones(Object.fromEntries((ins.data || []).map(i => [i.volunteer_id, i.status])));
      setListaDe(id);
    }
  };

  const jornada = jornadas.find(j => j.id === jornadaId);
  const asistenciaDe = Object.fromEntries(asistencias.map(a => [a.volunteer_id, a]));

  const filtro = sinTildes(busqueda.trim());
  // Toda cuenta activa, más quien (aunque esté inactivo) se inscribió o tiene asistencia.
  // Al buscar por nombre salen también las cuentas inactivas, para poder regularizar
  // la asistencia de alguien desactivado después de la jornada.
  const todas = Object.values(personas)
    .filter(p => p.is_active !== false || inscripciones[p.id] || asistenciaDe[p.id] || filtro)
    .sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b), 'es', { sensitivity: 'base' }));
  const inscritos = todas.filter(p => inscripciones[p.id] === 'ASISTIRÁ');
  const noInscritos = todas.filter(p => inscripciones[p.id] !== 'ASISTIRÁ');
  const asistieron = todas.filter(p => asistenciaDe[p.id]);
  const inscritosQueAsistieron = inscritos.filter(p => asistenciaDe[p.id]).length;

  const PESTANAS = [
    { id: 'INSCRITOS', texto: 'Inscritos', total: inscritos.length, Icono: Users },
    { id: 'NO_INSCRITOS', texto: 'No inscritos', total: noInscritos.length, Icono: UserX },
    { id: 'ASISTIERON', texto: 'Asistieron', total: asistieron.length, Icono: CircleCheck },
  ] as const;
  const VACIO: Record<Pestana, string> = {
    INSCRITOS: 'Nadie se inscribió a esta jornada.',
    NO_INSCRITOS: 'Todas las personas con cuenta se inscribieron.',
    ASISTIERON: 'Todavía nadie tiene asistencia en esta jornada.',
  };

  const visibles = (pestana === 'INSCRITOS' ? inscritos : pestana === 'NO_INSCRITOS' ? noInscritos : asistieron)
    .filter(p => !filtro || sinTildes(nombreCompleto(p)).includes(filtro));

  const abrirMarcar = (p: Persona) => {
    setMarcando(p);
    setHora(jornada?.start_time.slice(0, 5) ?? '');
    setNota('');
  };

  const marcar = async () => {
    if (!marcando || !jornada || guardando) return;
    if (!hora) {
      toast.error('Indica la hora de llegada.');
      return;
    }
    if (nota.trim().length < MIN_NOTA) {
      toast.error(`Escribe una nota de al menos ${MIN_NOTA} caracteres (por ejemplo, por qué se marca a mano).`);
      return;
    }
    setGuardando(true);
    const { error } = await supabase.rpc('marcar_asistencia_manual', {
      p_jornada: jornada.id, p_voluntario: marcando.id, p_hora: hora, p_nota: nota.trim(),
    });
    setGuardando(false);
    if (error) {
      if (error.code === '23505') {
        toast.error(`${nombreCompleto(marcando)} ya tenía asistencia en esta jornada.`);
        setMarcando(null);
        cargarLista(jornada.id);
      } else if (error.code === '42501') {
        toast.error('No tienes permiso para marcar asistencias. Si crees que es un error, cierra sesión y vuelve a entrar.');
      } else {
        toast.error('No se pudo marcar la asistencia: ' + error.message);
      }
      return;
    }
    toast.success(`Asistencia de ${nombreCompleto(marcando)} marcada.`);
    setMarcando(null);
    cargarLista(jornada.id);
  };

  const desmarcar = async () => {
    if (!quitando || !jornada || guardando) return;
    setGuardando(true);
    // RLS responde OK con 0 filas cuando no hay permiso: se pide el id para notarlo.
    const { data, error } = await supabase.from('asistencias').delete()
      .eq('id', quitando.id).eq('jornada_id', jornada.id).select('id');
    setGuardando(false);
    const quien = nombreCompleto(personas[quitando.volunteer_id]);
    setQuitando(null);
    if (error) {
      toast.error('No se pudo quitar la asistencia: ' + error.message);
    } else if (!data || data.length === 0) {
      toast.error('No se quitó la asistencia: no tienes permiso o alguien ya la había quitado.');
    } else {
      toast.success(`Se quitó la asistencia de ${quien}.`);
    }
    cargarLista(jornada.id);
  };

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoPagina
        titulo="Asistencia manual"
        descripcion="Marca o quita la asistencia de cualquier persona en una jornada de hoy o anterior. Cada registro guarda la hora de llegada, una nota y quién lo hizo."
      />

      {errorJornadas ? (
        <LoadError message={errorJornadas} onRetry={cargarJornadas} />
      ) : cargandoJornadas ? (
        <p className="text-pq-teal-dark font-medium animate-pulse">Cargando jornadas...</p>
      ) : jornadas.length === 0 ? (
        <p className="p-5 rounded-[20px] bg-white shadow-pq-card text-pq-ink-muted">Todavía no hay jornadas de hoy o anteriores.</p>
      ) : (
        <>
          <section className="flex flex-col gap-4 p-5 md:p-7 rounded-[20px] bg-white shadow-pq-card">
            <div>
              <label htmlFor="jornada" className={labelClass}>Jornada</label>
              <select id="jornada" value={jornadaId} onChange={e => { setJornadaId(e.target.value); setBusqueda(''); }} className={inputClass}>
                {jornadas.map(j => (
                  <option key={j.id} value={j.id}>{fechaCorta(j.date)} · {j.name}</option>
                ))}
              </select>
            </div>
            {jornada && (
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-pq-ink-muted">
                <span className="flex items-center gap-2"><CalendarDays size={16} aria-hidden="true" />{fechaLarga(jornada.date)}</span>
                <span className="flex items-center gap-2"><Clock size={16} aria-hidden="true" />{horario(jornada)}</span>
                {listaDe === jornadaId && !errorLista && (
                  <span className="flex items-center gap-2"><UserCheck size={16} aria-hidden="true" />
                    {asistieron.length} con asistencia · {inscritosQueAsistieron} de {inscritos.length} inscritos
                  </span>
                )}
              </div>
            )}
          </section>

          {errorLista ? (
            <LoadError message={errorLista} onRetry={() => cargarLista(jornadaId)} />
          ) : listaDe !== jornadaId ? (
            <p className="text-pq-teal-dark font-medium animate-pulse">Cargando personas...</p>
          ) : (
            <section aria-labelledby="titulo-personas" className="flex flex-col gap-5 p-5 md:p-7 rounded-[20px] bg-white shadow-pq-card">
              <h2 id="titulo-personas" className="flex items-center gap-2 text-xl md:text-2xl font-extrabold text-pq-teal-deep">
                Personas<span className="w-2 h-2 rounded-full bg-pq-marku" />
              </h2>

              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <div role="tablist" aria-label="Personas" className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 rounded-xl bg-pq-cream lg:self-start">
                  {PESTANAS.map(({ id, texto, total, Icono }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={pestana === id}
                      onClick={() => setPestana(id)}
                      className={`min-h-11 px-4 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors ${
                        pestana === id ? 'bg-white text-pq-teal-deep shadow-pq-card' : 'text-pq-ink-muted hover:text-pq-ink'
                      }`}
                    >
                      <Icono size={18} aria-hidden="true" />{texto}
                      <span className="min-w-6 px-1.5 rounded-full bg-pq-teal-50 text-pq-teal-deep text-xs leading-6">{total}</span>
                    </button>
                  ))}
                </div>
                <div className="relative lg:ml-auto lg:w-72">
                  <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-pq-ink-muted" aria-hidden="true" />
                  <input
                    type="search"
                    value={busqueda}
                    onChange={e => setBusqueda(e.target.value)}
                    placeholder="Buscar por nombre"
                    aria-label="Buscar por nombre"
                    className={`${inputClass} pl-11`}
                  />
                </div>
              </div>

              {visibles.length === 0 ? (
                <p className="p-4 rounded-xl bg-pq-cream text-sm text-pq-ink-muted">
                  {filtro ? 'Nadie coincide con la búsqueda.' : VACIO[pestana]}
                </p>
              ) : (
                <ul role="tabpanel" className="flex flex-col gap-2">
                  {visibles.map(p => (
                    <Fila
                      key={p.id}
                      p={p}
                      inscripcion={inscripciones[p.id]}
                      asistencia={asistenciaDe[p.id]}
                      registro={asistenciaDe[p.id]?.registrado_por ? personas[asistenciaDe[p.id].registrado_por!] : undefined}
                      onMarcar={() => abrirMarcar(p)}
                      onQuitar={() => setQuitando(asistenciaDe[p.id])}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      {marcando && jornada && (
        <Modal
          titulo="Marcar asistencia"
          descripcion={<><strong className="font-semibold text-pq-ink">{nombreCompleto(marcando)}</strong> en «{jornada.name}», {fechaLarga(jornada.date).toLowerCase()}.</>}
          onCerrar={guardando ? undefined : () => setMarcando(null)}
          corto
          pie={<>
            <BotonSecundario onClick={() => setMarcando(null)} disabled={guardando}>Cancelar</BotonSecundario>
            <BotonPrimario type="submit" form="form-marcar" disabled={guardando}>{guardando ? 'Guardando...' : 'Marcar asistencia'}</BotonPrimario>
          </>}
        >
          <form id="form-marcar" onSubmit={e => { e.preventDefault(); marcar(); }} className="flex flex-col gap-5">
            <div>
              <label htmlFor="hora" className={labelClass}>Hora de llegada <span className="text-pq-error">*</span></label>
              <input id="hora" type="time" value={hora} onChange={e => setHora(e.target.value)} required className={inputClass} />
              <p className="text-xs text-pq-ink-muted mt-1">La jornada fue de {horario(jornada)}.</p>
            </div>
            <div>
              <label htmlFor="nota" className={labelClass}>Nota <span className="text-pq-error">*</span></label>
              <textarea
                id="nota"
                value={nota}
                onChange={e => setNota(e.target.value)}
                rows={3}
                required
                minLength={MIN_NOTA}
                maxLength={300}
                placeholder="Por ejemplo: olvidó su QR, figura en la lista en papel..."
                className={`${inputClass} resize-none`}
              />
              <p className="text-xs text-pq-ink-muted mt-1">Por qué se marca a mano. Mínimo {MIN_NOTA} caracteres.</p>
            </div>
          </form>
        </Modal>
      )}

      {quitando && (
        <ConfirmDialog
          title="Quitar asistencia"
          confirmLabel="Quitar asistencia"
          danger
          busy={guardando}
          onConfirm={desmarcar}
          onCancel={() => setQuitando(null)}
        >
          <p>¿Quitar la asistencia de {nombreCompleto(personas[quitando.volunteer_id])}?</p>
          <p>
            Dejará de contar {jornada?.valid_hours ? `sus ${jornada.valid_hours} horas` : 'las horas'} de esta jornada.
            {quitando.metodo === 'QR' ? ' Se registró con el escáner QR.' : ''} Queda una copia con quién la quitó.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function Fila({ p, inscripcion, asistencia, registro, onMarcar, onQuitar }: {
  p: Persona; inscripcion?: string; asistencia?: Asistencia; registro?: Persona;
  onMarcar: () => void; onQuitar: () => void;
}) {
  const externo = p.role === 'VOLUNTARIO';
  const cargo = externo ? null : [ROLES[p.role ?? ''], p.area].filter(Boolean).join(' · ');
  const detalle = asistencia && (asistencia.metodo === 'MANUAL'
    ? `Manual · llegó ${asistencia.hora_llegada?.slice(0, 5)}${registro ? ` · marcó ${nombreCompleto(registro)}` : ''}`
    : `QR · ${horaDe(asistencia.created_at)}${registro ? ` · escaneó ${nombreCompleto(registro)}` : ''}`);

  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 md:px-4 rounded-xl border border-pq-cream-dark">
      <div className="flex flex-col gap-1.5 flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold text-pq-ink">{nombreCompleto(p)}</span>
          {asistencia && <span className="px-2.5 py-0.5 rounded-full bg-pq-teal-50 text-pq-teal-deep text-xs font-semibold">Asistió</span>}
          {inscripcion === 'NO ASISTIRÁ' && (
            <span className="px-2.5 py-0.5 rounded-full bg-pq-cream border border-pq-cream-dark text-pq-ink-muted text-xs font-semibold">Dijo que no asistiría</span>
          )}
          {externo && <span className="px-2.5 py-0.5 rounded-full bg-pq-marku-50 text-pq-marku-ink text-xs font-semibold">Externo</span>}
          {p.is_active === false && <span className="px-2.5 py-0.5 rounded-full bg-pq-error-50 text-pq-error text-xs font-semibold">Inactivo</span>}
        </div>
        {cargo && <span className="text-sm text-pq-ink-muted">{cargo}</span>}
        {detalle && <span className="text-sm text-pq-ink-muted">{detalle}</span>}
        {asistencia?.nota && <span className="text-sm italic text-pq-ink-muted">«{asistencia.nota}»</span>}
      </div>
      {asistencia ? (
        <button
          type="button"
          onClick={onQuitar}
          className="min-h-12 sm:min-h-11 px-5 py-2 shrink-0 rounded-xl border-[1.5px] border-pq-error bg-white text-pq-error text-sm font-semibold hover:bg-pq-error-50 transition-colors"
        >
          Quitar asistencia
        </button>
      ) : (
        <button
          type="button"
          onClick={onMarcar}
          className="min-h-12 sm:min-h-11 px-5 py-2 shrink-0 rounded-xl border-[1.5px] border-pq-teal bg-white text-pq-teal text-sm font-semibold hover:bg-pq-teal-50 transition-colors"
        >
          Marcar asistencia
        </button>
      )}
    </li>
  );
}

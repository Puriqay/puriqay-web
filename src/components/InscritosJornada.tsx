import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { fechaLarga, horario } from '../lib/jornadas';
import { descargarExcel, nombreArchivo, type Hoja } from '../lib/excel';
import { BotonSecundario } from './JornadaUI';
import LoadError from './LoadError';
import { CircleCheck, CircleX, Copy, FileSpreadsheet, Hourglass, TriangleAlert } from 'lucide-react';

// Quién respondió a una jornada y quién falta, para Gerencia General, TI y Gestión
// Humana (permisos().veInscritos). La base es la que filtra: a cualquier otra persona
// la política de `inscripciones` le devuelve solo su propia fila.

type Horario = { start_time: string; end_time: string };
type Jornada = Horario & { id: string; name: string; date: string; coordinator_id: string | null };
type Estado = 'ASISTIRÁ' | 'NO ASISTIRÁ';
type Pestana = Estado | 'PENDIENTE';

type Respuesta = {
  volunteer_id: string;
  status: Estado;
  justification_type: string | null;
  justification_text: string | null;
  has_changed: boolean | null;
};

// Fila de la vista perfiles_basicos: la lee todo el equipo interno.
type Persona = { id: string; first_name: string | null; last_name: string | null; role: string | null; area: string | null; is_active: boolean | null };

// Alguien que dijo ASISTIRÁ aquí y también en otra jornada del mismo día a la misma hora.
type Cruce = Horario & { volunteer_id: string; jornada: string };

const ROLES: Record<string, string> = { ADMIN: 'Admin', COORDINADOR: 'Coordinador', VOLUNTARIO: 'Voluntario externo' };

const nombreCompleto = (p?: Persona) => `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Persona sin nombre';
const porNombre = (a?: Persona, b?: Persona) => nombreCompleto(a).localeCompare(nombreCompleto(b), 'es', { sensitivity: 'base' });

// Las horas llegan como "HH:MM:SS", así que se comparan como texto. Dos horarios se
// cruzan si cada uno empieza antes de que el otro termine.
const seCruzan = (a: Horario, b: Horario) => a.start_time < b.end_time && b.start_time < a.end_time;

export default function InscritosJornada({ jornada, coordinador, pasada, veContactos }: {
  jornada: Jornada; coordinador: string | null; pasada: boolean;
  // Quien puede leer datos personales (permisos().veDatosPersonales) recibe en el
  // Excel el correo y el celular; para el resto la base no los entrega.
  veContactos: boolean;
}) {
  const [respuestas, setRespuestas] = useState<Respuesta[]>([]);
  const [personas, setPersonas] = useState<Record<string, Persona>>({});
  const [cruces, setCruces] = useState<Cruce[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pestana, setPestana] = useState<Pestana>('ASISTIRÁ');
  const [descargando, setDescargando] = useState(false);

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jornada.id]);

  const cargar = async () => {
    setLoading(true);
    setLoadError(null);
    // Todas las cuentas (no solo las que respondieron) para saber quién falta.
    const [ins, mismoDia, perfiles] = await Promise.all([
      supabase.from('inscripciones')
        .select('volunteer_id, status, justification_type, justification_text, has_changed')
        .eq('jornada_id', jornada.id),
      supabase.from('jornadas').select('id, name, start_time, end_time')
        .eq('date', jornada.date).neq('id', jornada.id),
      supabase.from('perfiles_basicos').select('id, first_name, last_name, role, area, is_active'),
    ]);
    const primerError = ins.error || mismoDia.error || perfiles.error;
    if (primerError) {
      setLoadError(primerError.message);
      setLoading(false);
      return;
    }

    const filas = (ins.data || []) as Respuesta[];
    const asistentes = filas.filter(r => r.status === 'ASISTIRÁ').map(r => r.volunteer_id);
    const cruzadas = (mismoDia.data || []).filter(o => seCruzan(o, jornada));

    const otras = asistentes.length && cruzadas.length
      ? await supabase.from('inscripciones').select('volunteer_id, jornada_id')
          .in('jornada_id', cruzadas.map(o => o.id)).in('volunteer_id', asistentes).eq('status', 'ASISTIRÁ')
      : { data: [] as { volunteer_id: string; jornada_id: string }[], error: null };

    setRespuestas(filas);
    setPersonas(Object.fromEntries((perfiles.data as Persona[]).map(p => [p.id, p])));
    setCruces((otras.data || []).flatMap(c => {
      const o = cruzadas.find(x => x.id === c.jornada_id);
      return o ? [{ volunteer_id: c.volunteer_id, jornada: o.name, start_time: o.start_time, end_time: o.end_time }] : [];
    }));
    if (otras.error) setLoadError(otras.error.message);
    setLoading(false);
  };

  const ordenadas = (estado: Estado) => respuestas
    .filter(r => r.status === estado)
    .sort((a, b) => porNombre(personas[a.volunteer_id], personas[b.volunteer_id]));
  const asisten = ordenadas('ASISTIRÁ');
  const noAsisten = ordenadas('NO ASISTIRÁ');
  // Por responder: toda cuenta activa sin fila en inscripciones para esta jornada.
  const respondieron = new Set(respuestas.map(r => r.volunteer_id));
  const pendientes = Object.values(personas)
    .filter(p => p.is_active !== false && !respondieron.has(p.id))
    .sort(porNombre);

  // Avisos solo para jornadas que todavía no pasan: después ya no se puede hacer nada.
  const avisos: string[] = [];
  if (!pasada) {
    if (jornada.coordinator_id) {
      const quien = coordinador || 'Quien coordina';
      const suya = respuestas.find(r => r.volunteer_id === jornada.coordinator_id);
      if (!suya) avisos.push(`${quien} coordina esta jornada y todavía no respondió.`);
      else if (suya.status === 'NO ASISTIRÁ') avisos.push(`${quien} coordina esta jornada y marcó que no asistirá.`);
    }
    cruces.forEach(c => avisos.push(
      `${nombreCompleto(personas[c.volunteer_id])} también se inscribió en «${c.jornada}» (${horario(c)}), que se cruza con este horario.`,
    ));
  }

  // Lo que sale de la app (WhatsApp, correo, Excel) lleva solo nombres y cargos: los
  // motivos pueden ser de salud y se quedan aquí, donde la base controla quién los ve.
  const copiar = async () => {
    const lista = (ps: (Persona | undefined)[]) => ps.length
      ? ps.map((p, i) => `${i + 1}. ${nombreCompleto(p)}`)
      : ['(nadie)'];
    const texto = [
      jornada.name,
      `${fechaLarga(jornada.date)} · ${horario(jornada)}`,
      '',
      `Asistirán (${asisten.length}):`,
      ...lista(asisten.map(r => personas[r.volunteer_id])),
      '',
      `No asistirán (${noAsisten.length}):`,
      ...lista(noAsisten.map(r => personas[r.volunteer_id])),
      '',
      `Por responder (${pendientes.length}):`,
      ...lista(pendientes),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      toast.success('Lista copiada. Ya puedes pegarla en WhatsApp o en un correo.');
    } catch {
      toast.error('No se pudo copiar la lista. Inténtalo de nuevo.');
    }
  };

  const descargar = async () => {
    if (descargando) return;
    setDescargando(true);
    try {
      let contactos: Record<string, { email: string | null; phone: string | null }> = {};
      if (veContactos) {
        const { data, error } = await supabase.from('profiles').select('id, email, phone');
        if (error) throw error;
        contactos = Object.fromEntries((data || []).map(c => [c.id, c]));
      }

      const columnas = [
        { titulo: 'Nombres', ancho: 24 },
        { titulo: 'Apellidos', ancho: 26 },
        { titulo: 'Rol', ancho: 18 },
        { titulo: 'Área', ancho: 30 },
        ...(veContactos ? [{ titulo: 'Correo', ancho: 32 }, { titulo: 'Celular', ancho: 16 }] : []),
      ];
      const filaDe = (p?: Persona) => [
        p?.first_name, p?.last_name, ROLES[p?.role ?? ''] ?? p?.role, p?.area,
        ...(veContactos ? [contactos[p?.id ?? '']?.email, contactos[p?.id ?? '']?.phone] : []),
      ];
      const hoja = (nombre: string, ps: (Persona | undefined)[]): Hoja => ({ nombre, columnas, filas: ps.map(filaDe) });

      await descargarExcel(nombreArchivo('inscritos', jornada.date, jornada.name), [
        hoja('Por responder', pendientes),
        hoja('Asistirán', asisten.map(r => personas[r.volunteer_id])),
        hoja('No asistirán', noAsisten.map(r => personas[r.volunteer_id])),
      ]);
    } catch (e) {
      toast.error('No se pudo generar el Excel: ' + (e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)));
    } finally {
      setDescargando(false);
    }
  };

  const PESTANAS = [
    { id: 'ASISTIRÁ', texto: 'Asistirán', total: asisten.length, Icono: CircleCheck },
    { id: 'NO ASISTIRÁ', texto: 'No asistirán', total: noAsisten.length, Icono: CircleX },
    { id: 'PENDIENTE', texto: 'Por responder', total: pendientes.length, Icono: Hourglass },
  ] as const;

  const VACIO: Record<Pestana, string> = {
    'ASISTIRÁ': 'Todavía nadie confirmó su asistencia.',
    'NO ASISTIRÁ': 'Nadie marcó que no asistirá.',
    PENDIENTE: 'Todas las personas con cuenta ya respondieron.',
  };

  const visibles: { id: string; persona?: Persona; respuesta?: Respuesta }[] = pestana === 'PENDIENTE'
    ? pendientes.map(p => ({ id: p.id, persona: p }))
    : (pestana === 'ASISTIRÁ' ? asisten : noAsisten).map(r => ({ id: r.volunteer_id, persona: personas[r.volunteer_id], respuesta: r }));

  return (
    <section aria-labelledby="titulo-inscritos" className="flex flex-col gap-5 p-5 md:p-7 rounded-[20px] bg-white shadow-pq-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="titulo-inscritos" className="flex items-center gap-2 text-xl md:text-2xl font-extrabold text-pq-teal-deep">
            Inscritos<span className="w-2 h-2 rounded-full bg-pq-marku" />
          </h2>
          <p className="mt-1 text-sm text-pq-ink-muted">Quién respondió a esta jornada y quién falta. Solo lo ven Gerencia General, TI y Gestión Humana.</p>
        </div>
        {!loading && !loadError && (
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <BotonSecundario onClick={copiar} className="inline-flex items-center justify-center gap-2">
              <Copy size={18} aria-hidden="true" />Copiar lista
            </BotonSecundario>
            <BotonSecundario onClick={descargar} disabled={descargando} className="inline-flex items-center justify-center gap-2">
              <FileSpreadsheet size={18} aria-hidden="true" />{descargando ? 'Preparando...' : 'Descargar Excel'}
            </BotonSecundario>
          </div>
        )}
      </div>

      {loading ? (
        <p className="text-pq-teal-dark font-medium animate-pulse">Cargando inscritos...</p>
      ) : loadError ? (
        <LoadError message={loadError} onRetry={cargar} />
      ) : (
        <>
          {avisos.length > 0 && (
            <ul className="flex flex-col gap-2">
              {avisos.map(a => (
                <li key={a} className="flex gap-2.5 p-3.5 rounded-xl bg-pq-marku-50 text-sm text-pq-marku-ink">
                  <TriangleAlert size={18} className="shrink-0 mt-0.5" aria-hidden="true" />{a}
                </li>
              ))}
            </ul>
          )}

          <div role="tablist" aria-label="Respuestas" className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 rounded-xl bg-pq-cream sm:self-start">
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

          {visibles.length === 0 ? (
            <p className="p-4 rounded-xl bg-pq-cream text-sm text-pq-ink-muted">{VACIO[pestana]}</p>
          ) : (
            <ul role="tabpanel" className="flex flex-col gap-2">
              {visibles.map(v => (
                <Fila key={v.id} p={v.persona} r={v.respuesta} coordina={v.id === jornada.coordinator_id} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Fila({ p, r, coordina }: { p?: Persona; r?: Respuesta; coordina: boolean }) {
  const externo = p?.role === 'VOLUNTARIO';
  const cargo = externo ? null : [ROLES[p?.role ?? ''], p?.area].filter(Boolean).join(' · ');
  return (
    <li className="flex flex-col gap-1.5 p-3.5 md:px-4 rounded-xl border border-pq-cream-dark">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="font-semibold text-pq-ink">{nombreCompleto(p)}</span>
        {coordina && <span className="px-2.5 py-0.5 rounded-full bg-pq-teal-50 text-pq-teal-deep text-xs font-semibold">Coordina</span>}
        {externo && <span className="px-2.5 py-0.5 rounded-full bg-pq-marku-50 text-pq-marku-ink text-xs font-semibold">Externo</span>}
        {p?.is_active === false && <span className="px-2.5 py-0.5 rounded-full bg-pq-error-50 text-pq-error text-xs font-semibold">Inactivo</span>}
      </div>
      {cargo && <span className="text-sm text-pq-ink-muted">{cargo}</span>}
      {r?.status === 'NO ASISTIRÁ' && (r.justification_type || r.justification_text) && (
        <div className="flex flex-wrap items-baseline gap-2 text-sm">
          {r.justification_type && (
            <span className="px-2.5 py-0.5 rounded-full bg-pq-cream border border-pq-cream-dark text-pq-ink-muted text-xs font-semibold">{r.justification_type}</span>
          )}
          {r.justification_text && <span className="italic text-pq-ink-muted">"{r.justification_text}"</span>}
        </div>
      )}
      {r?.has_changed && <span className="text-xs text-pq-ink-muted">Cambió su respuesta</span>}
    </li>
  );
}

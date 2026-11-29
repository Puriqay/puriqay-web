import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
// El CSS de Leaflet se importa aquí y no en main.tsx para que viaje en el mismo chunk
// que el mapa: así no se descarga ni se procesa al abrir la app ni el modal de perfil
// si no muestran un mapa. (El service worker igual precachea todos los chunks de la
// build en segundo plano; lo que se evita es pagarlo en la carga inicial.)
import 'leaflet/dist/leaflet.css';
import { Maximize2, Minimize2, Search } from 'lucide-react';
import { inputClass } from './JornadaUI';

type Coordenadas = [number, number];

type LocationPickerProps = {
  // Punto ya guardado (Mi Perfil). Sin él, el mapa arranca en Lima sin marcador.
  initial?: Coordenadas | null;
  onLocationChange: (lat: number, lng: number) => void;
  // id del texto que hace de etiqueta del mapa (no es un <label>: no hay un input al que apuntar).
  etiquetaId?: string;
};

const LIMA: Coordenadas = [-12.0464, -77.0428];

// Se guarda un punto de referencia, no el domicilio: 3 decimales son unos 100 m.
const redondear = (n: number) => Math.round(n * 1000) / 1000;

// Leaflet pone sus enlaces sin `target`: en la app instalada sacarían a la persona de Puriqay.
const enlaceExterno = (href: string, texto: string) =>
  `<a href="${href}" target="_blank" rel="noopener noreferrer">${texto}</a>`;
const ATRIBUCION_OSM = `&copy; ${enlaceExterno('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}`;

// El ícono MapPin de lucide (mismo trazo que el resto de la app), relleno en
// pq-teal-dark con borde blanco para que se vea sobre cualquier zona del mapa.
// Va como texto SVG porque Leaflet dibuja el marcador fuera de React.
const pinIcon = L.divIcon({
  className: '',
  html: `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 24 24" stroke-linejoin="round" style="filter: drop-shadow(0 2px 2px rgb(0 0 0 / .3))">
    <path class="fill-pq-teal-dark" stroke="white" stroke-width="1.5" d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
    <circle fill="white" cx="12" cy="10" r="3" />
  </svg>`,
  iconSize: [38, 38],
  iconAnchor: [19, 36],
});

function SeleccionarConClic({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onSelect(e.latlng.lat, e.latlng.lng) });
  return null;
}

// El prefijo "Leaflet" de la atribución, con un enlace que abre en otra pestaña.
function Atribucion() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl.setPrefix(enlaceExterno('https://leafletjs.com', 'Leaflet'));
  }, [map]);
  return null;
}

type Vista = { centro: Coordenadas; zoom: number };

// En el formulario el mapa no debe "robarse" el desplazamiento de la página: la rueda
// del mouse no hace zoom y, en pantallas táctiles, un dedo desplaza la página (dos
// dedos hacen zoom; tocar sigue eligiendo el punto). Ampliado, el mapa ocupa toda la
// pantalla y recupera la rueda y el arrastre con un dedo.
function Interaccion({ ampliado, tactil }: { ampliado: boolean; tactil: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (ampliado) map.scrollWheelZoom.enable(); else map.scrollWheelZoom.disable();
    if (ampliado || !tactil) map.dragging.enable(); else map.dragging.disable();
  }, [ampliado, tactil, map]);
  return null;
}

// Recuerda la vista para que el mapa no salte al pasar entre normal y ampliado
// (cada modo monta su propio mapa).
function RecordarVista({ vista }: { vista: React.RefObject<Vista> }) {
  const map = useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      vista.current = { centro: [c.lat, c.lng], zoom: map.getZoom() };
    },
  });
  return null;
}

export default function LocationPicker({ initial = null, onLocationChange, etiquetaId }: LocationPickerProps) {
  const [position, setPosition] = useState<Coordenadas | null>(initial);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [tactil] = useState(() => window.matchMedia('(pointer: coarse)').matches);

  // Ampliado se marca en el `state` del historial, como el menú del celular en
  // Dashboard: abrirlo agrega una entrada y "Atrás" la quita y lo cierra.
  const location = useLocation();
  const navigate = useNavigate();
  const mapaEnHistorial = (location.state as { mapa?: boolean } | null)?.mapa === true;
  // El `state` del historial sobrevive a una recarga: si el mapa se monta con `mapa`
  // ya puesto (recargar con el mapa abierto), esa marca se ignora hasta que desaparezca,
  // así no se muestra ampliado ni un instante, y se quita al montar (efecto de abajo).
  const marcaHeredada = useRef(mapaEnHistorial);
  const ampliado = mapaEnHistorial && !marcaHeredada.current;
  useEffect(() => {
    if (!mapaEnHistorial) marcaHeredada.current = false;
  }, [mapaEnHistorial]);

  const vista = useRef<Vista>({ centro: initial ?? LIMA, zoom: initial ? 15 : 12 });
  const mapa = useRef<L.Map | null>(null);
  const lastSearchAt = useRef(0);
  const buscador = useRef<HTMLInputElement>(null);
  const dialogo = useRef<HTMLDivElement>(null);
  const botonAmpliar = useRef<HTMLButtonElement>(null);
  const estabaAmpliado = useRef(ampliado);

  const updatePosition = (lat: number, lng: number) => {
    const punto: Coordenadas = [redondear(lat), redondear(lng)];
    setPosition(punto);
    onLocationChange(punto[0], punto[1]);
  };

  const ampliar = () => {
    if (ampliado) return;
    const state = (location.state as Record<string, unknown> | null) ?? {};
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { state: { ...state, mapa: true } });
  };

  // Quita la entrada que agregó `ampliar`. Si no hay una anterior de la app (p. ej. la
  // pestaña se abrió ya con esa entrada), se reemplaza por la misma dirección sin `mapa`.
  const reducir = () => {
    if (!mapaEnHistorial) return;
    if (location.key === 'default') {
      const { mapa: _, ...resto } = (location.state as Record<string, unknown> | null) ?? {};
      navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: resto });
    } else {
      navigate(-1);
    }
  };

  // Quita la marca `mapa` heredada. `cierrePedido` evita que el doble montaje de
  // StrictMode retroceda dos veces en el historial.
  const cierrePedido = useRef(false);
  useEffect(() => {
    if (!marcaHeredada.current || cierrePedido.current) return;
    cierrePedido.current = true;
    reducir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ampliado, Escape vuelve al formulario.
  useEffect(() => {
    if (!ampliado) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') reducir(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Ampliado, el resto de la app (todo #root; el mapa ampliado vive fuera, en un portal
  // en <body>) queda `inert`: Tab y los lectores de pantalla no llegan a los controles
  // tapados, como "Guardar y Continuar" del modal o el menú lateral.
  useEffect(() => {
    const raiz = document.getElementById('root');
    if (!ampliado || !raiz) return;
    raiz.inert = true;
    return () => { raiz.inert = false; };
  }, [ampliado]);

  // Al ampliar, el foco pasa al buscador (en táctil, al diálogo: enfocar el input
  // abriría el teclado encima del mapa); al reducir, vuelve al botón "Ampliar mapa".
  useEffect(() => {
    if (ampliado && !estabaAmpliado.current) (tactil ? dialogo.current : buscador.current)?.focus();
    if (!ampliado && estabaAmpliado.current) botonAmpliar.current?.focus({ preventScroll: true });
    estabaAmpliado.current = ampliado;
  }, [ampliado, tactil]);

  const searchPlace = async () => {
    if (!search.trim() || searching) return;

    // La política de uso de Nominatim pide como máximo una búsqueda por segundo. Un
    // segundo Enter seguido se ignora en silencio: la búsqueda anterior ya salió.
    if (Date.now() - lastSearchAt.current < 1000) return;

    lastSearchAt.current = Date.now();
    setSearching(true);
    setSearchError('');

    try {
      // `countrycodes`, no `country`: Nominatim rechaza con 400 los parámetros
      // estructurados (como `country`) combinados con `q`.
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pe&accept-language=es&q=${encodeURIComponent(search.trim())}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Error en la búsqueda');

      const results = await response.json();
      if (!results.length) {
        setSearchError('No encontramos ese lugar. Intenta con otro nombre.');
        return;
      }

      const lat = Number(results[0].lat);
      const lng = Number(results[0].lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('Coordenadas inválidas');

      updatePosition(lat, lng);
      // Se vuela una sola vez y la vista queda anotada como destino: si el mapa se
      // remonta (ampliar/reducir) aparece ahí directamente, sin repetir el vuelo.
      vista.current = { centro: [lat, lng], zoom: 16 };
      mapa.current?.flyTo([lat, lng], 16);
    } catch {
      setSearchError('No se pudo realizar la búsqueda. Intenta nuevamente.');
    } finally {
      setSearching(false);
    }
  };

  const contenido = (
    <div
      ref={dialogo}
      tabIndex={ampliado ? -1 : undefined}
      role={ampliado ? 'dialog' : 'group'}
      aria-modal={ampliado ? true : undefined}
      aria-label={ampliado ? 'Mapa ampliado' : undefined}
      aria-labelledby={ampliado ? undefined : etiquetaId}
      className={ampliado ? 'fixed inset-0 z-[200] flex flex-col gap-3 bg-white p-4 outline-none' : 'w-full space-y-3'}
    >
      <div className="flex gap-2">
        <input
          ref={buscador}
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            // Enter busca en vez de enviar el formulario que contiene al mapa.
            if (e.key === 'Enter') {
              e.preventDefault();
              searchPlace();
            }
          }}
          placeholder="Busca un distrito o lugar..."
          aria-label="Buscar un lugar en el mapa"
          className={`${inputClass} flex-1 min-w-0`}
        />
        <button
          type="button"
          onClick={searchPlace}
          disabled={searching || !search.trim()}
          aria-label={searching ? 'Buscando...' : 'Buscar'}
          aria-busy={searching}
          className="flex items-center gap-2 px-4 sm:px-5 rounded-xl bg-pq-teal hover:bg-pq-teal-dark text-white font-bold transition-colors disabled:opacity-50"
        >
          <Search size={18} />
          <span className="hidden sm:inline">{searching ? 'Buscando...' : 'Buscar'}</span>
        </button>
      </div>

      {searchError && <p className="text-sm font-medium text-pq-error">{searchError}</p>}

      {/* `isolate`: los paneles y controles de Leaflet (z-index 400 a 1000) quedan dentro
          de este contenedor y no se dibujan encima del menú del celular. */}
      <div className={`selector-mapa isolate overflow-hidden rounded-xl border-[1.5px] border-pq-border ${ampliado ? 'flex-1 min-h-0' : ''}`}>
        <MapContainer
          ref={mapa}
          center={vista.current.centro}
          zoom={vista.current.zoom}
          scrollWheelZoom={false}
          className="w-full"
          style={{ height: ampliado ? '100%' : '320px' }}
        >
          <Atribucion />
          <Interaccion ampliado={ampliado} tactil={tactil} />
          <RecordarVista vista={vista} />
          <TileLayer attribution={ATRIBUCION_OSM} url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <SeleccionarConClic onSelect={updatePosition} />
          {position && (
            <Marker
              position={position}
              icon={pinIcon}
              // Igual que el mapa: en táctil, fuera del ampliado un dedo desplaza la página.
              draggable={ampliado || !tactil}
              eventHandlers={{
                dragend(event) {
                  const { lat, lng } = event.target.getLatLng();
                  updatePosition(lat, lng);
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="flex-1 text-xs font-medium text-pq-ink-muted">
          {!position
            ? 'Toca el mapa para marcar tu punto de referencia.'
            : ampliado || !tactil
              ? 'Punto elegido. Toca otro lugar o arrastra el marcador para cambiarlo.'
              : 'Punto elegido. Toca otro lugar para cambiarlo.'}
        </p>
        <button
          ref={ampliado ? undefined : botonAmpliar}
          type="button"
          onClick={ampliado ? reducir : ampliar}
          className="min-h-12 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border-[1.5px] border-pq-teal bg-white text-pq-teal font-bold hover:bg-pq-teal-50 transition-colors"
        >
          {ampliado ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          {ampliado ? 'Volver al formulario' : 'Ampliar mapa'}
        </button>
      </div>
    </div>
  );

  // Ampliado se dibuja en <body>: dentro del modal, su `backdrop-blur` hace que un
  // `fixed` se coloque respecto al modal y no a la pantalla (en celular quedaba
  // corrido hacia arriba si la persona había bajado en el formulario).
  return ampliado ? (
    <>
      <div className="h-[320px] rounded-xl border-[1.5px] border-dashed border-pq-border" aria-hidden />
      {createPortal(contenido, document.body)}
    </>
  ) : contenido;
}

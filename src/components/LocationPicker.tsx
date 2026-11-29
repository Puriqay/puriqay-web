import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
// El CSS de Leaflet se importa aquí y no en main.tsx: este componente se carga
// bajo demanda, así que solo lo descarga quien ve un mapa.
import 'leaflet/dist/leaflet.css';
import { Maximize2, Minimize2, Search } from 'lucide-react';
import { inputClass } from './JornadaUI';

type Coordenadas = [number, number];

type LocationPickerProps = {
  // Punto ya guardado (Mi Perfil). Sin él, el mapa arranca en Lima sin marcador.
  initial?: Coordenadas | null;
  onLocationChange: (lat: number, lng: number) => void;
};

const LIMA: Coordenadas = [-12.0464, -77.0428];

// Se guarda un punto de referencia, no el domicilio: 3 decimales son unos 100 m.
const redondear = (n: number) => Math.round(n * 1000) / 1000;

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

type Vista = { centro: Coordenadas; zoom: number };

// Mueve el mapa cuando el buscador encuentra un lugar.
function Volar({ destino }: { destino: Vista | null }) {
  const map = useMap();
  useEffect(() => {
    if (destino) map.flyTo(destino.centro, destino.zoom);
  }, [destino, map]);
  return null;
}

// En el formulario el mapa no debe "robarse" el desplazamiento de la página: la rueda
// del mouse no hace zoom y, en pantallas táctiles, un dedo desplaza la página (dos
// dedos hacen zoom; tocar sigue eligiendo el punto). Ampliado, el mapa ocupa toda la
// pantalla y recupera la rueda y el arrastre con un dedo.
function Interaccion({ ampliado }: { ampliado: boolean }) {
  const map = useMap();
  useEffect(() => {
    const tactil = window.matchMedia('(pointer: coarse)').matches;
    if (ampliado) map.scrollWheelZoom.enable(); else map.scrollWheelZoom.disable();
    if (ampliado || !tactil) map.dragging.enable(); else map.dragging.disable();
  }, [ampliado, map]);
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

export default function LocationPicker({ initial = null, onLocationChange }: LocationPickerProps) {
  const [position, setPosition] = useState<Coordenadas | null>(initial);
  const [destino, setDestino] = useState<Vista | null>(null);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [ampliado, setAmpliado] = useState(false);

  const vista = useRef<Vista>({ centro: initial ?? LIMA, zoom: initial ? 15 : 12 });
  const lastSearchAt = useRef(0);

  const updatePosition = (lat: number, lng: number) => {
    const punto: Coordenadas = [redondear(lat), redondear(lng)];
    setPosition(punto);
    onLocationChange(punto[0], punto[1]);
  };

  // Ampliado, Escape vuelve al formulario.
  useEffect(() => {
    if (!ampliado) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAmpliado(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ampliado]);

  const searchPlace = async () => {
    if (!search.trim() || searching) return;

    // La política de uso de Nominatim pide como máximo una búsqueda por segundo.
    if (Date.now() - lastSearchAt.current < 1000) {
      setSearchError('Espera un momento antes de realizar otra búsqueda.');
      return;
    }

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
      setDestino({ centro: [lat, lng], zoom: 16 });
    } catch {
      setSearchError('No se pudo realizar la búsqueda. Intenta nuevamente.');
    } finally {
      setSearching(false);
    }
  };

  const contenido = (
    <div className={ampliado ? 'fixed inset-0 z-[200] flex flex-col gap-3 bg-white p-4' : 'w-full space-y-3'}>
      <div className="flex gap-2">
        <input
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
          aria-label="Buscar"
          className="flex items-center gap-2 px-4 sm:px-5 rounded-xl bg-pq-teal hover:bg-pq-teal-dark text-white font-bold transition-colors disabled:opacity-50"
        >
          <Search size={18} />
          <span className="hidden sm:inline">{searching ? 'Buscando...' : 'Buscar'}</span>
        </button>
      </div>

      {searchError && <p className="text-sm font-medium text-pq-error">{searchError}</p>}

      <div className={`overflow-hidden rounded-xl border-[1.5px] border-pq-border ${ampliado ? 'flex-1 min-h-0' : ''}`}>
        <MapContainer
          center={vista.current.centro}
          zoom={vista.current.zoom}
          scrollWheelZoom={false}
          className="w-full"
          style={{ height: ampliado ? '100%' : '320px' }}
        >
          <Volar destino={destino} />
          <Interaccion ampliado={ampliado} />
          <RecordarVista vista={vista} />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <SeleccionarConClic onSelect={updatePosition} />
          {position && (
            <Marker
              position={position}
              icon={pinIcon}
              draggable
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
          {position
            ? 'Punto elegido. Toca otro lugar o arrastra el marcador para cambiarlo.'
            : 'Toca el mapa para marcar tu punto de referencia.'}
        </p>
        <button
          type="button"
          onClick={() => setAmpliado(!ampliado)}
          className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border-[1.5px] border-pq-teal text-pq-teal-dark font-bold hover:bg-pq-teal-50 transition-colors"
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

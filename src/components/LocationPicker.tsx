
import { useEffect, useRef, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';

type LocationPickerProps = {
  onLocationChange: (lat: number, lng: number) => void;
};

const initialPosition: [number, number] = [-12.0464, -77.0428];

const pinIcon = L.divIcon({
  className: 'location-picker-pin',
  html: '<span style="font-size:32px;">📍</span>',
  iconSize: [32, 38],
  iconAnchor: [16, 36],
});

function MapClickHandler({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(event) {
      onSelect(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

function MapUpdater({
  center,
  zoom,
}: {
  center: [number, number];
  zoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    map.flyTo(center, zoom);
  }, [center, zoom, map]);

  return null;
}

function MapResizeHandler({ expanded }: { expanded: boolean }) {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [expanded, map]);

  return null;
}

export default function LocationPicker({
  onLocationChange,
}: LocationPickerProps) {
  const [position, setPosition] =
    useState<[number, number]>(initialPosition);

  const [mapCenter, setMapCenter] =
    useState<[number, number]>(initialPosition);

  const [zoom, setZoom] = useState(13);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [expanded, setExpanded] = useState(false);

  const lastSearchAt = useRef(0);

  const updatePosition = (lat: number, lng: number) => {
    setPosition([lat, lng]);
    onLocationChange(lat, lng);
  };

  const searchPlace = async () => {
    if (!search.trim() || searching) return;

    // Evita solicitudes demasiado seguidas.
    if (Date.now() - lastSearchAt.current < 1000) {
      setSearchError('Espera un momento antes de realizar otra búsqueda.');
      return;
    }

    lastSearchAt.current = Date.now();
    setSearching(true);
    setSearchError('');

    try {
      const url =
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&country=Peru&accept-language=es&q=${encodeURIComponent(search.trim())}`;

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error('Error en la búsqueda');
      }

      const results = await response.json();

      if (!results.length) {
        setSearchError('No encontramos ese lugar. Intenta con otro nombre.');
        return;
      }

      const lat = Number(results[0].lat);
      const lng = Number(results[0].lon);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new Error('Coordenadas inválidas');
      }

      updatePosition(lat, lng);
      setMapCenter([lat, lng]);
      setZoom(16);
    } catch {
      setSearchError('No se pudo realizar la búsqueda. Intenta nuevamente.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div
      className={
        expanded
          ? 'fixed inset-0 z-[200] bg-white p-4 overflow-y-auto'
          : 'w-full space-y-3'
      }
    >
      <div className="flex gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              searchPlace();
            }
          }}
          placeholder="Busca un distrito o lugar..."
          className="flex-1 min-w-0 px-4 py-3 border rounded-xl"
        />

        <button
          type="button"
          onClick={searchPlace}
          disabled={searching || !search.trim()}
          className="px-5 py-3 rounded-xl bg-pq-teal text-white font-bold disabled:opacity-50"
        >
          {searching ? 'Buscando...' : 'Buscar'}
        </button>
      </div>

      {searchError && (
        <p className="text-sm text-pq-error">{searchError}</p>
      )}

      <div className="overflow-hidden rounded-xl border border-pq-border">
        <MapContainer
          center={initialPosition}
          zoom={13}
          scrollWheelZoom={true}
          className="w-full"
          style={{
            height: expanded ? 'calc(100vh - 190px)' : '350px',
            minHeight: '300px',
          }}
        >
          <MapUpdater center={mapCenter} zoom={zoom} />
          <MapResizeHandler expanded={expanded} />

          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapClickHandler onSelect={updatePosition} />

          <Marker
            position={position}
            icon={pinIcon}
            draggable={true}
            eventHandlers={{
              dragend(event) {
                const coordinates = event.target.getLatLng();

                updatePosition(
                  coordinates.lat,
                  coordinates.lng
                );
              },
            }}
          />
        </MapContainer>
      </div>

      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="w-full py-2 px-4 rounded-xl border border-pq-teal text-pq-teal-dark font-bold"
      >
        {expanded ? 'Reducir mapa' : 'Ampliar mapa'}
      </button>

      <p className="text-xs text-pq-ink/70">
        Haz clic en el mapa o arrastra el marcador para seleccionar tu punto de referencia.
      </p>

      <p className="text-xs font-medium text-pq-teal-dark">
        Latitud: {position[0].toFixed(6)} |
        Longitud: {position[1].toFixed(6)}
      </p>
    </div>
  );
}

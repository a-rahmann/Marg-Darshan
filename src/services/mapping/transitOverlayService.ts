import { LatLng } from '../../types/domain';

export interface TransitLineFeature {
  type: 'Feature';
  properties: {
    name: string;
    kind: 'METRO' | 'RAIL';
    color: string;
  };
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
}

export interface TransitStopFeature {
  type: 'Feature';
  properties: {
    name: string;
    kind: 'METRO' | 'RAIL' | 'BUS';
    color: string;
    badge: string;
  };
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
}

export interface FootpathFeature {
  type: 'Feature';
  properties: {
    name: string;
    kind: 'FOOTPATH' | 'STEPS' | 'STEEP_SLOPE';
    color: string;
    incline?: string;
    wheelchair?: string;
  };
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
}

export interface TransitAndFootpathOverlay {
  lines: { type: 'FeatureCollection'; features: TransitLineFeature[] };
  stops: { type: 'FeatureCollection'; features: TransitStopFeature[] };
  footpaths: { type: 'FeatureCollection'; features: FootpathFeature[] };
}

// Reliable Hyderabad Metro Rail corridors (Red, Blue, Green) so Metro lines
// always render across the full city even when Overpass is slow or capped.
const HYDERABAD_METRO_LINES: TransitLineFeature[] = [
  {
    type: 'Feature',
    properties: { name: 'Hyderabad Metro Red Line (Miyapur – LB Nagar)', kind: 'METRO', color: '#E11D48' },
    geometry: {
      type: 'LineString',
      coordinates: [
        [78.3568, 17.4966],
        [78.3822, 17.4932],
        [78.3982, 17.4847],
        [78.4116, 17.4744],
        [78.4256, 17.4654],
        [78.4368, 17.4547],
        [78.4414, 17.4453],
        [78.4452, 17.4394],
        [78.4475, 17.4357],
        [78.4486, 17.4375],
        [78.4519, 17.4293],
        [78.4567, 17.4202],
        [78.4607, 17.4116],
        [78.4662, 17.4063],
        [78.4712, 17.3991],
        [78.4678, 17.3924],
        [78.4754, 17.3886],
        [78.4812, 17.3852],
        [78.4867, 17.3792],
        [78.4981, 17.3772],
        [78.5112, 17.3738],
        [78.5194, 17.3702],
        [78.5262, 17.3688],
        [78.5364, 17.3612],
        [78.5458, 17.3526],
        [78.5504, 17.3457],
      ],
    },
  },
  {
    type: 'Feature',
    properties: { name: 'Hyderabad Metro Blue Line (Nagole – Raidurg)', kind: 'METRO', color: '#0284C7' },
    geometry: {
      type: 'LineString',
      coordinates: [
        [78.5597, 17.3908],
        [78.5599, 17.3998],
        [78.5494, 17.4066],
        [78.5413, 17.4117],
        [78.5343, 17.4184],
        [78.5276, 17.4277],
        [78.5196, 17.4347],
        [78.5015, 17.4337],
        [78.4963, 17.4414],
        [78.4847, 17.4426],
        [78.4744, 17.4415],
        [78.4637, 17.4408],
        [78.4565, 17.4375],
        [78.4486, 17.4375],
        [78.4412, 17.4352],
        [78.4307, 17.4326],
        [78.4216, 17.4302],
        [78.4094, 17.4288],
        [78.4001, 17.4316],
        [78.3937, 17.4374],
        [78.3877, 17.4427],
        [78.3827, 17.4472],
        [78.3792, 17.4421],
      ],
    },
  },
  {
    type: 'Feature',
    properties: { name: 'Hyderabad Metro Green Line (JBS Parade Ground – MGBS)', kind: 'METRO', color: '#16A34A' },
    geometry: {
      type: 'LineString',
      coordinates: [
        [78.4979, 17.4437],
        [78.4963, 17.4414],
        [78.4998, 17.4312],
        [78.5008, 17.4215],
        [78.4996, 17.4126],
        [78.4974, 17.4055],
        [78.4946, 17.3991],
        [78.4914, 17.3936],
        [78.4878, 17.3869],
        [78.4867, 17.3792],
      ],
    },
  },
];

const HYDERABAD_METRO_STATIONS: TransitStopFeature[] = [
  ['Miyapur Metro', 17.4966, 78.3568],
  ['KPHB Colony Metro', 17.4847, 78.3982],
  ['Ameerpet Metro', 17.4375, 78.4486],
  ['Panjagutta Metro', 17.4293, 78.4519],
  ['Khairatabad Metro', 17.4116, 78.4607],
  ['Lakdi-ka-pul Metro', 17.4063, 78.4662],
  ['Nampally Metro', 17.3924, 78.4678],
  ['MGBS Metro', 17.3792, 78.4867],
  ['Malakpet Metro', 17.3772, 78.4981],
  ['Dilsukhnagar Metro', 17.3688, 78.5262],
  ['LB Nagar Metro', 17.3457, 78.5504],
  ['Nagole Metro', 17.3908, 78.5597],
  ['Uppal Metro', 17.3998, 78.5599],
  ['Tarnaka Metro', 17.4277, 78.5276],
  ['Secunderabad East Metro', 17.4337, 78.5015],
  ['Parade Ground Metro', 17.4414, 78.4963],
  ['Begumpet Metro', 17.4375, 78.4565],
  ['Madhapur Metro', 17.4374, 78.3937],
  ['HITEC City Metro', 17.4472, 78.3827],
  ['Raidurg Metro', 17.4421, 78.3792],
  ['JBS Parade Ground Metro', 17.4437, 78.4979],
  ['RTC X Roads Metro', 17.4055, 78.4974],
  ['Sultan Bazar Metro', 17.3869, 78.4878],
].map(([name, lat, lng]) => ({
  type: 'Feature',
  properties: {
    name: name as string,
    kind: 'METRO',
    color: '#0F766E',
    badge: 'M',
  },
  geometry: {
    type: 'Point',
    coordinates: [lng as number, lat as number],
  },
}));

const OVERLAY_CACHE = new Map<
  string,
  { data: TransitAndFootpathOverlay; at: number }
>();
const OVERLAY_TTL_MS = 10 * 60 * 1000;

function inferMetroColor(tags: Record<string, string>): string {
  const raw = `${tags.colour || ''} ${tags.color || ''} ${tags.name || ''} ${tags.ref || ''}`.toLowerCase();
  if (raw.includes('red') || raw.includes('miyapur') || raw.includes('lb nagar')) return '#E11D48';
  if (raw.includes('blue') || raw.includes('nagole') || raw.includes('raidurg')) return '#0284C7';
  if (raw.includes('green') || raw.includes('jbs') || raw.includes('mgbs')) return '#16A34A';
  if (tags.railway === 'subway' || tags.railway === 'light_rail') return '#0F766E';
  return '#4338CA';
}

export async function fetchTransitAndFootpathOverlay(
  center: LatLng,
  options: { includeTransit: boolean; includeFootpaths: boolean }
): Promise<TransitAndFootpathOverlay> {
  const empty: TransitAndFootpathOverlay = {
    lines: {
      type: 'FeatureCollection',
      features: options.includeTransit ? HYDERABAD_METRO_LINES : [],
    },
    stops: {
      type: 'FeatureCollection',
      features: options.includeTransit ? HYDERABAD_METRO_STATIONS : [],
    },
    footpaths: { type: 'FeatureCollection', features: [] },
  };

  if (!options.includeTransit && !options.includeFootpaths) {
    return {
      lines: { type: 'FeatureCollection', features: [] },
      stops: { type: 'FeatureCollection', features: [] },
      footpaths: { type: 'FeatureCollection', features: [] },
    };
  }

  const key = `${center.latitude.toFixed(2)},${center.longitude.toFixed(2)}:${options.includeTransit ? 1 : 0}:${options.includeFootpaths ? 1 : 0}`;
  const cached = OVERLAY_CACHE.get(key);
  if (cached && Date.now() - cached.at < OVERLAY_TTL_MS) {
    return cached.data;
  }

  const lat = center.latitude;
  const lng = center.longitude;
  const parts: string[] = [];

  if (options.includeTransit) {
    parts.push(
      `way["railway"="subway"](around:18000,17.4150,78.4750);`,
      `way["railway"~"light_rail|rail"](around:6000,${lat.toFixed(4)},${lng.toFixed(4)});`,
      `node["station"="subway"](around:18000,17.4150,78.4750);`,
      `node["railway"~"station|halt|subway_entrance"](around:6000,${lat.toFixed(4)},${lng.toFixed(4)});`,
      `node["highway"="bus_stop"](around:3500,${lat.toFixed(4)},${lng.toFixed(4)});`
    );
  }
  if (options.includeFootpaths) {
    parts.push(
      `way["highway"~"footway|pedestrian|path|steps"](around:1500,${lat.toFixed(4)},${lng.toFixed(4)});`
    );
  }

  const query = `[out:json][timeout:6];(${parts.join('')});out geom;`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return empty;

    const json = (await res.json()) as {
      elements?: {
        type: 'node' | 'way';
        lat?: number;
        lon?: number;
        tags?: Record<string, string>;
        geometry?: { lat: number; lon: number }[];
      }[];
    };

    const osmLines: TransitLineFeature[] = [];
    const osmStops: TransitStopFeature[] = [];
    const footpaths: FootpathFeature[] = [];

    for (const el of json.elements ?? []) {
      const tags = el.tags ?? {};
      if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
        const isMetro =
          tags.station === 'subway' ||
          tags.railway === 'subway_entrance' ||
          tags.subway === 'yes';
        const isRail = !isMetro && (tags.railway === 'station' || tags.railway === 'halt');
        const kind: 'METRO' | 'RAIL' | 'BUS' = isMetro
          ? 'METRO'
          : isRail
            ? 'RAIL'
            : 'BUS';
        const color =
          kind === 'METRO' ? '#0F766E' : kind === 'RAIL' ? '#4338CA' : '#0284C7';
        const badge = kind === 'METRO' ? 'M' : kind === 'RAIL' ? 'R' : 'B';
        const name = tags.name || tags['name:en'] || (kind === 'BUS' ? 'Bus Stop' : 'Station');
        osmStops.push({
          type: 'Feature',
          properties: { name, kind, color, badge },
          geometry: { type: 'Point', coordinates: [el.lon, el.lat] },
        });
      } else if (el.type === 'way' && Array.isArray(el.geometry) && el.geometry.length >= 2) {
        const coords: [number, number][] = el.geometry.map((g) => [g.lon, g.lat]);
        if (tags.railway) {
          const isMetro = tags.railway === 'subway' || tags.railway === 'light_rail';
          osmLines.push({
            type: 'Feature',
            properties: {
              name: tags.name || (isMetro ? 'Metro Line' : 'Railway Line'),
              kind: isMetro ? 'METRO' : 'RAIL',
              color: inferMetroColor(tags),
            },
            geometry: { type: 'LineString', coordinates: coords },
          });
        } else if (tags.highway) {
          const isSteps = tags.highway === 'steps';
          const incline = tags.incline;
          const isSteep =
            Boolean(incline) &&
            incline !== '0%' &&
            incline !== '0' &&
            /([5-9]|\d{2,})%/.test(incline ?? '');
          const kind: FootpathFeature['properties']['kind'] = isSteps
            ? 'STEPS'
            : isSteep
              ? 'STEEP_SLOPE'
              : 'FOOTPATH';
          const color =
            kind === 'STEPS' ? '#DC2626' : kind === 'STEEP_SLOPE' ? '#D97706' : '#0D9488';
          footpaths.push({
            type: 'Feature',
            properties: {
              name: tags.name || (isSteps ? 'Steps' : isSteep ? `Slope (${incline})` : 'Footpath'),
              kind,
              color,
              incline,
              wheelchair: tags.wheelchair,
            },
            geometry: { type: 'LineString', coordinates: coords },
          });
        }
      }
    }

    const hasOsmMetroLines = osmLines.some((l) => l.properties.kind === 'METRO');
    const lines: TransitLineFeature[] = options.includeTransit
      ? hasOsmMetroLines
        ? osmLines
        : [...HYDERABAD_METRO_LINES, ...osmLines]
      : [];
    const hasOsmMetroStops = osmStops.some((s) => s.properties.kind === 'METRO');
    const stops: TransitStopFeature[] = options.includeTransit
      ? hasOsmMetroStops
        ? osmStops
        : [...HYDERABAD_METRO_STATIONS, ...osmStops]
      : [];

    const result: TransitAndFootpathOverlay = {
      lines: { type: 'FeatureCollection', features: lines },
      stops: { type: 'FeatureCollection', features: stops },
      footpaths: { type: 'FeatureCollection', features: footpaths },
    };
    OVERLAY_CACHE.set(key, { data: result, at: Date.now() });
    return result;
  } catch {
    return empty;
  }
}

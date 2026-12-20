import { Ionicons } from '@expo/vector-icons';

export interface LocationWeather {
  temperatureC: number;
  feelsLikeC: number;
  windKmh: number;
  precipitationMm: number;
  condition: string;
  icon: keyof typeof Ionicons.glyphMap;
  advisory?: string;
}

const WEATHER_CACHE = new Map<string, { data: LocationWeather; at: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function mapWmoCode(code: number): {
  condition: string;
  icon: keyof typeof Ionicons.glyphMap;
  rainy: boolean;
} {
  if (code === 0) return { condition: 'Clear', icon: 'sunny-outline', rainy: false };
  if (code === 1 || code === 2) {
    return { condition: 'Partly cloudy', icon: 'partly-sunny-outline', rainy: false };
  }
  if (code === 3) return { condition: 'Cloudy', icon: 'cloud-outline', rainy: false };
  if (code === 45 || code === 48) return { condition: 'Foggy', icon: 'cloud-outline', rainy: false };
  if (code >= 51 && code <= 67) return { condition: 'Rain', icon: 'rainy-outline', rainy: true };
  if (code >= 71 && code <= 77) return { condition: 'Snow', icon: 'snow-outline', rainy: false };
  if (code >= 80 && code <= 82) return { condition: 'Showers', icon: 'rainy-outline', rainy: true };
  if (code >= 95) return { condition: 'Thunderstorm', icon: 'thunderstorm-outline', rainy: true };
  return { condition: 'Fair', icon: 'partly-sunny-outline', rainy: false };
}

export async function fetchWeatherForLocation(
  latitude: number,
  longitude: number
): Promise<LocationWeather | null> {
  const key = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const cached = WEATHER_CACHE.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}` +
      '&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
    };
    const cur = json.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    const mapped = mapWmoCode(cur.weather_code ?? 0);
    const temp = Math.round(cur.temperature_2m);
    const precip = cur.precipitation ?? 0;

    let advisory: string | undefined;
    if (mapped.rainy || precip > 0.2) {
      advisory = 'Wet surfaces — watch for slippery ramps & footpaths';
    } else if (temp >= 36) {
      advisory = 'High heat — prefer shaded routes & carry water';
    } else if ((cur.wind_speed_10m ?? 0) >= 30) {
      advisory = 'Gusty winds — take care on exposed crossings';
    }

    const data: LocationWeather = {
      temperatureC: temp,
      feelsLikeC: Math.round(cur.apparent_temperature ?? temp),
      windKmh: Math.round(cur.wind_speed_10m ?? 0),
      precipitationMm: precip,
      condition: mapped.condition,
      icon: mapped.icon,
      advisory,
    };
    WEATHER_CACHE.set(key, { data, at: Date.now() });
    return data;
  } catch {
    return null;
  }
}

import { PlaceCandidate } from '../../types/domain';

export interface RichPlaceDetails {
  openingHours?: string;
  phone?: string;
  website?: string;
  wheelchair?: 'yes' | 'limited' | 'no';
  tactilePaving?: boolean;
  accessibleToilet?: boolean;
  description?: string;
  photoUrls: string[];
  osmTags: Record<string, string>;
}

const DETAILS_CACHE = new Map<string, { data: RichPlaceDetails; at: number }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchWikipediaSummaryAndImage(
  title: string
): Promise<{ description?: string; photoUrl?: string }> {
  const clean = title.trim();
  if (!clean || clean === 'Selected Location' || clean === 'Finding place name...') {
    return {};
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const searchUrl =
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(clean)}` +
      '&srlimit=1&format=json&origin=*';
    const searchRes = await fetch(searchUrl, { signal: controller.signal });
    if (!searchRes.ok) {
      clearTimeout(timer);
      return {};
    }
    const searchJson = (await searchRes.json()) as {
      query?: { search?: { title?: string }[] };
    };
    const wikiTitle = searchJson.query?.search?.[0]?.title;
    if (!wikiTitle) {
      clearTimeout(timer);
      return {};
    }

    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`;
    const sumRes = await fetch(summaryUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!sumRes.ok) return {};
    const sumJson = (await sumRes.json()) as {
      extract?: string;
      thumbnail?: { source?: string };
      originalimage?: { source?: string };
    };
    return {
      description: sumJson.extract,
      photoUrl: sumJson.thumbnail?.source || sumJson.originalimage?.source,
    };
  } catch {
    return {};
  }
}

async function fetchOsmNearbyTags(
  latitude: number,
  longitude: number
): Promise<Record<string, string>> {
  try {
    const query = `[out:json][timeout:4];(node(around:60,${latitude.toFixed(5)},${longitude.toFixed(5)})[name];way(around:60,${latitude.toFixed(5)},${longitude.toFixed(5)})[name];);out tags 1;`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return {};
    const json = (await res.json()) as {
      elements?: { tags?: Record<string, string> }[];
    };
    return json.elements?.[0]?.tags ?? {};
  } catch {
    return {};
  }
}

export async function fetchRichPlaceDetails(
  place: PlaceCandidate
): Promise<RichPlaceDetails> {
  const key = `${place.id}:${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`;
  const cached = DETAILS_CACHE.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.data;
  }

  const [tags, wiki] = await Promise.all([
    fetchOsmNearbyTags(place.latitude, place.longitude),
    fetchWikipediaSummaryAndImage(place.label),
  ]);

  const photoUrls: string[] = [...(place.imageUrls ?? [])];
  if (wiki.photoUrl && !photoUrls.includes(wiki.photoUrl)) {
    photoUrls.unshift(wiki.photoUrl);
  }

  const wc = tags.wheelchair;
  const wheelchair: RichPlaceDetails['wheelchair'] =
    wc === 'yes' || wc === 'designated'
      ? 'yes'
      : wc === 'limited'
        ? 'limited'
        : wc === 'no'
          ? 'no'
          : undefined;

  const details: RichPlaceDetails = {
    openingHours: tags.opening_hours,
    phone: tags.phone || tags['contact:phone'],
    website: tags.website || tags['contact:website'],
    wheelchair,
    tactilePaving: tags.tactile_paving === 'yes',
    accessibleToilet: tags['toilets:wheelchair'] === 'yes',
    description: wiki.description,
    photoUrls,
    osmTags: tags,
  };

  DETAILS_CACHE.set(key, { data: details, at: Date.now() });
  return details;
}

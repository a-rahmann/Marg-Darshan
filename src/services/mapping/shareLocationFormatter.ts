export function buildLocationShareMessage(place: {
  label: string;
  address?: string;
  latitude: number;
  longitude: number;
}): { title: string; message: string; url: string } {
  const lat = place.latitude.toFixed(6);
  const lng = place.longitude.toFixed(6);
  const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
  const lines = [
    `Shared Location: ${place.label}`,
    place.address && place.address !== place.label ? place.address : null,
    `Coordinates: ${lat}, ${lng}`,
    `View on map: ${url}`,
  ].filter(Boolean);

  return {
    title: place.label,
    message: lines.join('\n'),
    url,
  };
}

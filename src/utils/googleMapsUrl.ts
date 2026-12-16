export function buildGoogleMapsUrl({ name, address, mapUrl }: { name: string; address: string; mapUrl: string }): string {
  if (/^https?:\/\//i.test(mapUrl)) return mapUrl;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || name)}`;
}

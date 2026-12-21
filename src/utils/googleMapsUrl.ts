/** 從目前的位置導航過去 */
export const buildNavigationUrl = ({ lat, lng }: { lat: number; lng: number }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export function buildGoogleMapsUrl({ name, address, mapUrl }: { name: string; address: string; mapUrl: string }): string {
  if (/^https?:\/\//i.test(mapUrl)) return mapUrl;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || name)}`;
}

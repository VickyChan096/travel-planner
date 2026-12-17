// 地球和地圖的樣式。白天與夜晚的圖層結構相同，只換顏色，切換時不用重載圖磚。
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { Theme } from './useTheme';

// 黑灰白，像印刷的地圖集。地圖不支援 CSS 變數，所以另外寫在這裡。
const PALETTES = {
  day: {
    land: '#ffffff', sea: '#d6d6d6', coast: '#111111', wood: '#f0f0f0', ice: '#fafafa', border: '#9a9a9a',
    road: '#c4c4c4', roadEdge: '#ffffff', building: '#e4e4e4', text: '#111111', halo: '#ffffff',
  },
  night: {
    land: '#4a4a4a', sea: '#262626', coast: '#c4c4c4', wood: '#545454', ice: '#6a6a6a', border: '#929292',
    road: '#8c8c8c', roadEdge: '#363636', building: '#606060', text: '#f2f2f2', halo: '#111111',
  },
};

const LABEL: ExpressionSpecification = ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name']];
const MAIN_ROADS: ExpressionSpecification = ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]];

/** 圖磚在換日線的邊緣會被畫成海岸線，用海的顏色蓋掉。 */
const SEAM: GeoJSON.LineString = {
  type: 'LineString',
  coordinates: Array.from({ length: 35 }, (_, i) => [180, Math.max(-84.4, -17 - i * 2)]),
};

/** 圖磚只到緯度 85 度。最後一圈填滿，北極才不會有圓線、南極才不會缺一角。 */
const polarRing = (from: number, to: number): GeoJSON.Polygon => ({
  type: 'Polygon',
  coordinates: [[[-180, from], [180, from], [180, to], [-180, to], [-180, from]]],
});

export function globeStyle(theme: Theme): StyleSpecification {
  const c = PALETTES[theme];
  const label = (kind: string, minzoom: number, maxzoom: number, size: number): LayerSpecification => ({
    id: `label-${kind}`,
    type: 'symbol',
    source: 'omt',
    'source-layer': 'place',
    minzoom,
    maxzoom,
    filter: ['==', ['get', 'class'], kind],
    layout: { 'text-field': LABEL, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, 'text-offset': [0, 1.1] },
    paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.4 },
  });

  return {
    version: 8,
    projection: { type: 'globe' },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      seam: { type: 'geojson', data: SEAM },
      northPole: { type: 'geojson', data: polarRing(84.4, 85.06) },
      southPole: { type: 'geojson', data: polarRing(-84.4, -85.06) },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      {
        id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]],
        paint: { 'fill-color': c.wood, 'fill-antialias': false },
      },
      {
        id: 'ice', type: 'fill', source: 'omt', 'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'ice'],
        paint: { 'fill-color': c.ice, 'fill-antialias': false },
      },
      { id: 'sea', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': c.sea } },
      {
        id: 'coast', type: 'line', source: 'omt', 'source-layer': 'water',
        filter: ['in', ['get', 'class'], ['literal', ['ocean', 'lake']]],
        paint: { 'line-color': c.coast, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 6, 1, 12, 0.6] },
      },
      { id: 'seam', type: 'line', source: 'seam', maxzoom: 6, paint: { 'line-color': c.sea, 'line-width': 5 } },
      { id: 'north-pole', type: 'fill', source: 'northPole', maxzoom: 6, paint: { 'fill-color': c.sea, 'fill-antialias': false } },
      { id: 'south-pole', type: 'fill', source: 'southPole', maxzoom: 6, paint: { 'fill-color': c.ice, 'fill-antialias': false } },
      {
        id: 'road-edge', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 9, filter: MAIN_ROADS,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': c.roadEdge, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, 1.4, 14, 7] },
      },
      {
        id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 7, filter: MAIN_ROADS,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': c.road, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 7, 0.5, 14, 5] },
      },
      {
        id: 'building', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13,
        paint: {
          'fill-extrusion-color': c.building,
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5],
          'fill-extrusion-opacity': 0.85,
        },
      },
      {
        id: 'border', type: 'line', source: 'omt', 'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': c.border, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 8, 1.4] },
      },
      label('country', 2.2, 7, 13),
      label('city', 5, 14, 14),
      label('town', 9.5, 15, 13),
    ],
  };
}

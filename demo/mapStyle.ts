// 地球和地圖的樣式。白天與夜晚的圖層結構相同，只換顏色，切換時不用重載圖磚。
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

export type Theme = 'day' | 'night';

const PALETTES = {
  day: {
    land: '#f7f8f3', sea: '#8fc7c8', wood: '#d5e5cf', ice: '#ffffff', border: '#9fb3ab',
    road: '#ffffff', roadEdge: '#d3dbd4', building: '#e3e8e1', text: '#29443f', halo: '#f7f8f3', sky: '#d8ecef', glow: 0.12,
  },
  night: {
    land: '#2c5a5a', sea: '#103447', wood: '#316454', ice: '#6f929a', border: '#6a9a9a',
    road: '#5d8c8a', roadEdge: '#234a4c', building: '#3b6c6c', text: '#cfe6e2', halo: '#0b1f29', sky: '#0a1a28', glow: 0.3,
  },
};

const LABEL: ExpressionSpecification = ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name']];
const MAIN_ROADS: ExpressionSpecification = ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]];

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
    light: { anchor: 'viewport', position: [1.5, 0, 0], intensity: 0.3 },
    sky: {
      'sky-color': c.sky,
      'horizon-color': c.sky,
      'fog-color': c.sky,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, c.glow, 4, c.glow, 7, 0],
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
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

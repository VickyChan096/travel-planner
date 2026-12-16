import React, { useEffect, useRef, useState, useImperativeHandle } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Spot } from '../data/tripApi';
import { timeSlot, TripDay } from '../data/tripView';
import {
  ExternalLink,
  List,
  Expand,
  Plus,
  Minus,
  Navigation,
  Loader2,
  Clock,
  Focus,
  Compass,
  X,
  Layers,
} from 'lucide-react';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

export interface GoogleMapsRouteMapHandle {
  focusPoint: (id: string, lng: number, lat: number) => void;
}

interface GoogleMapsRouteMapProps {
  day: TripDay;
  allSpots: Spot[]; // 當天沒有座標時，用來決定地圖一開始的位置
  onSelectSpot: (spotId: string) => void;
}

type BasemapId = 'standard' | 'osm' | 'satellite';

interface MapPointItem {
  isBackup: boolean;
  id: string;
  label: string;
  color: string;
  lng: number;
  lat: number;
  displayName: string;
}

type LocatedSpot = Spot & { lat: number; lng: number };
const hasLocation = (spot: Spot): spot is LocatedSpot => spot.lat !== null && spot.lng !== null;

const TAIWAN_CENTER: [number, number] = [120.96, 23.7];

const BASEMAP_STORAGE_KEY = 'map_basemap_style';
const MAPLIBRE_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

const OSM_RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

const SATELLITE_PURE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'esri-imagery': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    },
  },
  layers: [
    {
      id: 'esri-imagery-layer',
      type: 'raster',
      source: 'esri-imagery',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

const BASEMAP_OPTIONS: {
  id: BasemapId;
  label: string;
  previewTileUrl?: string;
}[] = [
  { id: 'standard', label: '標準地圖' },
  {
    id: 'osm',
    label: 'OSM 街圖',
    previewTileUrl: 'https://tile.openstreetmap.org/15/29105/12903.png',
  },
  {
    id: 'satellite',
    label: '純淨實景',
    previewTileUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/15/12903/29105',
  },
];

const getBasemapStyle = (id: BasemapId): string | maplibregl.StyleSpecification => {
  switch (id) {
    case 'osm':
      return OSM_RASTER_STYLE;
    case 'satellite':
      return SATELLITE_PURE_STYLE;
    case 'standard':
    default:
      return MAPLIBRE_STYLE_URL;
  }
};

// 僅針對座標完全重疊（誤差 <= 0.00001 度，約 1 公尺內）的點位進行堆疊與展開
const EXACT_COORD_EPSILON = 0.00001;

const BasemapThumbnail: React.FC<{ id: BasemapId; previewTileUrl?: string; isActive: boolean }> = ({
  id,
  previewTileUrl,
  isActive,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative w-8 h-8 rounded-md overflow-hidden shrink-0 border ${
        isActive
          ? 'border-[#1f7766] ring-1 ring-[#1f7766]/40'
          : 'border-slate-200'
      }`}
    >
      {/* Clean fallback mini-map SVG (also used directly for vector 'standard' style) */}
      {id === 'standard' && (
        <svg viewBox="0 0 32 32" className="w-full h-full block" aria-hidden="true">
          <rect width="32" height="32" fill="#f5f2eb" />
          <polygon points="0,0 13,0 10,12 0,14" fill="#d3e8c4" />
          <path d="M22,0 C20,10 25,18 21,32 L28,32 C31,20 27,10 29,0 Z" fill="#aad3df" />
          <path d="M0,21 L32,14" stroke="#ffffff" strokeWidth="3.5" />
          <path d="M0,21 L32,14" stroke="#fde293" strokeWidth="2" />
          <path d="M12,0 L16,32" stroke="#ffffff" strokeWidth="3" />
          <rect x="4" y="18" width="5" height="4" rx="0.5" fill="#e2dbd0" />
          <rect x="17" y="6" width="4" height="5" rx="0.5" fill="#e2dbd0" />
          <rect x="17" y="22" width="5" height="5" rx="0.5" fill="#e2dbd0" />
        </svg>
      )}
      {id === 'osm' && (
        <svg viewBox="0 0 32 32" className="w-full h-full block" aria-hidden="true">
          <rect width="32" height="32" fill="#f2efe9" />
          <rect x="0" y="0" width="12" height="11" fill="#c8e6c9" />
          <path d="M23,0 L27,32" stroke="#aad3df" strokeWidth="4" />
          <path d="M0,17 L32,12" stroke="#f9b29c" strokeWidth="2.5" />
          <path d="M11,0 L15,32" stroke="#ffffff" strokeWidth="2" />
          <path d="M0,26 L32,23" stroke="#ffffff" strokeWidth="1.5" />
        </svg>
      )}
      {id === 'satellite' && (
        <svg viewBox="0 0 32 32" className="w-full h-full block" aria-hidden="true">
          <rect width="32" height="32" fill="#2d4736" />
          <path d="M0,18 L32,11" stroke="#64748b" strokeWidth="1.5" opacity="0.7" />
          <rect x="5" y="6" width="8" height="7" fill="#4b5563" opacity="0.65" />
          <rect x="18" y="17" width="9" height="8" fill="#3b4d3e" opacity="0.8" />
        </svg>
      )}
      {previewTileUrl && !imgFailed && (
        <img
          src={previewTileUrl}
          alt=""
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
    </div>
  );
};

export const GoogleMapsRouteMap = React.forwardRef<
  GoogleMapsRouteMapHandle,
  GoogleMapsRouteMapProps
>(({ day, allSpots, onSelectSpot }, ref) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const markerByIdRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const overlapGroupKeyByIdRef = useRef<Map<string, string>>(new Map());
  const popupsRef = useRef<maplibregl.Popup[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleReadyRef = useRef(false);
  const fallbackAppliedRef = useRef(false);
  const expandedGroupKeyRef = useRef<string | null>(null);
  const spiderLegsDataRef = useRef<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: [],
  });

  const [isLocating, setIsLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [bearing, setBearing] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [basemapId, setBasemapId] = useState<BasemapId>(() => {
    try {
      const saved = localStorage.getItem(BASEMAP_STORAGE_KEY);
      if (saved === 'standard' || saved === 'osm' || saved === 'satellite') {
        return saved;
      }
      if (saved === 'satellite_pure') return 'satellite';
      if (saved === 'light') return 'osm';
    } catch {}
    return 'standard';
  });
  const [isBasemapMenuOpen, setIsBasemapMenuOpen] = useState(false);
  const basemapMenuRef = useRef<HTMLDivElement | null>(null);

  const basemapIdRef = useRef<BasemapId>(basemapId);
  basemapIdRef.current = basemapId;
  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;
  const onSelectSpotRef = useRef(onSelectSpot);
  onSelectSpotRef.current = onSelectSpot;

  const latestDayRef = useRef(day);
  latestDayRef.current = day;

  const closeAllPopups = () => {
    popupsRef.current.forEach((popup) => {
      try {
        popup.remove();
      } catch {}
    });
  };

  const handleDetailClick = (id: string) => {
    if (isFullscreenRef.current) {
      closeAllPopups();
      document.body.style.overflow = '';
      setIsFullscreen(false);
      setTimeout(() => onSelectSpotRef.current(id), 60);
    } else {
      onSelectSpotRef.current(id);
    }
  };
  const handleDetailClickRef = useRef(handleDetailClick);
  handleDetailClickRef.current = handleDetailClick;

  // Build route GeoJSON from current day spots
  const buildRouteGeoJson = (itinerary: TripDay): GeoJSON.FeatureCollection => {
    const coordinates = itinerary.spots
      .filter(hasLocation)
      .map((s) => [s.lng, s.lat] as [number, number]);

    if (coordinates.length < 2) {
      return {
        type: 'FeatureCollection',
        features: [],
      };
    }

    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates,
          },
        },
      ],
    };
  };

  // Sync route polyline & spider-leg lines on MapLibre style
  const syncRouteAndSpiderLayers = (map: maplibregl.Map, itinerary: TripDay) => {
    const routeData = buildRouteGeoJson(itinerary);
    const spiderData = spiderLegsDataRef.current;
    const isSatelliteMode = basemapIdRef.current === 'satellite';
    const routeColor = isSatelliteMode ? '#34d399' : '#1f7766';
    const spiderColor = isSatelliteMode ? '#f8fafc' : '#475569';
    const spiderOpacity = isSatelliteMode ? 0.9 : 0.75;

    const existingRouteSource = map.getSource('route-source') as maplibregl.GeoJSONSource | undefined;
    if (existingRouteSource) {
      existingRouteSource.setData(routeData);
      if (map.getLayer('route-line')) {
        map.setPaintProperty('route-line', 'line-color', routeColor);
      }
    } else if (styleReadyRef.current) {
      try {
        map.addSource('route-source', {
          type: 'geojson',
          data: routeData,
        });
        map.addLayer({
          id: 'route-line',
          type: 'line',
          source: 'route-source',
          layout: {
            'line-join': 'round',
            'line-cap': 'butt',
          },
          paint: {
            'line-color': routeColor,
            'line-width': 3.5,
            'line-opacity': 0.9,
            'line-dasharray': [2.5, 2],
          },
        });
      } catch (err) {
        console.warn('Add route layer notice:', err);
      }
    }

    const existingSpiderSource = map.getSource('spider-legs-source') as maplibregl.GeoJSONSource | undefined;
    if (existingSpiderSource) {
      existingSpiderSource.setData(spiderData);
      if (map.getLayer('spider-legs-line')) {
        map.setPaintProperty('spider-legs-line', 'line-color', spiderColor);
        map.setPaintProperty('spider-legs-line', 'line-opacity', spiderOpacity);
      }
    } else if (styleReadyRef.current) {
      try {
        map.addSource('spider-legs-source', {
          type: 'geojson',
          data: spiderData,
        });
        map.addLayer({
          id: 'spider-legs-line',
          type: 'line',
          source: 'spider-legs-source',
          layout: {
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': spiderColor,
            'line-width': 1.75,
            'line-opacity': spiderOpacity,
            'line-dasharray': [2, 2],
          },
        });
      } catch (err) {
        console.warn('Add spider legs layer notice:', err);
      }
    }
  };

  const updateSpiderLegsLayer = (map: maplibregl.Map, features: GeoJSON.Feature[]) => {
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features,
    };
    spiderLegsDataRef.current = data;
    const source = map.getSource('spider-legs-source') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
    }
  };

  // Create popup for an individual spot or ad-hoc item
  const createItemPopup = (item: MapPointItem): maplibregl.Popup => {
    const popupContent = document.createElement('div');
    popupContent.style.cssText =
      'padding: 0; text-align: center; font-family: inherit; min-width: 112px; max-width: 166px;';

    const titleEl = document.createElement('div');
    titleEl.style.cssText =
      'font-weight: 700; font-size: 13px; color: #0f172a; line-height: 1.4; margin-bottom: 8px; padding: 0 18px; white-space: normal; word-break: break-word; overflow-wrap: anywhere;';
    titleEl.textContent = item.displayName;
    popupContent.appendChild(titleEl);

    const detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.textContent = '查看細節';
    const baseBg = item.isBackup ? '#f97316' : '#1f7766';
    const hoverBg = item.isBackup ? '#ea580c' : '#175d50';
    detailBtn.style.cssText = `display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; color: #ffffff; background-color: ${baseBg}; padding: 5px 12px; border-radius: 6px; border: none; cursor: pointer; transition: background-color 0.15s; width: 100%;`;
    detailBtn.onmouseenter = () => {
      detailBtn.style.backgroundColor = hoverBg;
    };
    detailBtn.onmouseleave = () => {
      detailBtn.style.backgroundColor = baseBg;
    };
    detailBtn.onclick = (e) => {
      e.stopPropagation();
      handleDetailClickRef.current(item.id);
    };
    popupContent.appendChild(detailBtn);

    return new maplibregl.Popup({
      offset: item.isBackup ? 20 : 18,
      closeButton: true,
      maxWidth: '192px',
    }).setDOMContent(popupContent);
  };

  // Create marker DOM element for an individual spot or ad-hoc item
  const createItemElement = (item: MapPointItem): HTMLDivElement => {
    const el = document.createElement('div');
    el.title = item.displayName;

    const { isBackup } = item;
    const size = isBackup ? 32 : 28;
    const border = isBackup ? '2.5px solid #ffffff' : '2px solid #ffffff';
    const fontSize = isBackup ? '14px' : '12px';
    const fontWeight = isBackup ? '500' : 'bold';

    el.innerHTML = `
      <div style="
        position: relative;
        background: ${item.color};
        color: #ffffff;
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        border: ${border};
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: ${fontWeight};
        font-size: ${fontSize};
        box-shadow: 0 2px 6px rgba(0,0,0,0.3);
        cursor: pointer;
      ">
        ${item.label}
      </div>
    `;
    return el;
  };

  // Create dark-green circular cluster marker (+N) for completely overlapping points
  const createClusterElement = (group: MapPointItem[]): HTMLDivElement => {
    const el = document.createElement('div');
    const names = group.map((g) => g.displayName).join('、');
    el.title = `共 ${group.length} 個重疊點位：${names}（點擊展開）`;

    el.innerHTML = `
      <div style="
        background: #145347;
        color: #ffffff;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        border: 2.5px solid #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 13px;
        letter-spacing: -0.02em;
        box-shadow: 0 3px 8px rgba(0,0,0,0.35);
        cursor: pointer;
      ">+${group.length}</div>
    `;
    return el;
  };

  // Render markers with pixel-overlap detection & spiderfy expansion
  const renderOverlapAwareMarkers = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const { spots, backups } = latestDayRef.current;

    // Clear existing markers & popups
    closeAllPopups();
    markersRef.current.forEach((m) => {
      try {
        m.remove();
      } catch {}
    });
    markersRef.current = [];
    markerByIdRef.current.clear();
    overlapGroupKeyByIdRef.current.clear();
    popupsRef.current = [];

    // 編號要和清單一致，所以先編號再濾掉沒有座標的地點
    const toItem = (spot: Spot, label: string, isBackup: boolean): MapPointItem[] =>
      hasLocation(spot)
        ? [{ isBackup, id: spot.id, label, color: isBackup ? '#f97316' : '#1f7766', lng: spot.lng, lat: spot.lat, displayName: spot.name }]
        : [];
    const items = [
      ...spots.flatMap((spot, idx) => toItem(spot, String(idx + 1), false)),
      ...backups.flatMap((spot) => toItem(spot, '備', true)),
    ];

    if (items.length === 0) {
      updateSpiderLegsLayer(map, []);
      return;
    }

    // Group ONLY markers with completely overlapping coordinates (within ~1m)
    const visited = new Array<boolean>(items.length).fill(false);
    const groups: MapPointItem[][] = [];

    for (let i = 0; i < items.length; i++) {
      if (visited[i]) continue;
      visited[i] = true;
      const group: MapPointItem[] = [items[i]];

      for (let j = i + 1; j < items.length; j++) {
        if (visited[j]) continue;
        const isExactOverlap =
          Math.abs(items[i].lat - items[j].lat) <= EXACT_COORD_EPSILON &&
          Math.abs(items[i].lng - items[j].lng) <= EXACT_COORD_EPSILON;
        if (isExactOverlap) {
          visited[j] = true;
          group.push(items[j]);
        }
      }
      groups.push(group);
    }

    const spiderLegFeatures: GeoJSON.Feature[] = [];
    let matchedExpandedKey = false;

    groups.forEach((group) => {
      if (group.length === 1) {
        const item = group[0];
        const el = createItemElement(item);
        const popup = createItemPopup(item);
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([item.lng, item.lat])
          .setPopup(popup)
          .addTo(map);
        markersRef.current.push(marker);
        markerByIdRef.current.set(item.id, marker);
        popupsRef.current.push(popup);
        return;
      }

      const groupKey = group
        .map((g) => g.id)
        .sort()
        .join('|');

      group.forEach((g) => {
        overlapGroupKeyByIdRef.current.set(g.id, groupKey);
      });

      const centerLng = group.reduce((sum, g) => sum + g.lng, 0) / group.length;
      const centerLat = group.reduce((sum, g) => sum + g.lat, 0) / group.length;

      if (expandedGroupKeyRef.current === groupKey) {
        matchedExpandedKey = true;
        const centerPx = map.project([centerLng, centerLat]);
        const radius =
          group.length === 2 ? 32 : Math.min(60, 32 + group.length * 4.5);

        // Render subtle center collapse hub
        const hubEl = document.createElement('div');
        hubEl.title = '點擊收合重疊點位';
        hubEl.innerHTML = `
          <div style="
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: rgba(15, 23, 42, 0.78);
            border: 2px solid #ffffff;
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            display: flex;
            align-items: center;
            justify-content: center;
            line-height: 1;
            cursor: pointer;
            box-shadow: 0 1px 4px rgba(0,0,0,0.3);
          ">×</div>
        `;
        hubEl.addEventListener('click', (e) => {
          e.stopPropagation();
          expandedGroupKeyRef.current = null;
          renderOverlapAwareMarkersRef.current();
        });
        const hubMarker = new maplibregl.Marker({ element: hubEl, anchor: 'center' })
          .setLngLat([centerLng, centerLat])
          .addTo(map);
        markersRef.current.push(hubMarker);

        // Render each expanded item radially around the center
        group.forEach((item, k) => {
          const angle =
            group.length === 2
              ? k === 0
                ? -Math.PI * 0.85
                : Math.PI * 0.15
              : -Math.PI / 2 + (2 * Math.PI * k) / group.length;

          const targetPx = new maplibregl.Point(
            centerPx.x + radius * Math.cos(angle),
            centerPx.y + radius * Math.sin(angle)
          );
          const expandedLngLat = map.unproject(targetPx);

          spiderLegFeatures.push({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [centerLng, centerLat],
                [expandedLngLat.lng, expandedLngLat.lat],
              ],
            },
          });

          const el = createItemElement(item);
          const popup = createItemPopup(item);
          const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat([expandedLngLat.lng, expandedLngLat.lat])
            .setPopup(popup)
            .addTo(map);
          markersRef.current.push(marker);
          markerByIdRef.current.set(item.id, marker);
          popupsRef.current.push(popup);
        });
      } else {
        // Collapsed stack: show dark-green circular +N cluster marker
        const el = createClusterElement(group);
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          expandedGroupKeyRef.current = groupKey;
          renderOverlapAwareMarkersRef.current();
        });

        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([centerLng, centerLat])
          .addTo(map);
        markersRef.current.push(marker);
      }
    });

    if (!matchedExpandedKey && expandedGroupKeyRef.current !== null) {
      expandedGroupKeyRef.current = null;
    }

    updateSpiderLegsLayer(map, spiderLegFeatures);
  };

  const renderOverlapAwareMarkersRef = useRef(renderOverlapAwareMarkers);
  renderOverlapAwareMarkersRef.current = renderOverlapAwareMarkers;

  // Expose focusPoint method so detail cards can scroll to map, zoom in, expand overlap, & open popup
  useImperativeHandle(ref, () => ({
    focusPoint: (id: string, lng: number, lat: number) => {
      // 1. Scroll smoothly to map section
      const mapEl = document.getElementById('itinerary-map-section');
      if (mapEl) {
        const header = document.querySelector('header');
        const headerHeight = header ? header.getBoundingClientRect().height : 135;
        const targetTop = mapEl.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
        window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      }

      const map = mapInstanceRef.current;
      if (!map || isNaN(lng) || isNaN(lat)) return;

      // 2. If inside an overlap cluster, expand that cluster
      const groupKey = overlapGroupKeyByIdRef.current.get(id);
      if (groupKey) {
        expandedGroupKeyRef.current = groupKey;
        renderOverlapAwareMarkersRef.current();
      }

      const openTargetPopup = () => {
        if (expandedGroupKeyRef.current) {
          renderOverlapAwareMarkersRef.current();
        }
        closeAllPopups();
        const targetMarker = markerByIdRef.current.get(id);
        if (targetMarker) {
          const popup = targetMarker.getPopup();
          if (popup && !popup.isOpen()) {
            targetMarker.togglePopup();
          }
        }
      };

      const targetZoom = Math.max(map.getZoom(), 16);
      const currentCenter = map.getCenter();
      const isAlreadyFocused =
        Math.abs(currentCenter.lng - lng) < 0.0001 &&
        Math.abs(currentCenter.lat - lat) < 0.0001 &&
        Math.abs(map.getZoom() - targetZoom) < 0.1;

      if (isAlreadyFocused) {
        openTargetPopup();
      } else {
        map.once('moveend', openTargetPopup);
        map.flyTo({
          center: [lng, lat],
          zoom: targetZoom,
          duration: 600,
        });
      }
    },
  }));

  // Function to center/fit all spots
  const fitAllSpots = (animate: boolean = true) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    try {
      const { spots, backups } = latestDayRef.current;
      const allCoords = [...spots, ...backups].filter(hasLocation).map((s) => [s.lng, s.lat] as [number, number]);
      if (allCoords.length === 0) return;

      if (allCoords.length === 1) {
        map.easeTo({
          center: allCoords[0],
          zoom: 14,
          duration: animate ? 300 : 0,
        });
        return;
      }

      const bounds = new maplibregl.LngLatBounds(allCoords[0], allCoords[0]);
      allCoords.forEach((coord) => bounds.extend(coord));
      map.fitBounds(bounds, {
        padding: 45,
        maxZoom: 15,
        duration: animate ? 300 : 0,
      });
    } catch (err) {
      console.warn('fitAllSpots error:', err);
    }
  };

  // Reset bearing & pitch back to North-up
  const resetNorth = () => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.easeTo({
      bearing: 0,
      pitch: 0,
      duration: 350,
    });
  };

  // Function to locate user's current GPS position
  const locateUser = () => {
    if (!navigator.geolocation) {
      setLocationNotice('您的設備不支援定位功能');
      setTimeout(() => setLocationNotice(null), 3000);
      return;
    }

    setIsLocating(true);
    setLocationNotice(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        const map = mapInstanceRef.current;
        if (!map) return;

        try {
          if (userMarkerRef.current) {
            userMarkerRef.current.remove();
          }

          const userEl = document.createElement('div');
          userEl.innerHTML = `
            <div style="
              width: 16px;
              height: 16px;
              background-color: #2563eb;
              border: 2.5px solid #ffffff;
              border-radius: 50%;
              box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.25), 0 2px 4px rgba(0,0,0,0.3);
            "></div>
          `;

          const popup = new maplibregl.Popup({ offset: 12, closeButton: false }).setHTML(
            '<div style="font-weight: 600; font-size: 12px; color: #1e40af; padding: 2px;">📍 您的目前位置</div>'
          );

          const uMarker = new maplibregl.Marker({ element: userEl, anchor: 'center' })
            .setLngLat([longitude, latitude])
            .setPopup(popup)
            .addTo(map);

          userMarkerRef.current = uMarker;

          map.easeTo({
            center: [longitude, latitude],
            zoom: 15,
            duration: 400,
          });
        } catch (err) {
          console.warn('locateUser error:', err);
        }
      },
      (err) => {
        setIsLocating(false);
        console.warn('Geolocation error:', err);
        setLocationNotice('無法取得位置，請確認已授權定位權限');
        setTimeout(() => setLocationNotice(null), 3500);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Handle ESC key to exit fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  // Handle fullscreen map resize & body scroll lock
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    const timer = setTimeout(() => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.resize();
        fitAllSpots(false);
        renderOverlapAwareMarkersRef.current();
      }
    }, 120);
    return () => {
      document.body.style.overflow = '';
      clearTimeout(timer);
    };
  }, [isFullscreen]);

  // Close basemap menu when clicking outside
  useEffect(() => {
    if (!isBasemapMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (basemapMenuRef.current && !basemapMenuRef.current.contains(e.target as Node)) {
        setIsBasemapMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isBasemapMenuOpen]);

  // Switch basemap style
  const handleSelectBasemap = (nextId: BasemapId) => {
    setIsBasemapMenuOpen(false);
    if (nextId === basemapId) return;
    setBasemapId(nextId);
    basemapIdRef.current = nextId;
    try {
      localStorage.setItem(BASEMAP_STORAGE_KEY, nextId);
    } catch {}

    const map = mapInstanceRef.current;
    if (!map) return;

    styleReadyRef.current = false;
    fallbackAppliedRef.current = false;
    try {
      map.setStyle(getBasemapStyle(nextId));
    } catch (err) {
      console.warn('Basemap switch notice:', err);
    }
  };

  // Initialize MapLibre GL map once
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const firstPlace = allSpots.find(hasLocation);

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: getBasemapStyle(basemapIdRef.current),
      center: firstPlace ? [firstPlace.lng, firstPlace.lat] : TAIWAN_CENTER,
      zoom: firstPlace ? 12 : 6,
      dragRotate: true,
      touchZoomRotate: true,
      touchPitch: true,
      attributionControl: false,
    });

    mapInstanceRef.current = map;
    styleReadyRef.current = false;
    fallbackAppliedRef.current = false;

    map.on('rotate', () => {
      setBearing(map.getBearing());
    });

    map.on('pitch', () => {
      setPitch(map.getPitch());
    });

    map.on('zoomend', () => {
      if (expandedGroupKeyRef.current !== null) {
        renderOverlapAwareMarkersRef.current();
      }
    });

    // Click outside markers collapses any expanded overlap group
    map.on('click', (e) => {
      const target = e.originalEvent?.target as HTMLElement | null;
      if (target && target.closest('.maplibregl-marker, .maplibregl-popup')) return;
      setIsBasemapMenuOpen(false);
      if (expandedGroupKeyRef.current !== null) {
        expandedGroupKeyRef.current = null;
        renderOverlapAwareMarkersRef.current();
      }
    });

    map.on('style.load', () => {
      styleReadyRef.current = true;
      syncRouteAndSpiderLayers(map, latestDayRef.current);
    });

    map.on('load', () => {
      styleReadyRef.current = true;
      syncRouteAndSpiderLayers(map, latestDayRef.current);
    });

    map.on('error', (e) => {
      if (!styleReadyRef.current && !fallbackAppliedRef.current) {
        fallbackAppliedRef.current = true;
        console.warn('Map style unavailable, falling back to OSM raster style:', e?.error);
        try {
          map.setStyle(OSM_RASTER_STYLE);
        } catch {}
      }
    });

    fitAllSpots(false);
    renderOverlapAwareMarkersRef.current();

    const resizeTimer = setTimeout(() => {
      try {
        map.resize();
        fitAllSpots(false);
        renderOverlapAwareMarkersRef.current();
      } catch {}
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      closeAllPopups();
      markersRef.current.forEach((m) => {
        try {
          m.remove();
        } catch {}
      });
      markersRef.current = [];
      popupsRef.current = [];
      if (userMarkerRef.current) {
        try {
          userMarkerRef.current.remove();
        } catch {}
        userMarkerRef.current = null;
      }
      try {
        map.remove();
      } catch (err) {
        console.warn('MapLibre unmount notice:', err);
      }
      mapInstanceRef.current = null;
      styleReadyRef.current = false;
    };
  }, []);

  // Update route line, bounds, and overlap-aware markers when day/notes change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    expandedGroupKeyRef.current = null;
    fitAllSpots(false);
    syncRouteAndSpiderLayers(map, day);
    renderOverlapAwareMarkersRef.current();
  }, [day]);

  const isRotated = Math.abs(bearing) > 1 || Math.abs(pitch) > 1;

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden mb-6">
      {/* Top Header Bar */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#1f7766]/10 text-[#1f7766] flex items-center justify-center shrink-0">
              <List className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {day.label} 行程清單
            </h3>
          </div>
        </div>
        {day.theme && <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">{day.theme}</p>}
      </div>

      {/* 1. 先：站點與交通清單 (Clean Transit List) */}
      <div className="p-4 sm:p-5 bg-white space-y-3">
        {day.spots.map((spot, idx) => {
          const nextSpot = day.spots[idx + 1];
          const directionsUrl =
            nextSpot &&
            `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
              spot.address || spot.name
            )}&destination=${encodeURIComponent(nextSpot.address || nextSpot.name)}`;

          return (
            <div key={spot.id} className="relative">
              {/* Spot Item */}
              <div
                onClick={() => onSelectSpot(spot.id)}
                className="p-3 sm:p-3.5 rounded-lg border transition flex items-center justify-between cursor-pointer bg-slate-50/60 border-slate-200 hover:border-[#1f7766]/40 hover:bg-[#1f7766]/5"
              >
                {/* 站點編號與名稱 */}
                <div className="flex items-center space-x-2.5 min-w-0 pr-2">
                  <div className="w-5 h-5 rounded-full flex items-center justify-center font-bold text-xs shrink-0 text-white bg-[#1f7766]">
                    {idx + 1}
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm truncate">
                    {(() => {
                      const displayName = spot.name;
                      const arrowIndex =
                        spot.category === '交通' ? displayName.indexOf('→') : -1;
                      if (arrowIndex > 0) {
                        const originPart = displayName.slice(0, arrowIndex).trimEnd();
                        const restPart = displayName.slice(arrowIndex);
                        return (
                          <>
                            <span className="text-slate-400 font-medium">{originPart}</span>{' '}
                            <span>{restPart}</span>
                          </>
                        );
                      }
                      return displayName;
                    })()}
                  </h4>
                </div>

                {/* 預計時間 */}
                {timeSlot(spot) && (
                  <div className="flex items-center gap-1 text-sm text-slate-400 font-light shrink-0">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{timeSlot(spot)}</span>
                  </div>
                )}
              </div>

              {/* Transit Connector between Spots */}
              {nextSpot && (
                <div className="my-1.5 ml-3.5 sm:ml-4 pl-4 border-l-2 border-dashed border-[#1f7766]/30 py-0.5">
                  <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80 w-fit">
                    {spot.travelMinutes !== null ? (
                      <span>交通約 {spot.travelMinutes} 分鐘</span>
                    ) : (
                      <span>前往下一站</span>
                    )}
                    {directionsUrl && (
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center text-[#1f7766] hover:text-[#175d50] font-medium ml-1 underline"
                      >
                        <span>路線</span>
                        <ExternalLink className="w-2.5 h-2.5 ml-0.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {day.spots.length + day.backups.length === 0 && (
          <p className="py-4 text-center text-sm text-slate-400">這天還沒有行程</p>
        )}

        {day.backups.map((spot) => (
          <div
            key={spot.id}
            onClick={() => onSelectSpot(spot.id)}
            className="p-3 sm:p-3.5 rounded-lg border transition flex items-center justify-between cursor-pointer bg-orange-50/20 border-orange-200/80 hover:border-orange-400 hover:bg-orange-50/50"
          >
            <div className="flex items-center space-x-2.5 min-w-0 pr-2">
              <div className="w-5 h-5 rounded-full flex items-center justify-center text-xs shrink-0 text-white bg-orange-500">
                備
              </div>
              <h4 className="font-bold text-slate-900 text-sm truncate">{spot.name}</h4>
            </div>
            {timeSlot(spot) && (
              <div className="flex items-center gap-1 text-sm text-slate-400 font-light shrink-0">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{timeSlot(spot)}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 2. 然後：下方圖台（MapLibre GL JS 支援轉向與傾斜） */}
      <div id="itinerary-map-section" className="border-t border-slate-200 bg-slate-50 p-4 sm:p-5">
        {/* MapLibre Container (supports full screen mode) */}
        <div
          data-no-swipe="true"
          className={
            isFullscreen
              ? 'fixed inset-0 z-[9999] w-full h-full bg-slate-100'
              : 'relative w-full h-[360px] sm:h-[420px] rounded-lg border border-slate-200 overflow-hidden bg-slate-100 z-0'
          }
        >
          <div ref={mapContainerRef} className="w-full h-full" />

          {/* Fullscreen center exit button only (全螢幕模式上方正中間「退出」按鈕) */}
          {isFullscreen && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[500]">
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="px-6 py-2 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white text-sm font-bold shadow-lg backdrop-blur-xs transition cursor-pointer flex items-center gap-1.5 active:scale-95 border border-white/20"
                title="退出全螢幕 (ESC)"
              >
                <X className="w-4 h-4" />
                <span>退出</span>
              </button>
            </div>
          )}

          {/* Controls toolbar on top of map (三群組：[全螢幕] [+/-/全景置中] [圖層/羅盤/定位]) */}
          <div className="absolute top-2.5 right-2.5 z-[500] flex flex-col items-end gap-1.5">
            {/* 群組 1：[全螢幕] */}
            {!isFullscreen && (
              <div className="flex flex-col bg-white rounded-lg shadow-md border border-slate-200/90 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsFullscreen(true)}
                  title="全螢幕檢視"
                  aria-label="全螢幕檢視"
                  className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-[#1f7766] active:bg-slate-100 transition cursor-pointer"
                >
                  <Expand className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>
            )}

            {/* 群組 2：[+ / - / 全景置中] */}
            <div className="flex flex-col bg-white rounded-lg shadow-md border border-slate-200/90 overflow-hidden divide-y divide-slate-100">
              {/* 放大 (+) */}
              <button
                type="button"
                onClick={() => mapInstanceRef.current?.zoomIn({ duration: 200 })}
                title="放大"
                aria-label="放大"
                className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* 縮小 (-) */}
              <button
                type="button"
                onClick={() => mapInstanceRef.current?.zoomOut({ duration: 200 })}
                title="縮小"
                aria-label="縮小"
                className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100 transition cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* 全景置中 */}
              <button
                type="button"
                onClick={() => {
                  fitAllSpots(true);
                  setTimeout(() => renderOverlapAwareMarkersRef.current(), 320);
                }}
                title="全景置中"
                aria-label="全景置中"
                className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-slate-700 hover:bg-slate-50 hover:text-[#1f7766] active:bg-slate-100 transition cursor-pointer"
              >
                <Focus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>

            {/* 群組 3：[圖層 / 羅盤 / 定位] */}
            <div className="flex flex-col bg-white rounded-lg shadow-md border border-slate-200/90 divide-y divide-slate-100">
              {/* 圖層 (切換底圖) */}
              <div ref={basemapMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsBasemapMenuOpen((prev) => !prev)}
                  title="切換底圖"
                  aria-label="切換底圖"
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-t-lg flex items-center justify-center transition cursor-pointer hover:bg-slate-50 active:bg-slate-100 ${
                    isBasemapMenuOpen || basemapId !== 'standard'
                      ? 'text-[#1f7766]'
                      : 'text-slate-700 hover:text-[#1f7766]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>

                {isBasemapMenuOpen && (
                  <div className="absolute right-full top-0 mr-2 w-36 bg-white rounded-lg shadow-lg border border-slate-200/95 p-1.5 space-y-1 z-[510]">
                    {BASEMAP_OPTIONS.map((option) => {
                      const isActive = basemapId === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleSelectBasemap(option.id)}
                          className={`w-full px-1.5 py-1 rounded-md text-left flex items-center gap-2 transition cursor-pointer hover:bg-slate-50 ${
                            isActive
                              ? 'text-[#1f7766] font-bold'
                              : 'text-slate-700 font-medium'
                          }`}
                        >
                          <BasemapThumbnail
                            id={option.id}
                            previewTileUrl={option.previewTileUrl}
                            isActive={isActive}
                          />
                          <span className="text-xs leading-tight truncate">{option.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 羅盤 (指北針回正) */}
              <button
                type="button"
                onClick={resetNorth}
                title="重設正北朝上（支援雙指或右鍵拖曳旋轉地圖）"
                aria-label="重設正北朝上"
                className={`w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center transition cursor-pointer ${
                  isRotated
                    ? 'text-[#1f7766] bg-[#1f7766]/10 hover:bg-[#1f7766]/15'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-[#1f7766] active:bg-slate-100'
                }`}
              >
                <Compass
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-75"
                  style={{ transform: `rotate(${-bearing}deg)` }}
                />
              </button>

              {/* 定位 (目前位置) */}
              <button
                type="button"
                onClick={locateUser}
                title="目前位置"
                aria-label="目前位置"
                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-b-lg flex items-center justify-center transition cursor-pointer ${
                  isLocating
                    ? 'text-[#1f7766] bg-[#1f7766]/10 animate-pulse'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-[#1f7766] active:bg-slate-100'
                }`}
              >
                {isLocating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1f7766]" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Location notice toast if any */}
          {locationNotice && (
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-[500] px-3 py-1 rounded-full bg-slate-900/85 text-white text-[11px] shadow-md backdrop-blur-xs pointer-events-none transition">
              {locationNotice}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

GoogleMapsRouteMap.displayName = 'GoogleMapsRouteMap';

import React, { useEffect, useLayoutEffect, useRef, useState, useImperativeHandle } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Spot } from '../data/tripApi';
import { SectionHeading } from './SectionHeading';
import { SpotBadge } from './SpotCard';
import { placesOf, SpotPlace, timeSlot, TripDay } from '../data/tripView';
import { buildNavigationUrl } from '../utils/googleMapsUrl';
import { stickyHeight } from '../utils/stickyHeight';
import { scrollPage } from '../utils/motion';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from 'cn';
import { globeStyle } from '../data/globeStyle';
import { landing } from '../data/landing';
import {
  Expand,
  Plus,
  Minus,
  Navigation,
  Loader2,
  Focus,
  Compass,
  X,
  Layers,
} from 'lucide-react';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

export interface GoogleMapsRouteMapHandle {
  focusPoint: (id: string, lng: number, lat: number, isScroll?: boolean) => void; // isScroll 為 false 時只動地圖，頁面不捲
}

interface GoogleMapsRouteMapProps {
  day: TripDay;
  allSpots: Spot[]; // 當天沒有座標時，用來決定地圖一開始的位置
  onSelectSpot: (spotId: string) => void;
  className?: string;
}

type BasemapId = 'atlas' | 'standard' | 'osm' | 'satellite';

interface MapPointItem {
  isBackup: boolean;
  id: string;
  spotId: string; // 起點和終點是同一個行程項目
  role: SpotPlace['role'];
  label: string;
  lng: number;
  lat: number;
  displayName: string;
}

const hasLocation = <T extends { lat: number | null; lng: number | null }>(place: T): place is T & { lat: number; lng: number } =>
  place.lat !== null && place.lng !== null;

// 地圖圖磚一直是淺色，所以標記不跟著夜間模式換色
export const INK = '#2e3135'; // 和 tokens.css 白天的 --ink 相同
const PAPER = '#ffffff';

const TAIWAN_CENTER: [number, number] = [120.96, 23.7];

// 換了預設底圖，用新的鍵，讓大家先看到彩色的標準地圖
const BASEMAP_STORAGE_KEY = 'map_basemap_style_v3';
const MAP_TOP = 16; // 桌機固定時離畫面頂的距離；小標題列滑出來時會再往下讓開，見 ItineraryView
const MAP_BOTTOM = 16;
const TRAVEL_MS = 2400; // 交接後轉正、拉遠到第一天範圍的時間
export const MAPLIBRE_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
// 和開場地球同一套黑灰白樣式，攤平成一般地圖
const ATLAS_STYLE: maplibregl.StyleSpecification = { ...globeStyle('day'), projection: { type: 'mercator' } };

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
  { id: 'atlas', label: '手札地圖' },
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
    case 'atlas':
      return ATLAS_STYLE;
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
      className={`relative w-8 h-8 overflow-hidden shrink-0 border ${
        id === 'atlas' ? 'grayscale' : ''
      } ${
        isActive
          ? 'border-ink ring-1 ring-ink'
          : 'border-line'
      }`}
    >
      {id === 'atlas' && (
        <svg viewBox="0 0 32 32" className="w-full h-full block" aria-hidden="true">
          <rect width="32" height="32" fill="#d6d6d6" />
          <path d="M0,0 L18,0 C16,8 20,14 14,20 C10,24 6,22 0,26 Z" fill="#ffffff" stroke={INK} strokeWidth="0.8" />
          <path d="M24,10 C27,12 26,18 22,22 C21,18 22,14 24,10 Z" fill="#ffffff" stroke={INK} strokeWidth="0.8" />
        </svg>
      )}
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

/** 沒有 label 代表備案。 */
const RouteRow: React.FC<{ spot: Spot; label?: string; onSelect: (id: string) => void }> = ({ spot, label, onSelect }) => {
  const time = timeSlot(spot);
  return (
    <div
      onClick={() => onSelect(spot.id)}
      className="flex items-center gap-3 py-1.5 cursor-pointer hover:underline underline-offset-4"
    >
      <SpotBadge label={label} />
      <h4 className="flex-1 min-w-0 truncate text-body font-normal">
        {spot.name}
      </h4>
      {time && <span className="text-small text-muted-foreground shrink-0">{time}</span>}
    </div>
  );
};

interface RouteListProps {
  day: TripDay;
  onSelectSpot: (spotId: string) => void;
  action?: React.ReactNode; // 緊跟在標題後面的圖示按鈕
  className?: string;
}

/** 當天的站點清單；點一站捲到它的細節 */
export const RouteList: React.FC<RouteListProps> = ({
  day,
  onSelectSpot,
  action,
  className,
}) => (
    <section className={className}>
      <SectionHeading title="行程清單" action={action} isActionNear className="mb-2" />
      {day.spots.map((spot, idx) => (
        <div key={spot.id}>
          {idx > 0 && <div aria-hidden="true" className="ml-[13px] h-2 border-l border-line-strong" />}
          <RouteRow spot={spot} label={String(idx + 1)} onSelect={onSelectSpot} />
        </div>
      ))}

      {day.spots.length + day.backups.length === 0 && <p className="py-4 text-body text-muted-foreground">這天還沒有行程</p>}

      {day.backups.length > 0 && (
        <div className="scroll-line mt-3 pt-2 border-t border-line">
          {day.backups.map((spot) => (
            <RouteRow key={spot.id} spot={spot} onSelect={onSelectSpot} />
          ))}
        </div>
      )}
    </section>
);

// 小標籤是直接組 DOM，圖示寫成 SVG 字串：G 和卡片上的 GoogleIcon 相同，眼睛是 lucide 的 Eye
const svgIcon = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const G_ICON = svgIcon('<path d="M18.4 5.6A9 9 0 1 0 21 12h-8"/>');
const EYE_ICON = svgIcon('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>');

export const GoogleMapsRouteMap = React.forwardRef<
  GoogleMapsRouteMapHandle,
  GoogleMapsRouteMapProps
>(({ day, allSpots, onSelectSpot, className }, ref) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapBoxRef = useRef<HTMLDivElement | null>(null);

  // 桌機：外框底部一直離畫面底 16px，地圖上移時就跟著長高。裡面的地圖大小固定，只是多露出一截，不用重畫
  useLayoutEffect(() => {
    const box = mapBoxRef.current;
    if (!box) return;
    const update = () => {
      const pills = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--day-pills-h')) || 0; // 固定在上方的天數那排
      const top = Math.max(MAP_TOP + pills, box.parentElement!.getBoundingClientRect().top);
      box.style.setProperty('--map-height', `${Math.max(240, innerHeight - top - MAP_BOTTOM)}px`);
    };
    update();
    const observer = new ResizeObserver(update); // 標題換行等版面變動
    observer.observe(document.body);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    // 小標題列滑出來或收起時，地圖上緣會移動一小段時間，每一格都要跟上
    const section = box.parentElement!;
    let frame = 0;
    const follow = () => {
      update();
      frame = requestAnimationFrame(follow);
    };
    const start = (event: TransitionEvent) => {
      if (event.target !== section) return;
      cancelAnimationFrame(frame);
      follow();
    };
    const stop = (event: TransitionEvent) => {
      if (event.target !== section) return;
      cancelAnimationFrame(frame);
      update();
    };
    section.addEventListener('transitionrun', start);
    section.addEventListener('transitionend', stop);
    section.addEventListener('transitioncancel', stop);
    return () => {
      cancelAnimationFrame(frame);
      section.removeEventListener('transitionrun', start);
      section.removeEventListener('transitionend', stop);
      section.removeEventListener('transitioncancel', stop);
      observer.disconnect();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [className]); // 讓開的距離寫在 className；沒有動畫時不會有 transition 事件，要重新量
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
      if (saved === 'atlas' || saved === 'standard' || saved === 'osm' || saved === 'satellite') {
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
      .flatMap(placesOf)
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
    const routeColor = isSatelliteMode ? PAPER : INK;
    const spiderColor = isSatelliteMode ? PAPER : INK;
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
            'line-width': 2,
            'line-opacity': 0.75,
            'line-dasharray': [3, 2.5],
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

  // 點地圖上的編號跳出的小標籤：上面是名稱（起訖站多一行小灰字），下面一行是「導航」和「細節」兩個共用元件的框線按鈕
  const createItemPopup = (item: MapPointItem): maplibregl.Popup => {
    const popupContent = document.createElement('div');
    popupContent.className = 'map-tag';
    const name = item.role ? `${item.role}：${item.displayName}` : item.displayName;

    if (item.role) {
      const roleEl = document.createElement('div');
      roleEl.className = 'map-tag-role';
      roleEl.textContent = item.role;
      popupContent.appendChild(roleEl);
    }
    const titleEl = document.createElement('div');
    titleEl.className = 'map-tag-title';
    titleEl.textContent = item.displayName;
    popupContent.appendChild(titleEl);

    const actions = document.createElement('div');
    actions.className = 'map-tag-actions';
    const navLink = document.createElement('a');
    navLink.href = buildNavigationUrl(item);
    navLink.target = '_blank';
    navLink.rel = 'noopener noreferrer';
    navLink.innerHTML = `${G_ICON}導航`;
    navLink.title = `用 Google 地圖導航到${name}`;
    const buttonClass = cn(buttonVariants({ variant: 'outline' }), 'flex-1 h-8 px-3'); // 小視窗裡手機也用桌機的高度
    navLink.className = buttonClass;
    const detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.innerHTML = `${EYE_ICON}細節`;
    detailBtn.title = `看${name}的細節`;
    detailBtn.className = buttonClass;
    detailBtn.onclick = (e) => {
      e.stopPropagation();
      handleDetailClickRef.current(item.spotId);
    };
    actions.append(navLink, detailBtn);
    popupContent.appendChild(actions);

    const popup = new maplibregl.Popup({
      offset: item.isBackup ? 16 : 14,
      closeButton: false, // 點地圖其他地方就會關
      maxWidth: '200px',
    }).setDOMContent(popupContent);
    // 小視窗常落在半格像素上（置中用寬度的一半、上方版面高度有小數），1px 的框線就會糊。打開時量出偏了多少，推回整數像素
    popup.on('open', () => {
      const box = popupContent.parentElement!; // .maplibregl-popup-content
      box.style.translate = '';
      const { x, y } = box.getBoundingClientRect();
      box.style.translate = `${Math.round(x) - x}px ${Math.round(y) - y}px`;
    });
    return popup;
  };

  // Create marker DOM element for an individual spot or ad-hoc item
  const createItemElement = (item: MapPointItem): HTMLDivElement => {
    const el = document.createElement('div');
    el.title = item.role ? `${item.role}：${item.displayName}` : item.displayName;

    const isHollow = item.isBackup || item.role === '終點';
    // 編號小一點、陰影淡一點，地圖才不會被黑點壓住
    const size = isHollow ? 24 : 22;
    const border = `1.5px solid ${isHollow ? INK : PAPER}`;
    const fontSize = '12px';
    const fontWeight = item.isBackup ? '500' : 'bold';

    el.innerHTML = `
      <div style="
        position: relative;
        background: ${isHollow ? PAPER : INK};
        color: ${isHollow ? INK : PAPER};
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        border: ${border};
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: ${fontWeight};
        font-size: ${fontSize};
        box-shadow: 0 1px 2px rgba(0,0,0,0.18);
        cursor: pointer;
      ">
        ${item.label}
      </div>
    `;
    return el;
  };

  // Create circular cluster marker (+N) for completely overlapping points
  const createClusterElement = (group: MapPointItem[]): HTMLDivElement => {
    const el = document.createElement('div');
    const names = group.map((g) => g.displayName).join('、');
    el.title = `共 ${group.length} 個重疊點位：${names}（點擊展開）`;

    el.innerHTML = `
      <div style="
        background: ${INK};
        color: ${PAPER};
        width: 28px;
        height: 28px;
        border-radius: 50%;
        border: 1.5px solid #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 12px;
        letter-spacing: -0.02em;
        box-shadow: 0 1px 2px rgba(0,0,0,0.18);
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
      placesOf(spot)
        .filter(hasLocation)
        .map(({ id, role, name, lng, lat }) => ({ isBackup, id, spotId: spot.id, role, label, lng, lat, displayName: name }));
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
            background: rgba(17, 17, 17, 0.8);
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
    focusPoint: (id: string, lng: number, lat: number, isScroll = true) => {
      // 1. Scroll smoothly to map section
      const mapEl = document.getElementById('itinerary-map-section');
      const mapBox = mapEl?.getBoundingClientRect();
      // 桌機地圖固定在畫面上，不用捲
      const isInView = matchMedia('(min-width: 1100px)').matches || (mapBox && mapBox.top >= 0 && mapBox.bottom <= innerHeight);
      if (isScroll && mapEl && !isInView) {
        const targetTop = mapEl.getBoundingClientRect().top + window.scrollY - stickyHeight() - 12;
        scrollPage(targetTop);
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
  /** travel：從開場畫面交接過來，從目的地的鏡頭轉正、拉遠到第一天的範圍 */
  const fitAllSpots = (animate: boolean = true, travel = false) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    // 開場畫面還在交接，先擺成地球的鏡頭等著
    if (landing.isPending()) {
      const camera = landing.camera();
      if (camera) map.jumpTo(camera);
      return;
    }
    const duration = travel ? TRAVEL_MS : animate ? 300 : 0;
    try {
      const { spots, backups } = latestDayRef.current;
      const allCoords = [...spots, ...backups].flatMap(placesOf).filter(hasLocation).map((s) => [s.lng, s.lat] as [number, number]);
      if (allCoords.length === 0) return;

      if (allCoords.length === 1) {
        if (travel) map.flyTo({ center: allCoords[0], zoom: 14, pitch: 0, bearing: 0, duration });
        else map.easeTo({ center: allCoords[0], zoom: 14, duration });
        return;
      }

      // 桌機在頁面最上方時，地圖底部有一截還沒露出來，標記不要落在那裡
      const hidden = Math.max(0, map.getContainer().clientHeight - (mapBoxRef.current?.clientHeight ?? Infinity));
      const bounds = new maplibregl.LngLatBounds(allCoords[0], allCoords[0]);
      allCoords.forEach((coord) => bounds.extend(coord));
      map.fitBounds(bounds, {
        padding: { top: 45, bottom: 45 + hidden, left: 45, right: 75 }, // 右邊多留空間，標記才不會被工具列蓋住
        maxZoom: 15,
        duration,
        ...(travel && { pitch: 0, bearing: 0 }),
        linear: !travel, // 交接過來時像飛行一樣，先拉遠再拉近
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
              background-color: ${PAPER};
              border: 5px solid ${INK};
              border-radius: 50%;
              outline: 2px solid ${PAPER};
            "></div>
          `;

          const popup = new maplibregl.Popup({ offset: 12, closeButton: false }).setHTML(
            '<div style="font-weight: 600; font-size: 14px; color: var(--ink); padding: 2px;">您的目前位置</div>'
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

    const stopPlacing = landing.onPlace(() => fitAllSpots(false));
    const stopWaiting = landing.onFinish(() => fitAllSpots(true, true));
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

    // 第一次畫完時做記號，開場畫面等它畫好才淡掉
    map.once('idle', () => {
      if (mapContainerRef.current) mapContainerRef.current.dataset.ready = '';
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
      stopPlacing();
      stopWaiting();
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
      <div id="itinerary-map-section" className={className}>
        {/* MapLibre Container (supports full screen mode) */}
        <div
          ref={mapBoxRef}
          data-no-swipe="true"
          className={
            isFullscreen
              ? 'fixed inset-0 z-[9999] w-full h-full bg-subtle'
              : 'relative w-full h-[360px] sm:h-[480px] desktop:h-(--map-height) overflow-hidden bg-subtle z-0'
          }
        >
          {/* 桌機的地圖一直是外框最高時的大小：100vh - MAP_TOP - MAP_BOTTOM */}
          <div ref={mapContainerRef} className={`w-full h-full ${isFullscreen ? '' : 'desktop:h-[max(240px,calc(100vh-32px))]'}`} data-landing-map />

          {/* Fullscreen center exit button only (全螢幕模式上方正中間「退出」按鈕) */}
          {isFullscreen && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[500]">
              <Button
                type="button"
                onClick={() => setIsFullscreen(false)}
                title="退出全螢幕 (ESC)"
              >
                <X />
                <span>退出</span>
              </Button>
            </div>
          )}

          {/* Controls toolbar on top of map (三群組：[全螢幕] [+/-/全景置中] [圖層/羅盤/定位]) */}
          <div className="absolute top-2.5 right-2.5 z-[500] flex flex-col items-end gap-1.5">
            {/* 群組 1：[全螢幕] */}
            {!isFullscreen && (
              <div className="flex flex-col bg-surface border border-line-strong overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsFullscreen(true)}
                  title="全螢幕檢視"
                  aria-label="全螢幕檢視"
                  className="w-9 h-9 flex items-center justify-center text-ink hover:bg-subtle active:bg-line transition cursor-pointer"
                >
                  <Expand className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>
            )}

            {/* 群組 2：[+ / - / 全景置中] */}
            <div className="flex flex-col bg-surface border border-line-strong overflow-hidden divide-y divide-line">
              {/* 放大 (+) */}
              <button
                type="button"
                onClick={() => mapInstanceRef.current?.zoomIn({ duration: 200 })}
                title="放大"
                aria-label="放大"
                className="w-9 h-9 flex items-center justify-center text-ink hover:bg-subtle active:bg-line transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* 縮小 (-) */}
              <button
                type="button"
                onClick={() => mapInstanceRef.current?.zoomOut({ duration: 200 })}
                title="縮小"
                aria-label="縮小"
                className="w-9 h-9 flex items-center justify-center text-ink hover:bg-subtle active:bg-line transition cursor-pointer"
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
                className="w-9 h-9 flex items-center justify-center text-ink hover:bg-subtle active:bg-line transition cursor-pointer"
              >
                <Focus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>

            {/* 群組 3：[圖層 / 羅盤 / 定位] */}
            <div className="flex flex-col bg-surface border border-line-strong divide-y divide-line">
              {/* 圖層 (切換底圖) */}
              <div ref={basemapMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsBasemapMenuOpen((prev) => !prev)}
                  title="切換底圖"
                  aria-label="切換底圖"
                  className={`w-9 h-9 flex items-center justify-center transition cursor-pointer ${
                    isBasemapMenuOpen || basemapId !== 'standard'
                      ? 'bg-invert text-on-invert'
                      : 'text-ink hover:bg-subtle active:bg-line'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>

                {isBasemapMenuOpen && (
                  <div className="absolute right-full top-0 mr-2 w-40 bg-surface border border-line-strong p-1.5 space-y-1 z-[510]">
                    {BASEMAP_OPTIONS.map((option) => {
                      const isActive = basemapId === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleSelectBasemap(option.id)}
                          className={`w-full px-1.5 py-1 text-left flex items-center gap-2 transition cursor-pointer text-ink hover:bg-subtle ${
                            isActive
                              ? 'font-bold'
                              : ''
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
                className={`w-9 h-9 flex items-center justify-center transition cursor-pointer ${
                  isRotated
                    ? 'bg-invert text-on-invert'
                    : 'text-ink hover:bg-subtle active:bg-line'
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
                className={`w-9 h-9 flex items-center justify-center transition cursor-pointer ${
                  isLocating
                    ? 'bg-invert text-on-invert animate-pulse'
                    : 'text-ink hover:bg-subtle active:bg-line'
                }`}
              >
                {isLocating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Navigation className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Location notice toast if any */}
          {locationNotice && (
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-[500] px-3 py-1 rounded-button bg-invert text-on-invert text-small pointer-events-none transition">
              {locationNotice}
            </div>
          )}
        </div>
      </div>
  );
});

GoogleMapsRouteMap.displayName = 'GoogleMapsRouteMap';

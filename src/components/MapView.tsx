import type { Feature as ClustererFeature, YMapClusterer as YMapClustererInstance } from '@yandex/ymaps3-clusterer';
import type {
  LngLat,
  LngLatBounds,
  Margin,
  YMap as YMapInstance,
  YMapMarker as YMapMarkerInstance,
} from '@yandex/ymaps3-types';
import { Map as MapIcon, Minus, Plus } from 'lucide-react';
import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getCategoryMeta } from '../lib/categories';
import type { Organization } from '../types';

export interface FocusRequest {
  token: number;
  orgId: string | null;
  branch: number | null;
}

interface MapViewProps {
  orgs: Organization[];
  selectedOrgId: string | null;
  selectedBranch: number | null;
  focus: FocusRequest;
  onSelectOrg: (orgId: string, branchIndex: number) => void;
}

type PinState = 'normal' | 'selected' | 'active';
type MapStatus = 'loading' | 'ready' | 'missing-key' | 'error';

interface FeatureMeta {
  org: Organization;
  branchIndex: number;
}

interface MarkerEntry {
  marker: YMapMarkerInstance;
  pin: HTMLElement;
  orgId: string;
  branchIndex: number;
  state: PinState;
}

type YandexMapsNamespace = typeof ymaps3;

const YANDEX_MAPS_API_KEY = (import.meta.env.VITE_YANDEX_MAPS_API_KEY ?? '').trim();
const YANDEX_MAPS_SCRIPT_URL = 'https://api-maps.yandex.ru/v3/';
const MARKER_SOURCE = 'discount-org-markers';
const MAP_MIN_ZOOM = 4;
const MAP_MAX_ZOOM = 19;
const CLUSTER_MAX_ZOOM = 15;

let ymapsLoaderPromise: Promise<YandexMapsNamespace> | null = null;

function loadYandexMaps(apiKey: string): Promise<YandexMapsNamespace> {
  if (ymapsLoaderPromise) return ymapsLoaderPromise;

  ymapsLoaderPromise = new Promise<YandexMapsNamespace>((resolve, reject) => {
    if (typeof ymaps3 !== 'undefined' && ymaps3?.ready) {
      ymaps3.ready.then(() => resolve(ymaps3), reject);
      return;
    }

    const script = document.createElement('script');
    script.src = `${YANDEX_MAPS_SCRIPT_URL}?apikey=${encodeURIComponent(apiKey)}&lang=ru_RU`;
    script.async = true;
    script.onload = () => {
      if (typeof ymaps3 === 'undefined' || !ymaps3?.ready) {
        reject(new Error('Яндекс Карты не инициализировались'));
        return;
      }
      ymaps3.ready.then(() => resolve(ymaps3), reject);
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Не удалось загрузить скрипт Яндекс Карт'));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    ymapsLoaderPromise = null;
    throw error;
  });

  return ymapsLoaderPromise;
}

const pinSvgCache = new Map<string, string>();

function pinSvg(categoryId: string): string {
  let svg = pinSvgCache.get(categoryId);
  if (!svg) {
    svg = renderToStaticMarkup(createElement(getCategoryMeta(categoryId).icon, { size: 15, strokeWidth: 2.6 }));
    pinSvgCache.set(categoryId, svg);
  }
  return svg;
}

const HTML_ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPE[c] ?? c);
}

function pinClassName(state: PinState): string {
  if (state === 'active') return 'pin pin--active';
  if (state === 'selected') return 'pin pin--selected';
  return 'pin';
}

function createPinMarker(
  feature: ClustererFeature,
  org: Organization,
  branchIndex: number,
  state: PinState,
  onSelect: (orgId: string, branchIndex: number) => void,
): MarkerEntry {
  const meta = getCategoryMeta(org.categoryId);
  const root = document.createElement('div');
  root.className = 'pin-wrap';
  root.innerHTML =
    `<div class="tip" role="tooltip">` +
    `<div class="tip__name">${escapeHtml(org.name)}</div>` +
    `<div class="tip__meta"><span class="tip__discount">${escapeHtml(org.discountShort || org.discountText)}</span>` +
    `<span class="tip__cat">${escapeHtml(org.category)}</span></div>` +
    `</div>`;

  const pin = document.createElement('div');
  pin.className = pinClassName(state);
  pin.style.setProperty('--c', meta.color);
  pin.innerHTML = `<span class="pin__shape"><span class="pin__icon">${pinSvg(org.categoryId)}</span></span>`;
  root.appendChild(pin);

  const marker = new ymaps3.YMapMarker(
    {
      coordinates: feature.geometry.coordinates,
      source: MARKER_SOURCE,
      zIndex: state === 'normal' ? 0 : 1000,
      onClick: () => onSelect(org.id, branchIndex),
    },
    root,
  );

  return { marker, pin, orgId: org.id, branchIndex, state };
}

function createClusterMarker(
  features: ClustererFeature[],
  coordinates: LngLat,
  onClick: () => void,
): YMapMarkerInstance {
  const count = features.length;
  const size = count < 10 ? 'sm' : count < 100 ? 'md' : 'lg';
  const root = document.createElement('div');
  root.className = 'cluster-wrap';
  root.innerHTML = `<div class="cluster cluster--${size}"><span>${count}</span></div>`;
  return new ymaps3.YMapMarker({ coordinates, source: MARKER_SOURCE, onClick }, root);
}

function visiblePoints(orgs: Organization[]): LngLat[] {
  const pts: LngLat[] = [];
  for (const org of orgs) {
    for (const branch of org.branches) {
      if (branch.lat != null && branch.lon != null) pts.push([branch.lon, branch.lat]);
    }
  }
  return pts;
}

function boundsFromPoints(pts: LngLat[]): LngLatBounds | null {
  if (!pts.length) return null;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of pts) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [
    [minLon, maxLat],
    [maxLon, minLat],
  ];
}

function computeViewBounds(orgs: Organization[]): LngLatBounds | null {
  const pts = visiblePoints(orgs);
  if (!pts.length) return null;
  let bounds = boundsFromPoints(pts)!;
  const lonSpan = bounds[1][0] - bounds[0][0];
  const latSpan = bounds[0][1] - bounds[1][1];
  if (latSpan > 2.5 || lonSpan > 4) {
    const core = pts.filter(([lon, lat]) => lat >= 51 && lat <= 58.6 && lon >= 97 && lon <= 109);
    if (core.length) bounds = boundsFromPoints(core)!;
  }
  return bounds;
}

function viewMargin(isDesktop: boolean): Margin {
  return isDesktop ? [48, 440, 40, 48] : [48, 28, 28, 28];
}

function attributionPositionForViewport(): 'bottom left' | 'top right' {
  return window.innerWidth >= 900 ? 'bottom left' : 'top right';
}

function fitToBounds(
  target: YMapInstance,
  bounds: LngLatBounds,
  options: { duration?: number; fallbackZoom?: number } = {},
) {
  const lonSpan = bounds[1][0] - bounds[0][0];
  const latSpan = bounds[0][1] - bounds[1][1];
  if (lonSpan < 1e-7 && latSpan < 1e-7) {
    const zoom = Math.min(
      target.zoomRange.max,
      options.fallbackZoom ?? Math.max(Math.round(target.zoom), 14),
    );
    target.setLocation({
      center: [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2],
      zoom,
      ...(options.duration ? { duration: options.duration } : {}),
    });
    return;
  }
  target.setLocation({
    bounds,
    ...(options.duration ? { duration: options.duration, easing: 'ease-in-out' as const } : {}),
  });
}

export function MapView({ orgs, selectedOrgId, selectedBranch, focus, onSelectOrg }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<YMapInstance | null>(null);
  const clustererRef = useRef<YMapClustererInstance | null>(null);
  const markersRef = useRef<Map<string, MarkerEntry>>(new Map());
  const featureMetaRef = useRef<Map<string, FeatureMeta>>(new Map());
  const selectedIdRef = useRef<string | null>(selectedOrgId);
  const selectedBranchRef = useRef<number | null>(selectedBranch);
  const orgsRef = useRef<Organization[]>(orgs);
  const onSelectRef = useRef(onSelectOrg);

  const [status, setStatus] = useState<MapStatus>(YANDEX_MAPS_API_KEY ? 'loading' : 'missing-key');
  const [readyTick, setReadyTick] = useState(0);

  selectedIdRef.current = selectedOrgId;
  selectedBranchRef.current = selectedBranch;
  orgsRef.current = orgs;
  onSelectRef.current = onSelectOrg;

  const applySelection = useCallback(() => {
    const orgId = selectedIdRef.current;
    const branch = selectedBranchRef.current;
    for (const entry of markersRef.current.values()) {
      const state: PinState =
        entry.orgId !== orgId ? 'normal' : entry.branchIndex === branch ? 'active' : 'selected';
      if (entry.state === state) continue;
      entry.state = state;
      entry.pin.className = pinClassName(state);
      entry.marker.update({ zIndex: state === 'normal' ? 0 : 1000 });
    }
  }, []);

  useEffect(() => {
    if (!YANDEX_MAPS_API_KEY) {
      setStatus('missing-key');
      return;
    }

    let cancelled = false;
    let map: YMapInstance | null = null;
    let syncCopyrightsPosition: (() => void) | null = null;
    setStatus('loading');

    const init = async () => {
      try {
        const ymaps = await loadYandexMaps(YANDEX_MAPS_API_KEY);
        const { YMapClusterer, clusterByGrid } = await import('@yandex/ymaps3-clusterer');
        if (cancelled) return;

        const container = containerRef.current;
        if (!container) return;

        const instance = new ymaps.YMap(container, {
          location: { center: [104.1, 52.4], zoom: 9 },
          zoomRange: { min: MAP_MIN_ZOOM, max: MAP_MAX_ZOOM },
          behaviors: ['drag', 'scrollZoom', 'dblClick', 'pinchZoom', 'oneFingerZoom', 'magnifier'],
          worldOptions: { cycledX: true, cycledY: false },
          copyrightsPosition: attributionPositionForViewport(),
          distributionPosition: attributionPositionForViewport(),
        });
        map = instance;
        mapRef.current = instance;

        syncCopyrightsPosition = () => {
          const position = attributionPositionForViewport();
          instance.update({ copyrightsPosition: position, distributionPosition: position });
        };
        window.addEventListener('resize', syncCopyrightsPosition);

        instance.addChild(new ymaps.YMapDefaultSchemeLayer({}));
        instance.addChild(new ymaps.YMapFeatureDataSource({ id: MARKER_SOURCE }));
        instance.addChild(new ymaps.YMapLayer({ source: MARKER_SOURCE, type: 'markers', zIndex: 1800 }));

        const markers = new Map<string, MarkerEntry>();
        markersRef.current = markers;

        const zoomToFeatures = (features: ClustererFeature[]) => {
          const target = mapRef.current;
          if (!target) return;
          const bounds = boundsFromPoints(features.map((feature) => feature.geometry.coordinates));
          if (!bounds) return;
          const isDesktop = window.innerWidth >= 900;
          target.setMargin(viewMargin(isDesktop));
          fitToBounds(target, bounds, {
            duration: 300,
            fallbackZoom: Math.min(target.zoomRange.max, Math.floor(target.zoom) + 2),
          });
        };

        const clusterer = new YMapClusterer({
          method: clusterByGrid({ gridSize: 56 }),
          features: [],
          maxZoom: CLUSTER_MAX_ZOOM,
          marker: (feature) => {
            const info = featureMetaRef.current.get(feature.id);
            if (!info) throw new Error(`Неизвестная точка на карте: ${feature.id}`);
            const selectedId = selectedIdRef.current;
            const branch = selectedBranchRef.current;
            const state: PinState =
              info.org.id !== selectedId ? 'normal' : info.branchIndex === branch ? 'active' : 'selected';
            const entry = createPinMarker(feature, info.org, info.branchIndex, state, (orgId, branchIndex) =>
              onSelectRef.current(orgId, branchIndex),
            );
            markers.set(feature.id, entry);
            return entry.marker;
          },
          cluster: (coordinates, features) =>
            createClusterMarker(features, coordinates, () => zoomToFeatures(features)),
        });
        clustererRef.current = clusterer;
        instance.addChild(clusterer);

        setStatus('ready');
        setReadyTick((tick) => tick + 1);
      } catch (error) {
        if (cancelled) return;
        console.error('Не удалось инициализировать Яндекс Карты', error);
        setStatus('error');
      }
    };

    void init();

    return () => {
      cancelled = true;
      if (syncCopyrightsPosition) {
        window.removeEventListener('resize', syncCopyrightsPosition);
        syncCopyrightsPosition = null;
      }
      clustererRef.current = null;
      map?.destroy();
      map = null;
      mapRef.current = null;
      markersRef.current = new Map();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const clusterer = clustererRef.current;
    if (!map || !clusterer) return;

    const features: ClustererFeature[] = [];
    const meta = new Map<string, FeatureMeta>();
    for (const org of orgs) {
      org.branches.forEach((branch, branchIndex) => {
        if (branch.lat == null || branch.lon == null) return;
        const id = `${org.id}:${branchIndex}`;
        features.push({
          type: 'Feature',
          id,
          geometry: { type: 'Point', coordinates: [branch.lon, branch.lat] },
        });
        meta.set(id, { org, branchIndex });
      });
    }

    featureMetaRef.current = meta;
    clusterer.update({ features });
    applySelection();

    const bounds = computeViewBounds(orgs);
    if (bounds) {
      map.setMargin([48, 48, 48, 48]);
      fitToBounds(map, bounds, { fallbackZoom: 14 });
    }
  }, [orgs, readyTick, applySelection]);

  useEffect(() => {
    applySelection();
  }, [selectedOrgId, selectedBranch, readyTick, applySelection]);

  useEffect(() => {
    if (!focus.token || !focus.orgId) return;
    const map = mapRef.current;
    if (!map) return;
    const org = orgsRef.current.find((o) => o.id === focus.orgId);
    if (!org) return;

    const pts = visiblePoints([org]);
    if (!pts.length) return;

    const isDesktop = window.innerWidth >= 900;
    map.setMargin(viewMargin(isDesktop));

    if (focus.branch != null) {
      const branch = org.branches[focus.branch];
      if (branch && branch.lat != null && branch.lon != null) {
        map.setLocation({
          center: [branch.lon, branch.lat],
          zoom: Math.max(Math.round(map.zoom), 16),
          duration: 800,
        });
      }
      return;
    }

    if (pts.length === 1) {
      map.setLocation({
        center: pts[0],
        zoom: Math.max(Math.round(map.zoom), 15),
        duration: 800,
      });
    } else {
      const bounds = boundsFromPoints(pts);
      if (bounds) fitToBounds(map, bounds, { duration: 800 });
    }
  }, [focus, readyTick]);

  const changeZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.zoom;
    const target = delta > 0 ? Math.floor(current + 1e-6) + 1 : Math.ceil(current - 1e-6) - 1;
    const clamped = Math.max(map.zoomRange.min, Math.min(map.zoomRange.max, target));
    if (Math.abs(clamped - current) < 1e-6) return;
    map.setLocation({ zoom: clamped, duration: 200 });
  };

  return (
    <>
      <div ref={containerRef} className="map" role="application" aria-label="Карта организаций со скидками" />

      {status === 'ready' && (
        <div className="map-zoom" role="group" aria-label="Масштаб карты">
          <button
            type="button"
            className="map-zoom__btn"
            onClick={() => changeZoom(1)}
            aria-label="Приблизить"
            title="Приблизить"
          >
            <Plus size={18} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            className="map-zoom__btn"
            onClick={() => changeZoom(-1)}
            aria-label="Отдалить"
            title="Отдалить"
          >
            <Minus size={18} strokeWidth={2.5} />
          </button>
        </div>
      )}

      {status !== 'ready' && (
        <div className="map-fallback" role={status === 'loading' ? 'status' : 'alert'}>
          {status === 'loading' ? (
            <div className="map-fallback__card map-fallback__card--loading">
              <span className="map-fallback__spinner" aria-hidden="true" />
              <div className="map-fallback__title">Загружаем карту…</div>
            </div>
          ) : (
            <div className="map-fallback__card">
              <div className="map-fallback__icon" aria-hidden="true">
                <MapIcon size={26} strokeWidth={2} />
              </div>
              <div className="map-fallback__title">
                {status === 'missing-key'
                  ? 'Карта Яндекс не подключена'
                  : 'Не удалось загрузить карту Яндекс'}
              </div>
              <p className="map-fallback__text">
                {status === 'missing-key' ? (
                  <>
                    Укажите ключ API Яндекс Карт в переменной <code>VITE_YANDEX_MAPS_API_KEY</code> в файле{' '}
                    <code>.env.local</code> и перезапустите dev-сервер. Инструкция — в <code>README.md</code>. Список
                    организаций и фильтры работают без карты.
                  </>
                ) : (
                  <>
                    Проверьте ключ API, ограничения HTTP Referer и подключение к интернету. Список организаций и
                    фильтры продолжают работать.
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

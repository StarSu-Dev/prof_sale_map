import L from 'leaflet';
import { MarkerClusterGroup } from 'leaflet.markercluster';
import type { MarkerCluster } from 'leaflet.markercluster';
import { createElement, useCallback, useEffect, useRef } from 'react';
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

interface MarkerEntry {
  marker: L.Marker;
  orgId: string;
  categoryId: string;
  branchIndex: number;
}

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

const pinIconCache = new Map<string, L.DivIcon>();
const pinSvgCache = new Map<string, string>();

function pinIcon(categoryId: string, state: 'normal' | 'selected' | 'active'): L.DivIcon {
  const cacheKey = `${categoryId}|${state}`;
  const cached = pinIconCache.get(cacheKey);
  if (cached) return cached;

  const meta = getCategoryMeta(categoryId);
  let svg = pinSvgCache.get(categoryId);
  if (!svg) {
    svg = renderToStaticMarkup(createElement(meta.icon, { size: 15, strokeWidth: 2.6 }));
    pinSvgCache.set(categoryId, svg);
  }
  const cls = state === 'active' ? ' pin--active' : state === 'selected' ? ' pin--selected' : '';
  const icon = L.divIcon({
    className: 'pin-wrap',
    html:
      `<div class="pin${cls}" style="--c:${meta.color}">` +
      `<span class="pin__shape"><span class="pin__icon">${svg}</span></span>` +
      `</div>`,
    iconSize: [38, 44],
    iconAnchor: [19, 43],
  });
  pinIconCache.set(cacheKey, icon);
  return icon;
}

function clusterIcon(cluster: MarkerCluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? 'sm' : count < 100 ? 'md' : 'lg';
  return L.divIcon({
    className: 'cluster-wrap',
    html: `<div class="cluster cluster--${size}"><span>${count}</span></div>`,
    iconSize: L.point(56, 56),
    iconAnchor: L.point(28, 28),
  });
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

function tooltipHtml(org: Organization): string {
  return (
    `<div class="tip">` +
    `<div class="tip__name">${escapeHtml(org.name)}</div>` +
    `<div class="tip__meta"><span class="tip__discount">${escapeHtml(org.discountShort || org.discountText)}</span>` +
    `<span class="tip__cat">${escapeHtml(org.category)}</span></div>` +
    `</div>`
  );
}

function visiblePoints(orgs: Organization[]): [number, number][] {
  const pts: [number, number][] = [];
  for (const org of orgs) {
    for (const branch of org.branches) {
      if (branch.lat != null && branch.lon != null) pts.push([branch.lat, branch.lon]);
    }
  }
  return pts;
}

function computeViewBounds(orgs: Organization[]): L.LatLngBounds | null {
  const pts = visiblePoints(orgs);
  if (!pts.length) return null;
  let bounds = L.latLngBounds(pts);
  const latSpan = bounds.getNorth() - bounds.getSouth();
  const lonSpan = bounds.getEast() - bounds.getWest();
  if (latSpan > 2.5 || lonSpan > 4) {
    const core = pts.filter(([lat, lon]) => lat >= 51 && lat <= 58.6 && lon >= 97 && lon <= 109);
    if (core.length) bounds = L.latLngBounds(core);
  }
  return bounds;
}

export function MapView({ orgs, selectedOrgId, selectedBranch, focus, onSelectOrg }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<MarkerClusterGroup | null>(null);
  const entriesRef = useRef<MarkerEntry[]>([]);
  const selectedIdRef = useRef<string | null>(selectedOrgId);
  const selectedBranchRef = useRef<number | null>(selectedBranch);
  const orgsRef = useRef<Organization[]>(orgs);
  const onSelectRef = useRef(onSelectOrg);

  selectedIdRef.current = selectedOrgId;
  selectedBranchRef.current = selectedBranch;
  orgsRef.current = orgs;
  onSelectRef.current = onSelectOrg;

  const applySelection = useCallback(() => {
    const orgId = selectedIdRef.current;
    const branch = selectedBranchRef.current;
    for (const entry of entriesRef.current) {
      const state: 'normal' | 'selected' | 'active' =
        entry.orgId !== orgId ? 'normal' : entry.branchIndex === branch ? 'active' : 'selected';
      entry.marker.setIcon(pinIcon(entry.categoryId, state));
      entry.marker.setZIndexOffset(state === 'normal' ? 0 : 1000);
    }
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: [52.4, 104.1],
      zoom: 9,
      zoomControl: false,
      minZoom: 4,
      worldCopyJump: true,
    });
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: TILE_ATTRIBUTION,
    }).addTo(map);
    L.control.zoom({ position: 'topleft' }).addTo(map);

    const cluster = new MarkerClusterGroup({
      disableClusteringAtZoom: 15,
      maxClusterRadius: 52,
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: clusterIcon,
    });
    map.addLayer(cluster as unknown as L.Layer);

    mapRef.current = map;
    clusterRef.current = cluster;

    return () => {
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      entriesRef.current = [];
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!map || !cluster) return;

    cluster.clearLayers();
    const entries: MarkerEntry[] = [];

    for (const org of orgs) {
      org.branches.forEach((branch, branchIndex) => {
        if (branch.lat == null || branch.lon == null) return;
        const marker = L.marker([branch.lat, branch.lon], {
          icon: pinIcon(org.categoryId, 'normal'),
          keyboard: false,
          riseOnHover: true,
        });
        marker.bindTooltip(tooltipHtml(org), {
          direction: 'top',
          offset: [0, -40],
          opacity: 1,
          className: 'org-tooltip',
        });
        marker.on('click', () => onSelectRef.current(org.id, branchIndex));
        cluster.addLayer(marker);
        entries.push({ marker, orgId: org.id, categoryId: org.categoryId, branchIndex });
      });
    }
    entriesRef.current = entries;
    applySelection();

    const bounds = computeViewBounds(orgs);
    if (bounds) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14, animate: false });
    }
  }, [orgs, applySelection]);

  useEffect(() => {
    applySelection();
  }, [selectedOrgId, selectedBranch, applySelection]);

  useEffect(() => {
    if (!focus.token || !focus.orgId) return;
    const map = mapRef.current;
    if (!map) return;
    const org = orgsRef.current.find((o) => o.id === focus.orgId);
    if (!org) return;

    const pts = visiblePoints([org]);
    if (!pts.length) return;

    if (focus.branch != null) {
      const branch = org.branches[focus.branch];
      if (branch && branch.lat != null && branch.lon != null) {
        map.flyTo([branch.lat, branch.lon], Math.max(map.getZoom(), 16), { duration: 0.8 });
      }
      return;
    }

    const isDesktop = window.innerWidth >= 900;
    const paddingBottomRight: L.PointExpression = isDesktop ? [440, 40] : [28, 28];
    if (pts.length === 1) {
      map.flyTo(pts[0], Math.max(map.getZoom(), 15), { duration: 0.8 });
    } else {
      map.flyToBounds(L.latLngBounds(pts), {
        paddingTopLeft: [48, 48],
        paddingBottomRight,
        maxZoom: 15,
        duration: 0.8,
      });
    }
  }, [focus]);

  return <div ref={containerRef} className="map" role="application" aria-label="Карта организаций со скидками" />;
}

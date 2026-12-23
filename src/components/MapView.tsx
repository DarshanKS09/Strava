import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { GPSPoint } from '../types';

export interface MapHandle {
  flyTo: (lat: number, lon: number, zoom?: number) => void;
}

interface Props {
  points?: GPSPoint[];
  height?: number;
  interactive?: boolean;
  showStartEnd?: boolean;
  fit?: boolean;
  routeColor?: string;
  marker?: { lat: number; lon: number } | null;
  className?: string;
}

const MapView = forwardRef<MapHandle, Props>(function MapView(
  {
    points = [],
    height = 400,
    interactive = true,
    showStartEnd = true,
    fit = true,
    routeColor = '#FC4C02',
    marker = null,
    className = '',
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const startRef = useRef<L.CircleMarker | null>(null);
  const endRef = useRef<L.CircleMarker | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const hasFittedRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      zoomControl: interactive,
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      touchZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
    }).setView([20, 0], 2);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      polylineRef.current = null;
      startRef.current = null;
      endRef.current = null;
      markerRef.current = null;
      hasFittedRef.current = false;
    };
  }, [interactive]);

  useImperativeHandle(
    ref,
    () => ({
      flyTo: (lat: number, lon: number, zoom = 14) => {
        mapRef.current?.flyTo([lat, lon], zoom);
      },
    }),
    []
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (points.length === 0) {
      if (polylineRef.current) {
        map.removeLayer(polylineRef.current);
        polylineRef.current = null;
      }
      if (startRef.current) {
        map.removeLayer(startRef.current);
        startRef.current = null;
      }
      if (endRef.current) {
        map.removeLayer(endRef.current);
        endRef.current = null;
      }
      hasFittedRef.current = false;
      return;
    }

    const latlngs = points.map((p) => [p.lat, p.lon] as [number, number]);
    if (polylineRef.current) {
      polylineRef.current.setLatLngs(latlngs);
    } else {
      polylineRef.current = L.polyline(latlngs, { color: routeColor, weight: 4 }).addTo(map);
    }

    if (showStartEnd) {
      const first = latlngs[0];
      const last = latlngs[latlngs.length - 1];
      if (!startRef.current) {
        startRef.current = L.circleMarker(first, {
          radius: 6,
          color: '#fff',
          weight: 2,
          fillColor: '#16834A',
          fillOpacity: 1,
        }).addTo(map);
      } else {
        startRef.current.setLatLng(first);
      }
      if (latlngs.length > 1) {
        if (!endRef.current) {
          endRef.current = L.circleMarker(last, {
            radius: 7,
            color: '#fff',
            weight: 2,
            fillColor: routeColor,
            fillOpacity: 1,
          }).addTo(map);
        } else {
          endRef.current.setLatLng(last);
        }
      } else if (endRef.current) {
        map.removeLayer(endRef.current);
        endRef.current = null;
      }
    }

    if (fit) {
      if (!hasFittedRef.current) {
        if (latlngs.length === 1) {
          map.setView(latlngs[0], 16);
        } else {
          map.fitBounds(L.latLngBounds(latlngs).pad(0.2), { maxZoom: 17 });
        }
        hasFittedRef.current = true;
      } else if (latlngs.length > 1) {
        const last = latlngs[latlngs.length - 1];
        if (!map.getBounds().contains(L.latLng(last[0], last[1]))) {
          map.fitBounds(L.latLngBounds(latlngs).pad(0.2), { maxZoom: 17 });
        }
      }
    }
  }, [points, fit, showStartEnd, routeColor]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!marker) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }
    if (!markerRef.current) {
      markerRef.current = L.circleMarker([marker.lat, marker.lon], {
        radius: 8,
        color: '#fff',
        weight: 3,
        fillColor: '#FC4C02',
        fillOpacity: 1,
      }).addTo(map);
    } else {
      markerRef.current.setLatLng([marker.lat, marker.lon]);
    }
  }, [marker]);

  return <div ref={containerRef} className={`map-view ${className}`} style={{ height, width: '100%' }} />;
});

export default MapView;

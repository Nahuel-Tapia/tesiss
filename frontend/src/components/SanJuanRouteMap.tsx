import L from 'leaflet';
import React, { useEffect, useRef, useState } from 'react';
import { HojaRuta } from '../types';

const ROUTE_COLORS = ['#1D4ED8', '#059669', '#D97706', '#7C3AED', '#0891B2'];

interface Props {
  hojas: HojaRuta[];
  manualGeoJson?: { type: 'LineString'; coordinates: number[][] } | null;
  manualKm?: number;
  height?: number;
}

export const SanJuanRouteMap: React.FC<Props> = ({
  hojas,
  manualGeoJson,
  manualKm,
  height = 400,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [showManualOverlay, setShowManualOverlay] = useState(Boolean(manualGeoJson));

  useEffect(() => {
    setShowManualOverlay(Boolean(manualGeoJson));
  }, [manualGeoJson]);

  useEffect(() => {
    const el = mapElRef.current;
    if (!el) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(el).setView([-31.5375, -68.5364], 12);
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const bounds = L.latLngBounds([]);

    // Depósito Central San Juan
    const depot = hojas[0]?.deposito ?? {
      nombre: 'Depósito Central — Ministerio de Educación de San Juan',
      lat: -31.5375,
      lng: -68.5364,
    };

    const depotIcon = L.divIcon({
      className: '',
      html: `<div style="background:#0F2A4A;color:#fff;font-weight:700;font-size:11px;padding:4px 8px;border-radius:8px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);white-space:nowrap;">DEPÓSITO</div>`,
      iconSize: [74, 26],
      iconAnchor: [37, 13],
    });
    L.marker([depot.lat, depot.lng], { icon: depotIcon })
      .bindPopup(`<strong>${depot.nombre}</strong><br/>Nodo Origen CVRP`)
      .addTo(map);
    bounds.extend([depot.lat, depot.lng]);

    // Superposición opcional: Ruta Manual sin optimizar (línea roja punteada -> "cruces en moño")
    if (showManualOverlay && manualGeoJson?.coordinates && manualGeoJson.coordinates.length > 1) {
      const manLatLngs = manualGeoJson.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
      L.polyline(manLatLngs, {
        color: '#DC2626',
        weight: 3,
        dashArray: '8 8',
        opacity: 0.65,
      })
        .bindPopup(`<strong>Ruta Manual Empírica (Sin Optimizar)</strong><br/>${manualKm ?? '-'} km con cruces ineficientes`)
        .addTo(map);
      manLatLngs.forEach((ll) => bounds.extend(ll));
    }

    hojas.forEach((hoja, idx) => {
      const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];

      if (hoja.geometriaGeoJson?.coordinates && hoja.geometriaGeoJson.coordinates.length > 1) {
        const latlngs = hoja.geometriaGeoJson.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
        L.polyline(latlngs, { color, weight: 4.5, opacity: 0.9 }).addTo(map);
        latlngs.forEach((ll) => bounds.extend(ll));
      } else {
        const fallbackPts: [number, number][] = [[depot.lat, depot.lng]];
        hoja.paradas.forEach((p) => {
          const inst = p.pedido?.institucion;
          if (inst?.lat != null && inst?.lng != null) {
            fallbackPts.push([inst.lat, inst.lng]);
          }
        });
        fallbackPts.push([depot.lat, depot.lng]);
        if (fallbackPts.length > 2) {
          L.polyline(fallbackPts, { color, weight: 4.5, opacity: 0.9 }).addTo(map);
          fallbackPts.forEach((ll) => bounds.extend(ll));
        }
      }

      hoja.paradas.forEach((parada) => {
        const inst = parada.pedido?.institucion;
        if (!inst || inst.lat == null || inst.lng == null) return;

        const pinIcon = L.divIcon({
          className: '',
          html: `<div style="background:${color};color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);">${parada.ordenVisita}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        L.marker([inst.lat, inst.lng], { icon: pinIcon })
          .bindPopup(
            `<div style="font-size:12px;">
              <strong>Parada #${parada.ordenVisita} — ${inst.nombre}</strong><br/>
              CUE: ${inst.cue} · ${inst.departamento}<br/>
              Vehículo: ${hoja.vehiculo?.patente ?? hoja.vehiculoId}<br/>
              Tramo parcial: <strong>${parada.kmParcial} km</strong> (${parada.tiempoParcialMin} min)<br/>
              Estado: ${parada.firmaRecibo ? 'Entregado' : 'Pendiente'}
            </div>`
          )
          .addTo(map);

        bounds.extend([inst.lat, inst.lng]);
      });
    });

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36] });
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [hojas, manualGeoJson, manualKm, showManualOverlay]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Mapa Interactivo de Ruteo — Provincia de San Juan (OpenStreetMap)
          </h4>
          <p className="text-xs text-slate-500">
            Pines numerados según secuencia óptima CVRP/TSP desde el Depósito Central
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {manualGeoJson && (
            <label className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3 py-1 text-xs font-semibold text-red-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showManualOverlay}
                onChange={(e) => setShowManualOverlay(e.target.checked)}
                className="accent-red-600"
              />
              Ver Ruta Manual ({manualKm ?? '-'} km)
            </label>
          )}
          {hojas.map((h, i) => (
            <span
              key={h.id}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium border border-slate-200"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: ROUTE_COLORS[i % ROUTE_COLORS.length] }}
              />
              {h.vehiculo?.patente ?? `Ruta #${h.id}`} · {h.distanciaTotalKm} km
            </span>
          ))}
        </div>
      </div>
      <div ref={mapElRef} style={{ height }} className="w-full" />
    </div>
  );
};

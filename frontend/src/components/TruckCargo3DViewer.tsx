import { Pause, Play, RotateCcw } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BultoUbicado3D, DistribucionEjes } from '../types';

const PALETTE = [
  '#2563EB', // Azul
  '#059669', // Esmeralda
  '#D97706', // Ámbar
  '#7C3AED', // Violeta
  '#0891B2', // Cian
  '#DB2777', // Magenta
  '#EA580C', // Naranja
  '#4F46E5', // Índigo
];

type CameraView = 'ISO' | 'SIDE' | 'TOP' | 'DOOR';

interface Props {
  largoCm: number;
  anchoCm: number;
  altoCm: number;
  bultos: BultoUbicado3D[];
  distribucionEjes?: DistribucionEjes | null;
  pesoMaxEjeKg?: number;
  titulo?: string;
}

export const TruckCargo3DViewer: React.FC<Props> = ({
  largoCm,
  anchoCm,
  altoCm,
  bultos,
  distribucionEjes,
  pesoMaxEjeKg,
  titulo,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(bultos.length);
  const [playing, setPlaying] = useState(false);
  const [cameraView, setCameraView] = useState<CameraView>('ISO');
  const [highlightedPedido, setHighlightedPedido] = useState<number | null>(null);

  useEffect(() => {
    setVisibleCount(bultos.length);
    setPlaying(false);
    setHighlightedPedido(null);
  }, [bultos]);

  // Animación paso a paso de carga LIFO
  useEffect(() => {
    if (!playing) return;
    if (visibleCount >= bultos.length) {
      setPlaying(false);
      return;
    }
    const timer = setInterval(() => {
      setVisibleCount((prev) => {
        if (prev + 1 >= bultos.length) {
          setPlaying(false);
          return bultos.length;
        }
        return prev + 1;
      });
    }, 180);
    return () => clearInterval(timer);
  }, [playing, visibleCount, bultos.length]);

  const pedidoColors = useMemo(() => {
    const uniquePedidos = Array.from(new Set(bultos.map((b) => b.pedido_id))).sort((a, b) => a - b);
    const map = new Map<number, string>();
    uniquePedidos.forEach((pid, idx) => {
      map.set(pid, PALETTE[idx % PALETTE.length]);
    });
    return map;
  }, [bultos]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0F172A');

    // Escala: 1 unidad Three.js = 100 cm (1 metro)
    const S = 0.01;
    const L = largoCm * S;
    const W = anchoCm * S;
    const H = altoCm * S;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    if (cameraView === 'SIDE') {
      camera.position.set(L / 2, H * 0.55, W * 3.1);
    } else if (cameraView === 'TOP') {
      camera.position.set(L / 2, Math.max(L, W) * 1.45, W / 2 + 0.01);
    } else if (cameraView === 'DOOR') {
      camera.position.set(L * 2.15, H * 0.7, W / 2);
    } else {
      camera.position.set(L * 1.35, H * 1.45, W * 2.25);
    }

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(L / 2, H / 2, W / 2);

    // Iluminación
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(8, 12, 8);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    fillLight.position.set(-6, 5, -6);
    scene.add(fillLight);

    // Piso y grilla de referencia métrica
    const floorGeo = new THREE.PlaneGeometry(L, W);
    const floor = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.85, side: THREE.DoubleSide })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(L / 2, 0, W / 2);
    scene.add(floor);

    // Pared de cabina / fondo (x = 0) en celeste y marco de puerta trasera (x = L) en verde
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.16, side: THREE.DoubleSide })
    );
    backWall.rotation.y = Math.PI / 2;
    backWall.position.set(0, H / 2, W / 2);
    scene.add(backWall);

    const doorFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(W, H)),
      new THREE.LineBasicMaterial({ color: '#10B981' })
    );
    doorFrame.rotation.y = Math.PI / 2;
    doorFrame.position.set(L, H / 2, W / 2);
    scene.add(doorFrame);

    // Estructura wireframe de la caja del camión
    const truckWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W)),
      new THREE.LineBasicMaterial({ color: '#94A3B8' })
    );
    truckWire.position.set(L / 2, H / 2, W / 2);
    scene.add(truckWire);

    // Renderizar bultos hasta visibleCount
    const slice = bultos.slice(0, visibleCount);
    for (const b of slice) {
      const bx = b.dx * S;
      const by = b.dz * S; // altura
      const bz = b.dy * S; // ancho

      const isDimmed = highlightedPedido !== null && b.pedido_id !== highlightedPedido;
      const geo = new THREE.BoxGeometry(
        Math.max(0.01, bx - 0.008),
        Math.max(0.01, by - 0.008),
        Math.max(0.01, bz - 0.008)
      );
      const color = pedidoColors.get(b.pedido_id) ?? '#3B82F6';
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.45,
        metalness: 0.08,
        transparent: true,
        opacity: isDimmed ? 0.14 : 0.93,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((b.x + b.dx / 2) * S, (b.z + b.dz / 2) * S, (b.y + b.dy / 2) * S);
      scene.add(mesh);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({
          color: isDimmed ? '#475569' : '#0F172A',
          transparent: isDimmed,
          opacity: isDimmed ? 0.35 : 1,
        })
      );
      edges.position.copy(mesh.position);
      scene.add(edges);
    }

    // Esfera indicadora del Centro de Gravedad (CoG)
    if (distribucionEjes && visibleCount === bultos.length && bultos.length > 0) {
      const cogMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 20, 20),
        new THREE.MeshBasicMaterial({ color: '#FACC15' })
      );
      cogMesh.position.set(
        distribucionEjes.cog_x_cm * S,
        distribucionEjes.cog_z_cm * S,
        distribucionEjes.cog_y_cm * S
      );
      scene.add(cogMesh);
    }

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
    };
  }, [largoCm, anchoCm, altoCm, bultos, visibleCount, pedidoColors, cameraView, highlightedPedido, distribucionEjes]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
    } else {
      if (visibleCount >= bultos.length) setVisibleCount(0);
      setPlaying(true);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            {titulo ?? 'Simulador 3D de Estiba en Caja Vehicular (Orden LIFO)'}
          </h4>
          <p className="text-xs text-slate-500">
            Caja interior: {largoCm} × {anchoCm} × {altoCm} cm · Celeste = Cabina (Fondo) · Verde = Puerta Trasera
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Presets de cámara */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
            {(
              [
                ['ISO', '3D Iso'],
                ['SIDE', 'Lateral'],
                ['TOP', 'Cenital'],
                ['DOOR', 'Puerta'],
              ] as Array<[CameraView, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCameraView(key)}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  cameraView === key ? 'bg-[#0F2A4A] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {bultos.length > 0 && (
            <div className="flex items-center gap-2 text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1">
              <button
                type="button"
                onClick={togglePlay}
                title="Reproducir animación de carga LIFO"
                className="text-blue-700 hover:text-blue-900 cursor-pointer"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setVisibleCount(bultos.length);
                }}
                title="Mostrar carga completa"
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={bultos.length}
                value={visibleCount}
                onChange={(e) => {
                  setPlaying(false);
                  setVisibleCount(Number(e.target.value));
                }}
                className="w-24 accent-blue-700"
              />
              <span className="font-mono font-semibold text-slate-700 min-w-[46px] text-right">
                {visibleCount}/{bultos.length}
              </span>
            </div>
          )}
        </div>
      </div>

      <div ref={mountRef} className="w-full h-[290px] sm:h-[400px] bg-slate-900 touch-none" />

      {/* Distribución Física por Eje y Centro de Gravedad */}
      {distribucionEjes && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 bg-slate-900 text-slate-100 px-4 py-2.5 text-xs">
          <div>
            <span className="text-slate-400">Eje Delantero (Cabina): </span>
            <strong className={pesoMaxEjeKg && distribucionEjes.peso_eje_delantero_kg > pesoMaxEjeKg ? 'text-red-400' : 'text-sky-300'}>
              {distribucionEjes.peso_eje_delantero_kg} kg
            </strong>
          </div>
          <div>
            <span className="text-slate-400">Eje Trasero (Puerta): </span>
            <strong className={pesoMaxEjeKg && distribucionEjes.peso_eje_trasero_kg > pesoMaxEjeKg ? 'text-red-400' : 'text-emerald-300'}>
              {distribucionEjes.peso_eje_trasero_kg} kg
            </strong>
          </div>
          <div>
            <span className="text-slate-400">Centro de Gravedad (CoG): </span>
            <strong className="text-amber-300 font-mono">
              ({distribucionEjes.cog_x_cm}, {distribucionEjes.cog_y_cm}, {distribucionEjes.cog_z_cm}) cm
            </strong>
          </div>
        </div>
      )}

      {/* Leyenda interactiva con filtro por pedido */}
      {pedidoColors.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
          <span className="font-semibold text-slate-600">Filtrar por Pedido (clic para resaltar):</span>
          {Array.from(pedidoColors.entries()).map(([pid, color]) => {
            const count = bultos.filter((b) => b.pedido_id === pid).length;
            const parada = bultos.find((b) => b.pedido_id === pid)?.orden_visita;
            const active = highlightedPedido === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => setHighlightedPedido(active ? null : pid)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 border transition cursor-pointer ${
                  active
                    ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                <span className="font-medium">
                  Pedido #{pid} {parada ? `(Parada ${parada})` : ''} · {count} u.
                </span>
              </button>
            );
          })}
          {highlightedPedido !== null && (
            <button
              type="button"
              onClick={() => setHighlightedPedido(null)}
              className="text-[11px] font-semibold text-blue-700 underline ml-1 cursor-pointer"
            >
              Mostrar todos
            </button>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useRef, useState } from 'react';
import {
  Camera,
  FlipHorizontal2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  CameraAspectPreset,
  CameraMaskShape,
  CameraOverlayConfig,
  MediaDeviceOption,
} from '../types/studio';
import {
  buildSvgMaskPath,
  DEFAULT_CUSTOM_POLYGON,
  getShapeDefaultRotation,
  getShapeDefaultSides,
} from '../utils/cameraMasks';

interface CameraControlsPanelProps {
  cameras: MediaDeviceOption[];
  cameraConfig: CameraOverlayConfig;
  cameraPermissionError: string | null;
  onChangeCameraConfig: (updater: (prev: CameraOverlayConfig) => CameraOverlayConfig) => void;
  onSelectCameraDevice: (deviceId: string) => void;
  onToggleCameraEnabled: () => void;
}

const MASK_OPTIONS: Array<{ id: CameraMaskShape; label: string }> = [
  { id: 'circle', label: 'Circular' },
  { id: 'rounded-square', label: 'Cuadrada' },
  { id: 'triangle', label: 'Triángulo' },
  { id: 'diamond', label: 'Diamante' },
  { id: 'pentagon', label: 'Pentágono' },
  { id: 'hexagon', label: 'Hexágono' },
  { id: 'octagon', label: 'Octágono' },
  { id: 'star', label: 'Estrella' },
  { id: 'custom-polygon', label: 'Polígono libre' },
];

const BORDER_COLORS = ['#FFFFFF', '#09090B', '#F43F5E', '#38BDF8', '#F59E0B', '#10B981'];

export const CameraControlsPanel: React.FC<CameraControlsPanelProps> = ({
  cameras,
  cameraConfig,
  cameraPermissionError,
  onChangeCameraConfig,
  onSelectCameraDevice,
  onToggleCameraEnabled,
}) => {
  const padRef = useRef<SVGSVGElement | null>(null);
  const [activeVertexIdx, setActiveVertexIdx] = useState<number | null>(null);

  const handleSelectMask = (shape: CameraMaskShape) => {
    onChangeCameraConfig((prev) => {
      const next: CameraOverlayConfig = {
        ...prev,
        maskShape: shape,
      };
      if (shape === 'circle' || shape === 'rounded-square') {
        return next;
      }
      if (shape !== 'custom-polygon') {
        next.polygonSides = getShapeDefaultSides(shape);
        next.polygonRotation = getShapeDefaultRotation(shape);
      }
      return next;
    });
  };

  const snapToCorner = (corner: 'tl' | 'tr' | 'bl' | 'br' | 'center') => {
    const pad = 0.04;
    const halfW = cameraConfig.width / 2;
    const approxHalfH = (cameraConfig.width * 1.1) / 2;
    onChangeCameraConfig((prev) => {
      if (corner === 'center') return { ...prev, x: 0.5, y: 0.5 };
      if (corner === 'tl') return { ...prev, x: halfW + pad, y: approxHalfH + pad };
      if (corner === 'tr') return { ...prev, x: 1 - halfW - pad, y: approxHalfH + pad };
      if (corner === 'bl') return { ...prev, x: halfW + pad, y: 1 - approxHalfH - pad };
      return { ...prev, x: 1 - halfW - pad, y: 1 - approxHalfH - pad };
    });
  };

  const handleVertexDragStart = (e: React.PointerEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveVertexIdx(index);
    const svg = padRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      const nx = Math.max(0.02, Math.min(0.98, (ev.clientX - rect.left) / rect.width));
      const ny = Math.max(0.02, Math.min(0.98, (ev.clientY - rect.top) / rect.height));
      onChangeCameraConfig((prev) => {
        const updated = [...prev.customVertices];
        updated[index] = { x: nx, y: ny };
        return { ...prev, customVertices: updated };
      });
    };

    const onUp = () => {
      setActiveVertexIdx(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const addCustomVertex = () => {
    onChangeCameraConfig((prev) => {
      const verts = prev.customVertices;
      if (verts.length >= 12) return prev;
      const last = verts[verts.length - 1];
      const first = verts[0];
      const mid = {
        x: Math.max(0.05, Math.min(0.95, (last.x + first.x) / 2)),
        y: Math.max(0.05, Math.min(0.95, (last.y + first.y) / 2)),
      };
      return { ...prev, customVertices: [...verts, mid] };
    });
  };

  const removeLastVertex = () => {
    onChangeCameraConfig((prev) => {
      if (prev.customVertices.length <= 3) return prev;
      return { ...prev, customVertices: prev.customVertices.slice(0, -1) };
    });
  };

  const isPolygonShape =
    cameraConfig.maskShape !== 'circle' && cameraConfig.maskShape !== 'rounded-square';

  return (
    <div className="flex flex-col divide-y divide-white/[0.08]">
      {/* Camera Device & State */}
      <section className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-zinc-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">Cámara</h3>
          </div>
          <button
            type="button"
            onClick={onToggleCameraEnabled}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              cameraConfig.enabled
                ? 'bg-zinc-100 text-zinc-950 hover:bg-white'
                : 'border border-white/15 bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
          >
            {cameraConfig.enabled ? 'Activa' : 'Desactivada'}
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-zinc-400" htmlFor="camera-source-select">
            Dispositivo de vídeo
          </label>
          <div className="flex items-center gap-2">
            <select
              id="camera-source-select"
              value={cameraConfig.deviceId}
              onChange={(e) => onSelectCameraDevice(e.target.value)}
              disabled={!cameraConfig.enabled || cameras.length === 0}
              className="min-w-0 flex-1 rounded-md border border-white/12 bg-[#0E1015] px-2.5 py-2 text-xs text-zinc-200 focus:border-white/30 focus:outline-none disabled:opacity-50"
            >
              {cameras.length === 0 ? (
                <option value="">Sin cámaras detectadas</option>
              ) : (
                cameras.map((cam) => (
                  <option key={cam.deviceId} value={cam.deviceId}>
                    {cam.label}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={() =>
                onChangeCameraConfig((prev) => ({ ...prev, mirror: !prev.mirror }))
              }
              title="Voltear horizontalmente"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors shrink-0 ${
                cameraConfig.mirror
                  ? 'border-white/30 bg-white/15 text-white'
                  : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
            </button>
          </div>
          {cameraPermissionError && (
            <p className="text-xs text-rose-400">{cameraPermissionError}</p>
          )}
        </div>
      </section>

      {/* Camera Mask Shape Selector */}
      <section className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">Máscara de cámara</h3>
          <span className="text-xs text-zinc-500">
            {MASK_OPTIONS.find((m) => m.id === cameraConfig.maskShape)?.label}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {MASK_OPTIONS.map((option) => {
            const active = cameraConfig.maskShape === option.id;
            const previewConfig: CameraOverlayConfig = {
              ...cameraConfig,
              maskShape: option.id,
              cornerRadius: option.id === 'rounded-square' ? cameraConfig.cornerRadius : 18,
              polygonSides:
                option.id === 'custom-polygon'
                  ? cameraConfig.polygonSides
                  : getShapeDefaultSides(option.id),
              polygonRotation:
                option.id === 'custom-polygon'
                  ? cameraConfig.polygonRotation
                  : getShapeDefaultRotation(option.id),
            };
            const svgPath = buildSvgMaskPath(previewConfig, 28, 28);

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectMask(option.id)}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-rose-500/70 bg-rose-500/12 text-white'
                    : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                }`}
              >
                <svg viewBox="0 0 28 28" className="h-5 w-5 overflow-visible">
                  <path
                    d={svgPath}
                    fill={active ? 'rgba(244,63,94,0.35)' : 'rgba(255,255,255,0.12)'}
                    stroke={active ? '#F43F5E' : '#A1A1AA'}
                    strokeWidth="1.5"
                  />
                </svg>
                <span className="truncate max-w-full">{option.label}</span>
              </button>
            );
          })}
        </div>

        {/* Shape-specific controls */}
        {cameraConfig.maskShape === 'rounded-square' && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Redondez de esquinas</span>
              <span className="font-mono tabular-nums text-zinc-200">
                {cameraConfig.cornerRadius}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              step={1}
              value={cameraConfig.cornerRadius}
              onChange={(e) =>
                onChangeCameraConfig((prev) => ({
                  ...prev,
                  cornerRadius: Number(e.target.value),
                }))
              }
              className="studio-slider w-full"
            />
          </div>
        )}

        {isPolygonShape && (
          <div className="space-y-3 pt-1">
            {cameraConfig.maskShape !== 'custom-polygon' && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">
                      {cameraConfig.maskShape === 'star' ? 'Puntas' : 'Lados del polígono'}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-200">
                      {cameraConfig.polygonSides}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={cameraConfig.polygonSides}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        polygonSides: Number(e.target.value),
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Rotación</span>
                    <span className="font-mono tabular-nums text-zinc-200">
                      {Math.round(cameraConfig.polygonRotation)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={cameraConfig.polygonRotation}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        polygonRotation: Number(e.target.value),
                      }))
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </>
            )}

            {cameraConfig.maskShape === 'star' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Radio interior</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {Math.round(cameraConfig.starInnerRadius * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={82}
                  step={1}
                  value={Math.round(cameraConfig.starInnerRadius * 100)}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      starInnerRadius: Number(e.target.value) / 100,
                    }))
                  }
                  className="studio-slider w-full"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Suavizado de vértices</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {cameraConfig.polygonRoundness}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={35}
                step={1}
                value={cameraConfig.polygonRoundness}
                onChange={(e) =>
                  onChangeCameraConfig((prev) => ({
                    ...prev,
                    polygonRoundness: Number(e.target.value),
                  }))
                }
                className="studio-slider w-full"
              />
            </div>

            {cameraConfig.maskShape === 'custom-polygon' && (
              <div className="space-y-2 rounded-lg border border-white/10 bg-[#0E1015] p-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">
                    Editor de vértices ({cameraConfig.customVertices.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={addCustomVertex}
                      disabled={cameraConfig.customVertices.length >= 12}
                      title="Añadir vértice"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={removeLastVertex}
                      disabled={cameraConfig.customVertices.length <= 3}
                      title="Quitar último vértice"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          customVertices: DEFAULT_CUSTOM_POLYGON,
                        }))
                      }
                      title="Restablecer polígono"
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <svg
                  ref={padRef}
                  viewBox="0 0 100 100"
                  className="h-36 w-full rounded border border-white/10 bg-[#090A0D] touch-none select-none"
                >
                  {/* Subtle grid */}
                  <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.06)" strokeWidth="0.5" />
                  <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.06)" strokeWidth="0.5" />
                  <path
                    d={buildSvgMaskPath(cameraConfig, 100, 100)}
                    fill="rgba(244,63,94,0.18)"
                    stroke="#F43F5E"
                    strokeWidth="1.5"
                  />
                  {cameraConfig.customVertices.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x * 100}
                      cy={pt.y * 100}
                      r={activeVertexIdx === idx ? 5 : 4}
                      fill="#FFFFFF"
                      stroke="#F43F5E"
                      strokeWidth="1.5"
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => handleVertexDragStart(e, idx)}
                    />
                  ))}
                </svg>
                <p className="text-[11px] text-zinc-500">
                  Arrastra los puntos blancos para esculpir tu propia silueta.
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Size, Opacity, Aspect & Border */}
      <section className="space-y-3.5 p-4">
        <h3 className="font-display text-sm font-semibold text-zinc-100">
          Tamaño, opacidad y marco
        </h3>

        {/* Aspect ratio */}
        <div className="space-y-1.5">
          <span className="block text-xs text-zinc-400">Proporción del recorte</span>
          <div className="grid grid-cols-4 gap-1 rounded-md bg-[#0E1015] p-1 border border-white/10">
            {(['1:1', '4:3', '16:9', 'native'] as CameraAspectPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  onChangeCameraConfig((prev) => ({ ...prev, aspectPreset: preset }))
                }
                className={`rounded py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  cameraConfig.aspectPreset === preset
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {preset === 'native' ? 'Nativo' : preset}
              </button>
            ))}
          </div>
        </div>

        {/* Size */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Escala en pantalla</span>
            <span className="font-mono tabular-nums text-zinc-200">
              {Math.round(cameraConfig.width * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={65}
            step={1}
            value={Math.round(cameraConfig.width * 100)}
            onChange={(e) =>
              onChangeCameraConfig((prev) => ({
                ...prev,
                width: Number(e.target.value) / 100,
              }))
            }
            className="studio-slider w-full"
          />
        </div>

        {/* Opacity */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Opacidad</span>
            <span className="font-mono tabular-nums text-zinc-200">
              {Math.round(cameraConfig.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            step={1}
            value={Math.round(cameraConfig.opacity * 100)}
            onChange={(e) =>
              onChangeCameraConfig((prev) => ({
                ...prev,
                opacity: Number(e.target.value) / 100,
              }))
            }
            className="studio-slider w-full"
          />
        </div>

        {/* Quick positions */}
        <div className="space-y-1.5">
          <span className="block text-xs text-zinc-400">Alineación rápida</span>
          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { id: 'tl', label: 'Sup. I' },
                { id: 'tr', label: 'Sup. D' },
                { id: 'center', label: 'Centro' },
                { id: 'bl', label: 'Inf. I' },
                { id: 'br', label: 'Inf. D' },
              ] as const
            ).map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => snapToCorner(pos.id)}
                className="rounded border border-white/10 bg-white/[0.03] py-1.5 text-[11px] text-zinc-300 hover:bg-white/10 whitespace-nowrap"
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>

        {/* Border thickness & color */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-400">Borde de máscara</span>
            <span className="font-mono tabular-nums text-zinc-200">
              {cameraConfig.borderWidth} px
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={cameraConfig.borderWidth}
            onChange={(e) =>
              onChangeCameraConfig((prev) => ({
                ...prev,
                borderWidth: Number(e.target.value),
              }))
            }
            className="studio-slider w-full"
          />
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              {BORDER_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({ ...prev, borderColor: col }))
                  }
                  aria-label={`Color de borde ${col}`}
                  className={`h-5 w-5 rounded-full border transition-transform ${
                    cameraConfig.borderColor === col
                      ? 'scale-110 border-rose-400 ring-1 ring-rose-400'
                      : 'border-white/20'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeCameraConfig((prev) => ({ ...prev, shadow: !prev.shadow }))
              }
              className={`rounded px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                cameraConfig.shadow
                  ? 'border-white/25 bg-white/10 text-zinc-100'
                  : 'border-white/10 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Sombra
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

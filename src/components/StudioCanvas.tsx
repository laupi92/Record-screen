import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Monitor, AppWindow, Globe, Move, Crop, Check, CameraOff, ExternalLink } from 'lucide-react';
import type {
  CameraOverlayConfig,
  CaptureMode,
  CropAspectPreset,
  CropRect,
  RecordingQuality,
  RecordingState,
} from '../types/studio';
import { traceCameraMaskPath } from '../utils/cameraMasks';

interface StudioCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  screenStream: MediaStream | null;
  cameraStream: MediaStream | null;
  captureMode: CaptureMode;
  cropRect: CropRect;
  cropAspect: CropAspectPreset;
  isEditingCrop: boolean;
  onChangeCropRect: (rect: CropRect) => void;
  onFinishEditCrop: () => void;
  cameraConfig: CameraOverlayConfig;
  onChangeCameraConfig: (updater: (prev: CameraOverlayConfig) => CameraOverlayConfig) => void;
  recordingQuality: RecordingQuality;
  recordingState: RecordingState;
  countdownValue: number;
  screenError: string | null;
  isDisplayCaptureBlockedByPolicy: boolean;
  onRequestScreenCapture: (modeOverride?: CaptureMode) => void;
  onRequestCameraPermission: () => void;
}

function getBaseDimensions(quality: RecordingQuality): { width: number; height: number; fps: number } {
  switch (quality) {
    case '4k30':
      return { width: 3840, height: 2160, fps: 30 };
    case '1080p30':
      return { width: 1920, height: 1080, fps: 30 };
    case '720p60':
      return { width: 1280, height: 720, fps: 60 };
    case '1080p60':
    default:
      return { width: 1920, height: 1080, fps: 60 };
  }
}

function ensureEven(n: number): number {
  const rounded = Math.round(n);
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

function getCameraAspectRatio(
  preset: CameraOverlayConfig['aspectPreset'],
  videoWidth: number,
  videoHeight: number
): number {
  if (preset === '1:1') return 1;
  if (preset === '4:3') return 4 / 3;
  if (preset === '16:9') return 16 / 9;
  if (videoWidth > 0 && videoHeight > 0) return videoWidth / videoHeight;
  return 4 / 3;
}

function getCropAspectNumeric(preset: CropAspectPreset): number | null {
  switch (preset) {
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    case '4:3':
      return 4 / 3;
    case '1:1':
      return 1;
    default:
      return null;
  }
}

export const StudioCanvas: React.FC<StudioCanvasProps> = ({
  canvasRef,
  screenStream,
  cameraStream,
  captureMode,
  cropRect,
  cropAspect,
  isEditingCrop,
  onChangeCropRect,
  onFinishEditCrop,
  cameraConfig,
  onChangeCameraConfig,
  recordingQuality,
  recordingState,
  countdownValue,
  screenError,
  isDisplayCaptureBlockedByPolicy,
  onRequestScreenCapture,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  const [screenNaturalSize, setScreenNaturalSize] = useState({ width: 1920, height: 1080 });
  const [cameraNaturalSize, setCameraNaturalSize] = useState({ width: 1280, height: 720 });
  const [isHoveringCam, setIsHoveringCam] = useState(false);
  const [snapGuides, setSnapGuides] = useState<{ vCenter: boolean; hCenter: boolean }>({
    vCenter: false,
    hCenter: false,
  });

  // Refs for latest state inside render loop without restarting worker
  const latestPropsRef = useRef({
    screenStream,
    cameraStream,
    captureMode,
    cropRect,
    isEditingCrop,
    cameraConfig,
    recordingQuality,
  });

  useEffect(() => {
    latestPropsRef.current = {
      screenStream,
      cameraStream,
      captureMode,
      cropRect,
      isEditingCrop,
      cameraConfig,
      recordingQuality,
    };
  }, [
    screenStream,
    cameraStream,
    captureMode,
    cropRect,
    isEditingCrop,
    cameraConfig,
    recordingQuality,
  ]);

  // Bind screen stream to hidden video element
  useEffect(() => {
    const vid = screenVideoRef.current;
    if (!vid) return;
    if (screenStream) {
      vid.srcObject = screenStream;
      vid.play().catch(() => {});
      const handleMeta = () => {
        if (vid.videoWidth && vid.videoHeight) {
          setScreenNaturalSize({ width: vid.videoWidth, height: vid.videoHeight });
        }
      };
      vid.addEventListener('loadedmetadata', handleMeta);
      vid.addEventListener('resize', handleMeta);
      return () => {
        vid.removeEventListener('loadedmetadata', handleMeta);
        vid.removeEventListener('resize', handleMeta);
      };
    } else {
      vid.srcObject = null;
    }
  }, [screenStream]);

  // Bind camera stream to hidden video element
  useEffect(() => {
    const vid = cameraVideoRef.current;
    if (!vid) return;
    if (cameraStream) {
      vid.srcObject = cameraStream;
      vid.play().catch(() => {});
      const handleMeta = () => {
        if (vid.videoWidth && vid.videoHeight) {
          setCameraNaturalSize({ width: vid.videoWidth, height: vid.videoHeight });
        }
      };
      vid.addEventListener('loadedmetadata', handleMeta);
      vid.addEventListener('resize', handleMeta);
      return () => {
        vid.removeEventListener('loadedmetadata', handleMeta);
        vid.removeEventListener('resize', handleMeta);
      };
    } else {
      vid.srcObject = null;
    }
  }, [cameraStream]);

  // Compute output canvas dimensions
  const canvasDimensions = useMemo(() => {
    const base = getBaseDimensions(recordingQuality);

    if (captureMode === 'custom' && screenStream && !isEditingCrop) {
      const srcW = screenNaturalSize.width * cropRect.width;
      const srcH = screenNaturalSize.height * cropRect.height;
      if (srcW > 0 && srcH > 0) {
        const aspect = srcW / srcH;
        const maxLongEdge = base.width;
        let outW: number;
        let outH: number;
        if (aspect >= 1) {
          outW = Math.min(maxLongEdge, Math.max(640, ensureEven(maxLongEdge)));
          outH = ensureEven(outW / aspect);
        } else {
          outH = Math.min(base.height, Math.max(640, ensureEven(base.height)));
          outW = ensureEven(outH * aspect);
        }
        return { width: ensureEven(outW), height: ensureEven(outH), fps: base.fps };
      }
    }

    if (screenStream && isEditingCrop) {
      const srcW = screenNaturalSize.width;
      const srcH = screenNaturalSize.height;
      const aspect = srcW / srcH;
      const outW = base.width;
      const outH = ensureEven(outW / aspect);
      return { width: outW, height: outH, fps: base.fps };
    }

    return base;
  }, [recordingQuality, captureMode, screenStream, isEditingCrop, screenNaturalSize, cropRect]);

  // Keep canvas width/height synced
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== canvasDimensions.width || canvas.height !== canvasDimensions.height) {
      canvas.width = canvasDimensions.width;
      canvas.height = canvasDimensions.height;
    }
  }, [canvasRef, canvasDimensions]);

  // Real-time 2D compositor draw function
  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const {
      screenStream: activeScreen,
      cameraStream: activeCam,
      captureMode: mode,
      cropRect: crop,
      isEditingCrop: editingCrop,
      cameraConfig: camCfg,
    } = latestPropsRef.current;

    const W = canvas.width;
    const H = canvas.height;

    // 1. Background fill
    ctx.fillStyle = '#0B0C0F';
    ctx.fillRect(0, 0, W, H);

    const screenVid = screenVideoRef.current;
    const hasScreenFrame =
      activeScreen && screenVid && screenVid.readyState >= 2 && screenVid.videoWidth > 0;

    if (hasScreenFrame && screenVid) {
      const vw = screenVid.videoWidth;
      const vh = screenVid.videoHeight;

      if (mode === 'custom' && !editingCrop) {
        const sx = Math.max(0, crop.x * vw);
        const sy = Math.max(0, crop.y * vh);
        const sw = Math.max(2, crop.width * vw);
        const sh = Math.max(2, crop.height * vh);

        const scale = Math.min(W / sw, H / sh);
        const dw = sw * scale;
        const dh = sh * scale;
        const dx = (W - dw) / 2;
        const dy = (H - dh) / 2;

        ctx.drawImage(screenVid, sx, sy, sw, sh, dx, dy, dw, dh);
      } else {
        const scale = Math.min(W / vw, H / vh);
        const dw = vw * scale;
        const dh = vh * scale;
        const dx = (W - dw) / 2;
        const dy = (H - dh) / 2;
        ctx.drawImage(screenVid, 0, 0, vw, vh, dx, dy, dw, dh);
      }
    } else {
      // Clean studio standby grid
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1;
      const step = Math.round(W / 24);
      for (let gx = step; gx < W; gx += step) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = step; gy < H; gy += step) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Masked Camera Overlay
    const camVid = cameraVideoRef.current;
    const hasCamFrame = activeCam && camVid && camVid.readyState >= 2 && camVid.videoWidth > 0;

    if (camCfg.enabled && hasCamFrame && camVid && !editingCrop) {
      const camAspect = getCameraAspectRatio(
        camCfg.aspectPreset,
        camVid.videoWidth,
        camVid.videoHeight
      );
      const camW = Math.max(40, camCfg.width * W);
      const camH = Math.max(40, camW / camAspect);
      const camX = Math.max(0, Math.min(W - camW, camCfg.x * W - camW / 2));
      const camY = Math.max(0, Math.min(H - camH, camCfg.y * H - camH / 2));

      ctx.save();
      ctx.globalAlpha = Math.max(0.1, Math.min(1, camCfg.opacity));

      // Optional drop shadow
      if (camCfg.shadow) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = Math.round(W * 0.018);
        ctx.shadowOffsetY = Math.round(W * 0.006);
        traceCameraMaskPath(ctx, camX, camY, camW, camH, camCfg);
        ctx.fillStyle = '#000000';
        ctx.fill();
        ctx.restore();
      }

      // Clip to mask and draw cover-fitted webcam video
      ctx.save();
      traceCameraMaskPath(ctx, camX, camY, camW, camH, camCfg);
      ctx.clip();

      const vw = camVid.videoWidth;
      const vh = camVid.videoHeight;
      const boxAspect = camW / camH;
      const vidAspect = vw / vh;

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;
      if (vidAspect > boxAspect) {
        sw = vh * boxAspect;
        sx = (vw - sw) / 2;
      } else {
        sh = vw / boxAspect;
        sy = (vh - sh) / 2;
      }

      if (camCfg.mirror) {
        ctx.translate(camX + camW, camY);
        ctx.scale(-1, 1);
        ctx.drawImage(camVid, sx, sy, sw, sh, 0, 0, camW, camH);
      } else {
        ctx.drawImage(camVid, sx, sy, sw, sh, camX, camY, camW, camH);
      }
      ctx.restore();

      // Optional mask border
      if (camCfg.borderWidth > 0) {
        const scaledStroke = (camCfg.borderWidth / 1920) * W * 2;
        ctx.save();
        traceCameraMaskPath(ctx, camX, camY, camW, camH, camCfg);
        ctx.strokeStyle = camCfg.borderColor;
        ctx.lineWidth = Math.max(1.5, scaledStroke);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }, [canvasRef]);

  // Background-safe dual render loop (Worker timer keeps FPS alive when browser tab is hidden)
  useEffect(() => {
    const fps = canvasDimensions.fps;
    const workerCode = `
      let id = null;
      self.onmessage = function(e) {
        if (e.data.cmd === 'start') {
          if (id) clearInterval(id);
          id = setInterval(() => self.postMessage('tick'), e.data.interval);
        } else if (e.data.cmd === 'stop') {
          if (id) clearInterval(id);
          id = null;
        }
      };
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);

    let rafId = 0;
    let running = true;

    const rafLoop = () => {
      if (!running) return;
      if (!document.hidden) {
        drawFrame();
      }
      rafId = requestAnimationFrame(rafLoop);
    };

    worker.onmessage = () => {
      if (document.hidden) {
        drawFrame();
      }
    };

    worker.postMessage({ cmd: 'start', interval: Math.round(1000 / fps) });
    rafId = requestAnimationFrame(rafLoop);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      worker.postMessage({ cmd: 'stop' });
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
    };
  }, [canvasDimensions.fps, drawFrame]);

  // Calculate camera DOM box in normalized container coordinates (0..1)
  const camBoxNorm = useMemo(() => {
    const aspect = getCameraAspectRatio(
      cameraConfig.aspectPreset,
      cameraNaturalSize.width,
      cameraNaturalSize.height
    );
    const canvasAspect = canvasDimensions.width / canvasDimensions.height;
    const normW = cameraConfig.width;
    const normH = (normW * canvasAspect) / aspect;

    const left = Math.max(0, Math.min(1 - normW, cameraConfig.x - normW / 2));
    const top = Math.max(0, Math.min(1 - normH, cameraConfig.y - normH / 2));

    return { left, top, width: normW, height: normH };
  }, [cameraConfig, cameraNaturalSize, canvasDimensions]);

  // Dragging camera overlay across the canvas
  const handleCamDragStart = (e: React.PointerEvent) => {
    if (isEditingCrop) return;
    e.preventDefault();
    e.stopPropagation();

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initCenterX = camBoxNorm.left + camBoxNorm.width / 2;
    const initCenterY = camBoxNorm.top + camBoxNorm.height / 2;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / rect.width;
      const dy = (ev.clientY - startClientY) / rect.height;

      const halfW = camBoxNorm.width / 2;
      const halfH = camBoxNorm.height / 2;

      let nextX = Math.max(halfW, Math.min(1 - halfW, initCenterX + dx));
      let nextY = Math.max(halfH, Math.min(1 - halfH, initCenterY + dy));

      const snapThreshold = 0.014;
      const vCenter = Math.abs(nextX - 0.5) < snapThreshold;
      const hCenter = Math.abs(nextY - 0.5) < snapThreshold;
      if (vCenter) nextX = 0.5;
      if (hCenter) nextY = 0.5;

      // Safe margin snapping
      const margin = 0.025;
      if (Math.abs(nextX - halfW - margin) < snapThreshold) nextX = halfW + margin;
      if (Math.abs(nextX - (1 - halfW - margin)) < snapThreshold) nextX = 1 - halfW - margin;
      if (Math.abs(nextY - halfH - margin) < snapThreshold) nextY = halfH + margin;
      if (Math.abs(nextY - (1 - halfH - margin)) < snapThreshold) nextY = 1 - halfH - margin;

      setSnapGuides({ vCenter, hCenter });
      onChangeCameraConfig((prev) => ({ ...prev, x: nextX, y: nextY }));
    };

    const onUp = () => {
      setSnapGuides({ vCenter: false, hCenter: false });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Resizing camera overlay via corner handles
  const handleCamResizeStart = (
    e: React.PointerEvent,
    corner: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startClientX = e.clientX;
    const startWidth = cameraConfig.width;
    const dirX = corner === 'ne' || corner === 'se' ? 1 : -1;

    const onMove = (ev: PointerEvent) => {
      const dx = ((ev.clientX - startClientX) / rect.width) * dirX;
      const nextWidth = Math.max(0.1, Math.min(0.68, startWidth + dx * 1.4));
      onChangeCameraConfig((prev) => ({ ...prev, width: nextWidth }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Custom crop region interaction
  const handleCropMoveStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const init = { ...cropRect };

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / rect.width;
      const dy = (ev.clientY - startY) / rect.height;
      onChangeCropRect({
        ...init,
        x: Math.max(0, Math.min(1 - init.width, init.x + dx)),
        y: Math.max(0, Math.min(1 - init.height, init.y + dy)),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCropResizeStart = (
    e: React.PointerEvent,
    handle: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const init = { ...cropRect };
    const lockedAspect = getCropAspectNumeric(cropAspect);
    const screenAspect = screenNaturalSize.width / screenNaturalSize.height;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / rect.width;
      const dy = (ev.clientY - startY) / rect.height;

      let nextX = init.x;
      let nextY = init.y;
      let nextW = init.width;
      let nextH = init.height;

      if (handle === 'se') {
        nextW = Math.max(0.12, Math.min(1 - init.x, init.width + dx));
        nextH = lockedAspect
          ? (nextW * screenAspect) / lockedAspect
          : Math.max(0.12, Math.min(1 - init.y, init.height + dy));
      } else if (handle === 'sw') {
        const right = init.x + init.width;
        nextW = Math.max(0.12, Math.min(right, init.width - dx));
        nextX = right - nextW;
        nextH = lockedAspect
          ? (nextW * screenAspect) / lockedAspect
          : Math.max(0.12, Math.min(1 - init.y, init.height + dy));
      } else if (handle === 'ne') {
        const bottom = init.y + init.height;
        nextW = Math.max(0.12, Math.min(1 - init.x, init.width + dx));
        nextH = lockedAspect
          ? (nextW * screenAspect) / lockedAspect
          : Math.max(0.12, Math.min(bottom, init.height - dy));
        nextY = bottom - nextH;
      } else if (handle === 'nw') {
        const right = init.x + init.width;
        const bottom = init.y + init.height;
        nextW = Math.max(0.12, Math.min(right, init.width - dx));
        nextX = right - nextW;
        nextH = lockedAspect
          ? (nextW * screenAspect) / lockedAspect
          : Math.max(0.12, Math.min(bottom, init.height - dy));
        nextY = bottom - nextH;
      }

      // Clamp within frame
      if (nextY < 0) {
        nextY = 0;
        if (lockedAspect) {
          nextH = Math.min(1, nextH);
          nextW = (nextH * lockedAspect) / screenAspect;
        }
      }
      if (nextY + nextH > 1) {
        nextH = 1 - nextY;
        if (lockedAspect) {
          nextW = (nextH * lockedAspect) / screenAspect;
        }
      }

      onChangeCropRect({ x: nextX, y: nextY, width: nextW, height: nextH });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const croppedPixelW = ensureEven(screenNaturalSize.width * cropRect.width);
  const croppedPixelH = ensureEven(screenNaturalSize.height * cropRect.height);

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#08090C] p-4 lg:p-6">
      {/* Hidden source video elements */}
      <video ref={screenVideoRef} className="hidden" autoPlay playsInline muted />
      <video ref={cameraVideoRef} className="hidden" autoPlay playsInline muted />

      {/* Stage Canvas Container */}
      <div
        ref={containerRef}
        className="relative max-h-full max-w-full overflow-hidden rounded-lg border border-white/10 bg-[#0B0C0F] shadow-2xl"
        style={{
          aspectRatio: `${canvasDimensions.width} / ${canvasDimensions.height}`,
          width:
            canvasDimensions.width >= canvasDimensions.height
              ? 'min(100%, calc((100vh - 210px) * ' +
                (canvasDimensions.width / canvasDimensions.height).toFixed(4) +
                '))'
              : 'auto',
          height:
            canvasDimensions.width < canvasDimensions.height
              ? 'min(100%, calc(100vh - 210px))'
              : 'auto',
        }}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />

        {/* Empty Standby Prompt when no screen stream selected */}
        {!screenStream && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="pointer-events-auto flex max-w-lg flex-col items-center gap-4 rounded-xl border border-white/10 bg-[#13151B]/92 px-6 py-6 backdrop-blur-md">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-200">
                <Monitor className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-zinc-100">
                  Elige qué quieres grabar
                </h2>
                <p className="text-sm leading-relaxed text-zinc-400">
                  Selecciona pantalla completa, una ventana, una pestaña o define un área
                  personalizada para recortar.
                </p>
              </div>

              {isDisplayCaptureBlockedByPolicy ? (
                <div className="w-full space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-left">
                  <p className="text-xs leading-relaxed text-amber-200">
                    El visor integrado bloquea la captura de pantalla del navegador por política del
                    iframe. Abre el estudio en una pestaña independiente para elegir pantalla,
                    ventana o área personalizada.
                  </p>
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir estudio en pestaña nueva
                  </a>
                </div>
              ) : (
                <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => onRequestScreenCapture('screen')}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/30 hover:bg-white/10 whitespace-nowrap"
                  >
                    <Monitor className="h-4 w-4 text-zinc-300" />
                    <span>Pantalla</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestScreenCapture('window')}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/30 hover:bg-white/10 whitespace-nowrap"
                  >
                    <AppWindow className="h-4 w-4 text-zinc-300" />
                    <span>Ventana</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestScreenCapture('tab')}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/30 hover:bg-white/10 whitespace-nowrap"
                  >
                    <Globe className="h-4 w-4 text-zinc-300" />
                    <span>Pestaña</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestScreenCapture('custom')}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-2.5 text-xs font-medium text-rose-100 transition-colors hover:bg-rose-500/20 whitespace-nowrap"
                  >
                    <Crop className="h-4 w-4 text-rose-300" />
                    <span>Área</span>
                  </button>
                </div>
              )}

              {screenError && !isDisplayCaptureBlockedByPolicy && (
                <p className="text-xs text-rose-300">{screenError}</p>
              )}
            </div>
          </div>
        )}

        {/* Snap center hairlines when dragging camera */}
        {snapGuides.vCenter && (
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-rose-400/70" />
        )}
        {snapGuides.hCenter && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-rose-400/70" />
        )}

        {/* Interactive Camera Drag & Resize Overlay (not baked into canvas) */}
        {cameraConfig.enabled && !isEditingCrop && (
          <div
            onPointerEnter={() => setIsHoveringCam(true)}
            onPointerLeave={() => setIsHoveringCam(false)}
            onPointerDown={handleCamDragStart}
            style={{
              left: `${camBoxNorm.left * 100}%`,
              top: `${camBoxNorm.top * 100}%`,
              width: `${camBoxNorm.width * 100}%`,
              height: `${camBoxNorm.height * 100}%`,
            }}
            className={`group absolute cursor-grab active:cursor-grabbing select-none rounded transition-shadow ${
              isHoveringCam || !cameraStream
                ? 'ring-1 ring-white/50 bg-white/[0.02]'
                : 'ring-1 ring-transparent hover:ring-white/40'
            }`}
            title="Arrastra para mover la cámara"
          >
            {/* Placeholder notice inside box if camera permission/stream not active yet */}
            {!cameraStream && (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/25 bg-[#13151B]/80 p-2 text-center">
                <CameraOff className="h-4 w-4 text-zinc-400" />
                <span className="text-[11px] font-medium text-zinc-300">Cámara sin señal</span>
              </div>
            )}

            {/* Quick floating metric chip only on hover */}
            <div
              className={`pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded bg-[#13151B]/95 px-2 py-0.5 text-[11px] font-mono tabular-nums text-zinc-200 border border-white/10 whitespace-nowrap transition-opacity duration-150 ${
                isHoveringCam ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <Move className="h-3 w-3 text-zinc-400" />
              <span>{Math.round(cameraConfig.width * 100)}%</span>
              <span className="text-zinc-500">·</span>
              <span>{Math.round(cameraConfig.opacity * 100)}% op.</span>
            </div>

            {/* 4 Corner Resize Handles */}
            {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
              const posClass =
                corner === 'nw'
                  ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                  : corner === 'ne'
                    ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                    : corner === 'sw'
                      ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                      : '-bottom-1.5 -right-1.5 cursor-nwse-resize';

              return (
                <div
                  key={corner}
                  onPointerDown={(e) => handleCamResizeStart(e, corner)}
                  className={`absolute h-3 w-3 rounded-sm border border-zinc-950 bg-white shadow transition-opacity duration-150 ${posClass} ${
                    isHoveringCam ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Custom Crop Area Interactive Overlay */}
        {isEditingCrop && screenStream && (
          <div className="absolute inset-0">
            {/* Dimmed outer areas around the crop box */}
            <div
              className="pointer-events-none absolute inset-0 bg-black/65"
              style={{
                clipPath: `polygon(
                  0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%,
                  ${cropRect.x * 100}% ${cropRect.y * 100}%,
                  ${cropRect.x * 100}% ${(cropRect.y + cropRect.height) * 100}%,
                  ${(cropRect.x + cropRect.width) * 100}% ${(cropRect.y + cropRect.height) * 100}%,
                  ${(cropRect.x + cropRect.width) * 100}% ${cropRect.y * 100}%,
                  ${cropRect.x * 100}% ${cropRect.y * 100}%
                )`,
              }}
            />

            {/* Draggable Crop Box */}
            <div
              onPointerDown={handleCropMoveStart}
              style={{
                left: `${cropRect.x * 100}%`,
                top: `${cropRect.y * 100}%`,
                width: `${cropRect.width * 100}%`,
                height: `${cropRect.height * 100}%`,
              }}
              className="absolute cursor-move border-2 border-rose-500 shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
            >
              {/* Rule of thirds hairline guides */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                <div className="border-r border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-r border-b border-white/20" />
                <div className="border-b border-white/20" />
                <div className="border-r border-white/20" />
                <div className="border-r border-white/20" />
                <div />
              </div>

              {/* Top floating bar showing cropped size & apply CTA */}
              <div className="absolute -top-10 left-0 flex items-center gap-2 rounded-md border border-white/15 bg-[#13151B]/95 px-2.5 py-1 text-xs shadow-lg whitespace-nowrap">
                <Crop className="h-3.5 w-3.5 text-rose-400" />
                <span className="font-mono tabular-nums text-zinc-200">
                  {croppedPixelW} × {croppedPixelH} px
                </span>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onFinishEditCrop}
                  className="ml-1 inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-500"
                >
                  <Check className="h-3 w-3" />
                  Aplicar área
                </button>
              </div>

              {/* Crop 4 corner handles */}
              {(['nw', 'ne', 'sw', 'se'] as const).map((h) => {
                const posClass =
                  h === 'nw'
                    ? '-top-2 -left-2 cursor-nwse-resize'
                    : h === 'ne'
                      ? '-top-2 -right-2 cursor-nesw-resize'
                      : h === 'sw'
                        ? '-bottom-2 -left-2 cursor-nesw-resize'
                        : '-bottom-2 -right-2 cursor-nwse-resize';

                return (
                  <div
                    key={h}
                    onPointerDown={(e) => handleCropResizeStart(e, h)}
                    className={`absolute h-4 w-4 rounded-sm border-2 border-zinc-950 bg-rose-500 ${posClass}`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Recording Countdown Overlay */}
        {recordingState === 'countdown' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-xs">
            <div className="flex flex-col items-center gap-2">
              <span className="font-display text-7xl font-bold tabular-nums text-white drop-shadow-lg">
                {countdownValue}
              </span>
              <span className="text-sm font-medium text-zinc-300">Preparando grabación...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

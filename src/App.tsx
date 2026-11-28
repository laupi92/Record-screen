import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Film, Keyboard, Play, Trash2, X } from 'lucide-react';
import { CameraControlsPanel } from './components/CameraControlsPanel';
import { CaptureAudioPanel } from './components/CaptureAudioPanel';
import { ExportStudioModal } from './components/ExportStudioModal';
import { StudioCanvas } from './components/StudioCanvas';
import { TransportBar } from './components/TransportBar';
import { useAudioMixer } from './hooks/useAudioMixer';
import { useMediaDevices } from './hooks/useMediaDevices';
import type {
  AudioConfig,
  CameraOverlayConfig,
  CaptureMode,
  CropAspectPreset,
  CropRect,
  RecordedClip,
  RecordingQuality,
  RecordingState,
} from './types/studio';
import { DEFAULT_CUSTOM_POLYGON } from './utils/cameraMasks';
import { formatBytes, formatTimecode } from './utils/videoExporter';

const DEFAULT_CAMERA_CONFIG: CameraOverlayConfig = {
  enabled: true,
  deviceId: '',
  x: 0.85,
  y: 0.78,
  width: 0.22,
  aspectPreset: '1:1',
  opacity: 1,
  maskShape: 'circle',
  cornerRadius: 22,
  polygonSides: 6,
  polygonRotation: 0,
  polygonRoundness: 8,
  starInnerRadius: 0.48,
  customVertices: DEFAULT_CUSTOM_POLYGON,
  mirror: true,
  borderWidth: 3,
  borderColor: '#FFFFFF',
  shadow: true,
};

const DEFAULT_CROP_RECT: CropRect = {
  x: 0.12,
  y: 0.12,
  width: 0.76,
  height: 0.76,
};

function selectBestRecorderMimeType(hasAudio: boolean): string {
  const candidates = hasAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
      ]
    : [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4;codecs=avc1',
        'video/mp4',
      ];

  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return 'video/webm';
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const activeStartTimestampRef = useRef<number>(0);
  const accumulatedMsRef = useRef<number>(0);

  const { cameras, microphones, refreshDevices } = useMediaDevices();

  // Active streams
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const [cameraPermissionError, setCameraPermissionError] = useState<string | null>(null);
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [isDisplayCaptureBlockedByPolicy, setIsDisplayCaptureBlockedByPolicy] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as unknown as {
      permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
      featurePolicy?: { allowsFeature?: (feature: string) => boolean };
    };
    if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
      return !doc.permissionsPolicy.allowsFeature('display-capture');
    }
    if (typeof doc.featurePolicy?.allowsFeature === 'function') {
      return !doc.featurePolicy.allowsFeature('display-capture');
    }
    return false;
  });

  // Studio configuration
  const [captureMode, setCaptureMode] = useState<CaptureMode>('screen');
  const [cropRect, setCropRect] = useState<CropRect>(DEFAULT_CROP_RECT);
  const [cropAspect, setCropAspect] = useState<CropAspectPreset>('free');
  const [isEditingCrop, setIsEditingCrop] = useState(false);

  const [cameraConfig, setCameraConfig] = useState<CameraOverlayConfig>(DEFAULT_CAMERA_CONFIG);
  const [audioConfig, setAudioConfig] = useState<AudioConfig>({
    micDeviceId: '',
    micEnabled: true,
    micVolume: 1,
    systemAudioEnabled: true,
    systemVolume: 1,
  });

  const [recordingQuality, setRecordingQuality] = useState<RecordingQuality>('1080p60');
  const [countdownSeconds, setCountdownSeconds] = useState<0 | 3 | 5>(3);
  const [countdownValue, setCountdownValue] = useState<number>(0);
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  // Workspace view & recordings
  const [activeTab, setActiveTab] = useState<'studio' | 'library'>('studio');
  const [mobilePanel, setMobilePanel] = useState<'canvas' | 'capture' | 'camera'>('canvas');
  const [clips, setClips] = useState<RecordedClip[]>([]);
  const [exportingClip, setExportingClip] = useState<RecordedClip | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const {
    micLevel,
    systemLevel,
    hasSystemAudioTrack,
    getMixedAudioStream,
    resumeAudioContext,
  } = useAudioMixer(micStream, screenStream, audioConfig);

  // Initialize default camera stream when enabled
  const startCameraStream = useCallback(
    async (preferredDeviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraPermissionError('Tu navegador no admite captura de cámara.');
        return;
      }

      setCameraPermissionError(null);
      try {
        const videoConstraints: MediaTrackConstraints = preferredDeviceId
          ? {
              deviceId: { exact: preferredDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        setCameraStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });

        const trackDeviceId = stream.getVideoTracks()[0]?.getSettings()?.deviceId;
        if (trackDeviceId) {
          setCameraConfig((prev) => ({ ...prev, deviceId: trackDeviceId }));
        }
        await refreshDevices();
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado en el navegador.'
            : 'No se pudo acceder a la cámara seleccionada.';
        setCameraPermissionError(msg);
      }
    },
    [refreshDevices]
  );

  // Initialize microphone stream
  const startMicStream = useCallback(
    async (preferredDeviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicPermissionError('Tu navegador no admite captura de micrófono.');
        return;
      }

      setMicPermissionError(null);
      try {
        const audioConstraints: MediaTrackConstraints = preferredDeviceId
          ? {
              deviceId: { exact: preferredDeviceId },
              echoCancellation: true,
              noiseSuppression: true,
            }
          : {
              echoCancellation: true,
              noiseSuppression: true,
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });

        setMicStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });

        const trackDeviceId = stream.getAudioTracks()[0]?.getSettings()?.deviceId;
        if (trackDeviceId) {
          setAudioConfig((prev) => ({ ...prev, micDeviceId: trackDeviceId }));
        }
        await refreshDevices();
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Permiso de micrófono denegado.'
            : 'No se pudo conectar el micrófono.';
        setMicPermissionError(msg);
      }
    },
    [refreshDevices]
  );

  // Request camera & microphone on initial mount (gracefully handles rejection)
  useEffect(() => {
    startCameraStream();
    startMicStream();
  }, [startCameraStream, startMicStream]);

  // Cleanup all streams & object URLs on unmount
  useEffect(() => {
    return () => {
      cameraStream?.getTracks().forEach((t) => t.stop());
      micStream?.getTracks().forEach((t) => t.stop());
      screenStream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopScreenCapture = useCallback(() => {
    setScreenStream((prev) => {
      prev?.getTracks().forEach((t) => t.stop());
      return null;
    });
    setIsEditingCrop(false);
  }, []);

  const stopRecording = useCallback(() => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      setRecordingState('idle');
    }
  }, []);

  const requestScreenCapture = useCallback(
    async (modeOverride?: CaptureMode) => {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setScreenError('Tu navegador no admite captura de pantalla.');
        return;
      }

      setScreenError(null);
      const effectiveMode = modeOverride ?? captureMode;
      const surfaceHint =
        effectiveMode === 'window'
          ? 'window'
          : effectiveMode === 'tab'
            ? 'browser'
            : effectiveMode === 'screen'
              ? 'monitor'
              : undefined;

      try {
        // Call getDisplayMedia synchronously in user gesture before any await
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: surfaceHint ? ({ displaySurface: surfaceHint } as MediaTrackConstraints) : true,
            audio: true,
          });
        } catch (firstErr) {
          const errName = firstErr instanceof Error ? firstErr.name : '';
          const errMsg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
          if (errMsg.includes('permissions policy') || errMsg.includes('disallowed')) {
            throw firstErr;
          }
          if (errName === 'OverconstrainedError' || errName === 'TypeError') {
            try {
              stream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: true,
              });
            } catch {
              stream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: false,
              });
            }
          } else {
            throw firstErr;
          }
        }

        setIsDisplayCaptureBlockedByPolicy(false);
        resumeAudioContext().catch(() => {});

        setScreenStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.addEventListener('ended', () => {
            setScreenStream(null);
            setIsEditingCrop(false);
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
              stopRecording();
            }
          });
        }

        if (effectiveMode === 'custom') {
          setIsEditingCrop(true);
        } else {
          setIsEditingCrop(false);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        const name = err instanceof Error ? err.name : '';
        if (msg.includes('permissions policy') || msg.includes('disallowed')) {
          setIsDisplayCaptureBlockedByPolicy(true);
          setScreenError(
            'El visor integrado bloquea la captura de pantalla. Ábrelo en una pestaña nueva.'
          );
        } else if (name === 'AbortError') {
          // User closed picker cleanly
        } else if (name === 'NotAllowedError') {
          setScreenError(
            'Captura cancelada o sin permiso del sistema. Vuelve a intentarlo y selecciona una pantalla, ventana o pestaña.'
          );
        } else {
          setScreenError(
            err instanceof Error && err.message
              ? `No se pudo iniciar la captura: ${err.message}`
              : 'No se pudo iniciar la captura de pantalla.'
          );
        }
      }
    },
    [captureMode, resumeAudioContext, stopRecording]
  );

  const handleSelectCaptureMode = (mode: CaptureMode) => {
    setCaptureMode(mode);
    if (mode === 'custom') {
      if (screenStream) {
        setIsEditingCrop(true);
      } else {
        requestScreenCapture('custom');
      }
    } else {
      setIsEditingCrop(false);
      requestScreenCapture(mode);
    }
  };

  const handleChangeCropAspect = (aspect: CropAspectPreset) => {
    setCropAspect(aspect);
    if (aspect === 'free') return;

    const ratioMap: Record<Exclude<CropAspectPreset, 'free'>, number> = {
      '16:9': 16 / 9,
      '9:16': 9 / 16,
      '4:3': 4 / 3,
      '1:1': 1,
    };
    const target = ratioMap[aspect];
    const screenRatio = 16 / 9;

    setCropRect((prev) => {
      let nextW = prev.width;
      let nextH = (nextW * screenRatio) / target;
      if (nextH > 0.9) {
        nextH = 0.85;
        nextW = (nextH * target) / screenRatio;
      }
      return {
        x: Math.max(0, Math.min(1 - nextW, prev.x)),
        y: Math.max(0, Math.min(1 - nextH, prev.y)),
        width: nextW,
        height: nextH,
      };
    });
  };

  const handleToggleCameraEnabled = async () => {
    const nextEnabled = !cameraConfig.enabled;
    setCameraConfig((prev) => ({ ...prev, enabled: nextEnabled }));
    if (nextEnabled && !cameraStream) {
      await startCameraStream(cameraConfig.deviceId || undefined);
    }
  };

  const beginActualRecording = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    await resumeAudioContext();
    setIsEditingCrop(false);

    const fps = recordingQuality === '1080p60' || recordingQuality === '720p60' ? 60 : 30;
    const canvasStream = canvas.captureStream(fps);
    const mixedAudio = getMixedAudioStream();
    const audioTracks = mixedAudio ? mixedAudio.getAudioTracks() : [];

    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    const hasAudio = audioTracks.length > 0;
    const mimeType = selectBestRecorderMimeType(hasAudio);
    const videoBitsPerSecond =
      recordingQuality === '4k30'
        ? 14_000_000
        : recordingQuality === '1080p60'
          ? 8_500_000
          : 5_500_000;

    recordedChunksRef.current = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond,
    });

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }

      const finalDurationMs =
        accumulatedMsRef.current +
        (activeStartTimestampRef.current > 0
          ? Date.now() - activeStartTimestampRef.current
          : 0);

      const finalBlob = new Blob(recordedChunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(finalBlob);
      const now = Date.now();
      const timestampLabel = new Date(now).toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const newClip: RecordedClip = {
        id: `clip_${now}`,
        name: `Grabación ${timestampLabel}`,
        blob: finalBlob,
        url,
        mimeType,
        durationMs: Math.max(1000, finalDurationMs),
        width: canvas.width,
        height: canvas.height,
        createdAt: now,
        sizeBytes: finalBlob.size,
        hasAudio,
      };

      setClips((prev) => [newClip, ...prev]);
      setExportingClip(newClip);
      setRecordingState('idle');
      setElapsedMs(0);
      accumulatedMsRef.current = 0;
      activeStartTimestampRef.current = 0;
    };

    recorderRef.current = recorder;
    accumulatedMsRef.current = 0;
    activeStartTimestampRef.current = Date.now();
    setElapsedMs(0);

    recorder.start(500);
    setRecordingState('recording');

    timerIntervalRef.current = window.setInterval(() => {
      setElapsedMs(
        accumulatedMsRef.current +
          (activeStartTimestampRef.current > 0
            ? Date.now() - activeStartTimestampRef.current
            : 0)
      );
    }, 200);
  }, [getMixedAudioStream, recordingQuality, resumeAudioContext]);

  const handleStartRecording = useCallback(async () => {
    if (recordingState !== 'idle') return;
    await resumeAudioContext();

    if (countdownSeconds === 0) {
      beginActualRecording();
      return;
    }

    setRecordingState('countdown');
    setCountdownValue(countdownSeconds);

    let remaining = countdownSeconds;
    const cdInterval = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(cdInterval);
        beginActualRecording();
      } else {
        setCountdownValue(remaining);
      }
    }, 1000);
  }, [recordingState, countdownSeconds, resumeAudioContext, beginActualRecording]);

  const handlePauseRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;
    recorder.pause();
    accumulatedMsRef.current += Date.now() - activeStartTimestampRef.current;
    activeStartTimestampRef.current = 0;
    setElapsedMs(accumulatedMsRef.current);
    setRecordingState('paused');
  }, []);

  const handleResumeRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== 'paused') return;
    recorder.resume();
    activeStartTimestampRef.current = Date.now();
    setRecordingState('recording');
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }

      if (e.key.toLowerCase() === 'r' && recordingState === 'idle') {
        e.preventDefault();
        handleStartRecording();
      } else if (e.key.toLowerCase() === 'p') {
        if (recordingState === 'recording') {
          e.preventDefault();
          handlePauseRecording();
        } else if (recordingState === 'paused') {
          e.preventDefault();
          handleResumeRecording();
        }
      } else if (e.key.toLowerCase() === 's' && (recordingState === 'recording' || recordingState === 'paused')) {
        e.preventDefault();
        stopRecording();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    recordingState,
    handleStartRecording,
    handlePauseRecording,
    handleResumeRecording,
    stopRecording,
  ]);

  const handleRenameClip = (id: string, name: string) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
    setExportingClip((prev) => (prev && prev.id === id ? { ...prev, name } : prev));
  };

  const handleDeleteClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((c) => c.id !== id);
    });
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-[#0B0C0F] text-[#F4F4F6]">
      {/* Strict 3-Zone Top Bar */}
      <header className="flex items-center justify-between gap-8 border-b border-white/[0.08] bg-[#13151B] px-6 py-3 shrink-0">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('studio')}
          className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Toma Studio
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'studio'
                ? 'text-white underline underline-offset-8 decoration-rose-500 decoration-2'
                : 'hover:text-zinc-200'
            }`}
          >
            Estudio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'library'
                ? 'text-white underline underline-offset-8 decoration-rose-500 decoration-2'
                : 'hover:text-zinc-200'
            }`}
          >
            Tomas ({clips.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (clips.length > 0) setExportingClip(clips[0]);
              else setActiveTab('library');
            }}
            className="hover:text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            Exportar
          </button>
          <button
            type="button"
            onClick={() => setShowShortcuts((s) => !s)}
            className="hover:text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            Atajos
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => requestScreenCapture()}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap shrink-0"
          >
            {screenStream ? 'Cambiar pantalla' : 'Elegir pantalla'}
          </button>
        </div>
      </header>

      {/* Screen error notice if any */}
      {screenError && !isDisplayCaptureBlockedByPolicy && (
        <div className="flex items-center justify-between border-b border-rose-500/30 bg-rose-500/10 px-6 py-2 text-xs text-rose-200">
          <span>{screenError}</span>
          <button
            type="button"
            onClick={() => setScreenError(null)}
            className="text-rose-300 hover:text-white"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Main Content */}
      {activeTab === 'studio' ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Mobile Tab Switcher */}
          <div className="grid grid-cols-3 border-b border-white/[0.08] bg-[#13151B] lg:hidden">
            {(
              [
                { id: 'canvas', label: 'Lienzo' },
                { id: 'capture', label: 'Fuente y Audio' },
                { id: 'camera', label: 'Cámara y Máscara' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobilePanel(tab.id)}
                className={`py-2.5 text-xs font-medium transition-colors ${
                  mobilePanel === tab.id
                    ? 'border-b-2 border-rose-500 text-white'
                    : 'text-zinc-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Left Sidebar: Capture Source & Audio Mixer */}
          <aside
            className={`w-full overflow-y-auto border-white/[0.08] bg-[#13151B] lg:block lg:w-[296px] lg:border-r lg:shrink-0 ${
              mobilePanel === 'capture' ? 'block flex-1' : 'hidden'
            }`}
          >
            <CaptureAudioPanel
              captureMode={captureMode}
              screenStream={screenStream}
              screenError={screenError}
              isDisplayCaptureBlockedByPolicy={isDisplayCaptureBlockedByPolicy}
              cropAspect={cropAspect}
              isEditingCrop={isEditingCrop}
              onSelectCaptureMode={handleSelectCaptureMode}
              onRequestScreenCapture={requestScreenCapture}
              onStopScreenCapture={stopScreenCapture}
              onChangeCropAspect={handleChangeCropAspect}
              onToggleEditCrop={() => setIsEditingCrop((v) => !v)}
              onResetCrop={() => {
                setCropAspect('free');
                setCropRect(DEFAULT_CROP_RECT);
              }}
              microphones={microphones}
              audioConfig={audioConfig}
              micLevel={micLevel}
              systemLevel={systemLevel}
              hasSystemAudioTrack={hasSystemAudioTrack}
              micPermissionError={micPermissionError}
              onChangeAudioConfig={setAudioConfig}
              onSelectMicDevice={(deviceId) => {
                setAudioConfig((prev) => ({ ...prev, micDeviceId: deviceId }));
                startMicStream(deviceId);
              }}
              recordingQuality={recordingQuality}
              onChangeRecordingQuality={setRecordingQuality}
              countdownSeconds={countdownSeconds}
              onChangeCountdownSeconds={setCountdownSeconds}
            />
          </aside>

          {/* Center Viewport: Live Canvas + Transport Bar */}
          <main
            className={`flex min-w-0 flex-1 flex-col ${
              mobilePanel === 'canvas' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <StudioCanvas
              canvasRef={canvasRef}
              screenStream={screenStream}
              cameraStream={cameraStream}
              captureMode={captureMode}
              cropRect={cropRect}
              cropAspect={cropAspect}
              isEditingCrop={isEditingCrop}
              onChangeCropRect={setCropRect}
              onFinishEditCrop={() => setIsEditingCrop(false)}
              cameraConfig={cameraConfig}
              onChangeCameraConfig={setCameraConfig}
              recordingQuality={recordingQuality}
              recordingState={recordingState}
              countdownValue={countdownValue}
              screenError={screenError}
              isDisplayCaptureBlockedByPolicy={isDisplayCaptureBlockedByPolicy}
              onRequestScreenCapture={requestScreenCapture}
              onRequestCameraPermission={() => startCameraStream()}
            />

            <TransportBar
              recordingState={recordingState}
              elapsedMs={elapsedMs}
              cameraEnabled={cameraConfig.enabled}
              micEnabled={audioConfig.micEnabled}
              systemAudioEnabled={audioConfig.systemAudioEnabled}
              hasScreenStream={Boolean(screenStream)}
              onStartRecording={handleStartRecording}
              onPauseRecording={handlePauseRecording}
              onResumeRecording={handleResumeRecording}
              onStopRecording={stopRecording}
              onToggleCamera={handleToggleCameraEnabled}
              onToggleMic={() =>
                setAudioConfig((prev) => ({ ...prev, micEnabled: !prev.micEnabled }))
              }
              onToggleSystemAudio={() =>
                setAudioConfig((prev) => ({
                  ...prev,
                  systemAudioEnabled: !prev.systemAudioEnabled,
                }))
              }
            />
          </main>

          {/* Right Sidebar: Camera Masks, Opacity & Transform */}
          <aside
            className={`w-full overflow-y-auto border-white/[0.08] bg-[#13151B] lg:block lg:w-[310px] lg:border-l lg:shrink-0 ${
              mobilePanel === 'camera' ? 'block flex-1' : 'hidden'
            }`}
          >
            <CameraControlsPanel
              cameras={cameras}
              cameraConfig={cameraConfig}
              cameraPermissionError={cameraPermissionError}
              onChangeCameraConfig={setCameraConfig}
              onSelectCameraDevice={(deviceId) => {
                setCameraConfig((prev) => ({ ...prev, deviceId }));
                startCameraStream(deviceId);
              }}
              onToggleCameraEnabled={handleToggleCameraEnabled}
            />
          </aside>
        </div>
      ) : (
        /* Library View */
        <main className="flex-1 overflow-y-auto p-6 lg:p-10">
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-white">
                  Tomas grabadas
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Previsualiza tus grabaciones y expórtalas en MP4, WebM, MOV, MKV o GIF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('studio')}
                className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10 whitespace-nowrap"
              >
                Volver al estudio
              </button>
            </div>

            {clips.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#13151B] py-16 px-6 text-center">
                <Film className="h-8 w-8 text-zinc-500" />
                <h2 className="mt-3 font-display text-base font-semibold text-zinc-200">
                  Aún no hay grabaciones guardadas
                </h2>
                <p className="mt-1 max-w-sm text-sm text-zinc-400">
                  Graba una pantalla, ventana o área personalizada desde el estudio para ver y
                  exportar tus clips aquí.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('studio')}
                  className="mt-5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Ir al estudio de grabación
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {clips.map((clip) => (
                  <article
                    key={clip.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#13151B]"
                  >
                    <div className="relative aspect-video bg-black">
                      <video
                        src={clip.url}
                        className="h-full w-full object-contain"
                        preload="metadata"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-sm font-semibold text-zinc-100">
                          {clip.name}
                        </h3>
                        <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                          <span>{formatTimecode(clip.durationMs)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {clip.width} × {clip.height}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(clip.sizeBytes)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExportingClip(clip)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Exportar
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportingClip(clip)}
                          title="Reproducir"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 text-zinc-300 hover:bg-white/10"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClip(clip.id)}
                          title="Eliminar toma"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 text-zinc-400 hover:border-rose-500/40 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      {/* Export & Playback Modal */}
      {exportingClip && (
        <ExportStudioModal
          clip={exportingClip}
          onClose={() => setExportingClip(null)}
          onRenameClip={handleRenameClip}
          onDeleteClip={handleDeleteClip}
        />
      )}

      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-white/12 bg-[#13151B] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-zinc-400" />
                <h2 className="font-display text-sm font-semibold text-zinc-100">
                  Atajos de teclado
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-300">Iniciar grabación</span>
                <kbd className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-zinc-200">
                  R
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-300">Pausar / Reanudar</span>
                <kbd className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-zinc-200">
                  P
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-300">Detener grabación</span>
                <kbd className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-zinc-200">
                  S
                </kbd>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React from 'react';
import {
  AppWindow,
  Crop,
  ExternalLink,
  Globe,
  Mic,
  MicOff,
  Monitor,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioConfig,
  CaptureMode,
  CropAspectPreset,
  MediaDeviceOption,
  RecordingQuality,
} from '../types/studio';

interface CaptureAudioPanelProps {
  captureMode: CaptureMode;
  screenStream: MediaStream | null;
  screenError: string | null;
  isDisplayCaptureBlockedByPolicy: boolean;
  cropAspect: CropAspectPreset;
  isEditingCrop: boolean;
  onSelectCaptureMode: (mode: CaptureMode) => void;
  onRequestScreenCapture: (modeOverride?: CaptureMode) => void;
  onStopScreenCapture: () => void;
  onChangeCropAspect: (aspect: CropAspectPreset) => void;
  onToggleEditCrop: () => void;
  onResetCrop: () => void;
  microphones: MediaDeviceOption[];
  audioConfig: AudioConfig;
  micLevel: number;
  systemLevel: number;
  hasSystemAudioTrack: boolean;
  micPermissionError: string | null;
  onChangeAudioConfig: (updater: (prev: AudioConfig) => AudioConfig) => void;
  onSelectMicDevice: (deviceId: string) => void;
  recordingQuality: RecordingQuality;
  onChangeRecordingQuality: (q: RecordingQuality) => void;
  countdownSeconds: 0 | 3 | 5;
  onChangeCountdownSeconds: (s: 0 | 3 | 5) => void;
}

const VuMeter: React.FC<{ level: number; active: boolean }> = ({ level, active }) => {
  const segments = 16;
  const activeCount = active ? Math.round((level / 100) * segments) : 0;

  return (
    <div className="flex h-2 w-full items-center gap-0.5" aria-hidden="true">
      {Array.from({ length: segments }).map((_, idx) => {
        const lit = idx < activeCount;
        let colorClass = 'bg-emerald-500';
        if (idx >= 13) colorClass = 'bg-rose-500';
        else if (idx >= 10) colorClass = 'bg-amber-400';

        return (
          <div
            key={idx}
            className={`h-full flex-1 rounded-[1px] transition-colors duration-75 ${
              lit ? colorClass : 'bg-white/[0.08]'
            }`}
          />
        );
      })}
    </div>
  );
};

export const CaptureAudioPanel: React.FC<CaptureAudioPanelProps> = ({
  captureMode,
  screenStream,
  screenError,
  isDisplayCaptureBlockedByPolicy,
  cropAspect,
  isEditingCrop,
  onSelectCaptureMode,
  onRequestScreenCapture,
  onStopScreenCapture,
  onChangeCropAspect,
  onToggleEditCrop,
  onResetCrop,
  microphones,
  audioConfig,
  micLevel,
  systemLevel,
  hasSystemAudioTrack,
  micPermissionError,
  onChangeAudioConfig,
  onSelectMicDevice,
  recordingQuality,
  onChangeCountdownSeconds,
  countdownSeconds,
  onChangeRecordingQuality,
}) => {
  const screenTrackLabel = screenStream?.getVideoTracks()[0]?.label || '';
  const captureModes: Array<{ id: CaptureMode; label: string; icon: React.ReactNode }> = [
    { id: 'screen', label: 'Pantalla', icon: <Monitor className="h-3.5 w-3.5" /> },
    { id: 'window', label: 'Ventana', icon: <AppWindow className="h-3.5 w-3.5" /> },
    { id: 'tab', label: 'Pestaña', icon: <Globe className="h-3.5 w-3.5" /> },
    { id: 'custom', label: 'Área', icon: <Crop className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="flex flex-col divide-y divide-white/[0.08]">
      {/* Screen Capture Source Section */}
      <section className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-zinc-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">Fuente de vídeo</h3>
          </div>
          {screenStream && (
            <button
              type="button"
              onClick={onStopScreenCapture}
              className="text-xs text-zinc-400 hover:text-rose-400 transition-colors whitespace-nowrap"
            >
              Desconectar
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {captureModes.map((mode) => {
            const active = captureMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelectCaptureMode(mode.id)}
                className={`flex items-center justify-center gap-2 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-rose-500/70 bg-rose-500/12 text-white'
                    : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                }`}
              >
                {mode.icon}
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onRequestScreenCapture()}
          className="w-full rounded-md bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap"
        >
          {screenStream ? 'Cambiar pantalla o ventana' : 'Seleccionar fuente a grabar'}
        </button>

        {screenStream && screenTrackLabel && (
          <p className="truncate text-[11px] text-zinc-400" title={screenTrackLabel}>
            Conectado: <span className="text-zinc-200">{screenTrackLabel}</span>
          </p>
        )}

        {isDisplayCaptureBlockedByPolicy && (
          <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
            <p className="leading-relaxed">
              Este visor integrado bloquea la captura de pantalla. Ábrelo en una pestaña nueva para
              elegir pantalla, ventana o área.
            </p>
            <a
              href={typeof window !== 'undefined' ? window.location.href : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-zinc-100 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-white"
            >
              <ExternalLink className="h-3 w-3" />
              Abrir en pestaña nueva
            </a>
          </div>
        )}

        {screenError && !isDisplayCaptureBlockedByPolicy && (
          <p className="text-xs text-rose-400">{screenError}</p>
        )}

        {/* Custom Area Cropper Controls */}
        {captureMode === 'custom' && (
          <div className="space-y-2.5 rounded-lg border border-white/10 bg-[#0E1015] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-200">Área personalizada</span>
              <button
                type="button"
                onClick={onResetCrop}
                className="text-[11px] text-zinc-400 hover:text-zinc-200"
              >
                Restablecer
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {(['free', '16:9', '9:16', '4:3', '1:1'] as CropAspectPreset[]).map((aspect) => (
                <button
                  key={aspect}
                  type="button"
                  onClick={() => onChangeCropAspect(aspect)}
                  className={`rounded py-1 text-[11px] font-medium border transition-colors ${
                    cropAspect === aspect
                      ? 'border-white/30 bg-white/15 text-white'
                      : 'border-white/10 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {aspect === 'free' ? 'Libre' : aspect}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!screenStream}
              onClick={onToggleEditCrop}
              className={`w-full rounded-md px-3 py-1.5 text-xs font-medium border transition-colors disabled:opacity-40 ${
                isEditingCrop
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
              }`}
            >
              {isEditingCrop ? 'Finalizar edición de área' : 'Ajustar recorte en el lienzo'}
            </button>
          </div>
        )}
      </section>

      {/* Audio Mixer Section */}
      <section className="space-y-4 p-4">
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-zinc-400" />
          <h3 className="font-display text-sm font-semibold text-zinc-100">Mezclador de audio</h3>
        </div>

        {/* Microphone Channel */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-200">Micrófono</span>
            <button
              type="button"
              onClick={() =>
                onChangeAudioConfig((prev) => ({ ...prev, micEnabled: !prev.micEnabled }))
              }
              className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium border transition-colors whitespace-nowrap ${
                audioConfig.micEnabled
                  ? 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              {audioConfig.micEnabled ? (
                <>
                  <Mic className="h-3 w-3" />
                  Activo
                </>
              ) : (
                <>
                  <MicOff className="h-3 w-3" />
                  Silenciado
                </>
              )}
            </button>
          </div>

          <select
            aria-label="Seleccionar fuente de micrófono"
            value={audioConfig.micDeviceId}
            onChange={(e) => onSelectMicDevice(e.target.value)}
            disabled={microphones.length === 0}
            className="w-full rounded-md border border-white/12 bg-[#0E1015] px-2.5 py-2 text-xs text-zinc-200 focus:border-white/30 focus:outline-none disabled:opacity-50"
          >
            {microphones.length === 0 ? (
              <option value="">Sin micrófonos detectados</option>
            ) : (
              microphones.map((mic) => (
                <option key={mic.deviceId} value={mic.deviceId}>
                  {mic.label}
                </option>
              ))
            )}
          </select>

          <VuMeter level={micLevel} active={audioConfig.micEnabled && microphones.length > 0} />

          <div className="flex items-center gap-3">
            <input
              type="range"
              aria-label="Volumen del micrófono"
              min={0}
              max={150}
              step={5}
              value={Math.round(audioConfig.micVolume * 100)}
              onChange={(e) =>
                onChangeAudioConfig((prev) => ({
                  ...prev,
                  micVolume: Number(e.target.value) / 100,
                }))
              }
              className="studio-slider flex-1"
            />
            <span className="w-10 text-right font-mono text-xs tabular-nums text-zinc-400">
              {Math.round(audioConfig.micVolume * 100)}%
            </span>
          </div>

          {micPermissionError && (
            <p className="text-xs text-rose-400">{micPermissionError}</p>
          )}
        </div>

        {/* System Audio Channel */}
        <div className="space-y-2.5 border-t border-white/[0.06] pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-200">Audio del equipo</span>
            <button
              type="button"
              onClick={() =>
                onChangeAudioConfig((prev) => ({
                  ...prev,
                  systemAudioEnabled: !prev.systemAudioEnabled,
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium border transition-colors whitespace-nowrap ${
                audioConfig.systemAudioEnabled
                  ? 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              {audioConfig.systemAudioEnabled ? (
                <>
                  <Volume2 className="h-3 w-3" />
                  Activo
                </>
              ) : (
                <>
                  <VolumeX className="h-3 w-3" />
                  Silenciado
                </>
              )}
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-zinc-400">
            {screenStream
              ? hasSystemAudioTrack
                ? 'Pista de audio del sistema recibida correctamente.'
                : 'Fuente actual sin audio. Marca "Compartir audio" al elegir la pantalla.'
              : 'Marca "Compartir audio del sistema" en la ventana del navegador al elegir fuente.'}
          </p>

          <VuMeter
            level={systemLevel}
            active={audioConfig.systemAudioEnabled && hasSystemAudioTrack}
          />

          <div className="flex items-center gap-3">
            <input
              type="range"
              aria-label="Volumen del audio del equipo"
              min={0}
              max={150}
              step={5}
              value={Math.round(audioConfig.systemVolume * 100)}
              onChange={(e) =>
                onChangeAudioConfig((prev) => ({
                  ...prev,
                  systemVolume: Number(e.target.value) / 100,
                }))
              }
              className="studio-slider flex-1"
            />
            <span className="w-10 text-right font-mono text-xs tabular-nums text-zinc-400">
              {Math.round(audioConfig.systemVolume * 100)}%
            </span>
          </div>
        </div>
      </section>

      {/* Output Quality & Countdown */}
      <section className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-zinc-400" />
          <h3 className="font-display text-sm font-semibold text-zinc-100">Salida de grabación</h3>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs text-zinc-400" htmlFor="quality-select">
            Resolución y fluidez
          </label>
          <select
            id="quality-select"
            value={recordingQuality}
            onChange={(e) => onChangeRecordingQuality(e.target.value as RecordingQuality)}
            className="w-full rounded-md border border-white/12 bg-[#0E1015] px-2.5 py-2 text-xs text-zinc-200 focus:border-white/30 focus:outline-none"
          >
            <option value="1080p60">Full HD 1080p · 60 fps</option>
            <option value="1080p30">Full HD 1080p · 30 fps</option>
            <option value="720p60">HD 720p · 60 fps</option>
            <option value="4k30">Ultra HD 4K · 30 fps</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs text-zinc-400">Cuenta regresiva previa</span>
          <div className="grid grid-cols-3 gap-1 rounded-md border border-white/10 bg-[#0E1015] p-1">
            {([0, 3, 5] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeCountdownSeconds(sec)}
                className={`rounded py-1 text-xs font-medium transition-colors ${
                  countdownSeconds === sec
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {sec === 0 ? 'Inmediata' : `${sec} seg`}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

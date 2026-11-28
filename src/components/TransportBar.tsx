import React from 'react';
import {
  Camera,
  CameraOff,
  Circle,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RecordingState } from '../types/studio';
import { formatTimecode } from '../utils/videoExporter';

interface TransportBarProps {
  recordingState: RecordingState;
  elapsedMs: number;
  cameraEnabled: boolean;
  micEnabled: boolean;
  systemAudioEnabled: boolean;
  hasScreenStream: boolean;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onToggleSystemAudio: () => void;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  recordingState,
  elapsedMs,
  cameraEnabled,
  micEnabled,
  systemAudioEnabled,
  hasScreenStream,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
  onToggleCamera,
  onToggleMic,
  onToggleSystemAudio,
}) => {
  const isRecordingOrPaused = recordingState === 'recording' || recordingState === 'paused';

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] bg-[#13151B] px-5 py-3">
      {/* Left: Live Recording Timer & State */}
      <div className="flex items-center gap-3 min-w-[190px]">
        <div className="flex items-center gap-2">
          {recordingState === 'recording' && (
            <span
              className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse"
              aria-hidden="true"
            />
          )}
          {recordingState === 'paused' && (
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" aria-hidden="true" />
          )}
          <span className="font-mono text-lg font-semibold tabular-nums tracking-tight text-zinc-100">
            {formatTimecode(elapsedMs)}
          </span>
        </div>

        <span className="text-zinc-600" aria-hidden="true">
          ·
        </span>

        <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">
          {recordingState === 'recording'
            ? 'Grabando'
            : recordingState === 'paused'
              ? 'En pausa'
              : recordingState === 'countdown'
                ? 'Iniciando...'
                : hasScreenStream
                  ? 'Listo'
                  : 'Cámara lista'}
        </span>
      </div>

      {/* Center: Primary Transport Controls */}
      <div className="flex items-center gap-2.5">
        {!isRecordingOrPaused ? (
          <button
            type="button"
            disabled={recordingState === 'countdown'}
            onClick={onStartRecording}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Circle className="h-3.5 w-3.5 fill-current" />
            Iniciar grabación
          </button>
        ) : (
          <>
            {recordingState === 'recording' ? (
              <button
                type="button"
                onClick={onPauseRecording}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap shrink-0"
              >
                <Pause className="h-4 w-4" />
                Pausar
              </button>
            ) : (
              <button
                type="button"
                onClick={onResumeRecording}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                Reanudar
              </button>
            )}

            <button
              type="button"
              onClick={onStopRecording}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap shrink-0"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Detener
            </button>
          </>
        )}
      </div>

      {/* Right: Quick Channel Toggles */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleCamera}
          title={cameraEnabled ? 'Ocultar cámara' : 'Activar cámara'}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            cameraEnabled
              ? 'border-white/15 bg-white/[0.05] text-zinc-200 hover:bg-white/10'
              : 'border-white/10 bg-transparent text-zinc-500 hover:text-zinc-300'
          }`}
        >
          {cameraEnabled ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">Cámara</span>
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          title={micEnabled ? 'Silenciar micrófono' : 'Activar micrófono'}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            micEnabled
              ? 'border-white/15 bg-white/[0.05] text-zinc-200 hover:bg-white/10'
              : 'border-white/10 bg-transparent text-zinc-500 hover:text-zinc-300'
          }`}
        >
          {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">Micrófono</span>
        </button>

        <button
          type="button"
          onClick={onToggleSystemAudio}
          title={systemAudioEnabled ? 'Silenciar audio del equipo' : 'Activar audio del equipo'}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            systemAudioEnabled
              ? 'border-white/15 bg-white/[0.05] text-zinc-200 hover:bg-white/10'
              : 'border-white/10 bg-transparent text-zinc-500 hover:text-zinc-300'
          }`}
        >
          {systemAudioEnabled ? (
            <Volume2 className="h-3.5 w-3.5" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">Equipo</span>
        </button>
      </div>
    </div>
  );
};

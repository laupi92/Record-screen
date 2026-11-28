import React, { useState } from 'react';
import { Check, Download, Film, Loader2, Trash2, X } from 'lucide-react';
import type { ExportFormat, ExportQuality, RecordedClip } from '../types/studio';
import {
  EXPORT_FORMATS,
  exportVideoToFormat,
  formatBytes,
  formatTimecode,
  triggerBlobDownload,
  type ExportProgress,
} from '../utils/videoExporter';

interface ExportStudioModalProps {
  clip: RecordedClip;
  onClose: () => void;
  onRenameClip: (id: string, name: string) => void;
  onDeleteClip: (id: string) => void;
}

export const ExportStudioModal: React.FC<ExportStudioModalProps> = ({
  clip,
  onClose,
  onRenameClip,
  onDeleteClip,
}) => {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('mp4');
  const [selectedQuality, setSelectedQuality] = useState<ExportQuality>('high');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExportDone, setLastExportDone] = useState<string | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    setExportError(null);
    setLastExportDone(null);

    try {
      const result = await exportVideoToFormat(
        clip.blob,
        clip.mimeType,
        clip.hasAudio,
        selectedFormat,
        selectedQuality,
        (prog) => setProgress(prog)
      );

      const safeName =
        clip.name
          .trim()
          .replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, '')
          .replace(/\s+/g, '_') || 'grabacion_toma_studio';

      triggerBlobDownload(result.blob, `${safeName}.${result.filenameExt}`);
      setLastExportDone(
        `Descargado como ${safeName}.${result.filenameExt} (${formatBytes(result.blob.size)})`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo completar la conversión de formato.';
      setExportError(message);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/12 bg-[#13151B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Film className="h-5 w-5 text-rose-400 shrink-0" />
            <div className="min-w-0">
              <h2
                id="export-modal-title"
                className="font-display text-base font-semibold text-zinc-100 truncate"
              >
                Vista previa y exportación
              </h2>
              <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                <span>{formatTimecode(clip.durationMs)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {clip.width} × {clip.height}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(clip.sizeBytes)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDeleteClip(clip.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana de exportación"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left: Video Player & Name */}
          <div className="flex flex-col gap-4 border-b border-white/[0.08] p-6 lg:col-span-7 lg:border-b-0 lg:border-r">
            <div className="overflow-hidden rounded-lg border border-white/10 bg-black">
              <video
                src={clip.url}
                controls
                playsInline
                className="aspect-video w-full object-contain bg-black"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="clip-filename-input"
                className="block text-xs font-medium text-zinc-400"
              >
                Nombre del archivo
              </label>
              <input
                id="clip-filename-input"
                type="text"
                value={clip.name}
                onChange={(e) => onRenameClip(clip.id, e.target.value)}
                className="w-full rounded-md border border-white/12 bg-[#0E1015] px-3 py-2 text-sm text-zinc-100 focus:border-white/30 focus:outline-none"
                placeholder="Nombre de la grabación"
              />
            </div>
          </div>

          {/* Right: Multi-Format Export Controls */}
          <div className="flex flex-col justify-between gap-5 p-6 lg:col-span-5">
            <div className="space-y-5">
              <div className="space-y-2.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Formato de exportación
                </span>
                <div className="space-y-1.5">
                  {EXPORT_FORMATS.map((fmt) => {
                    const active = selectedFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setSelectedFormat(fmt.id)}
                        className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors disabled:opacity-60 ${
                          active
                            ? 'border-rose-500/70 bg-rose-500/10'
                            : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-zinc-100">
                              {fmt.label}
                            </span>
                            <span className="font-mono text-[11px] text-zinc-400">
                              {fmt.codecSummary}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-zinc-400">{fmt.description}</p>
                        </div>
                        {active && <Check className="mt-0.5 h-4 w-4 text-rose-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-zinc-300">
                  Calidad y compresión
                </span>
                <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/10 bg-[#0E1015] p-1">
                  {(
                    [
                      { id: 'high', label: 'Alta' },
                      { id: 'medium', label: 'Equilibrada' },
                      { id: 'compact', label: 'Compacta' },
                    ] as const
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setSelectedQuality(q.id)}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                        selectedQuality === q.id
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Export Action & Progress */}
            <div className="space-y-3 border-t border-white/[0.08] pt-4">
              {progress && isExporting && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">{progress.detail}</span>
                    <span className="font-mono tabular-nums text-zinc-200">
                      {progress.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-rose-500 transition-all duration-200"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {exportError && (
                <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {exportError}
                </p>
              )}

              {lastExportDone && !isExporting && (
                <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  {lastExportDone}
                </p>
              )}

              <button
                type="button"
                disabled={isExporting}
                onClick={handleExport}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Procesando exportación...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Exportar y descargar .{selectedFormat}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

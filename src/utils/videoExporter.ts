import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import type { ExportFormat, ExportQuality } from '../types/studio';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

export interface ExportFormatInfo {
  id: ExportFormat;
  label: string;
  extension: string;
  mimeType: string;
  codecSummary: string;
  description: string;
}

export const EXPORT_FORMATS: ExportFormatInfo[] = [
  {
    id: 'mp4',
    label: 'MP4 (H.264)',
    extension: 'mp4',
    mimeType: 'video/mp4',
    codecSummary: 'H.264 · AAC',
    description: 'Compatibilidad universal para editores, redes y web.',
  },
  {
    id: 'webm',
    label: 'WebM (VP9)',
    extension: 'webm',
    mimeType: 'video/webm',
    codecSummary: 'VP9 · Opus',
    description: 'Ligero, nítido y nativo en navegadores modernos.',
  },
  {
    id: 'mov',
    label: 'MOV (QuickTime)',
    extension: 'mov',
    mimeType: 'video/quicktime',
    codecSummary: 'H.264 · AAC',
    description: 'Ideal para Final Cut Pro y flujos de trabajo macOS.',
  },
  {
    id: 'mkv',
    label: 'MKV (Matroska)',
    extension: 'mkv',
    mimeType: 'video/x-matroska',
    codecSummary: 'H.264 · Opus',
    description: 'Contenedor robusto para archivos largos y alta fidelidad.',
  },
  {
    id: 'gif',
    label: 'GIF Animado',
    extension: 'gif',
    mimeType: 'image/gif',
    codecSummary: 'Paleta adaptativa · 15 fps',
    description: 'Bucle directo sin audio para documentación y chats.',
  },
];

async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (ffmpegLoadingPromise) {
    return ffmpegLoadingPromise;
  }

  ffmpegLoadingPromise = (async () => {
    const ffmpeg = new FFmpeg();
    const coreURL = new URL('ffmpeg/ffmpeg-core.js', window.location.href).href;
    const wasmURL = new URL('ffmpeg/ffmpeg-core.wasm', window.location.href).href;
    await ffmpeg.load({
      coreURL,
      wasmURL,
    });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

function getCrfForFormat(format: ExportFormat, quality: ExportQuality): string {
  if (format === 'webm') {
    return quality === 'high' ? '24' : quality === 'medium' ? '31' : '37';
  }
  return quality === 'high' ? '20' : quality === 'medium' ? '25' : '30';
}

export interface ExportProgress {
  stage: 'loading' | 'converting' | 'done';
  percent: number;
  detail: string;
}

export async function exportVideoToFormat(
  sourceBlob: Blob,
  sourceMimeType: string,
  hasAudio: boolean,
  targetFormat: ExportFormat,
  quality: ExportQuality,
  onProgress: (progress: ExportProgress) => void
): Promise<{ blob: Blob; filenameExt: string; mimeType: string }> {
  const formatMeta = EXPORT_FORMATS.find((f) => f.id === targetFormat) ?? EXPORT_FORMATS[0];

  // Fast path: source matches WebM and user wants high-quality WebM
  if (
    targetFormat === 'webm' &&
    quality === 'high' &&
    sourceMimeType.toLowerCase().includes('webm')
  ) {
    onProgress({ stage: 'done', percent: 100, detail: 'Listo para descargar' });
    return {
      blob: sourceBlob,
      filenameExt: 'webm',
      mimeType: 'video/webm',
    };
  }

  // Fast path: source is native browser MP4 and user wants high-quality MP4
  if (
    targetFormat === 'mp4' &&
    quality === 'high' &&
    sourceMimeType.toLowerCase().includes('mp4')
  ) {
    onProgress({ stage: 'done', percent: 100, detail: 'Listo para descargar' });
    return {
      blob: sourceBlob,
      filenameExt: 'mp4',
      mimeType: 'video/mp4',
    };
  }

  onProgress({
    stage: 'loading',
    percent: 5,
    detail: 'Cargando motor de exportación...',
  });

  const ffmpeg = await getFFmpeg();

  const inputExt = sourceMimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
  const inputName = `input_${Date.now()}.${inputExt}`;
  const outputName = `output_${Date.now()}.${formatMeta.extension}`;

  const progressHandler = ({ progress }: { progress: number }) => {
    const clamped = Math.max(8, Math.min(97, Math.round(10 + progress * 87)));
    onProgress({
      stage: 'converting',
      percent: clamped,
      detail: `Exportando a ${formatMeta.label}...`,
    });
  };

  ffmpeg.on('progress', progressHandler);

  try {
    onProgress({
      stage: 'converting',
      percent: 10,
      detail: `Preparando flujo para ${formatMeta.label}...`,
    });

    await ffmpeg.writeFile(inputName, await fetchFile(sourceBlob));

    const crf = getCrfForFormat(targetFormat, quality);
    const args: string[] = ['-i', inputName];

    if (targetFormat === 'gif') {
      const targetWidth = quality === 'high' ? 840 : quality === 'medium' ? 640 : 480;
      const fps = quality === 'high' ? 15 : quality === 'medium' ? 12 : 10;
      args.push(
        '-vf',
        `fps=${fps},scale=${targetWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=192[p];[s1][p]paletteuse=dither=bayer`,
        '-loop',
        '0',
        outputName
      );
    } else if (targetFormat === 'webm') {
      args.push(
        '-map',
        '0:v:0',
        ...(hasAudio ? ['-map', '0:a?'] : []),
        '-c:v',
        'libvpx-vp9',
        '-deadline',
        'realtime',
        '-cpu-used',
        '6',
        '-crf',
        crf,
        '-b:v',
        '0',
        ...(hasAudio ? ['-c:a', 'libopus', '-b:a', '128k'] : ['-an']),
        outputName
      );
    } else if (targetFormat === 'mkv') {
      args.push(
        '-map',
        '0:v:0',
        ...(hasAudio ? ['-map', '0:a?'] : []),
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        ...(hasAudio ? ['-c:a', 'libopus', '-b:a', '128k'] : ['-an']),
        '-f',
        'matroska',
        outputName
      );
    } else if (targetFormat === 'mov') {
      args.push(
        '-map',
        '0:v:0',
        ...(hasAudio ? ['-map', '0:a?'] : []),
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        ...(hasAudio ? ['-c:a', 'aac', '-b:a', '128k'] : ['-an']),
        '-f',
        'mov',
        outputName
      );
    } else {
      // MP4
      args.push(
        '-map',
        '0:v:0',
        ...(hasAudio ? ['-map', '0:a?'] : []),
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        ...(hasAudio ? ['-c:a', 'aac', '-b:a', '128k'] : ['-an']),
        '-movflags',
        '+faststart',
        outputName
      );
    }

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(`La exportación terminó con código ${exitCode}`);
    }

    const data = await ffmpeg.readFile(outputName);
    const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new TextEncoder().encode(String(data));
    const outputBlob = new Blob([bytes.buffer], { type: formatMeta.mimeType });

    onProgress({
      stage: 'done',
      percent: 100,
      detail: 'Exportación completada',
    });

    return {
      blob: outputBlob,
      filenameExt: formatMeta.extension,
      mimeType: formatMeta.mimeType,
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatTimecode(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

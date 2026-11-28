import { useCallback, useEffect, useState } from 'react';
import type { MediaDeviceOption } from '../types/studio';

export function useMediaDevices() {
  const [cameras, setCameras] = useState<MediaDeviceOption[]>([]);
  const [microphones, setMicrophones] = useState<MediaDeviceOption[]>([]);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoOpts: MediaDeviceOption[] = [];
      const audioOpts: MediaDeviceOption[] = [];

      let camIdx = 1;
      let micIdx = 1;

      for (const dev of all) {
        if (!dev.deviceId) continue;
        if (dev.kind === 'videoinput') {
          videoOpts.push({
            deviceId: dev.deviceId,
            kind: dev.kind,
            label: dev.label || `Cámara ${camIdx++}`,
          });
        } else if (dev.kind === 'audioinput') {
          audioOpts.push({
            deviceId: dev.deviceId,
            kind: dev.kind,
            label: dev.label || `Micrófono ${micIdx++}`,
          });
        }
      }

      setCameras(videoOpts);
      setMicrophones(audioOpts);
    } catch {
      // Ignore enumeration errors before permissions are granted
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) return;
    mediaDevices.addEventListener('devicechange', refreshDevices);
    return () => {
      mediaDevices.removeEventListener('devicechange', refreshDevices);
    };
  }, [refreshDevices]);

  return { cameras, microphones, refreshDevices };
}

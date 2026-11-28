import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioConfig } from '../types/studio';

interface AudioMixerResult {
  micLevel: number;
  systemLevel: number;
  hasSystemAudioTrack: boolean;
  getMixedAudioStream: () => MediaStream | null;
  resumeAudioContext: () => Promise<void>;
}

function computeRmsLevel(analyser: AnalyserNode, buffer: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buffer);
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    const centered = (buffer[i] - 128) / 128;
    sumSq += centered * centered;
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  return Math.min(100, Math.round(rms * 240));
}

export function useAudioMixer(
  micStream: MediaStream | null,
  screenStream: MediaStream | null,
  audioConfig: AudioConfig
): AudioMixerResult {
  const [micLevel, setMicLevel] = useState(0);
  const [systemLevel, setSystemLevel] = useState(0);

  const ctxRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const sysGainRef = useRef<GainNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);

  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const sysSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const ensureContext = useCallback(() => {
    if (!ctxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();

      const micGain = ctx.createGain();
      const sysGain = ctx.createGain();

      const micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 256;

      const sysAnalyser = ctx.createAnalyser();
      sysAnalyser.fftSize = 256;

      micGain.connect(micAnalyser);
      micGain.connect(dest);

      sysGain.connect(sysAnalyser);
      sysGain.connect(dest);

      ctxRef.current = ctx;
      destRef.current = dest;
      micGainRef.current = micGain;
      sysGainRef.current = sysGain;
      micAnalyserRef.current = micAnalyser;
      sysAnalyserRef.current = sysAnalyser;
    }
    return ctxRef.current;
  }, []);

  const resumeAudioContext = useCallback(async () => {
    const ctx = ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }, [ensureContext]);

  // Wire microphone stream
  useEffect(() => {
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      micSourceRef.current = null;
    }

    if (!micStream || micStream.getAudioTracks().length === 0) {
      setMicLevel(0);
      return;
    }

    const ctx = ensureContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const audioOnlyStream = new MediaStream(micStream.getAudioTracks());
    const source = ctx.createMediaStreamSource(audioOnlyStream);
    if (micGainRef.current) {
      source.connect(micGainRef.current);
    }
    micSourceRef.current = source;

    return () => {
      try {
        source.disconnect();
      } catch {
        // Ignore
      }
    };
  }, [micStream, ensureContext]);

  // Wire system audio stream from screen capture
  const systemAudioTrackCount = screenStream ? screenStream.getAudioTracks().length : 0;
  const hasSystemAudioTrack = systemAudioTrackCount > 0;

  useEffect(() => {
    if (sysSourceRef.current) {
      try {
        sysSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      sysSourceRef.current = null;
    }

    if (!screenStream || screenStream.getAudioTracks().length === 0) {
      setSystemLevel(0);
      return;
    }

    const ctx = ensureContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const audioOnlyStream = new MediaStream(screenStream.getAudioTracks());
    const source = ctx.createMediaStreamSource(audioOnlyStream);
    if (sysGainRef.current) {
      source.connect(sysGainRef.current);
    }
    sysSourceRef.current = source;

    return () => {
      try {
        source.disconnect();
      } catch {
        // Ignore
      }
    };
  }, [screenStream, systemAudioTrackCount, ensureContext]);

  // Update Gain nodes when volume or mute changes
  useEffect(() => {
    if (micGainRef.current && ctxRef.current) {
      const target = audioConfig.micEnabled && micStream ? audioConfig.micVolume : 0;
      micGainRef.current.gain.setTargetAtTime(target, ctxRef.current.currentTime, 0.02);
    }
  }, [audioConfig.micEnabled, audioConfig.micVolume, micStream]);

  useEffect(() => {
    if (sysGainRef.current && ctxRef.current) {
      const target = audioConfig.systemAudioEnabled && hasSystemAudioTrack ? audioConfig.systemVolume : 0;
      sysGainRef.current.gain.setTargetAtTime(target, ctxRef.current.currentTime, 0.02);
    }
  }, [audioConfig.systemAudioEnabled, audioConfig.systemVolume, hasSystemAudioTrack]);

  // Meter polling loop
  useEffect(() => {
    const micBuf = new Uint8Array(new ArrayBuffer(128));
    const sysBuf = new Uint8Array(new ArrayBuffer(128));
    const interval = window.setInterval(() => {
      if (micAnalyserRef.current && micStream && audioConfig.micEnabled) {
        setMicLevel(computeRmsLevel(micAnalyserRef.current, micBuf));
      } else {
        setMicLevel(0);
      }

      if (sysAnalyserRef.current && hasSystemAudioTrack && audioConfig.systemAudioEnabled) {
        setSystemLevel(computeRmsLevel(sysAnalyserRef.current, sysBuf));
      } else {
        setSystemLevel(0);
      }
    }, 60);

    return () => window.clearInterval(interval);
  }, [micStream, hasSystemAudioTrack, audioConfig.micEnabled, audioConfig.systemAudioEnabled]);

  useEffect(() => {
    return () => {
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, []);

  const getMixedAudioStream = useCallback(() => {
    const hasMic = Boolean(micStream && micStream.getAudioTracks().length > 0 && audioConfig.micEnabled);
    const hasSys = Boolean(hasSystemAudioTrack && audioConfig.systemAudioEnabled);
    if (!hasMic && !hasSys) return null;
    ensureContext();
    return destRef.current?.stream ?? null;
  }, [micStream, hasSystemAudioTrack, audioConfig.micEnabled, audioConfig.systemAudioEnabled, ensureContext]);

  return {
    micLevel,
    systemLevel,
    hasSystemAudioTrack,
    getMixedAudioStream,
    resumeAudioContext,
  };
}

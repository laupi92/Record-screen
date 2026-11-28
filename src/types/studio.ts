export type CaptureMode = 'screen' | 'window' | 'tab' | 'custom';

export type CameraMaskShape =
  | 'circle'
  | 'rounded-square'
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'custom-polygon';

export type CameraAspectPreset = '1:1' | '4:3' | '16:9' | 'native';

export interface Point2D {
  x: number; // Normalized 0..1 within bounding box
  y: number; // Normalized 0..1 within bounding box
}

export interface CameraOverlayConfig {
  enabled: boolean;
  deviceId: string;
  x: number; // Normalized 0..1 center X on canvas
  y: number; // Normalized 0..1 center Y on canvas
  width: number; // Normalized 0..1 width relative to canvas width
  aspectPreset: CameraAspectPreset;
  opacity: number; // 0.1 to 1.0
  maskShape: CameraMaskShape;
  cornerRadius: number; // 0 to 50 (% of min dimension) for rounded-square
  polygonSides: number; // 3 to 12 for polygon presets / star points
  polygonRotation: number; // 0 to 360 degrees
  polygonRoundness: number; // 0 to 35 (% corner smoothing)
  starInnerRadius: number; // 0.2 to 0.85 ratio
  customVertices: Point2D[]; // Editable vertices for custom-polygon
  mirror: boolean;
  borderWidth: number; // 0 to 10 px (in 1080p reference space)
  borderColor: string;
  shadow: boolean;
}

export interface CropRect {
  x: number; // Normalized 0..1 left
  y: number; // Normalized 0..1 top
  width: number; // Normalized 0..1 width
  height: number; // Normalized 0..1 height
}

export type CropAspectPreset = 'free' | '16:9' | '9:16' | '4:3' | '1:1';

export interface AudioConfig {
  micDeviceId: string;
  micEnabled: boolean;
  micVolume: number; // 0 to 1.5
  systemAudioEnabled: boolean;
  systemVolume: number; // 0 to 1.5
}

export type RecordingQuality = '1080p60' | '1080p30' | '720p60' | '4k30';

export type RecordingState = 'idle' | 'countdown' | 'recording' | 'paused';

export type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'gif';

export type ExportQuality = 'high' | 'medium' | 'compact';

export interface RecordedClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  mimeType: string;
  durationMs: number;
  width: number;
  height: number;
  createdAt: number;
  sizeBytes: number;
  hasAudio: boolean;
}

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
  kind: MediaDeviceKind;
}

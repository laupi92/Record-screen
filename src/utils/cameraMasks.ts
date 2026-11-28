import type { CameraMaskShape, CameraOverlayConfig, Point2D } from '../types/studio';

export const DEFAULT_CUSTOM_POLYGON: Point2D[] = [
  { x: 0.5, y: 0.04 },
  { x: 0.94, y: 0.28 },
  { x: 0.84, y: 0.88 },
  { x: 0.16, y: 0.88 },
  { x: 0.06, y: 0.28 },
];

export function generateRegularPolygonPoints(
  sides: number,
  rotationDeg: number,
  isStar = false,
  innerRadiusRatio = 0.48
): Point2D[] {
  const count = Math.max(3, Math.min(16, Math.round(sides)));
  const totalVertices = isStar ? count * 2 : count;
  const rotRad = ((rotationDeg - 90) * Math.PI) / 180;
  const points: Point2D[] = [];

  for (let i = 0; i < totalVertices; i++) {
    const angle = rotRad + (i * 2 * Math.PI) / totalVertices;
    const radius = isStar && i % 2 === 1 ? 0.48 * innerRadiusRatio : 0.48;
    points.push({
      x: 0.5 + radius * Math.cos(angle),
      y: 0.5 + radius * Math.sin(angle),
    });
  }

  return points;
}

export function getShapeDefaultSides(shape: CameraMaskShape): number {
  switch (shape) {
    case 'triangle':
      return 3;
    case 'diamond':
      return 4;
    case 'pentagon':
      return 5;
    case 'hexagon':
      return 6;
    case 'octagon':
      return 8;
    case 'star':
      return 5;
    default:
      return 6;
  }
}

export function getShapeDefaultRotation(shape: CameraMaskShape): number {
  switch (shape) {
    case 'triangle':
      return 0;
    case 'diamond':
      return 0;
    case 'pentagon':
      return 0;
    case 'hexagon':
      return 0;
    case 'octagon':
      return 22.5;
    case 'star':
      return 0;
    default:
      return 0;
  }
}

export function resolveMaskPolygonPoints(config: CameraOverlayConfig): Point2D[] {
  const { maskShape, polygonSides, polygonRotation, starInnerRadius, customVertices } = config;

  if (maskShape === 'custom-polygon') {
    return customVertices.length >= 3 ? customVertices : DEFAULT_CUSTOM_POLYGON;
  }

  if (maskShape === 'star') {
    return generateRegularPolygonPoints(polygonSides, polygonRotation, true, starInnerRadius);
  }

  return generateRegularPolygonPoints(polygonSides, polygonRotation, false);
}

/**
 * Traces a smooth rounded polygon path on a 2D Canvas context using quadratic Bezier corners.
 */
export function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  normalizedPoints: Point2D[],
  x: number,
  y: number,
  w: number,
  h: number,
  roundnessPercent: number
): void {
  if (normalizedPoints.length < 3) return;

  const pts = normalizedPoints.map((p) => ({
    x: x + p.x * w,
    y: y + p.y * h,
  }));

  const factor = Math.max(0, Math.min(0.45, roundnessPercent / 100));

  ctx.beginPath();

  if (factor <= 0.005) {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    return;
  }

  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const maxOffset = Math.min(len1, len2) * 0.45;
    const offset = Math.min(maxOffset, Math.min(len1, len2) * factor);

    const startX = curr.x + (v1x / len1) * offset;
    const startY = curr.y + (v1y / len1) * offset;
    const endX = curr.x + (v2x / len2) * offset;
    const endY = curr.y + (v2y / len2) * offset;

    if (i === 0) {
      ctx.moveTo(startX, startY);
    } else {
      ctx.lineTo(startX, startY);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, endX, endY);
  }
  ctx.closePath();
}

export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cornerRadiusPercent: number
): void {
  const minDim = Math.min(w, h);
  const r = Math.max(0, Math.min(minDim / 2, (cornerRadiusPercent / 100) * minDim));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

export function traceCameraMaskPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  config: CameraOverlayConfig
): void {
  if (config.maskShape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }

  if (config.maskShape === 'rounded-square') {
    traceRoundedRect(ctx, x, y, w, h, config.cornerRadius);
    return;
  }

  const pts = resolveMaskPolygonPoints(config);
  traceRoundedPolygon(ctx, pts, x, y, w, h, config.polygonRoundness);
}

/**
 * Generates an SVG path string inside a 0..100 x 0..100 viewBox for crisp preview thumbnails and UI overlays.
 */
export function buildSvgMaskPath(config: CameraOverlayConfig, width = 100, height = 100): string {
  if (config.maskShape === 'circle') {
    const rx = width / 2;
    const ry = height / 2;
    return `M ${rx}, 0 A ${rx},${ry} 0 1,1 ${rx},${height} A ${rx},${ry} 0 1,1 ${rx},0 Z`;
  }

  if (config.maskShape === 'rounded-square') {
    const minDim = Math.min(width, height);
    const r = Math.max(0, Math.min(minDim / 2, (config.cornerRadius / 100) * minDim));
    return [
      `M ${r},0`,
      `L ${width - r},0`,
      `Q ${width},0 ${width},${r}`,
      `L ${width},${height - r}`,
      `Q ${width},${height} ${width - r},${height}`,
      `L ${r},${height}`,
      `Q 0,${height} 0,${height - r}`,
      `L 0,${r}`,
      `Q 0,0 ${r},0`,
      'Z',
    ].join(' ');
  }

  const pts = resolveMaskPolygonPoints(config).map((p) => ({
    x: p.x * width,
    y: p.y * height,
  }));
  if (pts.length < 3) return '';

  const factor = Math.max(0, Math.min(0.45, config.polygonRoundness / 100));
  if (factor <= 0.005) {
    return (
      pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ') +
      ' Z'
    );
  }

  const n = pts.length;
  const commands: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const maxOffset = Math.min(len1, len2) * 0.45;
    const offset = Math.min(maxOffset, Math.min(len1, len2) * factor);

    const startX = curr.x + (v1x / len1) * offset;
    const startY = curr.y + (v1y / len1) * offset;
    const endX = curr.x + (v2x / len2) * offset;
    const endY = curr.y + (v2y / len2) * offset;

    commands.push(`${i === 0 ? 'M' : 'L'} ${startX.toFixed(2)},${startY.toFixed(2)}`);
    commands.push(`Q ${curr.x.toFixed(2)},${curr.y.toFixed(2)} ${endX.toFixed(2)},${endY.toFixed(2)}`);
  }
  commands.push('Z');
  return commands.join(' ');
}

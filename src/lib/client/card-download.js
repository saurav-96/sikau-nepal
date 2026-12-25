import { renderCardSvg } from '@/lib/domain/aruco';

export const CARD_ALIASES_STORAGE_KEY = 'sikau_card_aliases_v1';

export function readCustomCardAliases() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CARD_ALIASES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomCardAlias(cardNumber, name) {
  const current = readCustomCardAliases();
  const key = String(cardNumber);
  const trimmed = String(name || '').trim().slice(0, 40);
  const next = { ...current };
  if (trimmed) {
    next[key] = trimmed;
  } else {
    delete next[key];
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CARD_ALIASES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota / privacy mode restrictions
    }
  }
  return next;
}

function slugifyName(name) {
  const slug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return slug || 'student';
}

export async function downloadCardPng(cardNumber, studentAlias = '') {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('PNG download is only available in a browser.');
  }
  const num = Number(cardNumber);
  const pad = String(num).padStart(2, '0');
  const svgSize = 1056;
  const padding = 72;
  const totalSize = svgSize + padding * 2; // 1200x1200

  const svgMarkup = renderCardSvg(num, {
    studentAlias: String(studentAlias || '').trim(),
    width: svgSize,
    height: svgSize,
  });

  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not rasterize card SVG.'));
      el.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = totalSize;
    canvas.height = totalSize;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, totalSize, totalSize);
    ctx.drawImage(img, padding, padding, svgSize, svgSize);

    const pngBlob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not encode PNG.'))),
        'image/png'
      );
    });

    const pngUrl = URL.createObjectURL(pngBlob);
    const filename = `card-${pad}-${slugifyName(studentAlias)}.png`;
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1500);
    return filename;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function drawMarkerOverlay(
  overlayCanvas,
  detections,
  { frameWidth, frameHeight, mirrored = false, resolveLabel } = {}
) {
  if (!overlayCanvas) return;
  if (frameWidth && frameHeight) {
    if (overlayCanvas.width !== frameWidth || overlayCanvas.height !== frameHeight) {
      overlayCanvas.width = frameWidth;
      overlayCanvas.height = frameHeight;
    }
  }
  const ctx = overlayCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

  if (!Array.isArray(detections) || detections.length === 0) return;

  const w = overlayCanvas.width;
  const h = overlayCanvas.height;

  for (const det of detections) {
    if (!Array.isArray(det.corners) || det.corners.length < 4) continue;
    const pts = det.corners.map((pt) => ({
      x: mirrored ? w - pt.x : pt.x,
      y: pt.y,
    }));

    const isExact = (det.hammingDistance ?? 0) === 0;
    const strokeColor = isExact ? '#34D399' : '#FBBF24';

    // Outer translucent glow
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = isExact ? 'rgba(52, 211, 153, 0.16)' : 'rgba(251, 191, 36, 0.16)';
    ctx.fill();
    ctx.lineWidth = Math.max(3, Math.round(w / 140));
    ctx.strokeStyle = strokeColor;
    ctx.stroke();

    // Label pill positioned above the top edge of the detected quad
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));

    const labelText =
      typeof resolveLabel === 'function'
        ? resolveLabel(det)
        : `CARD ${String((det.id ?? 0) + 1).padStart(2, '0')} → ${det.choice}`;

    const fontSize = Math.max(13, Math.round(w / 34));
    ctx.font = `800 ${fontSize}px Inter, system-ui, sans-serif`;
    const metrics = ctx.measureText(labelText);
    const padX = 10;
    const pillW = metrics.width + padX * 2;
    const pillH = fontSize + 12;

    let pillX = (minX + maxX) / 2 - pillW / 2;
    pillX = Math.max(6, Math.min(w - pillW - 6, pillX));
    let pillY = minY - pillH - 8;
    if (pillY < 6) {
      pillY = Math.min(h - pillH - 6, maxY + 8);
    }

    const r = 8;
    ctx.beginPath();
    ctx.moveTo(pillX + r, pillY);
    ctx.lineTo(pillX + pillW - r, pillY);
    ctx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + r);
    ctx.lineTo(pillX + pillW, pillY + pillH - r);
    ctx.quadraticCurveTo(pillX + pillW, pillY + pillH, pillX + pillW - r, pillY + pillH);
    ctx.lineTo(pillX + r, pillY + pillH);
    ctx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillH - r);
    ctx.lineTo(pillX, pillY + r);
    ctx.quadraticCurveTo(pillX, pillY, pillX + r, pillY);
    ctx.closePath();
    ctx.fillStyle = isExact ? '#065F46' : '#78350F';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, pillX + padX, pillY + pillH / 2 + 1);
    ctx.restore();
  }
}

/**
 * Sikau Nepal — ClassPulse ArUco DICT_4X4_50 Detector, Card SVG Generator & Scan Stabilizer
 * Pure JavaScript (runs in Browser Canvas ImageData and Node.js without native addons).
 *
 * Orientation contract:
 *  - Upright card has A on top, B on right, C on bottom, D on left.
 *  - Rotating the physical card COUNTERCLOCKWISE (CCW):
 *      0 deg   -> A is at top
 *      90 CCW  -> B is at top
 *      180 CCW -> C is at top
 *      270 CCW -> D is at top
 */

export const DICT_4X4_50_CODES = [
  0xB532, 0x0F9A, 0x332D, 0x9946, 0x549E,
  0x79CD, 0x9E2E, 0xC4F2, 0xFEDA, 0xCF56,
  0xF991, 0x11A7, 0x0EB7, 0x2A0F, 0x24B1,
  0x263E, 0x4665, 0x6600, 0x6C5E, 0x76AF,
  0x868B, 0xB02B, 0xCCD5, 0xDD82, 0xFE47,
  0x9471, 0xACE4, 0xA554, 0x2123, 0x346F,
  0x4415, 0x57B2, 0x9ECF, 0xF0CB, 0x08AE,
  0x0929, 0x1875, 0x04FF, 0x0DF6, 0x1C5A,
];

export const CARD_COUNT = DICT_4X4_50_CODES.length;
export const CHOICES = ['A', 'B', 'C', 'D'];

/**
 * Convert a 16-bit integer (MSB = row 0 col 0, 1 = white, 0 = black) to a 4x4 grid.
 */
export function codeToGrid(code) {
  const grid = [];
  for (let r = 0; r < 4; r++) {
    const row = [];
    for (let c = 0; c < 4; c++) {
      const shift = 15 - (r * 4 + c);
      row.push((code >>> shift) & 1);
    }
    grid.push(row);
  }
  return grid;
}

/**
 * Convert a 4x4 grid of 0/1 values back to a 16-bit integer.
 */
export function gridToCode(grid) {
  let code = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      code = (code << 1) | (grid[r][c] ? 1 : 0);
    }
  }
  return code & 0xFFFF;
}

/**
 * Rotate a square NxN grid COUNTERCLOCKWISE by `steps90` quarter turns (0, 1, 2, 3).
 * For 1 step (90 deg CCW), the old right edge (col = n-1, label B) moves to the top (row = 0):
 *   out[r][c] = grid[c][n - 1 - r]
 */
export function rotateGridCCW(grid, steps90 = 1) {
  const n = grid.length;
  const steps = ((steps90 % 4) + 4) % 4;
  let current = grid.map((row) => row.slice());
  for (let s = 0; s < steps; s++) {
    const next = Array.from({ length: n }, () => new Array(n));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        next[r][c] = current[c][n - 1 - r];
      }
    }
    current = next;
  }
  return current;
}

/**
 * Build full 6x6 marker grid (1-cell solid black border = 0 around inner 4x4 bits).
 */
export function buildFullMarkerGrid(id, rotationStepsCCW = 0) {
  if (id < 0 || id >= DICT_4X4_50_CODES.length) {
    throw new RangeError(`Marker ID out of range (0..${DICT_4X4_50_CODES.length - 1}): ${id}`);
  }
  const inner = codeToGrid(DICT_4X4_50_CODES[id]);
  const full = Array.from({ length: 6 }, (_, r) =>
    Array.from({ length: 6 }, (_, c) => {
      if (r === 0 || r === 5 || c === 0 || c === 5) return 0;
      return inner[r - 1][c - 1];
    })
  );
  return rotateGridCCW(full, rotationStepsCCW);
}

/**
 * Compute Hamming distance between two 16-bit codes.
 */
export function hammingDistance16(a, b) {
  let x = (a ^ b) & 0xFFFF;
  let dist = 0;
  while (x !== 0) {
    x &= x - 1;
    dist++;
  }
  return dist;
}

// Precompute all 40 IDs x 4 CCW rotations for fast matching
const ROTATED_LOOKUP = [];
for (let id = 0; id < DICT_4X4_50_CODES.length; id++) {
  const baseGrid = codeToGrid(DICT_4X4_50_CODES[id]);
  for (let rot = 0; rot < 4; rot++) {
    const rotated = rotateGridCCW(baseGrid, rot);
    ROTATED_LOOKUP.push({
      id,
      rot,
      choice: CHOICES[rot],
      code: gridToCode(rotated),
    });
  }
}

/**
 * Match an observed 4x4 binary grid (or 16-bit code) against DICT_4X4_50 across all 4 rotations.
 * Returns { id, cardNumber, cardLabel, choice, rotationCCW, hammingDistance, confidence } or null.
 */
export function matchMarkerGrid(observedGrid, maxHamming = 1) {
  const obsCode = typeof observedGrid === 'number'
    ? (observedGrid & 0xFFFF)
    : gridToCode(observedGrid);

  let best = null;
  let bestDist = Infinity;
  let secondBestDist = Infinity;

  for (let i = 0; i < ROTATED_LOOKUP.length; i++) {
    const entry = ROTATED_LOOKUP[i];
    const dist = hammingDistance16(obsCode, entry.code);
    if (dist < bestDist) {
      secondBestDist = bestDist;
      bestDist = dist;
      best = entry;
      if (dist === 0) break;
    } else if (dist < secondBestDist) {
      secondBestDist = dist;
    }
  }

  if (!best || bestDist > maxHamming) {
    return null;
  }
  // Reject ambiguous non-exact matches
  if (bestDist > 0 && secondBestDist <= bestDist) {
    return null;
  }

  return {
    id: best.id,
    cardNumber: best.id + 1,
    cardLabel: `CARD ${String(best.id + 1).padStart(2, '0')}`,
    choice: best.choice,
    rotationCCW: best.rot * 90,
    hammingDistance: bestDist,
    confidence: bestDist === 0 ? 1.0 : 0.72,
  };
}

/**
 * Synthesize an RGBA ImageData-compatible object containing a rendered ArUco marker.
 * Supports 0, 90, 180, 270 CCW rotations as well as arbitrary angles (`rotationCCW`).
 */
export function renderMarkerToImageData(
  id,
  {
    size = 240,
    rotationCCW = 0,
    margin = 30,
    background = 255,
    foreground = 0,
  } = {}
) {
  if (id < 0 || id >= DICT_4X4_50_CODES.length) {
    throw new RangeError(`Marker ID out of range (0..${DICT_4X4_50_CODES.length - 1}): ${id}`);
  }

  const width = size;
  const height = size;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = background;
    data[i * 4 + 1] = background;
    data[i * 4 + 2] = background;
    data[i * 4 + 3] = 255;
  }

  const normalizedAngle = ((rotationCCW % 360) + 360) % 360;
  const markerSpan = Math.max(12, size - margin * 2);

  // Fast exact path for 90-degree increments
  if (normalizedAngle % 90 === 0) {
    const steps = normalizedAngle / 90;
    const grid6 = buildFullMarkerGrid(id, steps);
    const cellSize = markerSpan / 6;
    const startX = (width - markerSpan) / 2;
    const startY = (height - markerSpan) / 2;

    for (let y = Math.floor(startY); y < Math.ceil(startY + markerSpan); y++) {
      if (y < 0 || y >= height) continue;
      const r = Math.min(5, Math.max(0, Math.floor((y - startY) / cellSize)));
      for (let x = Math.floor(startX); x < Math.ceil(startX + markerSpan); x++) {
        if (x < 0 || x >= width) continue;
        const c = Math.min(5, Math.max(0, Math.floor((x - startX) / cellSize)));
        const val = grid6[r][c] ? background : foreground;
        const idx = (y * width + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    return { data, width, height };
  }

  // General continuous CCW rotation path
  const grid6 = buildFullMarkerGrid(id, 0);
  const cx = width / 2;
  const cy = height / 2;
  const half = markerSpan / 2;
  // Rotating card CCW by theta in image coordinates (y down):
  // Forward: x' = x*cos(t) + y*sin(t), y' = -x*sin(t) + y*cos(t)
  // Inverse (from destination pixel back to upright marker coordinates):
  // ux = dx*cos(t) - dy*sin(t), uy = dx*sin(t) + dy*cos(t)
  const rad = (normalizedAngle * Math.PI) / 180;
  const cosT = Math.cos(rad);
  const sinT = Math.sin(rad);

  for (let y = 0; y < height; y++) {
    const dy = y + 0.5 - cy;
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - cx;
      const ux = dx * cosT - dy * sinT;
      const uy = dx * sinT + dy * cosT;
      if (ux >= -half && ux < half && uy >= -half && uy < half) {
        const c = Math.min(5, Math.max(0, Math.floor(((ux + half) / markerSpan) * 6)));
        const r = Math.min(5, Math.max(0, Math.floor(((uy + half) / markerSpan) * 6)));
        const val = grid6[r][c] ? background : foreground;
        const idx = (y * width + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
  }

  return { data, width, height };
}

// ---------- Internal Computer Vision Helpers ----------

function toGrayscale(imageData, mirrored = false) {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const srcX = mirrored ? width - 1 - x : x;
      const idx = (rowOff + srcX) * 4;
      gray[rowOff + x] = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
    }
  }
  return gray;
}

function buildIntegralImage(gray, width, height) {
  const stride = width + 1;
  const sat = new Float64Array(stride * (height + 1));
  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    const gOff = (y - 1) * width;
    const sOff = y * stride;
    const pOff = (y - 1) * stride;
    for (let x = 1; x <= width; x++) {
      rowSum += gray[gOff + x - 1];
      sat[sOff + x] = sat[pOff + x] + rowSum;
    }
  }
  return sat;
}

function adaptiveDarkMask(gray, width, height) {
  const sat = buildIntegralImage(gray, width, height);
  const stride = width + 1;
  const minDim = Math.min(width, height);
  const radius = Math.max(10, Math.min(48, Math.round(minDim / 8)));
  const mask = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    const rowOff = y * width;
    const sY0 = y0 * stride;
    const sY1 = y1 * stride;
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const count = (y1 - y0) * (x1 - x0);
      const sum = sat[sY1 + x1] - sat[sY0 + x1] - sat[sY1 + x0] + sat[sY0 + x0];
      const localMean = sum / count;
      const g = gray[rowOff + x];
      // Adaptive dark check + solid interior dark check (prevents hollowing thick black borders)
      const margin = Math.max(10, localMean * 0.11);
      if (g < localMean - margin || (g < 48 && localMean < 72)) {
        mask[rowOff + x] = 1;
      }
    }
  }
  return mask;
}

function cross(o, a, b) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function convexHull(points) {
  if (points.length <= 3) return points.slice();
  const pts = points.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const lower = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function quadArea(a, b, c, d) {
  return 0.5 * Math.abs(
    a.x * b.y - a.y * b.x +
    b.x * c.y - b.y * c.x +
    c.x * d.y - c.y * d.x +
    d.x * a.y - d.y * a.x
  );
}

function distSq(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/**
 * Find the maximum-area quadrilateral inscribed in a convex hull.
 * Accurate for axis-aligned, rotated, and perspective-distorted marker borders.
 */
function fitQuadToConvexHull(hull) {
  const n = hull.length;
  if (n < 4) return null;
  if (n === 4) return hull.slice();

  // Compute centroid
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += hull[i].x;
    cy += hull[i].y;
  }
  cx /= n;
  cy /= n;

  // Pick initial vertex a farthest from centroid
  let ia = 0;
  let maxD = -1;
  for (let i = 0; i < n; i++) {
    const d = (hull[i].x - cx) ** 2 + (hull[i].y - cy) ** 2;
    if (d > maxD) {
      maxD = d;
      ia = i;
    }
  }

  // Pick ic farthest from ia
  let ic = (ia + Math.floor(n / 2)) % n;
  maxD = -1;
  for (let i = 0; i < n; i++) {
    const d = distSq(hull[ia], hull[i]);
    if (d > maxD) {
      maxD = d;
      ic = i;
    }
  }

  // Ensure ia < ic in cyclic order by rotating array starting at ia
  const ordered = [];
  for (let k = 0; k < n; k++) {
    ordered.push(hull[(ia + k) % n]);
  }
  const cIdx = (ic - ia + n) % n;
  if (cIdx <= 1 || cIdx >= n - 1) return null;

  // Pick ib in (0..cIdx) maximizing triangle area(0, ib, cIdx)
  let bIdx = 1;
  let bestB = -1;
  for (let i = 1; i < cIdx; i++) {
    const area = Math.abs(cross(ordered[0], ordered[i], ordered[cIdx]));
    if (area > bestB) {
      bestB = area;
      bIdx = i;
    }
  }

  // Pick id in (cIdx..n) maximizing triangle area(cIdx, id, 0)
  let dIdx = cIdx + 1;
  let bestD = -1;
  for (let i = cIdx + 1; i < n; i++) {
    const area = Math.abs(cross(ordered[cIdx], ordered[i], ordered[0]));
    if (area > bestD) {
      bestD = area;
      dIdx = i;
    }
  }

  let idxs = [0, bIdx, cIdx, dIdx];

  // Refine via cyclic coordinate ascent on hull vertices (3 passes)
  for (let pass = 0; pass < 3; pass++) {
    let improved = false;
    for (let k = 0; k < 4; k++) {
      const prev = idxs[(k + 3) % 4];
      const next = idxs[(k + 1) % 4];
      let bestIdx = idxs[k];
      let bestArea = quadArea(ordered[idxs[0]], ordered[idxs[1]], ordered[idxs[2]], ordered[idxs[3]]);

      let i = (prev + 1) % n;
      while (i !== next) {
        const candidate = idxs.slice();
        candidate[k] = i;
        const area = quadArea(
          ordered[candidate[0]],
          ordered[candidate[1]],
          ordered[candidate[2]],
          ordered[candidate[3]]
        );
        if (area > bestArea) {
          bestArea = area;
          bestIdx = i;
          improved = true;
        }
        i = (i + 1) % n;
      }
      idxs[k] = bestIdx;
    }
    if (!improved) break;
  }

  return idxs.map((idx) => ordered[idx]);
}

/**
 * Order 4 quad corners clockwise in image coordinates (x right, y down),
 * starting with the top-left corner of the edge closest to horizontal-right (angle 0).
 */
function orderQuadClockwiseTopFirst(quad) {
  // Signed area in image coords (x right, y down):
  // Positive shoelace sum means clockwise on screen.
  let signed = 0;
  for (let i = 0; i < 4; i++) {
    const p = quad[i];
    const q = quad[(i + 1) % 4];
    signed += p.x * q.y - q.x * p.y;
  }
  const cw = signed > 0 ? quad.slice() : [quad[0], quad[3], quad[2], quad[1]];

  // Find edge C[k] -> C[(k+1)%4] pointing most closely rightward (angle closest to 0)
  let bestStart = 0;
  let bestAbsAngle = Infinity;
  for (let k = 0; k < 4; k++) {
    const a = cw[k];
    const b = cw[(k + 1) % 4];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const absAngle = Math.abs(angle);
    if (absAngle < bestAbsAngle) {
      bestAbsAngle = absAngle;
      bestStart = k;
    }
  }

  return [
    cw[bestStart],
    cw[(bestStart + 1) % 4],
    cw[(bestStart + 2) % 4],
    cw[(bestStart + 3) % 4],
  ];
}

function validateQuadGeometry(corners, minSide = 16) {
  const sides = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < minSide) return false;
    sides.push(len);
  }
  const minS = Math.min(...sides);
  const maxS = Math.max(...sides);
  if (maxS / minS > 2.8) return false;

  // Check interior angles & convexity
  for (let i = 0; i < 4; i++) {
    const prev = corners[(i + 3) % 4];
    const curr = corners[i];
    const next = corners[(i + 1) % 4];
    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const dot = v1x * v2x + v1y * v2y;
    const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    if (mag < 1e-6) return false;
    const cosAngle = Math.max(-1, Math.min(1, dot / mag));
    const deg = (Math.acos(cosAngle) * 180) / Math.PI;
    if (deg < 38 || deg > 142) return false;
  }

  return true;
}

/**
 * Closed-form projective homography mapping unit square [0,1]^2 -> quad corners [c0, c1, c2, c3].
 */
function buildUnitSquareHomography(corners) {
  const [c0, c1, c2, c3] = corners;
  const x0 = c0.x, y0 = c0.y;
  const x1 = c1.x, y1 = c1.y;
  const x2 = c2.x, y2 = c2.y;
  const x3 = c3.x, y3 = c3.y;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sy = y0 - y1 + y2 - y3;

  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-9) return null;

  const g = (sx * dy2 - sy * dx2) / det;
  const h = (dx1 * sy - dy1 * sx) / det;

  return {
    a: x1 - x0 + g * x1,
    b: x3 - x0 + h * x3,
    c: x0,
    d: y1 - y0 + g * y1,
    e: y3 - y0 + h * y3,
    f: y0,
    g,
    h,
  };
}

function sampleMarker6x6(gray, width, height, homography, maxHamming) {
  const cellMeans = Array.from({ length: 6 }, () => new Array(6).fill(0));
  const borderVals = [];
  const innerVals = [];

  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      let sum = 0;
      let cnt = 0;
      // Sample inner 50% of cell (3x3 subgrid) to avoid edge blur & anti-aliasing
      for (let sy = 0; sy < 3; sy++) {
        const v = (r + 0.25 + sy * 0.25) / 6;
        for (let sx = 0; sx < 3; sx++) {
          const u = (c + 0.25 + sx * 0.25) / 6;
          const denom = homography.g * u + homography.h * v + 1;
          if (Math.abs(denom) < 1e-6) continue;
          const px = Math.round((homography.a * u + homography.b * v + homography.c) / denom);
          const py = Math.round((homography.d * u + homography.e * v + homography.f) / denom);
          if (px >= 0 && px < width && py >= 0 && py < height) {
            sum += gray[py * width + px];
            cnt++;
          }
        }
      }
      if (cnt === 0) return null;
      const mean = sum / cnt;
      cellMeans[r][c] = mean;
      if (r === 0 || r === 5 || c === 0 || c === 5) {
        borderVals.push(mean);
      } else {
        innerVals.push(mean);
      }
    }
  }

  borderVals.sort((a, b) => a - b);
  innerVals.sort((a, b) => a - b);

  // Reference dark intensity from border median, light intensity from top 3 inner cells
  const darkRef = borderVals[Math.floor(borderVals.length * 0.5)];
  const lightRef = (innerVals[innerVals.length - 1] + innerVals[innerVals.length - 2] + innerVals[innerVals.length - 3]) / 3;

  if (lightRef - darkRef < 24) {
    return null;
  }

  const threshold = (darkRef + lightRef) * 0.5;

  // Verify solid black outer border (at least 18 of 20 cells dark)
  let darkBorderCount = 0;
  for (let i = 0; i < borderVals.length; i++) {
    if (borderVals[i] < threshold) darkBorderCount++;
  }
  if (darkBorderCount < 18) {
    return null;
  }

  // Extract inner 4x4 grid (1 = white, 0 = black)
  const inner4x4 = [];
  for (let r = 0; r < 4; r++) {
    const row = [];
    for (let c = 0; c < 4; c++) {
      row.push(cellMeans[r + 1][c + 1] >= threshold ? 1 : 0);
    }
    inner4x4.push(row);
  }

  return matchMarkerGrid(inner4x4, maxHamming);
}

/**
 * Detect DICT_4X4_50 ArUco markers in an ImageData ({ data, width, height }).
 * Works directly on CanvasRenderingContext2D.getImageData() in browsers and synthetic buffers in Node.
 */
export function detectMarkersInImageData(imageData, options = {}) {
  if (!imageData || !imageData.data || !imageData.width || !imageData.height) {
    return [];
  }

  const {
    maxHamming = 1,
    mirrored = false,
    minMarkerSize = 18,
  } = options;

  const { width, height } = imageData;
  const gray = toGrayscale(imageData, mirrored);
  const mask = adaptiveDarkMask(gray, width, height);

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const maxBox = Math.max(width, height) * 0.98;
  const bestById = new Map();

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const startIdx = rowOff + x;
      if (!mask[startIdx] || visited[startIdx]) continue;

      // Iterative BFS for connected dark component
      let qHead = 0;
      let qTail = 0;
      queue[qTail++] = startIdx;
      visited[startIdx] = 1;

      let minX = x, maxX = x, minY = y, maxY = y;
      let count = 0;
      const boundary = [];

      while (qHead < qTail) {
        const idx = queue[qHead++];
        const cy = Math.floor(idx / width);
        const cx = idx - cy * width;
        count++;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        let isBoundary = false;

        // 4-connected neighbors
        if (cx > 0) {
          const ni = idx - 1;
          if (mask[ni]) {
            if (!visited[ni]) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          } else {
            isBoundary = true;
          }
        } else {
          isBoundary = true;
        }

        if (cx < width - 1) {
          const ni = idx + 1;
          if (mask[ni]) {
            if (!visited[ni]) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          } else {
            isBoundary = true;
          }
        } else {
          isBoundary = true;
        }

        if (cy > 0) {
          const ni = idx - width;
          if (mask[ni]) {
            if (!visited[ni]) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          } else {
            isBoundary = true;
          }
        } else {
          isBoundary = true;
        }

        if (cy < height - 1) {
          const ni = idx + width;
          if (mask[ni]) {
            if (!visited[ni]) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          } else {
            isBoundary = true;
          }
        } else {
          isBoundary = true;
        }

        if (isBoundary) {
          boundary.push({ x: cx, y: cy });
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < minMarkerSize || bh < minMarkerSize) continue;
      if (bw > maxBox && bh > maxBox) continue;
      if (bw / bh > 2.8 || bh / bw > 2.8) continue;
      if (count < bw * bh * 0.14 || boundary.length < 16) continue;

      const hull = convexHull(boundary);
      const rawQuad = fitQuadToConvexHull(hull);
      if (!rawQuad) continue;

      const corners = orderQuadClockwiseTopFirst(rawQuad);
      if (!validateQuadGeometry(corners, Math.max(12, minMarkerSize * 0.75))) continue;

      const homography = buildUnitSquareHomography(corners);
      if (!homography) continue;

      const match = sampleMarker6x6(gray, width, height, homography, maxHamming);
      if (!match) continue;

      const area = quadArea(corners[0], corners[1], corners[2], corners[3]);
      const center = {
        x: (corners[0].x + corners[1].x + corners[2].x + corners[3].x) / 4,
        y: (corners[0].y + corners[1].y + corners[2].y + corners[3].y) / 4,
      };

      const detection = {
        ...match,
        corners,
        center,
        area,
        mirrored,
      };

      const existing = bestById.get(match.id);
      if (
        !existing ||
        detection.hammingDistance < existing.hammingDistance ||
        (detection.hammingDistance === existing.hammingDistance && detection.area > existing.area)
      ) {
        bestById.set(match.id, detection);
      }
    }
  }

  return Array.from(bestById.values()).sort((a, b) => a.id - b.id);
}

/**
 * Render a crisp black-and-white printable SVG for ClassPulse Card 01..40 (IDs 0..39).
 * Upright card: A on top, B on right (rotated 90deg CW so upright when rotated 90deg CCW),
 * C on bottom (180deg), D on left (270deg).
 */
export function renderCardSvg(cardNumber, options = {}) {
  const num = Number(cardNumber);
  if (!Number.isInteger(num) || num < 1 || num > CARD_COUNT) {
    throw new RangeError(`Card number must be an integer between 1 and ${CARD_COUNT}, got ${cardNumber}`);
  }
  const id = num - 1;
  const grid6 = buildFullMarkerGrid(id, 0);
  const cardText = `CARD ${String(num).padStart(2, '0')}`;
  const idText = `ID ${String(id).padStart(2, '0')}`;
  const viewSize = 400;
  const markerOrigin = 92;
  const markerSize = 216;
  const cellSize = markerSize / 6; // 36

  const rects = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      if (grid6[r][c] === 0) {
        const rx = markerOrigin + c * cellSize;
        const ry = markerOrigin + r * cellSize;
        // +0.4 prevents hairline antialias seams between adjacent black cells in print/SVG
        rects.push(`<rect x="${rx}" y="${ry}" width="${cellSize + 0.4}" height="${cellSize + 0.4}" fill="#000000"/>`);
      }
    }
  }

  const label = options.studentAlias ? `${cardText} · ${String(options.studentAlias).slice(0, 20)}` : cardText;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="${options.width || 400}" height="${options.height || 400}" role="img" aria-label="ClassPulse ${cardText} ArUco marker">`,
    `<rect x="0" y="0" width="${viewSize}" height="${viewSize}" fill="#FFFFFF"/>`,
    `<rect x="6" y="6" width="${viewSize - 12}" height="${viewSize - 12}" fill="none" stroke="#111111" stroke-width="2" stroke-dasharray="8 6"/>`,
    // Quiet white zone around marker
    `<rect x="70" y="70" width="260" height="260" fill="#FFFFFF"/>`,
    // 6x6 ArUco marker
    ...rects,
    // Directional option letters (large, bold, black-and-white)
    `<text x="200" y="54" text-anchor="middle" font-family="Noto Sans, Arial, sans-serif" font-size="38" font-weight="800" fill="#000000">A</text>`,
    `<text x="346" y="200" text-anchor="middle" dominant-baseline="central" font-family="Noto Sans, Arial, sans-serif" font-size="38" font-weight="800" fill="#000000" transform="rotate(90 346 200)">B</text>`,
    `<text x="200" y="346" text-anchor="middle" dominant-baseline="central" font-family="Noto Sans, Arial, sans-serif" font-size="38" font-weight="800" fill="#000000" transform="rotate(180 200 346)">C</text>`,
    `<text x="54" y="200" text-anchor="middle" dominant-baseline="central" font-family="Noto Sans, Arial, sans-serif" font-size="38" font-weight="800" fill="#000000" transform="rotate(270 54 200)">D</text>`,
    // Corner metadata outside quiet zone
    `<text x="22" y="34" font-family="Noto Sans, Arial, sans-serif" font-size="14" font-weight="700" fill="#222222">${escapeSvgText(label)}</text>`,
    `<text x="378" y="382" text-anchor="end" font-family="Noto Sans, Arial, sans-serif" font-size="12" font-weight="600" fill="#444444">Sikau Nepal · ${idText}</text>`,
    `</svg>`,
  ].join('');
}

function escapeSvgText(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Stabilize repeated camera frame detections, deduplicate by (questionId, markerId),
 * and flag `conflict` (flipped choice) or `low_confidence` (hamming > 0 or single read).
 */
export function createScanStabilizer({
  minConsistentReads = 2,
  windowMs = 4000,
  allowLiveUpdate = false,
} = {}) {
  const entries = new Map();

  function makeKey(questionId, markerId) {
    return `${questionId}::${markerId}`;
  }

  function observe(detection, { questionId = 'default', now = Date.now() } = {}) {
    if (!detection || typeof detection.id !== 'number' || !CHOICES.includes(detection.choice)) {
      return null;
    }

    const key = makeKey(questionId, detection.id);
    let state = entries.get(key);
    if (!state) {
      state = {
        questionId,
        markerId: detection.id,
        cardNumber: detection.cardNumber ?? detection.id + 1,
        cardLabel: detection.cardLabel ?? `CARD ${String((detection.id ?? 0) + 1).padStart(2, '0')}`,
        history: [],
        lockedChoice: null,
        resolvedByTeacher: false,
        status: 'low_confidence',
        choice: detection.choice,
        conflictingChoices: [],
        consistentReads: 0,
        hammingDistance: detection.hammingDistance ?? 0,
        confidence: detection.confidence ?? 1.0,
        lastSeenAt: now,
      };
      entries.set(key, state);
    }

    // Prune rolling window reads
    state.history = state.history.filter((h) => now - h.at <= windowMs);
    state.history.push({
      choice: detection.choice,
      hammingDistance: detection.hammingDistance ?? 0,
      confidence: detection.confidence ?? 1.0,
      at: now,
    });
    state.lastSeenAt = now;

    // If already teacher-resolved, keep teacher's decision
    if (state.resolvedByTeacher) {
      return {
        ...formatState(state),
        duplicate: true,
      };
    }

    const prevConfirmed = state.status === 'confirmed';
    const counts = new Map();
    let anyHammingError = false;
    for (const h of state.history) {
      counts.set(h.choice, (counts.get(h.choice) || 0) + 1);
      if (h.hammingDistance > 0) anyHammingError = true;
    }

    const distinctChoices = Array.from(counts.keys());

    // Conflict if locked choice differs from new choice OR multiple choices observed within window
    if (
      (state.lockedChoice && state.lockedChoice !== detection.choice) ||
      distinctChoices.length > 1
    ) {
      if (allowLiveUpdate) {
        let trailingCount = 0;
        let trailingHasHammingError = false;
        for (let i = state.history.length - 1; i >= 0; i -= 1) {
          if (state.history[i].choice === detection.choice) {
            trailingCount += 1;
            if (state.history[i].hammingDistance > 0) trailingHasHammingError = true;
          } else {
            break;
          }
        }
        state.consistentReads = trailingCount;
        state.choice = detection.choice;
        state.hammingDistance = detection.hammingDistance ?? 0;

        if (trailingCount >= minConsistentReads && !trailingHasHammingError) {
          state.history = state.history.filter((h) => h.choice === detection.choice);
          state.lockedChoice = detection.choice;
          state.status = 'confirmed';
          state.conflictingChoices = [];
          state.confidence = 1.0;
          return {
            ...formatState(state),
            duplicate: false,
            updated: true,
          };
        }

        state.status = 'low_confidence';
        state.confidence = trailingHasHammingError ? 0.55 : 0.65;
        return {
          ...formatState(state),
          duplicate: false,
        };
      }

      const mergedChoices = new Set(distinctChoices);
      if (state.lockedChoice) mergedChoices.add(state.lockedChoice);
      state.status = 'conflict';
      state.conflictingChoices = Array.from(mergedChoices).sort();
      state.choice = state.lockedChoice || detection.choice;
      state.consistentReads = counts.get(detection.choice) || 1;
      state.hammingDistance = detection.hammingDistance ?? 0;
      state.confidence = 0.4;
      return {
        ...formatState(state),
        duplicate: false,
      };
    }

    const consistentCount = counts.get(detection.choice) || 1;
    state.consistentReads = consistentCount;
    state.choice = detection.choice;
    state.hammingDistance = detection.hammingDistance ?? 0;

    if (consistentCount >= minConsistentReads && !anyHammingError) {
      state.status = 'confirmed';
      state.lockedChoice = detection.choice;
      state.confidence = 1.0;
      state.conflictingChoices = [];
      return {
        ...formatState(state),
        duplicate: prevConfirmed && state.lockedChoice === detection.choice,
      };
    }

    // Single read or non-zero Hamming distance -> low_confidence for teacher confirmation
    state.status = 'low_confidence';
    state.confidence = anyHammingError ? 0.65 : 0.55;
    return {
      ...formatState(state),
      duplicate: false,
    };
  }

  function resolveConflict(questionId, markerId, chosenChoice) {
    if (!CHOICES.includes(chosenChoice)) {
      throw new Error(`Invalid choice: ${chosenChoice}`);
    }
    const key = makeKey(questionId, markerId);
    const state = entries.get(key);
    if (!state) return null;
    state.choice = chosenChoice;
    state.lockedChoice = chosenChoice;
    state.status = 'confirmed';
    state.resolvedByTeacher = true;
    state.conflictingChoices = [];
    state.confidence = 1.0;
    return formatState(state);
  }

  function getSnapshot(questionId) {
    const out = [];
    for (const state of entries.values()) {
      if (!questionId || state.questionId === questionId) {
        out.push(formatState(state));
      }
    }
    return out.sort((a, b) => a.markerId - b.markerId);
  }

  function reset(questionId) {
    if (!questionId) {
      entries.clear();
      return;
    }
    for (const [key, state] of entries.entries()) {
      if (state.questionId === questionId) {
        entries.delete(key);
      }
    }
  }

  return {
    observe,
    resolveConflict,
    getSnapshot,
    reset,
  };
}

function formatState(state) {
  return {
    questionId: state.questionId,
    markerId: state.markerId,
    cardNumber: state.cardNumber,
    cardLabel: state.cardLabel,
    choice: state.choice,
    lockedChoice: state.lockedChoice,
    status: state.status,
    consistentReads: state.consistentReads,
    conflictingChoices: state.conflictingChoices.slice(),
    hammingDistance: state.hammingDistance,
    confidence: state.confidence,
    resolvedByTeacher: state.resolvedByTeacher,
    lastSeenAt: state.lastSeenAt,
  };
}

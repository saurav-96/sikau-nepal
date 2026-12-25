import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { decodePngToRgba } from '../../scripts/generate-card-01-png.mjs';
import {
  CARD_COUNT,
  CHOICES,
  DICT_4X4_50_CODES,
  buildFullMarkerGrid,
  codeToGrid,
  createScanStabilizer,
  detectMarkersInImageData,
  gridToCode,
  hammingDistance16,
  matchMarkerGrid,
  renderCardSvg,
  renderMarkerToImageData,
  rotateGridCCW,
} from '../../src/lib/domain/aruco.js';

/**
 * Independent synthetic marker renderer (used in unit tests to verify the detector
 * does not rely on any hidden coupling with `renderMarkerToImageData`).
 * NOTE: Synthetic pixel buffers verify decoder bit-tables and rotation geometry only —
 * this is NOT a physical classroom camera test.
 */
function renderIndependentSyntheticMarker(code16, rotationStepsCCW = 0, size = 210, margin = 30) {
  const inner = Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 4 }, (_, c) => (code16 >>> (15 - (r * 4 + c))) & 1)
  );
  let full = Array.from({ length: 6 }, (_, r) =>
    Array.from({ length: 6 }, (_, c) =>
      r === 0 || r === 5 || c === 0 || c === 5 ? 0 : inner[r - 1][c - 1]
    )
  );
  for (let s = 0; s < rotationStepsCCW; s++) {
    const next = Array.from({ length: 6 }, () => new Array(6));
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        next[r][c] = full[c][5 - r];
      }
    }
    full = next;
  }

  const data = new Uint8ClampedArray(size * size * 4);
  data.fill(255);
  const span = size - margin * 2;
  const cell = span / 6;

  for (let y = margin; y < size - margin; y++) {
    const r = Math.min(5, Math.floor((y - margin) / cell));
    for (let x = margin; x < size - margin; x++) {
      const c = Math.min(5, Math.floor((x - margin) / cell));
      const v = full[r][c] === 1 ? 255 : 0;
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  return { data, width: size, height: size };
}

describe('ArUco DICT_4X4_50 Bit Table & Geometry', () => {
  it('matches exact OpenCV DICT_4X4_50 reference bit codes for cards 01–40', () => {
    assert.equal(CARD_COUNT, 40);
    assert.equal(DICT_4X4_50_CODES.length, 40);

    // Independent reference spot checks from OpenCV DICT_4X4_50
    assert.equal(DICT_4X4_50_CODES[0], 0xB532, 'Card 01 = ID 0 must be 0xB532');
    assert.equal(DICT_4X4_50_CODES[1], 0x0F9A, 'Card 02 = ID 1 must be 0x0F9A');
    assert.equal(DICT_4X4_50_CODES[2], 0x332D, 'Card 03 = ID 2 must be 0x332D');
    assert.equal(DICT_4X4_50_CODES[17], 0x6600, 'Card 18 = ID 17 must be 0x6600');
    assert.equal(DICT_4X4_50_CODES[39], 0x1C5A, 'Card 40 = ID 39 must be 0x1C5A');
  });

  it('has 160 unique non-colliding rotated 4x4 bit patterns across cards 01–40', () => {
    const seenCodes = new Set();
    for (let id = 0; id < 40; id++) {
      const base = codeToGrid(DICT_4X4_50_CODES[id]);
      assert.equal(gridToCode(base), DICT_4X4_50_CODES[id]);
      for (let rot = 0; rot < 4; rot++) {
        const rotated = rotateGridCCW(base, rot);
        const code = gridToCode(rotated);
        assert.equal(seenCodes.has(code), false, `Collision for ID ${id} rot ${rot}`);
        seenCodes.add(code);

        const matched = matchMarkerGrid(rotated, 0);
        assert.ok(matched, `Exact match failed for ID ${id} rot ${rot}`);
        assert.equal(matched.id, id);
        assert.equal(matched.cardNumber, id + 1);
        assert.equal(matched.choice, CHOICES[rot]);
        assert.equal(matched.rotationCCW, rot * 90);
        assert.equal(matched.hammingDistance, 0);
      }
    }
    assert.equal(seenCodes.size, 160);
  });

  it('keeps 1-cell solid black outer border on 6x6 marker grid', () => {
    const full = buildFullMarkerGrid(0, 0);
    assert.equal(full.length, 6);
    for (let i = 0; i < 6; i++) {
      assert.equal(full[0][i], 0);
      assert.equal(full[5][i], 0);
      assert.equal(full[i][0], 0);
      assert.equal(full[i][5], 0);
    }
  });

  it('computes accurate Hamming distances', () => {
    assert.equal(hammingDistance16(0xB532, 0xB532), 0);
    assert.equal(hammingDistance16(0xB532, 0xB533), 1);
    assert.equal(hammingDistance16(0x0000, 0xFFFF), 16);
  });
});

describe('ArUco Synthetic Pixel-Buffer Detection (Not a Physical Camera Test)', () => {
  it('accurately decodes all 40 cards across 0°, 90° CCW, 180°, 270° CCW (160/160 synthetic images)', () => {
    const rotationToChoice = [
      [0, 'A'],
      [90, 'B'],
      [180, 'C'],
      [270, 'D'],
    ];

    for (let id = 0; id < 40; id++) {
      for (const [deg, expectedChoice] of rotationToChoice) {
        const img = renderMarkerToImageData(id, { size: 200, rotationCCW: deg, margin: 28 });
        const detections = detectMarkersInImageData(img);
        assert.equal(
          detections.length,
          1,
          `Expected 1 detection for Card ${id + 1} at ${deg}° CCW, got ${detections.length}`
        );
        assert.equal(detections[0].id, id);
        assert.equal(detections[0].cardNumber, id + 1);
        assert.equal(detections[0].choice, expectedChoice);
        assert.equal(detections[0].hammingDistance, 0);
      }
    }
  });

  it('accurately decodes independently synthesized reference markers (Cards 01, 02, 03, 18, 40)', () => {
    const refs = [
      { id: 0, code: 0xB532 },
      { id: 1, code: 0x0F9A },
      { id: 2, code: 0x332D },
      { id: 17, code: 0x6600 },
      { id: 39, code: 0x1C5A },
    ];
    for (const ref of refs) {
      for (let step = 0; step < 4; step++) {
        const img = renderIndependentSyntheticMarker(ref.code, step);
        const detections = detectMarkersInImageData(img);
        assert.equal(detections.length, 1);
        assert.equal(detections[0].id, ref.id);
        assert.equal(detections[0].choice, CHOICES[step]);
      }
    }
  });

  it('decodes slightly tilted markers and supports mirrored front-camera frames', () => {
    // 10 degrees CCW tilt around upright -> still choice A
    const tiltedA = renderMarkerToImageData(6, { size: 260, rotationCCW: 10, margin: 45 });
    const detTilted = detectMarkersInImageData(tiltedA);
    assert.equal(detTilted.length, 1);
    assert.equal(detTilted[0].id, 6);
    assert.equal(detTilted[0].choice, 'A');

    // Mirror an image horizontally, then decode with mirrored: true
    const original = renderMarkerToImageData(12, { size: 220, rotationCCW: 90, margin: 30 });
    const mirroredData = new Uint8ClampedArray(original.data.length);
    for (let y = 0; y < original.height; y++) {
      for (let x = 0; x < original.width; x++) {
        const src = (y * original.width + (original.width - 1 - x)) * 4;
        const dst = (y * original.width + x) * 4;
        mirroredData[dst] = original.data[src];
        mirroredData[dst + 1] = original.data[src + 1];
        mirroredData[dst + 2] = original.data[src + 2];
        mirroredData[dst + 3] = 255;
      }
    }
    const detMirrored = detectMarkersInImageData(
      { data: mirroredData, width: original.width, height: original.height },
      { mirrored: true }
    );
    assert.equal(detMirrored.length, 1);
    assert.equal(detMirrored[0].id, 12);
    assert.equal(detMirrored[0].choice, 'B');
  });

  it('renders crisp printable B&W SVG cards for cards 01–40', () => {
    const svg01 = renderCardSvg(1, { studentAlias: 'Asha T.' });
    assert.match(svg01, /<svg[^>]+role="img"/);
    assert.match(svg01, /CARD 01/);
    assert.match(svg01, /Asha T\./);
    assert.match(svg01, />A<\/text>/);
    assert.match(svg01, />B<\/text>/);
    assert.match(svg01, />C<\/text>/);
    assert.match(svg01, />D<\/text>/);

    const svg40 = renderCardSvg(40);
    assert.match(svg40, /CARD 40/);
    assert.match(svg40, /ID 39/);

    assert.throws(() => renderCardSvg(0), RangeError);
    assert.throws(() => renderCardSvg(41), RangeError);
  });
});

describe('ClassPulse Scan Stabilizer — Stabilization, Deduplication & Conflict Detection', () => {
  it('requires minConsistentReads before confirming, deduplicates repeats, and flags flipped choices as conflicts', () => {
    const stabilizer = createScanStabilizer({ minConsistentReads: 2, windowMs: 4000 });
    const qId = 'q-fractions-1';

    // 1st read -> low_confidence (not yet confirmed)
    const r1 = stabilizer.observe({ id: 6, choice: 'A', hammingDistance: 0, confidence: 1 }, { questionId: qId, now: 1000 });
    assert.equal(r1.status, 'low_confidence');
    assert.equal(r1.duplicate, false);

    // 2nd consistent read -> confirmed
    const r2 = stabilizer.observe({ id: 6, choice: 'A', hammingDistance: 0, confidence: 1 }, { questionId: qId, now: 1400 });
    assert.equal(r2.status, 'confirmed');
    assert.equal(r2.lockedChoice, 'A');
    assert.equal(r2.duplicate, false);

    // 3rd identical read -> deduplicated
    const r3 = stabilizer.observe({ id: 6, choice: 'A', hammingDistance: 0, confidence: 1 }, { questionId: qId, now: 1800 });
    assert.equal(r3.status, 'confirmed');
    assert.equal(r3.duplicate, true);

    // Pupil rotates card from A -> C -> conflict flagged for teacher review
    const r4 = stabilizer.observe({ id: 6, choice: 'C', hammingDistance: 0, confidence: 1 }, { questionId: qId, now: 2200 });
    assert.equal(r4.status, 'conflict');
    assert.deepEqual(r4.conflictingChoices, ['A', 'C']);

    // Teacher resolves conflict to C -> stays confirmed even if stale frames arrive
    const resolved = stabilizer.resolveConflict(qId, 6, 'C');
    assert.equal(resolved.status, 'confirmed');
    assert.equal(resolved.choice, 'C');
    assert.equal(resolved.resolvedByTeacher, true);

    const r5 = stabilizer.observe({ id: 6, choice: 'A', hammingDistance: 0, confidence: 1 }, { questionId: qId, now: 2500 });
    assert.equal(r5.choice, 'C');
    assert.equal(r5.duplicate, true);
  });

  it('keeps non-zero Hamming distance detections in low_confidence for teacher verification', () => {
    const stabilizer = createScanStabilizer({ minConsistentReads: 2, windowMs: 4000 });
    const qId = 'q-fractions-2';
    stabilizer.observe({ id: 2, choice: 'B', hammingDistance: 1, confidence: 0.72 }, { questionId: qId, now: 1000 });
    const r2 = stabilizer.observe({ id: 2, choice: 'B', hammingDistance: 1, confidence: 0.72 }, { questionId: qId, now: 1300 });
    assert.equal(r2.status, 'low_confidence');
  });

  it('smoothly updates Card 01 across A -> B -> C -> D when allowLiveUpdate is enabled', () => {
    const stabilizer = createScanStabilizer({
      minConsistentReads: 2,
      windowMs: 4000,
      allowLiveUpdate: true,
    });
    const qId = 'q-live-card-01';
    let t = 1000;
    for (const expected of ['A', 'B', 'C', 'D']) {
      const first = stabilizer.observe(
        { id: 0, choice: expected, hammingDistance: 0, confidence: 1 },
        { questionId: qId, now: t }
      );
      assert.equal(first.status, 'low_confidence');
      t += 250;
      const second = stabilizer.observe(
        { id: 0, choice: expected, hammingDistance: 0, confidence: 1 },
        { questionId: qId, now: t }
      );
      assert.equal(second.status, 'confirmed');
      assert.equal(second.choice, expected);
      assert.equal(second.lockedChoice, expected);
      t += 250;
    }
  });

  it('decodes public/cards/card-01-bikash.png cleanly across 0°, 90° CCW, 180°, and 270° CCW', () => {
    const pngPath = path.resolve(process.cwd(), 'public', 'cards', 'card-01-bikash.png');
    assert.equal(fs.existsSync(pngPath), true, 'public/cards/card-01-bikash.png must exist');
    const baseImg = decodePngToRgba(fs.readFileSync(pngPath));

    const rotateCCW = (img, steps) => {
      let cur = img;
      for (let s = 0; s < steps; s += 1) {
        const nextW = cur.height;
        const nextH = cur.width;
        const out = new Uint8ClampedArray(nextW * nextH * 4);
        for (let y = 0; y < cur.height; y += 1) {
          for (let x = 0; x < cur.width; x += 1) {
            const nx = y;
            const ny = cur.width - 1 - x;
            const src = (y * cur.width + x) * 4;
            const dst = (ny * nextW + nx) * 4;
            out[dst] = cur.data[src];
            out[dst + 1] = cur.data[src + 1];
            out[dst + 2] = cur.data[src + 2];
            out[dst + 3] = cur.data[src + 3];
          }
        }
        cur = { data: out, width: nextW, height: nextH };
      }
      return cur;
    };

    for (let step = 0; step < 4; step += 1) {
      const detections = detectMarkersInImageData(rotateCCW(baseImg, step), { maxHamming: 0 });
      assert.equal(detections.length, 1);
      assert.equal(detections[0].id, 0);
      assert.equal(detections[0].cardNumber, 1);
      assert.equal(detections[0].choice, CHOICES[step]);
      assert.equal(detections[0].hammingDistance, 0);
    }
  });
});

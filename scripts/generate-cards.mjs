#!/usr/bin/env node
/**
 * Sikau Nepal — Standalone Printable ClassPulse ArUco Card Kit Generator & Self-Verifier
 *
 * Generates `dist-cards/sikau-cards-01-40.html` containing:
 *  - Teacher Quick-Start Guide (EN / नेपाली)
 *  - Lesson Observation & Paper Tally Sheet
 *  - All 40 crisp black-and-white DICT_4X4_50 ArUco response cards (Cards 01–40, IDs 0–39), 2 per A4 page
 *
 * And runs an automated 160-case self-verification (40 cards x 4 CCW rotations: 0->A, 90->B, 180->C, 270->D)
 * using the pure-JS `detectMarkersInImageData` detector!
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CARD_COUNT,
  CHOICES,
  detectMarkersInImageData,
  renderCardSvg,
  renderMarkerToImageData,
} from '../src/lib/domain/aruco.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'dist-cards');
const OUT_FILE = path.join(OUT_DIR, 'sikau-cards-01-40.html');

function verifyAllMarkers() {
  let passed = 0;
  const failures = [];

  for (let id = 0; id < CARD_COUNT; id++) {
    for (let rotIdx = 0; rotIdx < 4; rotIdx++) {
      const rotationCCW = rotIdx * 90;
      const expectedChoice = CHOICES[rotIdx];
      const img = renderMarkerToImageData(id, { size: 220, rotationCCW, margin: 28 });
      const detections = detectMarkersInImageData(img);

      if (
        detections.length === 1 &&
        detections[0].id === id &&
        detections[0].choice === expectedChoice &&
        detections[0].hammingDistance === 0
      ) {
        passed++;
      } else {
        failures.push({
          cardNumber: id + 1,
          id,
          rotationCCW,
          expectedChoice,
          got: detections.map((d) => ({ id: d.id, choice: d.choice, dist: d.hammingDistance })),
        });
      }
    }
  }

  return { total: CARD_COUNT * 4, passed, failures };
}

function buildPrintableHtml() {
  const cardPages = [];
  for (let i = 1; i <= CARD_COUNT; i += 2) {
    const svg1 = renderCardSvg(i, { width: 340, height: 340 });
    const svg2 = i + 1 <= CARD_COUNT ? renderCardSvg(i + 1, { width: 340, height: 340 }) : '';
    cardPages.push(`
      <section class="page card-page">
        <div class="card-slot">${svg1}</div>
        <div class="cut-line"><span>✂ Cut along dashed line / ड्यास लाइनमा काट्नुहोस्</span></div>
        <div class="card-slot">${svg2}</div>
      </section>
    `);
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sikau Nepal — ClassPulse Classroom Kit (Cards 01–40)</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Noto Sans", "Noto Sans Devanagari", Arial, sans-serif;
      color: #111111;
      background: #f5f6f8;
    }
    .page {
      width: 210mm;
      min-height: 297mm;
      margin: 12px auto;
      padding: 14mm 16mm;
      background: #ffffff;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);
      page-break-after: always;
      break-after: page;
    }
    .card-page {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      padding: 10mm 14mm;
    }
    .card-slot {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100%;
      flex: 1;
    }
    .cut-line {
      width: 100%;
      border-top: 1.5px dashed #555555;
      text-align: center;
      margin: 6mm 0;
      position: relative;
    }
    .cut-line span {
      position: relative;
      top: -10px;
      background: #ffffff;
      padding: 0 10px;
      font-size: 11px;
      color: #444444;
    }
    h1 { margin: 0 0 8px; font-size: 24px; color: #122F46; }
    h2 { margin: 18px 0 8px; font-size: 16px; color: #006E64; }
    p, li { font-size: 13px; line-height: 1.55; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
    th, td { border: 1px solid #333333; padding: 6px 8px; text-align: left; }
    th { background: #eef2f5; }
    .box { border: 1.5px solid #122F46; padding: 10px 14px; border-radius: 6px; margin-top: 12px; }
    @media print {
      body { background: #ffffff; }
      .page { margin: 0; box-shadow: none; width: auto; min-height: 290mm; }
    }
  </style>
</head>
<body>
  <section class="page">
    <h1>Sikau Nepal (सिकाऔँ नेपाल) — ClassPulse Classroom Kit</h1>
    <p><strong>Compatible with OpenCV DICT_4X4_50 (Cards 01–40 = Marker IDs 0–39)</strong></p>

    <div class="box">
      <h2>How to use the cards / कार्ड प्रयोग गर्ने तरिका</h2>
      <ol>
        <li>Print in plain black-and-white on standard A4 paper (matte finish — avoid glossy lamination glare).</li>
        <li>Cut along the dashed middle line (2 cards per A4 page). Keep the white quiet border intact!</li>
        <li>Assign one card number (01–40) per pupil in your class roster.</li>
        <li>Pupils hold the card flat with their chosen letter (<strong>A, B, C, or D</strong>) at the <strong>TOP</strong>:
          <ul>
            <li><strong>A</strong> on top = upright (0°)</li>
            <li><strong>B</strong> on top = rotated 90° counterclockwise</li>
            <li><strong>C</strong> on top = rotated 180°</li>
            <li><strong>D</strong> on top = rotated 270° counterclockwise (90° clockwise)</li>
          </ul>
        </li>
        <li>Scan once around the room on the teacher phone. Frames are processed on-device and discarded immediately — zero photos are stored.</li>
      </ol>
    </div>

    <h2>Paper Fallback — Lesson Observation & Tally Sheet</h2>
    <p>Use this sheet if the teacher phone battery is low or camera scanning is unavailable:</p>
    <table>
      <thead>
        <tr>
          <th>Question #</th>
          <th>Skill / Topic</th>
          <th>Choice A</th>
          <th>Choice B</th>
          <th>Choice C</th>
          <th>Choice D</th>
          <th>Missing / Unknown</th>
          <th>Top Confirmed Cause</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>1</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
        <tr><td>2</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
        <tr><td>3</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
        <tr><td>4</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
        <tr><td>5</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      </tbody>
    </table>
    <p style="margin-top: 14px; font-size: 11px; color: #444;">
      Reminder: A wrong option suggests a possible misconception for teacher confirmation — it never proves one.
    </p>
  </section>

  ${cardPages.join('\n')}
</body>
</html>
`;
}

// Run verification and generate output
const verification = verifyAllMarkers();
if (verification.failures.length > 0) {
  console.error(
    `[generate-cards] FAILED verification: ${verification.passed}/${verification.total} passed.`
  );
  console.error(JSON.stringify(verification.failures.slice(0, 10), null, 2));
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_FILE, buildPrintableHtml(), 'utf8');

console.log(
  `[generate-cards] Verified ${verification.passed}/${verification.total} ArUco marker states (Cards 01–40 x 4 rotations).`
);
console.log(`[generate-cards] Wrote printable kit to ${OUT_FILE}`);

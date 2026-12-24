'use client';

import { useI18n } from '@/lib/i18n';

// Authentic 6x6 ArUco grid for Card 07 (ID 6, code 0x9E2E)
// 1 = white cell, 0 = black cell, surrounded by 1-cell solid black border
const CARD_07_INNER = [
  [1, 0, 0, 1],
  [1, 1, 1, 0],
  [0, 0, 1, 0],
  [1, 1, 1, 0],
];

export default function HeroIllustration() {
  const { lang } = useI18n();
  const isNe = lang === 'ne';

  const titleText = isNe
    ? 'कागजको कार्ड, शिक्षकको फोन स्क्यान, र शिक्षा पासपोर्ट जडान चित्र'
    : 'Paper response card scanned by a teacher phone connecting to a Shiksha Passport next-step card';

  const descText = isNe
    ? 'बायाँपट्टि A/B/C/D घुमाउन मिल्ने श्यामश्वेत कागजको कार्ड छ, बीचमा शिक्षकको फोनले उपकरणमै स्क्यान गर्दैछ, र दायाँपट्टि विद्यार्थीको अर्को अभ्यास चरण देखाउने शिक्षा पासपोर्ट छ।'
    : 'Left: a black-and-white rotating paper card with A, B, C, and D sides. Center: a teacher smartphone scanning the marker on-device. Right: a Shiksha Passport card showing the next reviewed practice step.';

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#122333] p-3 sm:p-4 shadow-sm">
        <svg
          viewBox="0 0 640 340"
          role="img"
          aria-labelledby="hero-illus-title hero-illus-desc"
          className="w-full h-auto block"
        >
          <title id="hero-illus-title">{titleText}</title>
          <desc id="hero-illus-desc">{descText}</desc>

          <defs>
            <linearGradient id="bgWash" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#122F46" stopOpacity="0.06" />
              <stop offset="50%" stopColor="#006E64" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#FFB460" stopOpacity="0.10" />
            </linearGradient>
            <marker
              id="flowArrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#006E64" />
            </marker>
          </defs>

          {/* Subtle panel backdrop */}
          <rect x="6" y="6" width="628" height="328" rx="16" fill="url(#bgWash)" />

          {/* Connecting flow arrows */}
          <path
            d="M 186 168 C 208 168, 212 168, 232 168"
            fill="none"
            stroke="#006E64"
            strokeWidth="2.5"
            strokeDasharray="6 4"
            markerEnd="url(#flowArrow)"
          />
          <path
            d="M 384 168 C 406 168, 412 168, 430 168"
            fill="none"
            stroke="#006E64"
            strokeWidth="2.5"
            strokeDasharray="6 4"
            markerEnd="url(#flowArrow)"
          />

          {/* STEP 1: Rotating Black-and-White Paper Response Card */}
          <g transform="translate(22, 46)">
            <rect
              x="0"
              y="0"
              width="160"
              height="244"
              rx="14"
              fill="#FFFFFF"
              stroke="#122F46"
              strokeWidth="2.5"
            />
            {/* Top label A */}
            <text
              x="80"
              y="26"
              textAnchor="middle"
              fontSize="16"
              fontWeight="800"
              fill="#122F46"
            >
              A
            </text>
            {/* Right label B */}
            <text
              x="145"
              y="126"
              textAnchor="middle"
              fontSize="14"
              fontWeight="800"
              fill="#122F46"
              transform="rotate(90 145 122)"
            >
              B
            </text>
            {/* Bottom label C */}
            <text
              x="80"
              y="214"
              textAnchor="middle"
              fontSize="14"
              fontWeight="800"
              fill="#122F46"
            >
              C
            </text>
            {/* Left label D */}
            <text
              x="16"
              y="126"
              textAnchor="middle"
              fontSize="14"
              fontWeight="800"
              fill="#122F46"
              transform="rotate(-90 16 122)"
            >
              D
            </text>

            {/* 6x6 Solid Black-and-White ArUco Marker (Card 07) */}
            <g transform="translate(32, 62)">
              {/* Outer 6x6 solid black border */}
              <rect x="0" y="0" width="96" height="96" fill="#0B1620" />
              {/* Inner 4x4 grid (each cell 16x16) */}
              {CARD_07_INNER.map((row, rIdx) =>
                row.map((cell, cIdx) => (
                  <rect
                    key={`${rIdx}-${cIdx}`}
                    x={16 + cIdx * 16}
                    y={16 + rIdx * 16}
                    width="16"
                    height="16"
                    fill={cell === 1 ? '#FFFFFF' : '#0B1620'}
                  />
                ))
              )}
            </g>

            {/* Card footer */}
            <rect x="20" y="222" width="120" height="16" rx="4" fill="#F1F5F9" />
            <text
              x="80"
              y="234"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="#122F46"
            >
              CARD 07 · B&amp;W PAPER
            </text>

            {/* Rotation badge */}
            <rect x="34" y="-14" width="92" height="22" rx="11" fill="#FFB460" />
            <text
              x="80"
              y="1"
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill="#122F46"
            >
              {isNe ? 'घुमाउनुहोस् A/B/C/D' : 'Rotate A/B/C/D'}
            </text>
          </g>

          {/* STEP 2: Teacher Phone Scanning On-Device */}
          <g transform="translate(238, 34)">
            {/* Phone shell */}
            <rect
              x="0"
              y="0"
              width="142"
              height="272"
              rx="22"
              fill="#122F46"
              stroke="#0B1620"
              strokeWidth="2.5"
            />
            {/* Speaker notch */}
            <rect x="52" y="10" width="38" height="4" rx="2" fill="#334E68" />
            {/* Screen */}
            <rect x="9" y="22" width="124" height="228" rx="12" fill="#0F2436" />

            {/* Top app bar inside phone */}
            <rect x="9" y="22" width="124" height="26" rx="10" fill="#006E64" />
            <text
              x="71"
              y="39"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#FFFFFF"
            >
              ClassPulse · 22/24
            </text>

            {/* Camera viewfinder area */}
            <rect
              x="18"
              y="56"
              width="106"
              height="104"
              rx="8"
              fill="#183247"
              stroke="#2AB3A6"
              strokeWidth="1.5"
            />
            {/* Reticle corners */}
            <path d="M 26 72 L 26 64 L 34 64" fill="none" stroke="#FFB460" strokeWidth="2.5" />
            <path d="M 108 64 L 116 64 L 116 72" fill="none" stroke="#FFB460" strokeWidth="2.5" />
            <path d="M 26 144 L 26 152 L 34 152" fill="none" stroke="#FFB460" strokeWidth="2.5" />
            <path d="M 108 152 L 116 152 L 116 144" fill="none" stroke="#FFB460" strokeWidth="2.5" />

            {/* Mini detected marker in viewfinder */}
            <g transform="translate(49, 84)">
              <rect x="0" y="0" width="44" height="44" fill="#FFFFFF" rx="3" />
              <rect x="4" y="4" width="36" height="36" fill="#0B1620" />
              <rect x="10" y="10" width="6" height="6" fill="#FFFFFF" />
              <rect x="28" y="10" width="6" height="6" fill="#FFFFFF" />
              <rect x="10" y="16" width="18" height="6" fill="#FFFFFF" />
              <rect x="22" y="22" width="6" height="6" fill="#FFFFFF" />
              <rect x="10" y="28" width="18" height="6" fill="#FFFFFF" />
            </g>

            {/* Decoded pill */}
            <rect x="20" y="168" width="102" height="24" rx="6" fill="#006E64" />
            <text
              x="71"
              y="184"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#FFFFFF"
            >
              {isNe ? 'कार्ड ०७ → A (पक्का)' : 'Card 07 → A (Locked)'}
            </text>

            {/* On-device privacy note */}
            <rect x="18" y="200" width="106" height="38" rx="6" fill="#142C40" />
            <text
              x="71"
              y="216"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#FFB460"
            >
              {isNe ? 'अफलाइन · उपकरणमै स्क्यान' : 'Offline · On-device scan'}
            </text>
            <text
              x="71"
              y="230"
              textAnchor="middle"
              fontSize="8"
              fill="#CBD5E1"
            >
              {isNe ? 'कुनै फोटो सुरक्षित हुँदैन' : 'No photos stored'}
            </text>
          </g>

          {/* STEP 3: Shiksha Passport Next-Step Card */}
          <g transform="translate(436, 46)">
            <rect
              x="0"
              y="0"
              width="184"
              height="244"
              rx="14"
              fill="#FFFFFF"
              stroke="#006E64"
              strokeWidth="2.5"
            />
            {/* Navy top strip */}
            <path
              d="M 0 14 Q 0 0 14 0 L 170 0 Q 184 0 184 14 L 184 44 L 0 44 Z"
              fill="#122F46"
            />
            <text
              x="14"
              y="20"
              fontSize="10.5"
              fontWeight="800"
              fill="#FFFFFF"
            >
              {isNe ? 'शिक्षा पासपोर्ट' : 'Shiksha Passport'}
            </text>
            <text
              x="14"
              y="35"
              fontSize="8.5"
              fill="#FFB460"
            >
              SKN-LRN-0007 · {isNe ? 'कक्षा ६' : 'Grade 6'}
            </text>

            {/* Reviewed status badge */}
            <rect x="14" y="56" width="156" height="44" rx="8" fill="#F0FDFA" stroke="#99F6E4" />
            <text x="24" y="73" fontSize="8.5" fontWeight="700" fill="#006E64">
              {isNe ? 'शिक्षक-समीक्षित स्थिति' : 'TEACHER-REVIEWED STATUS'}
            </text>
            <text x="24" y="90" fontSize="11.5" fontWeight="800" fill="#122F46">
              {isNe ? 'अभ्यास गर्दै · भिन्न' : 'Practising · Fractions'}
            </text>

            {/* Next step box */}
            <rect x="14" y="110" width="156" height="58" rx="8" fill="#FFFBEB" stroke="#FCD34D" />
            <text x="24" y="127" fontSize="8.5" fontWeight="700" fill="#92400E">
              {isNe ? 'अर्को अभ्यास चरण' : 'NEXT STEP'}
            </text>
            <text x="24" y="144" fontSize="11" fontWeight="800" fill="#122F46">
              1/2 + 1/8 ({isNe ? 'अर्को हप्ता' : 'Next week'})
            </text>
            <text x="24" y="159" fontSize="8.5" fill="#475569">
              {isNe ? 'स्वतन्त्र पुनः जाँच: 1/2 + 1/6 = 4/6' : 'Retest: 1/2 + 1/6 = 4/6'}
            </text>

            {/* Opaque QR box */}
            <g transform="translate(14, 180)">
              <rect x="0" y="0" width="46" height="46" rx="4" fill="#F8FAFC" stroke="#122F46" strokeWidth="1.5" />
              <rect x="5" y="5" width="11" height="11" fill="#122F46" />
              <rect x="30" y="5" width="11" height="11" fill="#122F46" />
              <rect x="5" y="30" width="11" height="11" fill="#122F46" />
              <rect x="20" y="18" width="6" height="6" fill="#006E64" />
              <rect x="30" y="24" width="8" height="6" fill="#122F46" />
              <rect x="20" y="32" width="14" height="6" fill="#122F46" />

              <text x="56" y="15" fontSize="8.5" fontWeight="700" fill="#122F46">
                {isNe ? 'गोप्य QR सन्दर्भ' : 'Opaque QR Ref'}
              </text>
              <text x="56" y="28" fontSize="8" fill="#475569">
                {isNe ? 'सार्वजनिक स्क्यान: शून्य' : 'Public scan: zero'}
              </text>
              <text x="56" y="40" fontSize="8" fill="#475569">
                {isNe ? 'व्यक्तिगत विवरण' : 'personal data'}
              </text>
            </g>
          </g>

          {/* Bottom step captions — crisp contrast in both Light and Dark themes */}
          <g>
            <rect
              x="22"
              y="300"
              width="160"
              height="24"
              rx="12"
              className="fill-slate-100 dark:fill-[#1B354B]"
            />
            <text
              x="102"
              y="316"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              className="fill-[#122F46] dark:fill-[#F1F5F9]"
            >
              {isNe ? '१. कागजको कार्ड उठाउनुहोस्' : '1. Hold up paper card'}
            </text>
          </g>
          <g>
            <rect
              x="229"
              y="308"
              width="160"
              height="24"
              rx="12"
              className="fill-teal-50 dark:fill-[#0F3534]"
            />
            <text
              x="309"
              y="324"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              className="fill-[#006E64] dark:fill-[#5EEAD4]"
            >
              {isNe ? '२. फोनबाट तुरुन्त जाँच' : '2. Instant phone scan'}
            </text>
          </g>
          <g>
            <rect
              x="448"
              y="300"
              width="160"
              height="24"
              rx="12"
              className="fill-slate-100 dark:fill-[#1B354B]"
            />
            <text
              x="528"
              y="316"
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              className="fill-[#122F46] dark:fill-[#F1F5F9]"
            >
              {isNe ? '३. अर्को चरण सुरक्षित' : '3. Carry next step'}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}

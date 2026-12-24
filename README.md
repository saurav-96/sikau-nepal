# Sikau Nepal (सिकाऔँ नेपाल)

**Who needs help before the bell rings?**

Sikau Nepal is a bilingual (English / नेपाली), offline-capable classroom feedback, peer-support, and portable learning-record web platform built for schools in Nepal. It connects three classroom workflows:

1. **ClassPulse** — Low-bandwidth formative checks using printed black-and-white rotating ArUco paper response cards (`01–40`, OpenCV `DICT_4X4_50`), scanned on-device via the teacher's phone camera (with manual entry, private response, and summary-only paper tally fallbacks), paired with **Pareto error diagnosis** so teachers confirm the top causes covering >= 80% of wrong responses.
2. **Sikau Sathi** — Explainable, deterministic peer-support matching with concrete bilingual paper-strip practice activities, tutor-load caps, partner rotation, teacher overrides/opt-outs, no-match fallback to teacher-led groups, and independent equivalent retests (never permanent "fast/slow" labels).
3. **Shiksha Passport** — Opaque-QR student learning record and school-to-school scoped transfer workflow separating teacher-approved classroom skill reviews from official school term results, with strict tenant isolation and child-safe public QR scans.

> **Prototype & Demo Notice:** This repository is a working engineering prototype and pilot proposal. All sample schools, teachers, and pupils (including Asha Tamang and Bikash Gurung) are fictional demo data. Sikau Nepal does **not** claim government/NEB/IEMIS endorsement, official exam authority, or verified field learning-impact outcomes. Any real school deployment requires legal, privacy, and school-authority review (see the Nepal Privacy & Deployment Checklist below).

- **GitHub Repository:** `https://github.com/saurav-96/sikau-nepal`
- **Live Browser-Hosted Demo (GitHub Pages):** `https://saurav-96.github.io/sikau-nepal/`
  *(GitHub Pages serves a static build running in Browser-Hosted Demo Mode with `localStorage`-persisted fictional fixtures so anyone can try every screen over HTTPS. Full server-verified sessions, CSP response headers, and PostgreSQL RLS require running the Next.js server with Supabase or local Demo Mode below.)*

---

## 1. Quick Start — One-Command Demo Mode

**Prerequisites:** Node.js 20+ (verified on Node v26.15.1).

On **Windows PowerShell 5.1** (use `npm.cmd` and `npx.cmd`, and separate commands with `;` rather than `&&`):

```powershell
npm.cmd install
npm.cmd run demo
```

On **macOS / Linux**:

```bash
npm install
npm run demo
```

Open `http://localhost:3000`.

### Demo Mode Guarantees
- Demo Mode runs **only** when `SIKAU_DEMO_MODE=true` is explicitly set (handled automatically by `npm run demo`). A real Supabase deployment never silently falls back into Demo Mode.
- Persistent demo data is stored locally in `.demo-data/store.json` (git-ignored) and auto-seeded from `src/lib/data/fixtures.js`.
- **Reset Demo Data:** Use the **Reset Demo Data** button in the header (when Demo Mode is active), send `POST /api/demo/reset`, or run:
  ```powershell
  npm.cmd run seed:demo
  ```

### Demo Accounts (Fictional Fixtures)

All demo accounts share the fictional demo password: **`DemoPass#2026`** (defined in `src/lib/data/fixtures.js`).

| Role | Email | School | Scope & Purpose in Demo |
| --- | --- | --- | --- |
| School A Admin | `admin.janata@sikau.demo` | Janata Secondary School (Demo) | Manage classes, approve/revoke teachers, enrol & CSV-import students, enter verified term marks, reissue QR cards, approve outgoing transfers |
| Teacher A (Approved) | `sita.teacher@sikau.demo` | Janata Secondary School (Demo) | Assigned to **Grade 6 - Section A only** (cannot access Grade 7-B or Himalaya Model School) |
| Teacher Pending | `pending.teacher@sikau.demo` | Janata Secondary School (Demo) | Pending approval — demonstrates zero student access until School A approves |
| Teacher Revoked | `revoked.teacher@sikau.demo` | Janata Secondary School (Demo) | Revoked staff — demonstrates immediate lockout on sign-in & sync |
| Student (Asha Tamang) | `asha.student@sikau.demo` | Janata Secondary School (Demo) | Grade 6-A (`SKN-LRN-0007`) — own strengths, next step, term marks & corrections (cannot view Bikash) |
| Student (Bikash Gurung) | `bikash.student@sikau.demo` | Janata Secondary School (Demo) | Grade 6-A (`SKN-LRN-0001`) — demonstrates student-to-student isolation |
| School B Admin | `admin.himalaya@sikau.demo` | Himalaya Model School (Demo) | Cannot read Asha before approval; requests transfer with opaque QR token & redeems one-time grant |
| Teacher B (Approved) | `ram.teacher@sikau.demo` | Himalaya Model School (Demo) | Assigned to Himalaya Grade 6-A only |

**Demo QR Reference Tokens (for `/passport` and Transfer testing):**
- Asha active card: `SKN-QR-DEMO-ASHA-2026A`
- Asha revoked card: `SKN-QR-DEMO-ASHA-REVOKED`
- Bikash active card: `SKN-QR-DEMO-BIKASH-2026A`
- Sample student activation invite: `SKN-INV-DEMO-S02`

---

## 2. Real Supabase Mode Setup

Sikau Nepal uses `@supabase/ssr` with server-verified authentication (`supabase.auth.getUser()`), strict PostgreSQL Row Level Security (RLS), and transactional SQL RPCs.

### Step 1: Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key-server-only>

SIKAU_DEMO_MODE=false
NEXT_PUBLIC_SIKAU_DEMO_MODE=false
SIKAU_SESSION_SECRET=<random-32+-byte-secret>
SIKAU_ALLOWED_EMBED_ORIGINS=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> Never commit `.env.local` or expose `SUPABASE_SERVICE_ROLE_KEY` to client code.

### Step 2: Apply SQL Migrations & Optional Seed

Apply the migrations in order against your Supabase PostgreSQL database (via Supabase SQL Editor or `psql`):

1. `supabase/migrations/0001_initial_schema.sql` — Tables, primary/foreign keys, tenant scoping constraints, and indexes.
2. `supabase/migrations/0002_rls_policies.sql` — Strict RLS policies across all tables (zero public PII, tenant isolation, assigned-class teacher scoping, self-approval prevention).
3. `supabase/migrations/0003_rpc_transactions.sql` — Transactional RPCs for idempotent offline sync, credential reissue, transfer grant issuance, and one-time transfer redemption.
4. *(Optional for staging/demo DB)* `supabase/seed.sql` — Sample directory entries, skills, and fixtures.

### Step 3: Supabase Auth Configuration

- Enable Email + Password authentication in Supabase Auth.
- Configure your Site URL and Redirect URLs to match `NEXT_PUBLIC_APP_URL`.
- Do **not** grant roles via editable user metadata; Sikau Nepal authorizes strictly via server-side `memberships` and `teacher_assignments` tables.

### Step 4: Trusted Server-Side School Activation

When a school submits a claim via `/login?tab=school&mode=register`, it enters a `pending` state. A trusted operator verifies the school's authority out-of-band and activates the school claim from the server/CLI:

```powershell
npm.cmd run approve:school -- --claim <claimId> --email <adminEmail> --name "<Admin Name>" --password "<StrongPass>" --mode supabase
```

(Pass `--mode demo` to test the operator approval workflow against the local demo store.)

### Step 5: Run Production Server

```powershell
npm.cmd run build
npm.cmd run start
```

---

## 3. Producing & Verifying ClassPulse ArUco Cards (`01–40`)

ClassPulse uses 40 standard OpenCV `DICT_4X4_50` markers (`ID 0` = Card `01` through `ID 39` = Card `40`) surrounded by a 1-cell solid black border (6x6 total grid) and a generous white quiet margin.

### Card Orientation Standard
Hold the printed card so the chosen answer letter is at the **top** facing the teacher's camera:
- **0° (upright):** `A` at top
- **90° counterclockwise:** `B` at top
- **180° counterclockwise:** `C` at top
- **270° counterclockwise:** `D` at top

### Printing Cards
1. **In-App Printable Kit:** Sign in and open `/print/cards` (supports range selection such as `01–12` or `01–40`, Teacher Guide, Lesson Observation Sheet, and 2 cards per A4 page with cut guides).
2. **Standalone CLI Generator:** Run:
   ```powershell
   node scripts/generate-cards.mjs
   ```
   This generates a standalone printable HTML card kit and verifies that all 40 markers self-decode cleanly across all four rotations.

### Printing Best Practices
- Print on **matte white paper** (avoid glossy lamination, which causes glare under classroom lights or sunlight).
- Keep the **black outer border and white quiet margin intact** when cutting along the dashed lines.
- Verify bit-table compatibility and 4-rotation decoding anytime with:
  ```powershell
  npm.cmd run test:unit
  ```

---

## 4. Embedding the Workspace in an Existing School Portal

Schools that already use an ERP or school management portal can embed the full Teacher Workspace (`/embed/teacher`) or School Admin Workspace (`/embed/school`) inside an `<iframe>` while sharing the exact same database and saved reviews as the standalone app.

### 1. Allowlist the Partner Origin
Configure `SIKAU_ALLOWED_EMBED_ORIGINS` (comma-separated origins) in your environment and/or in **School Admin -> Integration Settings**:

```env
SIKAU_ALLOWED_EMBED_ORIGINS=https://erp.example-school.edu.np,http://localhost:3000
```

`src/middleware.js` enforces:
- `Content-Security-Policy: frame-ancestors 'none'` on all non-embed routes.
- `Content-Security-Policy: frame-ancestors 'self' <SIKAU_ALLOWED_EMBED_ORIGINS>` on `/embed/*` routes.
- `Cache-Control: no-store, max-age=0`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer` on private routes.

### 2. Partner `<iframe>` Snippet
Never put secrets, session tokens, or student PII in the iframe URL:

```html
<iframe
  id="sikau-workspace"
  src="https://your-sikau-host.example/embed/teacher"
  title="Sikau Nepal Teacher Workspace"
  allow="camera"
  style="width: 100%; min-height: 820px; border: 0; border-radius: 12px;"
></iframe>
```

### 3. `postMessage` Contract
Embedded routes validate message origins against the configured allowlist and emit only minimal non-PII UI coordination events:

- `sikau:resize` — `{ type: 'sikau:resize', height: number }` so the host ERP can resize the iframe smoothly.
- `sikau:open-standalone` — `{ type: 'sikau:open-standalone', path: string }` when the user chooses to open the standalone app (for example, if a browser restricts camera permissions or third-party cookies inside an iframe).

### 4. Interactive Partner Demo
Visit `/partner-demo` to inspect a mock partner school ERP shell embedding `/embed/teacher` and `/embed/school` side-by-side with a link to open the standalone view and verify live shared state.

---

## 5. Camera & HTTPS Troubleshooting

- **HTTPS / Secure Context Requirement:** Browsers only expose `navigator.mediaDevices.getUserMedia()` on `https://` origins or `http://localhost`. Accessing a dev server over a plain LAN IP (such as `http://192.168.1.10:3000`) will block camera access until served over HTTPS (e.g., via a local TLS reverse proxy or deployed HTTPS host).
- **Camera Permission Denied:** Click the browser address bar lock/camera icon to re-allow camera access, then press **Restart Camera** in ClassPulse.
- **Mirrored Front Camera:** If scanning with a front-facing webcam/laptop camera that flips text horizontally, toggle **Mirrored View** in the ClassPulse scanner controls.
- **Classroom Glare or Low Light:** Tilt cards slightly away from overhead tube lights or windows, hold cards steady for ~1 second so the stabilizer confirms 2 consistent reads, and confirm any flagged **Conflict** or **Low Confidence** cards manually.
- **Inside an Embedded `<iframe>`:** Ensure the parent iframe includes `allow="camera"`. If browser policies still block camera access in an embedded context, click **Open in Standalone App**.
- **No-Camera Fallbacks:** Teachers can always switch immediately to **Manual Entry** (card-by-card or pupil-by-pupil A/B/C/D/Missing + Private response) or **Paper Tally** (class totals only, without attributing individual pupils).
- **Privacy Note:** Camera frames are decoded strictly in-memory on the teacher's device and immediately discarded—no photos, video frames, or pupil faces are stored or uploaded.

---

## 6. Three-Minute Judge Demo Script (Asha's Grade 6 Fractions Story)

Start Demo Mode (`npm.cmd run demo`) and open `http://localhost:3000`:

1. **0:00–0:30 — Landing & Problem Framing (`/`)**
   - Toggle **EN / नेपाली** and **Light / Dark** in the top bar (persists across every route).
   - Scroll to the **Interactive Sample** showing Asha's Grade 6 fractions check (`1/2 + 1/4 = ?`) and expandable **12 targeted problems** grouped by module.
2. **0:30–1:15 — ClassPulse & Pareto Diagnosis (`/login` -> Teacher A -> `/teacher`)**
   - Sign in as **Teacher A** (assigned only to Grade 6-A; cannot see Grade 7-B or School B).
   - Inspect the reviewed Grade 6-A fractions session (`22/24 answered, 2 missing, 12 correct, 10 wrong`). Note the clear separation from a blank live session and the **Simulated Camera Scan** disclaimer.
   - Review the **Pareto Chart** (and accessible table toggle): `5` equivalent-fraction errors + `3` adding-denominators errors = **80% of wrong answers** (with `2` missing pupils kept separate).
3. **1:15–1:55 — Sikau Sathi Peer Support & Independent Retest (`/teacher`)**
   - Open **Step 3: Support (Sikau Sathi)** to view deterministic pairs (e.g., Asha paired with Bikash for the bilingual paper-strip folding activity), teacher edit/opt-out controls, and missing-evidence pupils kept in the separate **Check In** queue.
   - Record/review the independent equivalent retest (`1/2 + 1/6 = 4/6`) and save a dated **SkillReview** (`Practising`, next check `1/2 + 1/8` next week) under **Step 4: Retest & Passport Review**.
4. **1:55–2:25 — Embedded Partner Portal & Student Privacy (`/partner-demo`, `/student`, `/passport`)**
   - Open `/partner-demo` to see the exact same saved review live inside the embedded teacher workspace.
   - Open `/passport` in a logged-out state (or scan Asha's QR while signed out): confirm **zero child PII** is exposed—only a child-safe lost-card/sign-in notice.
   - Sign in as **Asha (Student)** (`/student`): see her own strengths, next step, term marks, and correction request form—zero classmate data.
5. **2:25–3:00 — Scoped Cross-School Transfer (`/school`)**
   - Sign in as **School B Admin**: cannot see Asha's record yet. Submit a transfer request using Asha's opaque QR token + purpose/authority note.
   - Sign in as **School A Admin**: preview the exact selected fields (excluding peer histories) and approve with an expiry -> one-time recipient-bound grant token is issued.
   - Switch back to **School B Admin** and redeem the grant into a School B class -> School B now sees Asha's reviewed next step with provenance, and can print `/print/passport/<id>` (including the signed-by-hand paper transfer fallback).

---

## 7. Automated Testing & Verification

```powershell
# Lint
npm.cmd run lint

# Unit tests + repository/API end-to-end tests
npm.cmd test

# Unit tests only (ArUco DICT_4X4_50, Pareto, Sikau Sathi matcher, Passport, CSV, Offline Sync)
npm.cmd run test:unit

# Real Supabase RLS integration tests (runs when SUPABASE_TEST_URL / NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set; skips with an explicit checklist otherwise)
npm.cmd run test:rls

# Production build
npm.cmd run build
```

> **Note on Camera Tests:** Automated unit tests in `tests/unit/aruco.test.js` verify `DICT_4X4_50` bit tables and run `detectMarkersInImageData` against synthetically rendered marker pixel buffers across cards `01–40` and all four rotations (`0°`, `90° CCW`, `180°`, `270° CCW`). Synthetic pixel-buffer tests verify decoder geometry and bit matching, and are **not** a substitute for physical classroom camera lighting tests.

---

## 8. Short Privacy & Deployment Checklist for Nepal

Before deploying Sikau Nepal with any real students or schools in Nepal:

- [ ] **Legal & Statutory Review:** Conduct formal legal review against Nepal's **Individual Privacy Act, 2075 (2018)**, **Act Relating to Children, 2075 (2018)**, and applicable Ministry of Education / local municipality guidelines before onboarding live pupils.
- [ ] **School Authority & Consent:** Document school-level authorization, parent/guardian notice in Nepali (and relevant local languages), and opt-out procedures for peer activities or digital records.
- [ ] **No Unverified Claims:** Clearly label classroom practice records as school-level formative tools—not official NEB/SEE transcripts or government-endorsed registries.
- [ ] **Device Hygiene & Screen Locks:** Require PIN/biometric screen locks on teacher phones and school admin computers; train staff to sign out on shared devices (which clears local encrypted offline packs).
- [ ] **Encryption & Secure Transport:** Enforce HTTPS/TLS everywhere; keep Supabase encryption at rest enabled; rely on Web Crypto (`AES-GCM`) per-user offline storage on secure origins and fall back to paper-only mode on shared/untrusted devices.
- [ ] **Least Privilege & Immediate Revocation:** Keep `SUPABASE_SERVICE_ROLE_KEY` strictly server-side; verify RLS policies with `npm.cmd run test:rls` against staging before launch; revoke departed teachers immediately in School Admin.
- [ ] **Retention, Correction & Deletion:** Define a school-year retention schedule for formative responses, transfer tokens, and audit logs, plus a documented workflow to honour pupil/guardian correction and deletion requests.
- [ ] **Backups & Restore Drill:** Enable automated daily PostgreSQL backups with point-in-time recovery and run a quarterly restore drill to a non-production database before trusting production records.
- [ ] **Incident Response Contact:** Designate a named school/operator privacy & security contact and documented breach-notification procedure (lost teacher device, lost student QR card -> immediate QR reissue via School Admin).

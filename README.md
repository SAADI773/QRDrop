# QR Drop

Instant phone-to-phone file sharing via QR code. Upload a PDF or any file, scan the generated QR code from another phone, and receive it in real time with live transfer status.

## Features

- **Instant QR File Transfer** — Upload files from one phone and share via a scannable QR code or 6-character transfer code.
- **Password-Protected Transfers (4–6 digit PIN)** — Optionally lock any PDF or file with a numeric PIN so receivers must unlock it after scanning before previewing or downloading.
- **Multi-file & ZIP Bundling** — Select or drop up to 20 photos, PDFs, or files together to automatically bundle them into one downloadable ZIP archive under a single QR code.
- **End-to-End Encryption (E2EE)** — Encrypts single files and multi-file ZIP bundles right inside the sender's browser using Web Crypto AES-256-GCM before upload; the decryption key lives only in the QR code URL fragment (`#k=...`) so the server never sees file contents, original filenames, or keys.
- **One-Time Self-Destruct & Custom Expiry** — Choose whether a transfer link expires after **1 download** (immediately deletes the file upon completion), **10 minutes**, **1 hour**, or **24 hours**.
- **Zero-Server Animated QR Sharing (Air-Gap Mode)** — For small PDFs and documents (~3 KB compressed), compresses with `pako`, encrypts with AES-256-GCM (PBKDF2 key derived from sender's PIN), and streams cycling QR frames via `requestAnimationFrame` with zero bytes uploaded to the server. Automatically falls back to encrypted server upload for larger files.
- **Sender Analytics & Control Dashboard** — View scans, unique devices, downloads, failed PIN attempts, a 24-hour open/scan heatmap, a city-level geographic scan map, one-tap revoke all active links, compliance CSV audit export, and configurable auto-archive thresholds (`1`, `7`, `30`, or `90` days).
- **Resumable Downloads & Live Progress Relay** — Downloads support HTTP `Range` (`206 Partial Content`) with chunks saved in `IndexedDB` so slow or dropped connections resume right where they stopped. Both sender and recipient see live progress, speed, and ETA relayed over WebSocket (e.g., *"Recipient is 67% through — 2 min remaining."*).
- **One-Time Self-Destruct Read Receipts & Blur Shield** — Recipients see a live self-destruct countdown timer, and senders receive an instant WebSocket read receipt when a file is opened and atomically destroyed after its final byte streams. Optional focus-loss blur protection (`visibilitychange` + `blur` listeners) masks document previews when the window loses focus.
- **Built-in Scanner** — Scan live using the phone camera (`jsQR`), decode a QR image from the gallery, or enter the code manually.
- **Custom QR Code Designer** — Reshape generated QR codes with 5 module styles (`Classic`, `Rounded`, `Dots`, `Diamond`, `Pillars`), 3 corner eye styles (`Square`, `Soft`, `Circle`), 6 color themes, optional center badges (`QR`, `PDF`), and 1024×1024 PNG export.
- **Real-Time Transfer Updates** — Live WebSocket updates (`ws`) keep sender and receiver synced on delivery status.
- **Unique Loading Experience** — Animated QR matrix bootloader on launch plus live byte-driven progress animation during transfers.
- **Bilingual UI (English & Urdu)** — Defaults to English (LTR) with one-tap switching to Urdu (RTL), plus Light and Dark themes.
- **Progressive Web App (PWA)** — Installable on mobile and desktop with offline indicator, web app manifest, service worker, and install prompt banner.
- **Unified Email-First Auth & Admin Console** — Single Sign in / Register popup that automatically detects **Admin**, **Verified**, or **New** accounts by email:
  - Default admin email: `saad@gmail.com` (case-insensitive, configurable via `ADMIN_EMAIL`).
  - Signed-in users get an **Account** tab on the mobile bottom bar with **Settings** (editable display name, language, theme, and default QR design).
  - Admins get a dedicated **Admin Console** for managing users, transfers, system settings, and audit logs.
- **Transfer History** — Recent sent and received transfers saved locally for quick reopening.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, Lucide React
- **QR & Scanning:** `qrcode`, `jsqr`
- **Encryption & Bundling:** Web Crypto API (`AES-256-GCM`, `PBKDF2`), `pako` (air-gap compression), `fflate` (client-side ZIP bundling before encryption)
- **Backend:** Express 4, Multer (file uploads), Archiver (server-side ZIP bundling), WebSockets (`ws`)
- **PWA:** `vite-plugin-pwa`

## Project Structure

```text
├── public/                 # PWA icons & static assets
├── src/
│   ├── App.tsx             # App shell, navigation, auth state, theme/language/QR preferences
│   ├── main.tsx            # React entry point
│   ├── index.css           # Tailwind CSS v4 entry
│   ├── types.ts            # Shared TypeScript interfaces
│   ├── components/
│   │   ├── LandingPage.tsx       # Animated landing page
│   │   ├── SendView.tsx          # File upload, QR display, designer toggle & export
│   │   ├── ScanView.tsx          # Camera scanner, gallery decode, manual code & preview
│   │   ├── HistoryView.tsx       # Local transfer history
│   │   ├── StyledQrCode.tsx      # Custom canvas QR renderer, exporter & design controls
│   │   ├── AuthView.tsx          # Unified Sign in / Register popup & user Settings panel
│   │   ├── AdminPanel.tsx        # Administration console
│   │   ├── MatrixLoader.tsx      # Bootloader & live transfer loader animations
│   │   ├── FileTypeIcon.tsx      # File type iconography
│   │   ├── PWAInstallButton.tsx  # Header install action
│   │   ├── InstallAppBanner.tsx  # Dismissible mobile install banner
│   │   ├── AirGapQr.tsx          # Animated multi-part QR player (zero-server mode)
│   │   ├── AnalyticsView.tsx     # Sender analytics, heatmap, city map, revoke & CSV export
│   │   ├── OfflineIndicator.tsx  # Network connectivity banner
│   ├── hooks/              # PWA install, online status, and WebSocket transfer hooks
│   └── lib/                # Bilingual copy (i18n), format helpers, E2EE (`e2ee.ts`), and Air-Gap QR (`airgap.ts`)
├── server.ts               # Express API, WebSocket server, upload handling & auth storage
├── vite.config.ts          # Vite + PWA configuration
├── metadata.json           # App metadata & camera permission
└── .env.example            # Environment variable template
```

## Scripts

```bash
npm run dev      # Start full-stack dev server (tsx server.ts)
npm run build    # Build production frontend bundle (vite build)
npm run start    # Start production server (node server.ts)
npm run lint     # Type-check with TypeScript (tsc --noEmit)
```

## Environment Variables

Copy `.env.example` to configure optional runtime settings:

| Variable | Description |
| --- | --- |
| `APP_URL` | Hosted application URL used for self-referential transfer links. |
| `ADMIN_EMAIL` | Optional override for the default admin email (`saad@gmail.com`). |
| `ADMIN_PASSCODE` | Optional preset admin passcode. If omitted, the first admin login sets the password once inside the Sign in popup. |

> Never commit secrets or real `.env` files to source control.

## Security Notes

- Passwords and optional transfer PINs are salted and hashed with Node `crypto.scryptSync` and verified using `crypto.timingSafeEqual`.
- PIN-protected transfers enforce server-side lockout/cooldowns against guessing and require a short-lived unlock token (kept in client memory) for both preview and download.
- When E2EE is enabled (default on supported browsers), files and multi-file bundles are encrypted client-side with AES-256-GCM (`src/lib/e2ee.ts`). Decryption keys are placed solely in the URL fragment (`#k=...`), never transmitted to the server, never written to `localStorage`/`sessionStorage`, and held strictly in React memory. Server-side `/preview` is disabled for encrypted blobs; receivers decrypt and preview locally from `blob:` URLs, and AES-GCM authentication detects tampering or incorrect keys.
- Bearer session tokens are stored hashed on the server and kept strictly in client memory (never persisted in `localStorage` or `sessionStorage`).
- Uploaded files and server-side state are stored in the OS temporary directory with path-traversal protection.

## Planned Roadmap

1. **Direct P2P WebRTC mode** — Transfer large files directly on the same network.

## License

Private / All rights reserved.

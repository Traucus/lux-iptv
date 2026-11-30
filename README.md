# Lux IPTV

Cinematic desktop IPTV player.

## Prerequisites

- **Node.js** 24 (>= 24.15.0, see `.nvmrc`)
- **npm** >= 11.0.0
- **Git**

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start development environment
npm run dev
```

This will start:
- **Electron** main process (desktop app)
- **Vite** dev server (renderer, http://localhost:5173)

## Available Scripts

### Development
- `npm run dev` — Start full dev environment (Electron + Vite)
- `npm run dev:renderer` — Start only Vite dev server
- `npm run dev:main` — Start only Electron main process (with watch)

### Building
- `npm run build` — Compile renderer, main and preload (Linux and Windows)
- `npm run build:renderer` — Build React renderer with Vite
- `npm run build:main` — Compile main and preload and copy their assets
- `npm start` — Run the built application

Electron downloads its binary on first use. To fetch it ahead of time: `node node_modules/electron/install.js`.

### Windows installer

On Windows, with Visual Studio Build Tools (C++) and Python:

```bash
npm ci
npm run package:win      # NSIS installer in release/
```

`package:win` runs `libmpv:fetch` (pinned LGPL libmpv, verified by SHA-256), `rebuild:libmpv` (native addon with the pinned node-gyp) and `build` before packaging. Only `libmpv-2.dll` and its source note are taken from `vendor/libmpv`.

`libmpv:fetch` keeps a verified copy in `%LOCALAPPDATA%\lux-iptv\build-cache`. The pinned artifact is in `scripts/libmpv-artifact.json`.

The installer is per user and needs no administrator. It grants `ALL APPLICATION PACKAGES` read and execute on the app folder only, because Electron's sandbox does not start under `AppData\Local\Programs` on some PCs without it. It is not code signed.

The packaged app checks itself with `"Lux IPTV.exe" --smoke-test --smoke-report=<file>`. It uses a temporary data folder (`%TEMP%\lux-smoke-*`, left in place after a manual run) and exits with 0 only if every check passes. It does not run the normal startup or play any media.

### Testing
- `npm test` — Run unit and integration tests (Vitest)
- `npm run test:watch` — Run tests in watch mode
- `npm run test:coverage` — Run tests with coverage report
- `npm run test:e2e` — Run E2E tests (Playwright)

### Code Quality
- `npm run typecheck` — Type check all TypeScript files
- `npm run lint` — Lint code with ESLint
- `npm run lint:fix` — Fix linting issues automatically
- `npm run format` — Format code with Prettier

### Database
- `npm run db:migrate` — Run database migrations (Drizzle)
- `npm run db:studio` — Open Drizzle Studio (database GUI)

## Architecture

```
src/
├── main/              # Electron main process (Node.js target)
│   └── index.ts       # App entry point, window management
├── preload/           # Electron preload scripts (contextBridge)
│   └── index.ts       # Safe API exposure to renderer
├── renderer/          # React app (DOM target)
│   ├── main.tsx       # React entry point
│   ├── App.tsx        # Root component
│   ├── index.html     # HTML template
│   └── styles/        # Tailwind CSS + global styles
├── shared/            # Types shared across processes
│   └── types/         # TypeScript interfaces
└── workers/           # Web Workers (background processing)

tests/
├── unit/              # Unit tests (isolated components)
├── integration/       # Integration tests (multiple units)
├── e2e/               # End-to-end tests (Playwright)
└── fixtures/          # Test data & mocks
```

## Tech Stack

- **Desktop**: Electron 45
- **Frontend**: React 18, TypeScript 5.6, Tailwind CSS 3.4
- **Build**: Vite 6 (renderer), TypeScript (main)
- **Testing**: Vitest (unit/integration), Playwright (E2E)
- **Design System**: Cinematic Glass (dark theme, glassmorphism)

## Design System: Cinematic Glass

The UI follows a "Cinematic Glass" design system:
- **Dark theme** with deep surface colors (#0a0a0f)
- **Primary color**: Blue (#3b82f6)
- **Font**: Inter
- **Glassmorphism**: Backdrop blur, semi-transparent backgrounds
- **Animations**: Smooth fade-in, slide-up, scale-in transitions
- **Utilities**: `.glass`, `.glow`, `.text-gradient`, `.btn-primary`, `.btn-glass`

## Environment Variables

Copy `.env.example` to `.env.local` and fill in the values. `.env.example` lists each variable. Never commit `.env.local`.

## Project Status

🚧 **Early Development** — Initial project setup complete.

### Next Phases
1. **Spec** — Define detailed specifications for each feature
2. **Design** — Technical design and architecture decisions
3. **Tasks** — Break down implementation into concrete tasks
4. **Implementation** — Build features following TDD

## License

UNLICENSED — All rights reserved.

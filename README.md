# PDF Editor

A production-quality, 100% client-side PDF editor that runs entirely in your browser. No backend, no uploads — your files never leave your device.

## Features (Phase 1)

- ✅ Open and render PDFs (including password-protected)
- ✅ Zoom 25%–400%, fit-width, fit-page
- ✅ Ctrl+scroll to zoom
- ✅ Virtualized page rendering (only renders visible pages)
- ✅ Page thumbnails sidebar with lazy loading
- ✅ Click thumbnail / page navigation to jump
- ✅ Keyboard shortcuts for all tools
- ✅ Dark mode UI with navy active-tool highlight
- ✅ Full tool toolbar with contextual properties panel
- ✅ Undo/Redo history (100 steps, Ctrl+Z/Y)
- ✅ Find & Replace panel (UI complete, engine in Phase 6)
- ✅ Drag & drop PDF files
- ✅ Privacy badge — no analytics, no network calls
- ✅ PWA manifest

## Setup

```bash
npm install
npm run dev
```

Then open http://localhost:5173 in your browser.

## Architecture

```
src/
  components/
    TopBar/        — File open, save, zoom, navigation, undo/redo
    Toolbar/       — 14 tools with keyboard shortcuts and tooltips
    Sidebar/       — Page thumbnails with lazy rendering
    Viewer/        — Virtualized scrollable page canvas viewer
    Panels/        — Contextual properties and Find & Replace
    common/        — DropZone landing screen
  core/
    pdfDocument.ts — PDF.js wrapper: load, render, thumbnails
    history.ts     — Command-pattern undo/redo store
  store/
    documentStore.ts — PDF document, pages, zoom state (Zustand)
    toolStore.ts     — Active tool, selection state
    historyStore.ts  — Undo/redo history
  utils/
    coordinates.ts   — Screen ↔ PDF user-space transforms
  workers/
    pdfWorker.ts     — PDF.js worker configuration
```

## Coordinate System

All annotation coordinates are stored in **PDF user space** (bottom-left origin, 72 DPI units). `src/utils/coordinates.ts` handles all conversions including page rotation, zoom scale, and device pixel ratio.

## Tech Stack

| Library | Purpose |
|---------|---------|
| React 18 + TypeScript | UI framework |
| Vite 5 | Build tool |
| Tailwind CSS 3 | Styling |
| pdfjs-dist 4.x | PDF rendering |
| pdf-lib 1.17 | PDF export/modification |
| Zustand 4 | State management |
| lucide-react | Icons |
| Vitest | Unit tests |

## Known Limitations (by phase)

| Feature | Status |
|---------|--------|
| Actual drawing/annotation | Phase 2–4 (Fabric.js) |
| PDF export with edits | Phase 5 |
| Edit existing text | Phase 6 |
| Find & replace engine | Phase 6 |
| Redaction (secure) | Phase 7 |
| Spell checker | Phase 8 |
| Page operations | Phase 9 |
| Autosave / PWA offline | Phase 9 |

## Browser Support

| Browser | Status |
|---------|--------|
| Chrome (latest) | ✅ Full support |
| Edge (latest) | ✅ Full support |
| Firefox (latest) | ✅ Full support |
| Safari (latest) | ✅ Full support (COEP headers may require adjustment) |

## Privacy

- No analytics or tracking
- No network requests after initial page load
- Files processed entirely in-browser using Web APIs
- IndexedDB used for autosave only (Phase 9)

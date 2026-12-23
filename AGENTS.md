# FavSongsEngine Project Rules

## 1. Local Packaging & Release Workflow
- Anchor all feature decisions to `docs/PRODUCT_PLAN.md` (North Star vision, core loop, v1.0 scope & non-goals) so development stays focused and never drifts off-course.
- After finishing code changes, run `npm run typecheck` and `npm run package:mac` so `release/mac-arm64/FavSongsEngine.app` is automatically updated for immediate local testing.
- Do **NOT** `git push`, tag, or publish a GitHub Release unless the user explicitly asks.
- When shipping a noticeable test build, bump `version` in `package.json` if appropriate so the corner version badge (`vX.Y.Z` in `Sidebar.tsx`) confirms the updated app is loaded.
- **Zero-Setup Bundled Tools**: Keep standalone `yt-dlp` and `ffmpeg` bundled into Electron `extraResources` (`scripts/fetch-bins.mjs` → `build-bins/` → `resources/bin/`) with lookup priority `user-data/bin (managed) > bundled > system PATH`, a `25s` cold-start check timeout (for PyInstaller `yt-dlp`), and 1-click Update/Recheck controls in Settings.
- **Lean Bundle Hygiene**: Keep frontend-only Vite-bundled packages (`react`, `react-dom`, `lucide-react`) in `devDependencies` (not `dependencies`), preserve `electronLanguages: ["en", "vi"]`, and sync `package-lock.json` (`npm install --package-lock-only`) after changing dependency sections so CI `npm ci` passes.

## 2. UI & Default UX Invariants
- **Animated Icons**: When adding new interactive buttons/icons, provide matching hover micro-animations in `src/components/AnimatedIcons.tsx` instead of leaving static `lucide-react` icons on primary interactive controls.
- **Audio Volume**: First-launch default volume must remain `10%` (`0.1`) and persist every user adjustment in `localStorage` (`favsongs_volume_v1`).
- **Vinyl Widget**: Defaults to **OFF** on first launch (`electron/main.ts`) and persists the user's last ON/OFF choice across app restarts (`widget-state.json`).
- **External Links**: Append `?hl=<language>` to Google AI Studio links so they match the app's active language.
- **Onboarding Tutorial**: Walk users through Setup first (in-app 3-step visual API key guide + opening Google AI Studio in the default system browser, never an embedded Electron BrowserWindow since Google Sign-In blocks it → Save Key → built-in Audio Tools) before Taste DNA setup, spotlight the Vinyl Widget toggle, and keep every step concise (no walls of text).

## 3. Heavy AI Job Concurrency & State Persistence
- Only allow **one heavy job** (`onboarding`, `hunt`, `evaluate`, `playlist_dna`) at a time; reject concurrent heavy requests cleanly with a user-friendly busy message rather than silently cancelling the active job.
- Keep running heavy-job state (and sub-tab selection for playlists) lifted above unmounting views (`src/App.tsx`) so switching tabs never hides live AI progress, and show a loading spinner on the active playlist in `Sidebar.tsx` plus a global Stop button.
- Keep token-saving safeguards intact: `prepareAudioForAi` 64kbps stereo 44.1kHz highlight slicing (first 75s + 30s mid-song; Gemini bills audio by seconds), safe per-run link limits (`onboarding`: 5 liked / 3 disliked; `evaluate`: 10; `playlist_dna`: 5), and live API usage display when connected.

## 4. AI Model Lifecycle & Speed-Without-Quality-Loss Invariants
- **Gemini Model Discovery & Deprecation**: `models/gemini-2.5-flash` returns `404 NOT_FOUND` for new users (Google directs to `models/gemini-3.5-flash-lite` or newer). Always preserve dynamic `models.list()` discovery (cached per API key, newest Flash first) and keep `gemini-3.5-flash-lite` ranked above `gemini-2.5-flash` in static fallback chains.
- **Never Trade Audio Analysis Quality for Speed**: Only disable thinking (`thinkingBudget: 0`) on lightweight text tasks like `generateSearchQueries`; keep thinking enabled on `evaluateAudio`. Speed gains must come from infrastructure: single-pass FFmpeg directly from native YouTube audio (`.m4a`/`.webm`), parallel YouTube Mix/Search, and controlled 2-way parallel prefetch/audition (auto-throttling on cooldown).
- **Soft Re-Rank Only (No Hard Title Bans)**: Never hard-drop YouTube candidates purely by title keywords (false positives on normal titles or weaker models); only soft-demote explicit bracketed/suffix version labels matching user Hard Vetos to the back of the queue.

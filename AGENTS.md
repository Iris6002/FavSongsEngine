# FavSongsEngine Project Rules

## 1. Local Packaging & Release Workflow
- Anchor all feature decisions to `docs/PRODUCT_PLAN.md` (North Star vision, core loop, v1.0 scope & non-goals) so development stays focused and never drifts off-course.
- After finishing code changes, run `npm run typecheck` and `npm run package:mac` so `release/mac-arm64/FavSongsEngine.app` is automatically updated for immediate local testing.
- Do **NOT** `git push`, tag, or publish a GitHub Release unless the user explicitly asks.
- When shipping a noticeable test build, bump `version` in `package.json` if appropriate so the corner version badge (`vX.Y.Z` in `Sidebar.tsx`) confirms the updated app is loaded.

## 2. UI & Default UX Invariants
- **Animated Icons**: When adding new interactive buttons/icons, provide matching hover micro-animations in `src/components/AnimatedIcons.tsx` instead of leaving static `lucide-react` icons on primary interactive controls.
- **Audio Volume**: First-launch default volume must remain `10%` (`0.1`) and persist every user adjustment in `localStorage` (`favsongs_volume_v1`).
- **Vinyl Widget**: Defaults to **OFF** on app launch (`electron/main.ts`); only opens when toggled by the user.
- **External Links**: Append `?hl=<language>` to Google AI Studio links so they match the app's active language.

## 3. Heavy AI Job Concurrency & State Persistence
- Only allow **one heavy job** (`onboarding`, `hunt`, `evaluate`, `playlist_dna`) at a time; reject concurrent heavy requests cleanly with a user-friendly busy message rather than silently cancelling the active job.
- Keep running heavy-job state (and sub-tab selection for playlists) lifted above unmounting views (`src/App.tsx`) so switching tabs never hides live AI progress, and show a loading spinner on the active playlist in `Sidebar.tsx` plus a global Stop button.
- Keep token-saving safeguards intact: `prepareAudioForAi` 64kbps stereo 44.1kHz highlight slicing (first 75s + 30s mid-song; Gemini bills audio by seconds), safe per-run link limits (`onboarding`: 5 liked / 3 disliked; `evaluate`: 10; `playlist_dna`: 5), and live API usage display when connected.

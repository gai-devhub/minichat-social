# 8. Web & Tauri Desktop Application

The `web/` workspace provides both the browser web app and the **MiniChat** native desktop application for macOS and Windows powered by **Tauri v2**.

---

## 8.1 Tech Stack (`web/package.json`)

- **UI Framework**: React `^19.3.0`, React DOM `^19.3.1`, TypeScript `^6.0.3`
- **Bundler**: Vite `^8.3.4` (`@vitejs/plugin-react ^6.0.1`)
- **Icons & QR**: `lucide-react ^1.84.0`, `qrcode ^1.5.4`
- **Desktop Shell**: Tauri v2 (`@tauri-apps/api ^2.13.0`, `@tauri-apps/cli ^2.13.1`, Rust backend in `web/src-tauri/`)

```mermaid
flowchart LR
    Src["web/src/ (React 19 + TypeScript 6 + Vite 8)"] --> Dev["Dev Mode (http://127.0.0.1:1234)"]
    Src --> Build["Production Build (web/dist/index.html)"]

    Dev --> Browser["Web Browser"]
    Build --> CDN["Static Web Hosting / CDN"]
    Build --> Tauri["Tauri v2 Native Shell (web/src-tauri/)"]

    Tauri --> MacApp["MiniChat.app & MiniChat_1.0.0_aarch64.dmg (/Applications/MiniChat.app)"]
    Tauri --> WinApp["Windows Installer (MSI / NSIS)"]
```

---

## 8.2 Source Structure (`web/src/`)

### Entry & Routing
- `main.tsx` — React mount point and global stylesheets (`styles.css`, `styles.app.css`, `styles.settings.css`).
- `AppRoot.tsx` — Root application shell managing authenticated vs. unauthenticated views (`AuthScreen`), navigation, modals, seasonal ambient overlay, and global call overlays.
- `lib/router.tsx` — Client-side navigation/routing helpers.

### Pages (`web/src/pages/`)
| Page | Purpose |
| --- | --- |
| `ChatPage.tsx` | 1:1, group, channel & Saved Messages chat with `PinnedMessageBar`, reply context bar, reactions, media tiles, `ViewOnceBubble` (`Protected`), link previews with favicons, voice notes, and polls |
| `StoryPage.tsx` | 24-hour Status Stories, 24-hour Notes, and vertical Reels feed & composer (line-style captions & custom topic input) |
| `ManageStoriesPage.tsx` | Manage own active stories and status privacy settings |
| `ProfilePage.tsx` | Current user profile, availability selector (`Show Active`, `Do Not Disturb`, `Away`, `Busy`, `Appear Offline`), interests, socials, education & QR profile |
| `PublicProfilePage.tsx` | Public profile view (`/public/profile/:username`) |
| `SettingsPage.tsx` | Account, 2FA, active sessions, linked devices, appearance (26 App Icons with top-right save button, themes, fonts, 58 languages), chat backup, privacy & data settings (monochrome aligned icons) |
| `VerifyLinkPage.tsx` | Magic login-link verification handler |

### Key Components (`web/src/components/`)
- `auth/AuthScreen.tsx`, `auth/QrCodeBox.tsx` — QR login (center logo hidden while generating), password & OTP sign-in.
- `chat/PinnedMessageBar.tsx` — Full-width feathered sticky pinned message bar right under the header (click to jump/cycle, `×` to unpin).
- `chat/ViewOnceBubble.tsx` — Protected View Once / View Twice pill (`Opened` / `Viewed`, `Protected` badge).
- `chat/ChatMediaTile.tsx`, `chat/MessageTick.tsx`, `chat/LinkPreviewCard.tsx` — Custom tick styles on media/files, favicon link previews.
- `chat/chat-helpers/OfflineModeFloatingBadge.tsx` — Retained in codebase; offline sending is commented out on web (web receives offline messages sent from mobile normally).
- `common/Avatar.tsx` — Color-coded presence dots (`#35b47b` Active, `#ef4444` DND, `#f59e0b` Away, `#f97316` Busy, hidden on `Appear Offline`).
- `common/SeasonalDecor.tsx` — Theme-aware ambient seasonal particles (distinct `lightParticleColors` and higher opacity on light theme).

### Services (`web/src/services/`) & Libraries (`web/src/lib/`)
- **12 Services**: `chats.ts`, `contacts.ts`, `dataSettings.ts`, `downloadServices.ts`, `mediaPreload.ts`, `notifications.ts`, `offlineMessaging.ts`, `profile.ts`, `realtime.ts`, `reels.ts`, `status.ts`, `upload.ts`.
- **Contexts & Libs**: `context.tsx`, `ThemeContext.tsx` (defaults to **`light`** on first launch, memoized context value), `callContext.tsx`, `socialStore.tsx` (live `presence_update` with `availability_status` + DND audio/notification silencing), `api.ts` (auto-routes Tauri `tauri://localhost` to `http://127.0.0.1:8000/api`), `i18n.ts` (batched `requestAnimationFrame` 58-language DOM translator), `occasions.ts`.

---

## 8.3 Tauri v2 Desktop Wrapper (`web/src-tauri/`)

- **Dev mode**: `cd web && npm run tauri:dev`
- **Production build**: `cd web && npm run tauri:build` (runs `tsc -b && vite build` then bundles Rust + WebView into `web/src-tauri/target/release/bundle/macos/MiniChat.app` and `MiniChat_1.0.0_aarch64.dmg`).
- **macOS installation**: Copy `MiniChat.app` to `/Applications/MiniChat.app`.
- **Desktop API & WebSocket Routing**: `api.ts` detects Tauri (`tauri:` protocol, `tauri.localhost`, or `__TAURI_INTERNALS__`) and targets `http://127.0.0.1:8000/api` (or `VITE_API_URL` if configured), while `realtime.ts` registers as `device=desktop`.

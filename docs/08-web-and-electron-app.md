# 8. Web & Electron Desktop Application

The `web/` workspace provides both the browser web app and the **MiniChat Beta** desktop application for macOS and Windows.

---

## 8.1 Tech Stack (`web/package.json`)

- **UI Framework**: React `^19.3.0`, React DOM `^19.3.1`, TypeScript `^6.0.3`
- **Bundler**: Vite `^8.3.4` (`@vitejs/plugin-react ^6.0.1`)
- **Icons & QR**: `lucide-react ^1.84.0`, `qrcode ^1.5.4`
- **Desktop Shell**: Electron `^33.2.0`, `electron-builder ^25.1.8`

---

## 8.2 Source Structure (`web/src/`)

### Entry & Routing
- `main.tsx` — React mount point and global stylesheet imports (`styles.css`, `styles.app.css`, `styles.settings.css`).
- `AppRoot.tsx` — Root application shell managing authenticated vs. unauthenticated views, navigation, modals, and global call overlays.
- `lib/router.tsx` — Client-side navigation/routing helpers.

### Pages (`web/src/pages/`)
| Page | Purpose |
| --- | --- |
| `DashboardPage.tsx` | Workspace home, activity summary, quick navigation |
| `ChatPage.tsx` | Full-featured 1:1 & group messaging, reactions, replies, media, voice notes |
| `StoryPage.tsx` | 24-hour status stories feed, viewer, likes, comments, and composer |
| `StatusManagementPage.tsx` | Manage own stories and status privacy settings |
| `AgendaPage.tsx` | Calendar & scheduled meetings |
| `BreakPage.tsx` | Weekly coffee-break matches, invitations, and feedback |
| `ProfilePage.tsx` | Current user profile editor & QR profile |
| `PublicProfilePage.tsx` | Public profile view (`/public/profile/:username`) |
| `SettingsPage.tsx` | Account, 2FA, active sessions, linked devices, appearance, data settings |
| `VerifyLinkPage.tsx` | Magic login-link verification handler |

### Services (`web/src/services/`) & Libraries (`web/src/lib/`)
- **Services**: `chats.ts`, `status.ts`, `agenda.ts`, `coffee.ts`, `management.ts`, `notifications.ts`, `organization.ts`, `profile.ts`, `realtime.ts`, `upload.ts`.
- **State & Contexts**: `context.tsx`, `ThemeContext.tsx`, `callContext.tsx`, `workspace.tsx`.
- **Utilities**: `api.ts`, `types.ts`, `format.ts`, `fonts.ts`, `statusFonts.ts`, `audioFeedback.ts`, `coffeeTopics.ts`, `shareProfile.ts`.

---

## 8.3 Electron Desktop Wrapper (`web/electron/`)

- **`web/electron/main.cjs`**:
  - Window size: `1280x860` (min `800x700`), `titleBarStyle: 'hiddenInset'`, `trafficLightPosition: { x: 20, y: 24 }`, `backgroundColor: '#15232a'`.
  - In dev (`!app.isPackaged`), loads `http://127.0.0.1:1234`; in production, loads `dist/index.html`.
- **`web/electron/refresh-mac.sh`**:
  - Builds the Vite app, packages the macOS `.app` bundle into `web/release/`, replaces `~/Applications/Mini Chat.app`, and launches it.

### Packaging Configuration (`web/package.json` `build`)
- **App ID**: `com.jholdings.minichat`
- **Product Name**: `MiniChat Beta`
- **Output Directory**: `web/release` (ignored in `.gitignore`)
- **Targets**: macOS `dmg` (`arm64`), Windows `nsis` (`x64`).

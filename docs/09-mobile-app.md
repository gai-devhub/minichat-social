# 9. Mobile Application (React Native & Expo)

The `mobile/` workspace is the native iOS, Android, and Expo Web client built with **Expo SDK 57** and **Expo Router**.

---

## 9.1 Tech Stack (`mobile/package.json`)

- **Core**: `expo ~57.0.31`, `react-native 0.86.3`, `react 19.2.3`, `expo-router ~57.0.29`, `typescript ~6.0.3`
- **State & Data**: `@tanstack/react-query ^5.66.0`, `@react-native-async-storage/async-storage 2.2.0`, `zod ^3.24.2`
- **UI & Animation**: `react-native-reanimated 4.5.1`, `react-native-gesture-handler ~2.32.0`, `expo-glass-effect`, `expo-blur`, `expo-linear-gradient`, `lottie-react-native`, `reanimated-color-picker`, `rn-emoji-keyboard`
- **Native Capabilities**: `expo-audio`, `expo-video`, `expo-camera`, `expo-image-picker`, `expo-document-picker`, `expo-media-library`, `expo-local-authentication`, `expo-haptics`, `expo-contacts`, `expo-location`, `expo-sharing`, `expo-network`
- **Typography**: 40+ `@expo-google-fonts/*` packages used for custom story typography and UI themes.

---

## 9.2 Navigation & Screen Structure (`mobile/app/`)

### Expo Router Navigation Hierarchy

```mermaid
flowchart TD
    Root["app/_layout.tsx (Providers + Splash)"] --> AuthGate{"Authenticated?"}
    AuthGate -->|No| AuthStack["auth/ (welcome, login, register, verify-code, forgot-password, two-step)"]
    AuthGate -->|Yes| LockGate{"App Lock Enabled?"}
    LockGate -->|Locked| Passcode["auth/passcode-verify.tsx (Biometric / PIN)"]
    LockGate -->|Unlocked| Tabs["(tabs)/ Bottom Tab Navigator"]

    Tabs --> T1["messages.tsx (Chats & Groups)"]
    Tabs --> T2["stories.tsx (24h Status Feed)"]
    Tabs --> T3["channels.tsx (Subscribed & Discover)"]
    Tabs --> T4["contacts.tsx (Contacts, Phonebook & Global Search)"]

    T1 --> Chat["chat/[id].tsx (DM / Group / Channel / Me)"]
    T3 --> Chat
    T4 --> Chat
    T4 --> Acc["account/ (profile, settings, qr-code)"]
    Acc --> Set["settings/ (appearance, privacy, notifications, data, sessions, 2FA, backup)"]
```

- **Root & Tabs**: `_layout.tsx`, `index.tsx`, `+not-found.tsx`, and `(tabs)/` (`_layout.tsx`, `index.tsx` dashboard, `messages.tsx`, `status.tsx`, `hub.tsx`).
- **Authentication (`auth/`)**: `login.tsx`, `register.tsx`, `verify-code.tsx`, `details.tsx`, `avatar.tsx`, `c-onboard.tsx`, `forgot-password.tsx`, `reset-password.tsx`, `reset-success.tsx`, `two-step-verify.tsx`, `passcode-verify.tsx`.
- **Messaging & AI**: `chat/[id].tsx`, `ai-chat.tsx`, `agenda.tsx`, `notifications.tsx`, `status-management.tsx`.
- **Coffee Breaks (`coffee/`)**: `index.tsx`, `break.tsx`, `pair.tsx`, `rate.tsx`.
- **Hub & Settings (`hub/`, `settings/`)**:
  - `hub/`: `profile.tsx`, `breaks.tsx`, `management.tsx`, `settings.tsx`.
  - `settings/`: `appearance.tsx`, `availability.tsx`, `change-password.tsx`, `coffee-breaks.tsx`, `connected-accounts.tsx`, `data-settings.tsx`, `interests.tsx`, `language.tsx`, `linked-devices.tsx`, `notifications.tsx`, `phone-number.tsx`, `privacy-settings.tsx`, `scan-qr.tsx`, `status-settings.tsx`, `two-factor.tsx`, `active-sessions.tsx`.

---

## 9.3 Contexts & Services

### Context Providers (`mobile/context/`)

```mermaid
flowchart TD
    Theme["ThemeProvider (Light/Dark/OLED + 58-Language Global Text/TextInput i18n)"] --> Auth["AuthProvider (JWT, Profile, Sessions)"]
    Auth --> Pass["PasscodeProvider (Biometric & PIN Guard)"]
    Pass --> Chat["ChatProvider (Conversations, WS Sync, Typing, Presence, Read Receipts)"]
    Chat --> Call["CallProvider (WebRTC Voice/Video Signaling & Active Call Overlay)"]
    Call --> UI["Active Screen + Global Modals (ChannelInfo, GroupProfile, UserProfile, SharedMedia)"]
```

- `auth-context.tsx` — Token persistence, user profile, login/register/logout.
- `chat-context.tsx` — Conversations, WebSocket message sync, typing, presence.
- `call-context.tsx` — Global WebRTC call state and incoming/active call modals.
- `passcode-context.tsx` — Local app lock via `expo-local-authentication`.
- `theme-context.tsx` — Light, dark, and OLED theme switching.

### Services (`mobile/services/`)
- `apiBaseUrl.ts` — Backend API & WebSocket URL resolution.
- `uploadService.ts`, `mediaDownloadService.ts`, `appMediaCache.ts`, `saveMediaToPhotos.ts` — Media upload, local caching, and gallery saving.
- `dataSettingsService.ts` — Syncs auto-download and low-data preferences.
- `chatToneService.ts`, `chatLock.ts`, `coffeeService.ts`, `managementAnnouncementService.ts`, `gif-service.ts`.

### Media Preload, Auto-Download & Cache Pipeline

```mermaid
flowchart TD
    Msg["Incoming Media Message (Image / Video / Audio / File)"] --> Mine{"Sent by Current User?"}
    Mine -->|Yes| Instant["Render Immediately (Skip Download Prompt)"]
    Mine -->|No| CacheCheck{"Exists in appMediaCache?"}
    CacheCheck -->|Yes| Instant
    CacheCheck -->|No| Policy{"Check UserDataSetting (Auto-Download)"}
    Policy -->|Wi-Fi and Cellular| AutoDL["Background Download to Local Cache"]
    Policy -->|Wi-Fi Only| NetCheck{"On Wi-Fi?"}
    NetCheck -->|Yes| AutoDL
    NetCheck -->|No| Manual["Show Tap-to-Download Control"]
    Policy -->|Never| Manual
    AutoDL --> Instant
    Manual -->|User Taps Download| AutoDL
```

### Voice Note Recording, Preview & Playback Sequence

```mermaid
sequenceDiagram
    participant User
    participant Recorder as expo-audio Recorder
    participant Preview as VoicePreviewField
    participant Upload as uploadService (/api/upload)
    participant Chat as chat/[id].tsx

    User->>Recorder: Press & hold Mic (allowsRecording=true)
    Recorder-->>Preview: Local audio URI + waveform samples + duration
    User->>Preview: Tap Play to preview before sending
    Preview->>Preview: normalizeAudioUri (file://) + setAudioModeAsync(allowsRecording=false)
    Preview-->>User: Plays voice note preview with live progress bar
    User->>Upload: Tap Send -> upload audio file to S3 / local storage
    Upload-->>Chat: Public audio URL
    Chat->>Chat: POST /api/chats/{id}/messages (audio_waveform + audio_duration)
```

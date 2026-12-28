# 9. Mobile Application (React Native & Expo)

The `mobile/` workspace is the native iOS, Android, and Expo Web client built with **Expo SDK 57** and **Expo Router**.

---

## 9.1 Tech Stack (`mobile/package.json`)

- **Core**: `expo ~57.0.31`, `react-native 0.86.3`, `react 19.2.3`, `expo-router ~57.0.29`, `typescript ~6.0.3`
- **State & Data**: `@tanstack/react-query ^5.66.0`, `@react-native-async-storage/async-storage 2.2.0`, `zod ^3.24.2`
- **UI & Native Modules**: `expo-alternate-app-icons ^11.0.0` (26 native alternate icons), `react-native-gesture-handler ~2.32.0`, `react-native-keyboard-controller`, `expo-glass-effect`, `expo-blur`, `expo-linear-gradient`, `lottie-react-native`, `reanimated-color-picker`, `rn-emoji-keyboard`
- **Media & Device**: `expo-audio`, `expo-video`, `expo-camera`, `expo-image`, `expo-image-picker`, `expo-document-picker`, `expo-media-library`, `expo-local-authentication`, `expo-haptics`, `expo-contacts`, `expo-location`, `expo-sharing`, `expo-network`
- **Typography**: 40+ `@expo-google-fonts/*` packages for custom chat, system, and story typography.

---

## 9.2 Navigation & Screen Structure (`mobile/app/`)

```mermaid
flowchart TD
    Root["app/_layout.tsx (Providers + Splash + SeasonalDecor + ChatDoodleBackground)"] --> AuthGate{"Authenticated?"}
    AuthGate -->|No| AuthStack["auth/ (welcome, login, otp-verify, phone-verify, profile-setup, restore-backup, two-step-verify)"]
    AuthGate -->|Yes| LockGate{"App Lock Enabled?"}
    LockGate -->|Locked| Passcode["auth/passcode-verify.tsx (Biometric / PIN)"]
    LockGate -->|Unlocked| Tabs["(tabs)/ Bottom Tab Navigator"]

    Tabs --> T1["messages.tsx (Chats & Groups + OfflineModeFloatingBadge)"]
    Tabs --> T2["stories.tsx (24h Status Stories & Notes)"]
    Tabs --> T3["channels.tsx (Subscribed & Explore Channels)"]
    Tabs --> T4["contacts.tsx (Contacts, Phonebook Sync & Global Search)"]

    T1 --> Chat["chat/[id].tsx (DM / Group / Channel / Saved)"]
    T1 --> Calls["calls.tsx (Call History)"]
    T1 --> AI["ai-chat.tsx (AI Assistant)"]
    T2 --> Reels["reels.tsx (Vertical Reels Feed)"]
    T2 --> Manage["manage-stories.tsx (Status Management)"]
    T4 --> Acc["account/ (profile, settings, qr-code)"]
    Acc --> Set["settings/ (appearance, chat-style, app-icon, privacy, notifications, chat-backup, data-settings, linked-devices, active-sessions, two-factor, language, story-settings, connected-accounts, scan-qr)"]
```

---

## 9.3 Key UI Components & Performance Patterns (`mobile/components/`)

- **`chat/ReplyPreviewBar.tsx`**: Centered feathered gradient reply bar above the composer with sender `<UserAvatar showStatusDot={false} />`, preview text, optional media thumbnail, and `×` close button.
- **`chat/PinnedMessageBar.tsx`**: Full-width feathered top pinned message bar directly under the chat header (tap to jump & cycle pinned messages, `×` to unpin; no pin label under bubbles).
- **`chat/chat-helpers/OfflineModeFloatingBadge.tsx`**: Draggable icon-only floating side button on **Messages** and **Chat** that persists `{ x, y, dockSide }` in `AsyncStorage` (`@minichat/offline-badge-pos-v1`), syncing live across screens; tapping shows **Spent**, **Left**, usage bar, and **Go Online**.
- **`chat/ViewOnceBubble.tsx`**: Protected View Once / View Twice pill (`Opened` for sender, `Viewed` for recipient, `Protected` badge), decoupled from read receipts.
- **`chat/SharedMediaModal.tsx`**: Shared media, files, and links (excludes ephemeral `[[view:1]]` / `[[view:2]]` items).
- **`chat/StyledMessageBubble.tsx` & `services/mediaPreload.ts`**: `InstantBubbleBackdrop` for frame-0 pointy tails and local `file://` cached media for `PointyMediaTail` and `AppVideo` (avoiding iOS `AVPlayer` issues on 302 S3 redirects).
- **`common/ModalSheetHeader.tsx`**: Unified `<ModalSheetHeader />` and `<ModalSheetHandle />` drag bar used across all system bottom sheets.
- **`common/SeasonalDecor.tsx`**: Driven by React Native's built-in `Animated` (`useNativeDriver: true`) to prevent RN 0.86 Fabric `ShadowTree::commit` crashes while staying 60fps.
- **`app/settings/app-icon.tsx`**: Live preview stage + top-right circular `✓` save button calling serialized `applyNativeAppIcon()` (`expo-alternate-app-icons`) for all 26 icons.

---

## 9.4 Contexts & Services

- **Contexts (`mobile/context/`)**: `auth-context.tsx`, `chat-context.tsx` (WebSocket sync, `ephemeral_views_used`, `availability_status` live updates, DND tone silencing), `call-context.tsx`, `passcode-context.tsx`, `theme-context.tsx` (memoized context, 58-language i18n, `applyNativeAppIcon`).
- **Services (`mobile/services/`)**: `apiBaseUrl.ts`, `mediaPreload.ts`, `uploadService.ts`, `offlineMessagingService.ts`, `dataSettingsService.ts`, `socialService.ts`, `chatToneService.ts`, `appMediaCache.ts`, `saveMediaToPhotos.ts`.

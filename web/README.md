# MiniChat Web App

Standalone Vite + React + TypeScript frontend for MiniChat. It includes email/username sign-in,
email-verified registration, two-step verification, and QR sign-in, followed by the authenticated
workspace.

The workspace provides dashboard, messaging, status updates and status management, agenda,
notifications, coffee-break matches, profile, announcements, and settings pages. Use the left
navigation on desktop or the bottom tab bar on narrow screens. Gil’s AI chat page is present, but
AI replies are not connected and nothing entered there is sent. Workspace pages use the same
authenticated API as the mobile app.

## Local setup

Start the MiniChat backend at `http://127.0.0.1:8000`, then run:

```sh
npm install
npm run dev
```

Vite serves the frontend on port `1234` and proxies `/api` to the local backend. Set
`VITE_API_URL` in `.env` to override `/api` when using a different backend URL.

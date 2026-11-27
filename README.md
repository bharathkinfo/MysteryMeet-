# MeetupVerse — Complete Frontend (Parts 1, 2, 3 & 4)

Full React + Vite + Tailwind CSS + Socket.IO frontend implementing all four MeetupVerse modules:

1. **Frontend 1 (Auth, Onboarding & Route Guards):**
   - `/join/:code` QR landing flow
   - `/login` & `/signup` (2-step account + 3–10 skills wizard with levels & strongest skill)
   - `/profile` attendee card & inline profile editor
   - `ProtectedRoute`, `ProfileCompleteRoute`, and `AdminRoute`
2. **Frontend 2 (Shared Real-Time Layer & Discover):**
   - `src/services/api.js` shared Axios instance with JWT & `409 Conflict` helpers
   - `src/hooks/useSocket.js` Socket.IO room hook + automatic **10-second polling fallback**
   - `/discover` Top 5 AI Matchmaker cards + Live Open Invite Feed with `invite:taken` / `409` race-condition handling
3. **Frontend 3 (Core Game State Machine & Split-Clue Arena):**
   - `/challenges` 6-category challenge catalog + open/direct invite creation
   - `/session/:id` 7-state session lifecycle (`OPEN` -> `ACCEPTED` -> `HANDSHAKE_PENDING` -> `ACTIVE` -> `SUBMITTED` -> `COMPLETED` / `FAILED`)
   - 4-digit physical handshake verification + role switcher (`Player A` / `Player B` demo toggle in mock mode)
   - Dual countdowns, progressive hint system, and **6 distinct split-clue puzzle layouts** (Code/Debug, System Design, People/Human Bingo, Product/Pitch Sprint, Trivia/Cipher Sync, Photo/IRL Proof)
4. **Frontend 4 (Dashboard, Leaderboard, Projector & Admin):**
   - `/dashboard` XP points, level progress bar, **8 badges** (earned & locked), and points ledger
   - `/leaderboard` live rankings listening to `leaderboard:update` and `event:status`
   - `/board/:code` wide-screen live Projector View with event QR code, podium, and activity feed
   - `/admin` & `/admin/proofs` Event Status controller (`active` / `frozen` / `closed`), QR Generator, JSON Bulk Importer, and Photo Proof Approval Queue

## Quick Start

```bash
cd meetupverse-frontend
npm install
npm run dev
```

Open **`http://localhost:5173/join/TECH2026`** in your browser.

### Demo Accounts & Modes (Mock Mode `VITE_USE_MOCKS=true`)
- **Attendee flow:** Sign up via `/join/TECH2026` or log in with any email (e.g. `alex@meetupverse.io`).
- **Admin access:** Log in with an email containing `admin` (e.g. `admin@meetupverse.io`) to unlock the **Admin** button in the top header.
- **Public Projector View:** Open `/board/TECH2026` directly without logging in.

### Connecting to Live Backend
Update `.env`:
```env
VITE_API_URL=https://your-backend.onrender.com/api
VITE_SOCKET_URL=https://your-backend.onrender.com
VITE_USE_MOCKS=false
```

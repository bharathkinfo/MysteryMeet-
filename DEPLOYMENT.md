# MeetupVerse Deployment & Live Event Runbook

## Backend (Render)
- Configured in [`render.yaml`](./render.yaml):
  - **Root directory**: `server`
  - **Health check**: `/api/health`
  - **Instances**: `1` (single instance keeps in-memory Socket.IO rooms, leaderboard cache, and rate limiters consistent — no sticky sessions needed).
  - **Required env vars**: `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN` (your Vercel URL), `PORT`.
  - **Optional env vars**: `GEMINI_API_KEY`, `GEMINI_MODEL` (defaults to `gemini-2.5-flash`; template fallback takes over automatically if unset).
- **Keep-warm note for event day**: If using Render Free/Starter or an auto-sleeping tier, ping `https://<your-backend>.onrender.com/api/health` every 5 minutes during the event (or switch to an always-on instance) so cold starts don't interrupt live handshakes.

## Frontend (Vercel)
- Configured in [`vercel.json`](./vercel.json) with SPA fallback rewrites.
- Set these environment variables in Vercel Project Settings:
  - `VITE_API_URL=https://<your-backend>.onrender.com/api`
  - `VITE_SOCKET_URL=https://<your-backend>.onrender.com`

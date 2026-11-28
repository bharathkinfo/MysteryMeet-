# MeetupVerse – Backend + Real-time Build Guide for Antigravity

You already have: the frontend (built from the Figma design, using mock data), `SPEC.md`, and the repo skeleton.
This pack adds: **seed data (43 challenges)** + **tested core backend logic (38 passing tests)** + **prompts** to build the rest and connect it live.

---

## Step 0 – Put the core pack into your repo (do this yourself, 2 minutes)

Unzip `meetupverse-backend-core.zip` and copy its contents over your repo root. It only fills empty skeleton files and adds a few new ones:

```text
server/package.json                          (scripts + dependencies)
server/scripts/seedChallenges.js             (validate → hash → upsert)
server/src/constants/                        points.js, levels.js, badges.js, categories.js, sessionStatus.js, skills.js
server/src/utils/                            normalizeAnswer.js, hash.js, randomCode.js
server/src/services/templates/               index.js + 9 generators + clue.js + validateChallenge.js
server/src/services/matching/matchScore.js
server/src/services/scoring/                 pointsCalculator.js, badgeService.js
server/src/services/game/sessionRules.js     (pure state-machine rules)
server/src/services/gemini/                  geminiClient.js, prompts.js, responseValidator.js, fallbackIcebreakers.js
server/tests/unit/                           6 test files
database/seed/challenges.json                43 challenges
```

Then run:

```bash
cd server
npm install
npm test                 # expect: 38 pass, 0 fail
npm run seed:dry         # expect: ✓ 43 challenges valid
```

Commit this as `feat(core): game logic, seed data and tests` before opening Antigravity.

---

## Step 1 – Decisions already made in the core pack (overrides to SPEC.md)

Your frontend follows the Figma design, so the backend numbers now match it. Tell your team; SPEC.md values in the right column are replaced.

| Topic | Now (core pack, matches frontend) | Old SPEC.md |
| --- | --- | --- |
| Base points | easy 100 · medium 200 · hard 300 (set per challenge, some 150/250) | 10 / 20 / 40 |
| Bonuses / penalties | Connection bonus +50 (first time with this partner) · Hint −20 each (both players) · Wrong answer −10 each (that player only) | speed +25%, new partner +5, cross-role +5, hint −25% |
| Levels | 500 XP per level, 10 levels: Newcomer, Explorer, Networker, Connector, Icebreaker, Collaborator, Builder, Trailblazer, Innovator, Legend | 5 levels |
| Badges | First Connection, Puzzle Pioneer, Quick Thinker (< 5 min), Social Butterfly (10 people), Perfect Sync (no hints), On a Roll (5 challenges), Top of the Verse (top 3 at close), Legendary (level 10) | 7 different badges |
| Invite expiry | 300 s ("Expires in 5 minutes") | 120 s |
| Clues | Objects `{ heading, display, helper, format, options? }` (format: text, code, options, prompt) so the Figma clue card renders directly | plain strings |
| Category 4 hashes | `answerHashA` / `answerHashB` are **arrays** (shared-interest and looking-for modes accept several answers) | single strings |
| New templates | `number_cipher` (Figma "Cipher Connection"), `number_lock`, `profile_binder` modes `strongest_skill` / `shared_interest` / `looking_for`, `creative_pitch` modes `startup_skills` / `problem_tech` / `wild_ideas` | – |
| Meeting point | **[added]** `Event.meetingPoints` list; the server assigns one on match (Figma "Connection Lounge · Table 04"), shown with the partner's appearance hint | appearance hint only |
| Categories → UI chips | logic → "Logic & puzzles", coding + trivia → "Tech & code", people → "Icebreakers", creative → "Creative thinking" | – |

Every number is in `server/src/constants/points.js` and `levels.js`; change it there if the team wants different values.

---

## Step 2 – Prompts (paste into Antigravity one at a time)

Put `SPEC.md` and this file in the repo root first. Review and commit after each phase.

### Master prompt (paste first)

````text
You are a senior MERN + Socket.IO engineer working in the "meetupverse" monorepo.
- client/: React + Vite + Tailwind frontend, ALREADY BUILT from a Figma design. It currently uses mock data (src/constants/mockData.js).
- server/: Node.js 22+ (ES modules), Express, Mongoose, Socket.IO.
- database/seed/challenges.json: 43 seed challenges.

Sources of truth, in this order:
1. ANTIGRAVITY-BACKEND-PROMPTS.md "Step 1" table (overrides).
2. The existing, tested core modules in server/src/constants, utils, services/templates, services/matching, services/scoring, services/game/sessionRules.js, services/gemini. DO NOT rewrite or change their behaviour; import and use them. If you believe one has a bug, stop and tell me.
3. SPEC.md for everything else (models, state machine, API contract, socket events, error codes, security).

Non-negotiable:
- All game logic, clue generation and answer checking stay on the server. Call buildChallengeInstance(), applyHandshake(), evaluateSubmission(), calculatePoints(), evaluateBadges(), getLevel(), rankCandidates(), generateMatchText() — do not re-implement them.
- A player never receives the partner's clue, handshake code, or any answer hash. Send clueA only to user:<inviterId>, clueB only to user:<partnerId>.
- Store only hashes, never plaintext answers.
- Award points only in a MongoDB transaction; unique index (sessionId, userId) on PointsLedger.
- Never expose email, mobile or passwordHash to other players or to Gemini.
- Every state change uses a conditional update (findOneAndUpdate with the expected current status) so races can't double-apply.

Style: async/await, zod validation, error format { error: { code, message } }, small functions, no new libraries beyond server/package.json and (client) axios + socket.io-client. Tests use node:test (npm test). After each phase: list changed files, run npm test, and tell me how to try it.

Reply "Ready" and wait.
````

### Phase 1 – Models, config, app bootstrap

````text
Phase 1 (server):
1. src/config/env.js (validate MONGODB_URI, JWT_SECRET, CLIENT_ORIGIN, PORT; GEMINI_API_KEY and GEMINI_MODEL optional), db.js, cors.js.
2. All 8 Mongoose models per SPEC.md §2 with these overrides: Session.clueA/clueB are Mixed objects; Session.answerHashA/answerHashB are [String]; Session gets `verification` (copied from the instance) and `meetingPoint` { name, detail }; Event gets meetingPoints: [{ name, detail }] (default 6 examples like "Connection Lounge · Table 04 / Ground floor, next to the cyan welcome sign"); Participant gets lastInviteAt and level. Challenge gets params (Mixed), question, options, correctOption (select:false), answerHash (select:false). Use select:false for handshake, clue*, answerHash* on Session.
3. Indexes exactly as SPEC.md §2, including PointsLedger (sessionId, userId) unique partial.
4. src/app.js (helmet, cors, json 50kb, /api/health, routes mount, notFound, errorHandler) and src/server.js (HTTP server + Socket.IO with connectionStateRecovery { maxDisconnectionDuration: 120000 }, start the sweeper job).
5. utils/ApiError.js, asyncHandler.js, logger.js; middleware/errorHandler.js mapping ApiError and zod errors to the error format; notFound.js.
6. A toPublicProfile(user, participant) helper (SPEC.md §3) + a unit test proving private fields are absent.
7. scripts/createAdmin.js; make `npm run seed` work against MONGODB_URI using the existing seedChallenges.js.
````

### Phase 2 – Auth, profile, event, roster

````text
Phase 2 (server), SPEC.md §9 routes:
1. POST /api/auth/signup, /api/auth/login (bcryptjs, JWT 12h, rate limit 10/min/IP), middleware/auth.js, requireAdmin.js.
2. GET/PUT /api/me (role, skills 3–10 from constants/skills.js, strongestSkill must be in skills, interests, projects ≤3, lookingFor, funFact, appearanceHint ≤100, links). Set profileComplete.
3. GET /api/meta (roles, skills, levels list, interests, lookingFor, categories with UI labels, badges) from constants.
4. POST /api/events/:code/join, GET /api/events/:code (event + my participant + getLevel()), GET /api/events/:code/attendees (sanitized roster; use .lean() and a projection; response shape exactly as SPEC.md).
5. Integration tests with supertest + mongodb-memory-server (MongoMemoryReplSet so transactions work).
````

### Phase 3 – Challenges + session engine (REST)

````text
Phase 3 (server). Build services/game on top of the existing pure sessionRules.js:
1. GET /api/events/:code/challenges: active challenges with level ≤ my level and not completed by me; return code, title, description, category, uiLabel (constants/categories.js), difficulty, basePoints, timeLimitSec, locked flag for higher levels (so the UI can show them greyed). Never return question/options/answers.
2. inviteService.createInvite: checkInviteEligibility(); create Session (status open, expiresAt = inviteExpiry()); set participant.activeSessionId and lastInviteAt in the same transaction. Optional targetUserId = directed invite (this is the Figma "Pick your puzzle partner" step). Compute recipients with isEligibleRecipient() and emit invite:new (Phase 4 wires sockets; for now call an emitter interface).
3. sessionService.accept: checkAcceptEligibility(), then ONE atomic findOneAndUpdate({ _id, status:'open', expiresAt:{$gt:now} }) setting status matched, partnerId, handshake codes from handshakeCodes(), meetingPoint (next from event.meetingPoints, round-robin), expiresAt = handshakeExpiry(). Null → INVITE_TAKEN 409. Set partner activeSessionId.
4. handshakeService.submitCode: roleOf(), applyHandshake(), persist with a conditional update. On 'abandon' → status abandoned, free both players. On bothDone → load challenge (with select +question +options +correctOption +answerHash), build the instance with buildChallengeInstance(challenge, inviterPublic, partnerPublic), save clues/hashes/verification, status active, startedAt, expiresAt = activeExpiry(). Award the first_connection badge via evaluateBadges({ trigger:'handshake' }).
5. answerService.submit: evaluateSubmission(); 'correct' + bothDone → scoring (Phase 5 placeholder call); 'failed' → status failed; 'review' → create PhotoProof { pitchText }, status pending_review, free both players.
6. hintService: nextHint() using challenge.hints; increment hintsUsed atomically.
7. cancel/quit: open → cancelled; matched/active → abandoned/failed (QUIT). Always clear activeSessionId of both.
8. GET /api/sessions/active returns MY view only: my role, status, partner public profile (+ appearanceHint, meetingPoint), my handshake code, handshake progress, MY clue only, timer (expiresAt), attempts left, hints used, partnerSubmitted.
9. jobs/expireSessions.js every 15 s using timeoutOutcome(); conditional updates; free players; emit.
10. Integration tests for SPEC.md §13 tests 1, 2, 3, 6, 9, 10.
````

### Phase 4 – Socket.IO real-time layer

````text
Phase 4 (server). Real-time per SPEC.md §10:
1. sockets/socketAuth.js: verify JWT from handshake.auth.token; reject otherwise. On connect join `user:<id>` and `event:<code>` (code from handshake.auth.eventCode, only if the user is a participant).
2. sockets/emitters.js: one function per event (invite:new, invite:taken, invite:expired, session:matched, handshake:progress, session:started, session:partnerSubmitted, session:pendingReview, session:completed, session:failed, leaderboard:update, event:status, badge:unlocked, level:up). Services call these; controllers never touch io directly.
3. Payload rules: session:matched sends each player THEIR code and the OTHER player's public card + appearanceHint + meetingPoint + one icebreaker (from the matches cache if present, else templateMatch()). session:started sends each player only their own clue object.
4. Clients emit nothing that changes state; all mutations go through REST. Socket is push-only (except a 'presence:ping' heartbeat if you need it).
5. Optimisations: emit to user rooms instead of broadcasting full lists; keep payloads small (ids + changed fields); invite:new is sent only to eligible players (isEligibleRecipient); leaderboard:update throttled to max 1/second/event with a trailing emit; enable connectionStateRecovery so short disconnects replay missed events.
6. Test: two socket.io-client connections in a test prove A never receives clueB or codeB.
````

### Phase 5 – Scoring, leaderboard, achievements, admin

````text
Phase 5 (server):
1. services/scoring/scoringService.awardSession(sessionId) in session.withTransaction(): for each player compute calculatePoints({ basePoints, hintsUsed, wrongAttempts: attempts[role], isNewPartner: !partnersMet.includes(other) }); insert PointsLedger with breakdown (catch E11000 = already awarded); $inc points + completedChallengesCount, $addToSet partnersMet + completedChallengeIds, lastScoredAt; level via getLevel(); badges via evaluateBadges({ trigger:'completed', held, stats, session:{ solveSeconds, hintsUsed } }); set session completed + pointsAwarded. After commit emit session:completed (breakdown in the Figma order: Challenge complete, Connection bonus, Hints used, Incorrect attempts), badge:unlocked, level:up, and a throttled leaderboard:update.
2. Leaderboard: in-memory cache per event (top 50 array) rebuilt only after a score change; GET /api/events/:code/leaderboard returns top 50 + my rank (countDocuments of points > mine, ties by lastScoredAt). Respect event status 'frozen' (return the snapshot taken at freeze).
3. GET /api/events/:code/dashboard — ONE call for the whole Dashboard: my points, level info (getLevel), connections made (partnersMet length), badges earned/total, rank, 3 top matches (from matches cache or rankCandidates + template text), one featured unlocked challenge, top 4 connectors, event card (name, venue, attendee count).
4. GET /api/me/achievements: level info, the 8 BADGES with unlocked flag, level path (L2, L4, L6, L8, L10 with XP).
5. GET /api/me/history?status=all|completed|expired: sessions where I was A or B, partner name, status, points from my ledger row.
6. Admin: GET /api/admin/proofs?status=pending (with both players' names and skills), PATCH /api/admin/proofs/:id approve → awardSession, reject → session failed (REJECTED) + emit; PATCH /api/admin/events/:code (go live, freeze, close; on close award top_of_the_verse to top 3 via evaluateBadges({ trigger:'eventClosed', rank })).
7. Tests for SPEC.md §13 tests 6 and 7 and the 250-point Figma example (200 + 50).
````

### Phase 6 – Matching endpoint

````text
Phase 6 (server). GET /api/events/:code/matches:
1. Load my public profile and all participants' public profiles in two lean queries (projection only).
2. rankCandidates(me, candidates, { limit: 5 }).
3. For each of the 5: read the matches cache (eventId, userId, candidateId); on a miss call generateMatchText(me, cand) — it already handles the 4 s timeout and template fallback — then upsert the cache. Run the 5 in parallel with Promise.allSettled.
4. Response exactly as the Backend API spec: { eventCode, matches: [{ candidate: { userId, name, role, college, strongestSkill, interests, appearanceHint, skills (top 2 tags) }, score, reason, icebreakers, source }] }.
5. POST /api/events/:code/matches/refresh: clears my cache rows (rate limit 1/min) for the Figma "Refresh matches" button.
6. Test with GEMINI_API_KEY unset: 5 results, source "template", under 1 s.
````

### Phase 7 – Connect the frontend (replace mock data)

````text
Phase 7 (client). Replace mock data with the real API and live sockets. Do not redesign any screen.
1. src/services/api.js: axios instance with baseURL from VITE_API_URL, JWT from AuthContext, 401 → logout. One service file per area (auth, event, match, challenge, session, leaderboard, me, admin) matching the server routes.
2. src/socket/socket.js + SocketContext: connect after login with auth { token, eventCode }; expose a typed on/off helper; on reconnect re-fetch GET /api/sessions/active and the visible page's data. If disconnected > 10 s, poll /sessions/active every 10 s until reconnected.
3. A small global store (React context + useReducer) for: me, event, participant (points/level/badges), activeSession, pendingInvites, leaderboard. Socket events update the store; pages read from it.
4. Wire screens:
   - Dashboard → GET /events/:code/dashboard; live points/level/rank from socket events.
   - Discover → GET /matches; "Refresh matches" → POST /matches/refresh; "Connect" opens the challenge flow with that partner preselected.
   - Challenges → GET /challenges (filters use uiLabel; locked cards greyed).
   - Leaderboard → GET /leaderboard + leaderboard:update.
   - Achievements → GET /me/achievements. History → GET /me/history.
5. ChallengeFlowModal with real data:
   Step 1 details → Step 2 pick partner (top matches; picking = POST /sessions with targetUserId; add an "Invite everyone free" option = no targetUserId) → NEW waiting state for the inviter ("Waiting for Sarah… 4:59", Cancel) → on session:matched go to Step 4 (meeting point + partner appearance hint + icebreaker).
   The PARTNER sees Step 3 as an incoming invite: a global IncomingInvite sheet/toast driven by invite:new, Accept → POST /sessions/:id/accept, Decline → POST /decline; remove the card on invite:taken/invite:expired.
   Step 5 handshake → POST /handshake; show wrong-code tries left; advance on handshake:progress / session:started.
   Step 6 solve → render clue.heading, clue.display (text: big; code: <pre>; options: list of code + label; prompt: question), clue.helper; countdown from expiresAt; Hint → POST /hint (show –20 pts); Submit → POST /submit; show attempts left and "Partner has answered" on session:partnerSubmitted; creative challenges show a textarea (10–200 chars) and "Sent for review".
   Step 7 result from session:completed (breakdown rows, +total, badges unlocked); session:failed shows the reason and "Try another challenge".
6. Performance: memoise list items (React.memo), avoid re-rendering the whole tree on every socket event (split contexts or selectors), debounce search inputs, show skeletons while loading, lazy-load admin routes (React.lazy).
7. Remove src/constants/mockData.js usage everywhere (keep the file only for Storybook-style demos if you want).
Test end to end with two browsers logged in as two users on the same event.
````

### Phase 8 – Optimise and harden for the live event

````text
Phase 8 (both):
1. Server: add the missing indexes check script (print all indexes), use .lean() + projections on every read, keep Socket.IO perMessageDeflate off (messages are small), rate-limit handshake/submit 20/min/user, set JSON body limit 50 kB.
2. Measure: script that creates 60 fake participants and runs 30 concurrent sessions through invite → accept → handshake → submit using socket.io-client; report p95 latency per step and confirm zero duplicate ledger rows.
3. Render: health check /api/health, single instance (sticky sockets not needed), keep-warm note for event day; Vercel: VITE_API_URL and VITE_SOCKET_URL env vars.
4. Security pass: grep the codebase and payloads for clueB/codeB/answerHash leaks; confirm admin routes 403 for normal users; confirm GEMINI_API_KEY is never in client code.
5. Run SPEC.md §13 acceptance tests on staging with 5 real phones and report results as a checklist.
````

### Bug-fix prompt (anytime)

````text
Bug: expected ______ (SPEC.md § __ / Step 1 override), actual ______. Steps: ______. Logs: ______.
Find the root cause, fix with the smallest change, add a failing-then-passing test, keep all core-module tests green, list changed files.
````

---

## What the seed data contains (database/seed/challenges.json)

| Category (UI chip) | Count | Challenges |
| --- | --- | --- |
| Logic & puzzles | 6 | The Cipher Connection, Caesar's Secret, Caesar's Deep Shift, Number Lock, Signal in the Noise, The Long Lock |
| Tech & code (coding) | 6 | Bitwise Basics, XOR Handshake, Loop Counter, The Long Loop, Predict the Output, The Missing Algorithm |
| Tech & code (trivia) | 25 | Founder Match: Linux, Python, Java, JavaScript, Node.js, C++, C, Git, The Web, PHP, Ruby, Rails, React, Vue, Svelte, TypeScript, Swift, Docker, Rust, Kotlin, Flask, jQuery, Ubuntu, Redis, Tailwind |
| Icebreakers | 3 | Know Your Partner, Common Ground, Why Are You Here? |
| Creative thinking | 3 | Startup in 60 Seconds, Build a Better Tomorrow, Pitch Perfect |

Template challenges generate fresh values every session, so answers can't be shared between pairs. To add more, copy an entry, give it a new `code`, and run `npm run seed:dry`.

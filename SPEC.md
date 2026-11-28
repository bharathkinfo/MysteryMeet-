# MeetupVerse – Developer Specification (v1.0)

**Scope:** backend game engine, matching engine and the client screens that use them.
**Built from:** "Backend API & Attendee Profile Specification" (Backend team) and "Game Engine & Category Coding Architecture" (Lead architect), merged with the earlier MeetupVerse design doc and the existing repo skeleton.
**Stack:** MongoDB Atlas + Mongoose · Express.js · React + Vite + Tailwind · Node.js 24 LTS or newer · Socket.IO · Google Gemini API · Vercel (client) · Render (server).

> Rules marked **[added]** are not in the two source docs. They close gaps found while merging; the team can drop them.

---

## 0. Golden rules

1. All game state, clue generation and answer checking run on the server. The client only renders state it receives.
2. A player never receives the partner's clue, code or any answer hash, in any REST response or socket event.
3. Plaintext answers are never stored. The server stores `sha256(normalize(answer))` and discards the plaintext.
4. Points are calculated only on the server, inside a MongoDB transaction, protected by a unique index on `(sessionId, userId)`.
5. Email, mobile and passwordHash never leave the database layer except to their owner.
6. Gemini is called only from the server. If it fails or takes more than 4 seconds, the game still works using templates.

---

## 1. Where the code goes (repo map)

The repo skeleton already exists. The source docs use some different file names; use the existing files as below.

| Source doc name | Existing repo file |
| --- | --- |
| `content/challenges.json` | `database/seed/challenges.json` |
| `server/services/gemini.js` | `server/src/services/gemini/geminiClient.js` (+ `prompts.js`, `responseValidator.js`, `fallbackIcebreakers.js`) |
| Match score logic | `server/src/services/matching/matchScore.js`, `matchService.js` |
| `services/templates/index.js` (strategy dispatcher) | `server/src/services/templates/index.js` |
| `logicTemplates.js` (Caesar's Secret) | `server/src/services/templates/caesarCipher.js` |
| `codingTemplates.js` | `predictOutput.js` (existing) + **new** `bitwiseOperator.js`, `loopCounter.js` |
| Trivia option shuffler | **new** `server/src/services/templates/splitTrivia.js` |
| Profile cross-binder (Cat 4) | **new** `server/src/services/templates/profileBinder.js` |
| Creative prompt (Cat 5) | **new** `server/src/services/templates/creativePitch.js` |
| `sessionController.js` | `server/src/controllers/session.controller.js` |
| Session state machine | `server/src/services/game/sessionService.js`, `inviteService.js`, `handshakeService.js`, `answerService.js`, `hintService.js` |
| `scoringService.js` | `server/src/services/scoring/scoringService.js`, `levelService.js`, `badgeService.js` |
| `sessionSocket.js` | `server/src/sockets/emitters.js`, `rooms.js`, `socketEvents.js` |
| Normalizer + SHA-256 | `server/src/utils/normalizeAnswer.js`, `hash.js` |
| 4-digit codes | `server/src/utils/randomCode.js` |
| `PartnerFinderCard.jsx` | **new** `client/src/components/session/PartnerFinderCard.jsx` (used by `pages/session/Handshake.jsx`) |
| `SplitClueArena.jsx` | **new** `client/src/components/session/SplitClueArena.jsx` (used by `pages/session/Solve.jsx`) |
| `SessionResultModal.jsx` | **new** `client/src/components/session/SessionResultModal.jsx` (used by `pages/session/Result.jsx`) |

Skeleton files not used in v1 (`numberLock.js`, `regexCount.js`, `gridWord.js`) stay empty for later challenges.

---

## 2. Data models (Mongoose)

### 2.1 User (`models/User.js`)

| Field | Type | Rules |
| --- | --- | --- |
| name | String | required, 2–60 |
| email | String | required, unique, lowercase, **private** |
| mobile | String | required, unique, 10 digits, **private** |
| passwordHash | String | bcrypt, `select: false`, **private** |
| college | String | required |
| dept | String | optional |
| year | String | optional |
| role | String enum | Frontend, Backend, Full-stack, AI/ML, Data, Mobile, DevOps, UI/UX, Other |
| skills | [{ tag: String, level: enum Beginner/Intermediate/Strong }] | 3–10, tags from the fixed list in `constants/skills.js` |
| strongestSkill | String | must be one of `skills[].tag` |
| interests | [String] | controlled list (GenAI, Web3, Startups, Open source, Cloud, …) |
| projects | [{ title, description, techUsed: [String] }] | max 3 |
| lookingFor | [String] enum | Co-founder, Teammates, Mentor, Job, Just networking |
| funFact | String | max 120 |
| appearanceHint | String | max 100, default "Wearing attendee badge near the main area" |
| links | { github, linkedin, portfolio } | optional URLs |
| isAdmin | Boolean | default false |
| profileComplete | Boolean | true once step 2 is saved **[added]** |

Indexes: `email` unique, `mobile` unique.

### 2.2 Event (`models/Event.js`)
`code` (unique, e.g. TECH2026) · `name` · `venue` · `startsAt` · `endsAt` · `status` enum draft/live/frozen/closed · `stationCodes` [{ station, code, rotatedAt }] · `settings` { inviteTtlSec: 120, directInviteTtlSec: 60, handshakeTtlSec: 300, maxPairChallenges: 3 }.

### 2.3 Participant (`models/Participant.js`)
`eventId` · `userId` · `points` (default 0) · `level` (default 1) · `badges` [String] · `partnersMet` [ObjectId] · `completedChallengeIds` [ObjectId] · `completedChallengesCount` · `activeSessionId` (null when free) · `lastScoredAt`.
Indexes: `(eventId, userId)` unique; `(eventId, points: -1, lastScoredAt: 1)` for the leaderboard.

> `completedChallengesCount` and `partnersMet` in the attendee payload come from this collection, scoped to the event.

### 2.4 Challenge (`models/Challenge.js`)

| Field | Type | Notes |
| --- | --- | --- |
| code | String unique | e.g. LOGIC-001 |
| title, description | String | |
| category | enum | logic, coding, trivia, people, creative |
| difficulty | enum | easy, medium, hard |
| level | Number | minimum player level to see it |
| basePoints | Number | easy 10, medium 20, hard 40 |
| timeLimitSec | Number | 180–600 |
| verification | enum | `split_answer`, `profile_answer`, `photo_proof` |
| template | String or null | `caesar_secret`, `bitwise_operator`, `loop_counter`, `predict_output`, `split_trivia`, `profile_strongest_skill`, `creative_pitch`, or null |
| clueA, clueB | String | static text or text with `{placeholders}` |
| options | [{ label }] | trivia only |
| correctOption | Number | trivia only: index into `options`; **never sent to clients** |
| answerHash | String | static `split_answer` only, filled by the seed script |
| hints | [String] | max 2 |
| active | Boolean | |

### 2.5 Session (`models/Session.js`)

```js
{
  eventId, challengeId,
  inviterId, partnerId,            // partnerId null while Open
  targetUserId,                    // set for a directed invite, else null
  status: 'open' | 'matched' | 'active' | 'pending_review' | 'completed'
        | 'expired' | 'abandoned' | 'failed' | 'cancelled',
  inviterNote: String,             // optional, max 80 [added]
  handshake: {
    codeA: String, codeB: String,  // codeA shown on A's screen, codeB on B's
    doneA: { type: Boolean, default: false },   // A typed codeB correctly
    doneB: { type: Boolean, default: false },   // B typed codeA correctly
    wrongA: { type: Number, default: 0 },       // [added]
    wrongB: { type: Number, default: 0 }        // [added]
  },
  clueA: String, clueB: String,
  answerHash: String,              // categories 1, 2, 3
  answerHashA: String,             // category 4: expected from A
  answerHashB: String,             // category 4: expected from B
  attempts:  { A: { type: Number, default: 0 }, B: { type: Number, default: 0 } },
  submitted: { A: { type: Boolean, default: false }, B: { type: Boolean, default: false } },
  hintsUsed: { type: Number, default: 0 },
  expiresAt: Date,                 // current phase deadline
  startedAt: Date, completedAt: Date,
  failReason: String,
  pointsAwarded: Number
}
```

Indexes: `(eventId, status)`, `inviterId`, `partnerId`, `expiresAt`.
`handshake`, `clue*`, `answerHash*` fields use `select: false` and are read only inside services.

### 2.6 PointsLedger (`models/PointsLedger.js`)
`eventId` · `userId` · `sessionId` · `type` enum challenge/bonus/admin · `points` · `breakdown` { base, speed, newPartner, crossRole, hintPenalty } · `createdAt`.
Indexes: `(sessionId, userId)` **unique** (partial: only when `sessionId` exists); `(eventId, userId)`.

### 2.7 Match (`models/Match.js`)
`eventId` · `userId` · `candidateId` · `score` · `reason` · `icebreakers` [String ×2] · `source` enum ai/template · `createdAt`.
Index: `(eventId, userId, candidateId)` unique (this is the AI cache).

### 2.8 PhotoProof (`models/PhotoProof.js`)
Used for Category 5 even though the content is text.
`sessionId` · `eventId` · `submittedBy` · `pitchText` (10–200 chars) · `imageUrl` (optional, null in v1) · `status` enum pending/approved/rejected · `reviewedBy` · `reviewedAt` · `rejectReason`.
Index: `(eventId, status)`.

---

## 3. Sanitized attendee profile

Every profile sent to other players or to the AI module uses this exact shape (projection at the query layer; never strip fields in the controller):

```json
{
  "userId": "6748a1b2c3d4e5f60718293a",
  "name": "Yashwanth S S",
  "college": "Dayananda Sagar University",
  "dept": "MCA",
  "year": "1st Year",
  "role": "Backend",
  "skills": [{ "tag": "Node.js", "level": "Strong" }, { "tag": "MongoDB", "level": "Intermediate" }],
  "strongestSkill": "Node.js",
  "interests": ["GenAI", "Cloud", "Open source"],
  "projects": [{ "title": "AI News Summarizer", "description": "Summarizes daily tech articles using Gemini API", "techUsed": ["Node.js", "Gemini API"] }],
  "lookingFor": ["Teammates", "Co-founder"],
  "funFact": "Visited 6 states in India",
  "appearanceHint": "Black hoodie, blue backpack",
  "completedChallengesCount": 1,
  "partnersMet": ["6748a1b2c3d4e5f60718293b"]
}
```

Implement once as `toPublicProfile(user, participant)` and reuse it everywhere.

---

## 4. Matching engine

### 4.1 Score (0–100) for player A and candidate B

```text
score = 40 × S_interest + 40 × S_complement + 20 × S_goal  (+10 boost)
```

| Term | Rule |
| --- | --- |
| S_interest | Jaccard: shared interests ÷ union of both lists (0 if both empty) |
| S_complement | Share of B's Intermediate/Strong skill tags that A does not have; +0.3 if `role` differs; capped at 1 |
| S_goal | 1 if `lookingFor` lists overlap, else 0 |
| Boost | +10 if B's `completedChallengesCount` < 2 |
| Exclude | B = A; B in A's `partnersMet`; B not a participant of this event |

Round to an integer and cap at 100. Sort descending; ties go to fewer `completedChallengesCount`. Keep the top 5.

### 4.2 Gemini call (top 5 only)

1. For each of the top 5, look up `matches` by `(eventId, userId, candidateId)`. A cache hit means no new call.
2. On a miss, send both sanitized profiles trimmed to role, strongestSkill, skills, interests, lookingFor and **one** project each.
3. Ask for strict JSON only:
   ```json
   { "reason": "max 30 words", "icebreakers": ["question 1", "question 2"] }
   ```
4. Validate: parses as JSON, `reason` is a string of 30 words or fewer, `icebreakers` is exactly 2 non-empty strings of 140 characters or fewer **[added limit]**.
5. Timeout 4 seconds (AbortController). On timeout, error or invalid JSON, use the template:
   `"You both like {sharedInterest}; {B.name} is strong in {B.strongestSkill}, which complements your {A.role} focus."` plus 2 questions from the 50-question bank in `fallbackIcebreakers.js` (pick by interest, else random). Set `source: "template"`.
6. Upsert the result into `matches`. Run the 5 lookups in parallel (`Promise.allSettled`).
7. Recompute scores on each request (cheap); only the text is cached.

---

## 5. Session state machine

```text
open ──accept──▶ matched ──both codes OK──▶ active ──both correct──▶ completed
  │                 │                         │   └─(cat 5 submit)─▶ pending_review ──approve──▶ completed
  │                 │                         │                                    └─reject──▶ failed
  ├─ttl─▶ expired   ├─5 min / 3 wrong─▶ abandoned  └─timer / 3 wrong / quit─▶ failed
  └─inviter cancels─▶ cancelled
```

| Transition | Trigger | Server actions |
| --- | --- | --- |
| → open | `POST /sessions` | Check: inviter is a participant, free, level ≥ challenge level, has not completed it, no other open invite. Set `expiresAt` = now + 120 s (60 s if directed). Set inviter's `activeSessionId`. Emit `invite:new` to eligible players' `user:<id>` rooms (or to the target only). |
| open → matched | `POST /sessions/:id/accept` | Atomic `findOneAndUpdate({ _id, status: 'open', expiresAt: { $gt: now }, (targetUserId match if set) }, { status: 'matched', partnerId, handshake codes, expiresAt: now + 300 s })`. Null result → 409 `INVITE_TAKEN`. Check the acceptor is eligible (free, level, not completed, pair limit). Set the partner's `activeSessionId`. Emit `invite:taken` to the event room, and `session:matched` to each player with **the other player's** appearance hint, name, role, college, avatar, the inviter note, and **their own** code. |
| matched → active | both `doneA` and `doneB` true | Call `ChallengeFactory.build(challenge, A, B)` → store clues and hashes, `startedAt` = now, `expiresAt` = now + `timeLimitSec`. Emit `session:started` with `clueA` to `user:A` only and `clueB` to `user:B` only. |
| active → completed | both required submissions correct (cat 1–4) | Scoring transaction (section 8). Clear both `activeSessionId`. Emit `session:completed`. |
| active → pending_review | cat 5 pitch submitted | Create PhotoProof; clear both `activeSessionId` so they can play on **[added]**. Emit `session:pendingReview`. |
| pending_review → completed / failed | admin decision | Approve → scoring transaction, emit `session:completed`. Reject → `failed`, emit `session:failed`. |
| any timeout | sweeper job | `jobs/expireSessions.js` runs every 15 s: `open` past `expiresAt` → expired; `matched` past → abandoned; `active` past → failed (`TIMEOUT`). Clear `activeSessionId`s and emit. Every endpoint also re-checks `expiresAt` before acting. |

Handshake detail: player A's screen shows `codeA`; player B types `codeA`, which sets `doneB`. Player B's screen shows `codeB`; player A types `codeB`, which sets `doneA`. Three wrong codes from either player → `abandoned`. Emit `handshake:progress` to both after each correct code.

---

## 6. Challenge factory (strategy pattern)

`services/templates/index.js` exports `buildChallengeInstance(challenge, playerA, playerB)` which returns:

```js
{ clueA, clueB, answerHash?, answerHashA?, answerHashB? }
```

Dispatch on `challenge.template` (static `split_answer` challenges have `template: null` and reuse the stored `answerHash`). Every generator returns plaintext `answer`; the dispatcher hashes it and drops the plaintext.

### Category 1 – Logic & Puzzles: Caesar's Secret (`caesar_secret`)
- Word list (5–7 letters): SOCKET, CONNECT, GITHUB, PYTHON, DOCKER, BINARY, CLOUD, REACT, KERNEL, MONGO, ROUTER, CACHE.
- Shift: random integer 1–7.
- clueA: `Encrypted word: VRFNHW` (word shifted forward).
- clueB: `Shift every letter BACK by 3 (D→A). Z wraps to Y, A wraps to Z.`
- answer: the original word.

### Category 2 – Coding & Technical
**`bitwise_operator`**: random `x`, `y` in 1–63; operator from `&`, `|`, `^`.
clueA: `x = 45, y = 27` · clueB: `Compute x ^ y (XOR) and type the result in decimal.` · answer: integer.

**`loop_counter`**: random `start` 0–5, `end` 20–60, `step` 1–4, `m` 2–6.
clueA (code, values hidden): `let c = 0; for (let i = START; i < END; i += STEP) { if (i % M === 0) c++; } // what is c?` · clueB: `START = 2, END = 41, STEP = 3, M = 4` · answer: computed `c`.

**`predict_output`**: random array of 5 integers 1–9; function picked from a pool of 3:
- `a.filter(x => x % 2).map(x => x * x).reduce((s, x) => s + x, 0)`
- `a.map(x => x * 2).filter(x => x > 8).length`
- `a.reduce((m, x) => Math.max(m, x), 0) - Math.min(...a)`

clueA: the function · clueB: `Input: a = [2, 5, 1, 4, 3]` · answer: computed result, evaluated in plain JS inside the generator (never `eval` of stored strings).

### Category 3 – Split Tech Trivia: Founder Match (`split_trivia`)
- Static question in `challenges.json` with 4 `options` and `correctOption`.
- **[added]** At build time the server assigns fresh random codes to the options (letter + digit, e.g. `T6`, `K2`), shuffles their order, and hashes the code of the correct option. This stops pairs from sharing "T6" across the room.
- clueA: `Who created the Linux kernel?` · clueB: `T1 Dennis Ritchie | T4 Ken Thompson | T6 Linus Torvalds | T9 Richard Stallman` · answer: `T6`.
- If the team wants the original fixed codes instead, set `template: null`, `verification: "split_answer"` and seed `answerHash` from the code in the file.

### Category 4 – People & Icebreakers: Know Your Partner (`profile_strongest_skill`, verification `profile_answer`)
- `answerHashA = sha256(normalize(B.strongestSkill))` (what A must type).
- `answerHashB = sha256(normalize(A.strongestSkill))` (what B must type).
- clueA / clueB: `Ask your partner which skill they are strongest in, then type it exactly as they say it.`
- Normalization means "node js", "Node.js" and "NODEJS" all match.

### Category 5 – Creative: Startup in 60s (`creative_pitch`, verification `photo_proof`)
- clueA: `Your tech: {A.strongestSkill}` · clueB: `Your tech: {B.strongestSkill}`.
- Shared instruction on both: `Together, write a one-sentence startup idea that uses both technologies.`
- Either player submits once (10–200 characters). The server creates a PhotoProof (`pitchText`, `status: "pending"`) and moves the session to `pending_review`. No hash.

### 6.1 `challenges.json` entry format

```json
{
  "code": "CODE-002",
  "title": "Predict the Output",
  "description": "One of you has the code, the other has the input.",
  "category": "coding",
  "difficulty": "medium",
  "level": 2,
  "basePoints": 20,
  "timeLimitSec": 360,
  "verification": "split_answer",
  "template": "predict_output",
  "clueA": null,
  "clueB": null,
  "hints": ["Read the chain left to right: filter, then map, then reduce."],
  "active": true
}
```

Trivia entries add `"clueA": "<question>", "options": [{ "label": "Linus Torvalds" }, ...], "correctOption": 2`. The seed script (`server/scripts/seedChallenges.js`) validates each entry, upserts by `code`, and for static `split_answer` entries stores `answerHash` and never the plaintext.

Minimum v1 seed: Caesar's Secret ×1, Bitwise Operator ×1, Loop Counter ×1, Predict the Output ×1, 10 Founder Match trivia questions, Know Your Partner ×1, Startup in 60s ×1. More are added during the sprint.

---

## 7. Verification engine

```js
const normalize = (val) => String(val ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
```

| verification | Check on `POST /sessions/:id/submit` |
| --- | --- |
| `split_answer` | `sha256(normalize(input)) === session.answerHash` for the submitting player |
| `profile_answer` | Player A: compare with `answerHashA`; player B: with `answerHashB` |
| `photo_proof` | Validate length; create PhotoProof; no hash |

Rules for every submission:
- Only the inviter or partner of an `active`, unexpired session may submit.
- Wrong answer: increment that player's `attempts`; at 3 the session fails (`TOO_MANY_ATTEMPTS`). Respond `{ correct: false, attemptsLeft }`.
- Correct answer: set `submitted.A` or `submitted.B`; emit `session:partnerSubmitted` to the other player. When both are true, complete in the same request.
- Resubmitting after a correct answer returns `{ correct: true, waiting: true }` without changing anything.
- Use a conditional update (`findOneAndUpdate` with the current status) so two simultaneous submits cannot complete the session twice.

---

## 8. Scoring

### 8.1 Points (both players get the same total)

| Item | Value |
| --- | --- |
| Base | easy 10 · medium 20 · hard 40 |
| Speed bonus | +25% of base if solved within half the time limit (cat 5: measured at submission) |
| New partner | +5 if the partner is not in the player's `partnersMet` |
| Cross-role | +5 if the two `role` values differ |
| Hint penalty | −25% of base per hint used (max 2 hints) |

Round each item to an integer; the total never goes below 0.

### 8.2 Transaction (`scoringService.awardSession(sessionId)`)
Inside `session.withTransaction()`:
1. Insert one PointsLedger row per player with the breakdown (the unique index blocks duplicates; catch duplicate-key error code 11000 and treat it as already awarded).
2. Update each Participant: `$inc` points and `completedChallengesCount`, `$addToSet` partnersMet and completedChallengeIds, set `lastScoredAt`, recompute level.
3. Evaluate badges and `$addToSet` new ones.
4. Set session `status: 'completed'`, `completedAt`, `pointsAwarded`.

After commit: emit `session:completed` (breakdown, new total, new badges, level change) to both, and a throttled `leaderboard:update` (max once per second per event).

### 8.3 Levels and badges
Levels: 1 Newbie 0 · 2 Connector 50 · 3 Builder 150 · 4 Architect 300 · 5 Legend 500.
Badges: First Contact (1 challenge) · Social Butterfly (5 different partners) · Cross-Stack (partners from 4 different roles) · Code Breaker (5 coding) · Puzzle Master (10 logic) · Speed Runner (3 speed bonuses) · Champion (top 3 at close).

### 8.4 Limits
One active session per player · each challenge once per player · max 3 completed challenges per pair · one open invite per player · new invite allowed 30 s after the last one.

---

## 9. REST API (prefix `/api`, JSON, `Authorization: Bearer <JWT>` except auth)

Error format for every failure: `{ "error": { "code": "INVITE_TAKEN", "message": "Someone else accepted first." } }`.

| Method | Path | Body / notes | Success |
| --- | --- | --- | --- |
| POST | `/auth/signup` | name, email, mobile, password, college, dept?, year? | 201 `{ token, user }` |
| POST | `/auth/login` | email, password | 200 `{ token, user }` |
| GET | `/me` | own full profile | 200 |
| PUT | `/me` | role, skills, strongestSkill, interests, projects, lookingFor, funFact, appearanceHint, links | 200 |
| GET | `/meta/skills` | skill, interest, role, lookingFor lists | 200 |
| POST | `/events/:code/join` | creates Participant if missing | 200 `{ event, participant }` |
| GET | `/events/:code/attendees` | sanitized roster (section 3) | 200 `{ eventCode, count, attendees }` |
| GET | `/events/:code/matches` | top 5 for current user | 200 `{ eventCode, matches: [{ candidate, score, reason, icebreakers, source }] }` |
| GET | `/events/:code/challenges` | unlocked, not completed, no clues or answers | 200 |
| POST | `/sessions` | `{ eventCode, challengeId, targetUserId?, inviterNote? }` | 201 `{ sessionId, status, expiresAt }` |
| GET | `/sessions/active` | current session for this player, own clue and code only | 200 |
| POST | `/sessions/:id/accept` | — | 200 `{ status: 'matched', partner, myCode, expiresAt }` |
| POST | `/sessions/:id/decline` | hides the invite for this player | 204 |
| POST | `/sessions/:id/cancel` | inviter while open; either player while matched/active (= quit) | 200 |
| POST | `/sessions/:id/handshake` | `{ code }` | 200 `{ doneA, doneB, wrongLeft }` |
| POST | `/sessions/:id/hint` | — | 200 `{ hint, hintsUsed }` |
| POST | `/sessions/:id/submit` | `{ answer }` | 200 `{ correct, attemptsLeft?, waiting?, status }` |
| GET | `/events/:code/leaderboard` | top 50 + my rank | 200 |
| GET | `/me/history` | ledger + badges | 200 |
| GET | `/admin/proofs?status=pending` | admin only | 200 |
| PATCH | `/admin/proofs/:id` | `{ decision: 'approve' \| 'reject', reason? }` | 200 |
| PATCH | `/admin/events/:code` | status changes, rotate station codes | 200 |
| POST | `/admin/challenges/import` | seed JSON | 200 |

Error codes: `VALIDATION_ERROR` 400 · `UNAUTHORIZED` 401 · `FORBIDDEN` 403 · `NOT_FOUND` 404 · `INVITE_TAKEN` 409 · `PLAYER_BUSY` 409 · `ALREADY_COMPLETED` 409 · `PAIR_LIMIT` 409 · `LEVEL_LOCKED` 403 · `SESSION_EXPIRED` 410 · `WRONG_CODE` 400 · `TOO_MANY_ATTEMPTS` 409 · `NOT_PARTICIPANT` 403 · `RATE_LIMITED` 429.

---

## 10. Socket.IO events

On connect the client sends its JWT (`auth: { token }`); the server joins `user:<userId>` and `event:<code>`.

| Event | To | Payload |
| --- | --- | --- |
| `invite:new` | eligible `user:<id>` rooms (or the target) | sessionId, challenge { title, category, difficulty, basePoints, timeLimitSec }, inviter { name, role, college }, inviterNote, expiresAt |
| `invite:taken` / `invite:expired` | `event:<code>` | sessionId |
| `session:matched` | each player | partner { name, role, college, avatar, appearanceHint }, inviterNote, myCode, expiresAt |
| `handshake:progress` | both | doneA, doneB |
| `session:started` | each player separately | myClue, challenge meta, hintsAvailable, expiresAt |
| `session:partnerSubmitted` | other player | — |
| `session:pendingReview` | both | message |
| `session:completed` | both | breakdown, total, newBadges, level |
| `session:failed` | both | reason (TIMEOUT, TOO_MANY_ATTEMPTS, QUIT, REJECTED, ABANDONED) |
| `leaderboard:update` | `event:<code>` | top 10 |
| `event:status` | `event:<code>` | live / frozen / closed |

If the socket drops, the client polls `GET /sessions/active` and `/leaderboard` every 10 seconds.

---

## 11. Client screens and components

| Component | Shows | Data source |
| --- | --- | --- |
| `IncomingInviteSheet.jsx` | Inviter, challenge, points, countdown, Accept / Not now | `invite:new` |
| `PartnerFinderCard.jsx` (Phase 1) | Partner name, role, college, **appearance hint**, inviter note; "Your code" (big digits); input for partner's code; tries left; 5-min timer | `session:matched`, `handshake:progress` |
| `SplitClueArena.jsx` (Phase 2) | Category label, **own clue only**, "Your partner has the other half" box, countdown, hint button (shows penalty), answer input, attempts left, partner-submitted state. Category 3 shows option codes as text; category 4 asks about the partner; category 5 shows a textarea and one submit for the pair | `session:started`, submit responses |
| `SessionResultModal.jsx` (Phase 3) | Points breakdown, new total, badges unlocked, level up; "pending review" state for category 5 | `session:completed`, `session:pendingReview`, `session:failed` |
| `pages/discover/Discover.jsx` | Top 5 matches with score, reason, icebreakers, appearance hint, Invite button (directed invite) | `GET /events/:code/matches` |
| `pages/admin/AdminProofs.jsx` | Pending pitches with both players' names and skills, Approve / Reject | `/admin/proofs` |

Add **appearanceHint** to the signup step 2 form and the profile edit screen ("How can people spot you today?").

---

## 12. Security checklist

- Helmet, CORS limited to the Vercel domain, JSON body limit 50 kB.
- Rate limit: auth 10/min per IP; handshake and submit 20/min per user.
- Validate every body with zod schemas in `validators/`.
- `GEMINI_API_KEY`, `JWT_SECRET`, `MONGODB_URI` only in server env vars.
- Admin routes check `isAdmin` on the server.
- Unit test asserting no REST response or socket payload contains `clueB` for player A, `codeB` for player B, or any `answerHash`.

---

## 13. Acceptance tests (must pass)

1. Two players accept the same invite at the same instant → exactly one gets `matched`, the other gets 409.
2. Wrong handshake code ×3 → session `abandoned`, both players free again.
3. Player A's network tab never shows clueB, codeB or any hash.
4. Same challenge run twice gives different clues and answers (categories 1, 2, 3).
5. "  node-js " matches a partner whose strongest skill is "Node.js" (category 4).
6. Double-tapping Submit awards points once; the ledger has exactly 2 rows for the session.
7. Category 5 stays `pending_review` until an admin approves; approval awards both players.
8. Gemini key removed → Discover still returns 5 matches with `source: "template"` within 5 seconds.
9. Open invite expires after 120 s; matched session abandons after 300 s; active session fails at its time limit.
10. Third completed challenge with the same partner works; the fourth invite between them is refused with `PAIR_LIMIT`.

---

## 14. Build order and owners (2-day sprint)

| Order | Work | Owner (from team plan) |
| --- | --- | --- |
| 1 | Models, indexes, `normalize`, `sha256`, `randomCode`, `toPublicProfile` | Backend 2 |
| 2 | Auth, profile (with appearanceHint), event join, attendees endpoint | Backend 1 |
| 3 | Challenge factory + 7 generators + unit tests + seed script | Backend 3 + Content designer |
| 4 | Session state machine, handshake, submit, sweeper job, socket emitters | Backend 2 |
| 5 | Scoring transaction, levels, badges, leaderboard | Backend 2 + Backend 3 |
| 6 | Matching score + Gemini client + fallback + cache | Backend 3 |
| 7 | IncomingInviteSheet, PartnerFinderCard, SplitClueArena, SessionResultModal | Frontend 3 |
| 8 | Discover with directed invite; signup appearanceHint field | Frontend 1 + Frontend 2 |
| 9 | Admin proofs page | Frontend 4 |
| 10 | Acceptance tests (section 13) on staging with real phones | QA |

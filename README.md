# Prevent! — a Kahoot-style quiz for family medicine residents

A multi-device Kahoot replica built with Node.js + Socket.IO. The sample quiz covers USPSTF preventative medicine recommendations, with every question citing the original USPSTF recommendation statement.

## Run it

```bash
cd prevent-quiz
npm install
npm start
```

Then:

- **Host screen** (e.g. projector / shared screen): open `http://localhost:3000/host.html`. You'll see a 6-digit PIN.
- **Players** (phones on same Wi-Fi): open `http://<host-machine-ip>:3000/player.html`, enter the PIN and a nickname.
- Host clicks **Start game** once everyone has joined, then **Next question** between questions.

To let players on other devices connect, replace `localhost` with your machine's LAN IP (e.g. `192.168.1.20`).

## How the gameplay works

- Four colored answer tiles (red triangle, blue diamond, yellow circle, green square) — same as Kahoot.
- 20-second timer per question (configurable in `questions.json`).
- Scoring: up to 1000 points for a correct answer, scaled by speed (min 500 if answered at the last moment).
- After each question the host screen shows the correct answer, a short explanation, the citation, and the live leaderboard.

## Editing the quiz

All questions, explanations, and citations are in `questions.json`. Each entry looks like:

```json
{
  "q": "Question text",
  "choices": ["A", "B", "C", "D"],
  "correct": 1,
  "explanation": "Why the right answer is right.",
  "citation": "USPSTF. Topic. Date. https://..."
}
```

Change `timePerQuestion` at the top of the file to adjust the timer.

## Sources for the bundled questions

All ten questions were drawn from [U.S. Preventive Services Task Force A and B Recommendations](https://www.uspreventiveservicestaskforce.org/uspstf/recommendation-topics/uspstf-a-and-b-recommendations). Individual citations are shown to players after each question and included in `questions.json`.

## Files

- `server.js` — Express + Socket.IO server, room/scoring logic
- `questions.json` — quiz content
- `public/index.html` — landing page (host or join)
- `public/host.html` — host view (PIN, lobby, questions, leaderboard)
- `public/player.html` — player view (PIN entry, nickname, answer tiles)
- `public/style.css` — Kahoot-inspired styling (Montserrat, purple background, four colored tiles)
# prevent

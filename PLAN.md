# jrpg-n5-study: plan

A small JRPG-style town for practising Japanese by reading, typing and listening. No fighting. You walk a shopping street and talk to the people in it.

## Goals

- Reading, writing (typing sentences) and listening. Not pronunciation.
- Starting level (2026-12-26): reads hiragana and katakana, knows fewer than ten kanji words.
- The target is one web novel. The game's vocabulary, kanji and grammar aim at it.
- `content/novel-words.csv` is that novel's word list: 1,485 words, and the top 527 cover 90% of its text.

## Rules

- No text from the novel in this repo, and none of its characters in the game. Word counts are fine, including the character names in `content/novel-words.csv` (marked `yes` in the `name` column). The novel's text lives in `private/`, which git ignores.
- No keys or account details in the repo or the image. Config comes from environment variables.
- The game must work with AI switched off.
- Scripted lines are the core. AI replies are extra and are labelled as unchecked.

## Decisions

| Area | Choice |
|---|---|
| Game | Three.js, TypeScript, Vite |
| Server | Small TypeScript server: serves the game, `/api` for AI |
| Packaging | One container image. Local on OrbStack, online on ECS Express Mode |
| Voices | VOICEVOX, one audio file per scripted line, generated ahead of time |
| AI | NPC replies, corrections of what I type, "explain this line" |
| Model | A setting. Start with Sonnet 5.6; compare with Haiku 5.5 and Amazon Ergo |
| AI hosting | Direct model calls from the game's server. AgentCore only if an NPC later needs memory or tools (checked 2026-12-26) |
| Login | Cognito, before any AI feature is on online |
| Infrastructure | Terraform. GitHub Actions builds and pushes the image |
| Look | Ink line and watercolour wash, tactics-RPG diorama, drawn by Three.js |
| Fonts | Klee One for dialogue; Yomogi or Zen Kurenaido for signs; Patrick Hand or Kalam for English |

## Build order

### Phase 0: setup (done 2026-12-26)
Repo, word splitter (`tools/wordlist.py`), novel word list.

### Phase 1: a playable corner, local (built 2026-12-26)
- One street corner built from placeholder shapes, one NPC
- Dialogue box showing narration and spoken lines from a JSON file
- Furigana switch, on by default
- English switch, off by default. Matching Japanese and English phrases share a colour and an underline style, written as `[1:{紙|かみ}を]` and `[1:the paper]`
- Lines mostly in kana, each adding one or two of the novel's most common kanji
- Fonts bundled in the app
- Dockerfile and compose file; runs on OrbStack

Done when: I can click the NPC and read a ten-line conversation at `127.0.0.1`.

Run it: `docker compose up --build --wait -d`, then open <http://127.0.0.1:8080>. Stop it with `docker compose down`. While editing, `npm run dev` serves on <http://127.0.0.1:5173>. Checks: `npm test` and `npm run build`.

### Phase 2: content and listening
- Done 2026-12-26: a square with three shops, one NPC each. Stationery (テツ, んです), sweets (モモ, って), café (ハル, ても いい and かな). Narration is in plain form
- Patterns were chosen by counting them in the novel: んです 91, ても いい 42, じゃない 14, って 12, かな 8
- Done 2026-12-26: "percent of the novel's kanji met" counter. The four conversations reach 45% of its kanji use, without character names
- Done 2026-12-26: VOICEVOX audio per line, listen-first mode, replay, slow playback
- Done 2026-12-26: dictation, checked against the script. Kanji from the line count the same as their reading
- Done 2026-12-26: click a phrase for the meaning of each word in it, from JMdict (CC BY-SA 4.0)
- Approved 2026-12-26: downloading the VOICEVOX image (about 2 GB) and a dictionary once its licence is checked

After editing a line, run `npm run voices` (needs Docker and `ffmpeg`). It makes only the missing audio and stops if VOICEVOX reads a kanji differently from the furigana. If the furigana is right, add `say` to the line with that word in kana. If `novel-words.csv` changes, run `npm run kanji`.

Words for each phrase are listed under `words` in the dialogue file. `content/words.json` picks the JMdict entry and sense for each one by hand, because the same spelling can be many words. After adding a word, and about once a month once the game is online, run `npm run glossary`; the licence requires the data to be kept up to date.

Voices are set in `content/voices.json`; terms and credit are in `content/voice/README.md`.

### Phase 3: the look
- Done 2026-12-26: one art test scene (the café), then the whole square, the four people and the dialogue box in ink and watercolour. All of it is code: `src/models.ts` builds the shapes, `src/ink-wash.ts` paints them
- Checked 2026-12-26: Higgsfield's terms put no limit on publishing its images, and one round of test images is about 16 credits. Not needed for the scenery. Optional later for large face portraits

### Phase 3b: people who answer back
Ideas borrowed from the visual novel notes in [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios); nothing is copied or installed. All of it is scripted, so it works with AI switched off.
1. Done 2026-12-26 for all four conversations: choose a reply and the person reacts. A reply marked `"again": true` is a misunderstanding: the person explains and the player chooses once more.
2. They remember: something said to モモ comes up later with ハル
3. A log of lines already read, with the voice and word meanings, for review
4. Faces that react: a smile or a surprised look
5. Done 2026-12-26: each line is written in time with its voice, with a quiet pen sound made in code (`src/writer.ts`, `src/timing.ts`, `src/pen.ts`). Kanji take as long as their furigana

Each choice needs at least two replies that fit, and every reply starts with a わたし line. English stays hidden on the choices, so they have to be read in Japanese.

### Phase 3c: a story you walk through (first scene built 2026-12-26)
- A café from inside, a player who walks (click, tap or arrow keys), and conversations that start on arrival
- The game plays a story folder mounted at `/app/story`, or the town when there is none. `?town` always shows the town
- A story folder holds `story.json`, `dialogue/`, `words.json` and `glossary.json`, plus `voices.json` and `voice/` once it is voiced
- Built 2026-12-27: a line marked `"typed": true` is typed by the player, who hears it and sees its English. With the sound off, the line is shown to copy
- A private story lives in `private/story` and is mounted by the ignored `compose.override.yaml`, so it never enters the repo or the image
- `CONTENT=private/story npm run voices` (or `glossary`) makes its files; the tests check that folder too

### Phase 3d: portraits in conversations (decided 2026-12-27, not built)
- Two large half-body portraits, the player on the left and the other person on the right, with the box along the bottom and the place still visible behind
- Not too cutesy and not too anime: adult proportions, ink and watercolour. A few expressions each, which also covers the faces that react
- Generate nothing before its credits are quoted and approved

### Phase 4: AI
- `/api` routes: NPC reply, correction, explanation
- An eval of 50 sentences: 20 with a planted mistake and 30 correct ones that must be left alone
- The answers are fixed and code does the scoring; no AI judges another AI
- Pass mark, set before the three models are compared: in each of three runs, no correct sentence changed and at least 18 of the 20 mistakes found. A correction missing from the accepted list is checked by hand
- 23 of the correct sentences are by native speakers on Tatoeba (CC BY 2.0 FR, rewritten in kana with spaces). The other 27 answers have no speaker's check yet
- Compare the three models on score, speed and cost per reply

### Phase 5: AWS
- Terraform: ECR, ECS Express Mode (ARM64), IAM roles, Cognito, budget alarm
- GitHub Actions signs in to AWS without stored keys
- "Off" means deleting the service

### Last phase: better graphics
- Decided 2026-12-26: the current look is good enough for v0.1.0 and gets improved at the end

## Open

- Who checks the scripted lines: there is no teacher, so one paid tutor session or a correction community
- Whether NPCs need walking sprites, or stand still in the first version

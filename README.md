# jrpg-n5-study

A small JRPG-style town for practising beginner Japanese (JLPT N5) by reading, listening and typing. There is no fighting. You pick someone in the square, talk to them and choose your replies in Japanese.

![A town square with three shops, drawn in ink and watercolour](docs/town.jpg)

## What it does

- **Conversations** with a person outside and in three shops: stationery, sweets and a café. You choose replies in Japanese and people react to them.
- **Reading help** you can switch on and off: furigana, romaji and English. Matching Japanese and English phrases share a colour.
- **Word meanings**: click a phrase to see each word in it.
- **Listening**: every line has a voice. You can replay it, slow it down, or hide the text until you have heard it.
- **Dictation**: type what you hear and see which characters are missing.
- **Kanji counter**: shows how much of the kanji in the web novel [『知らないのは店主だけ。』](https://kakuyomu.jp/works/2912051607518689276) you have met so far.

The scenery and people are built in code with Three.js and drawn with a shader that imitates ink and watercolour.

## Run it with Docker

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose, and Git.

### Create

```bash
git clone https://github.com/jaycp30/jrpg-n5-study.git
cd jrpg-n5-study
docker compose up --build --wait -d
```

Then open <http://127.0.0.1:8080>. Only your own computer can reach it.

Run the commands below in the `jrpg-n5-study` folder.

### Update

This gets the newest version, builds it and replaces the container:

```bash
git pull
docker compose up --build --wait -d
```

### Stop

```bash
docker compose stop
```

### Start again

```bash
docker compose start
```

### Check it

```bash
docker compose ps
docker compose logs game
```

### Remove

This deletes the container and the image built for it:

```bash
docker compose down --rmi local
```

Your settings and progress are kept in the browser, so none of these commands delete them.

## Develop

You need Node.js 22.18 or newer.

```bash
npm ci
npm run dev
```

The game is then at <http://127.0.0.1:5173> and reloads when you save a file.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run build` | Checks the types and builds the game |
| `npm run voices` | Makes audio for new or changed lines. Needs Docker and `ffmpeg` |
| `npm run glossary` | Updates the word meanings from JMdict |

| Folder | What is in it |
|---|---|
| `src/` | The game |
| `server/` | A small web server for the built game |
| `content/` | Conversations, voices, music, sounds and word lists |
| `tools/` | Scripts that make the voices and word lists |
| `tests/` | Tests for the code and the content |

## Credits

### The novel

This game was made to help its developer read [『知らないのは店主だけ。』](https://kakuyomu.jp/works/2912051607518689276) by **天宮涙花**, a web novel on Kakuyomu. The vocabulary and kanji are chosen from it.

A separate café story, based on the first episode, was made and shown with the author's kind permission. It is not included in this repository, and neither is any text from the novel. Thank you, 天宮涙花さん!

### Everything else

Voices: VOICEVOX:四国めたん, VOICEVOX:九州そら, VOICEVOX:ちび式じい, VOICEVOX:ずんだもん, VOICEVOX:中部つるぎ

Word meanings: [JMdict](https://www.edrdg.org/), © EDRDG, CC BY-SA 4.0

The music, sounds, font, icons and libraries are listed in [CREDITS.md](CREDITS.md). Each keeps its own licence. The voices have [their own terms](content/voice/README.md).

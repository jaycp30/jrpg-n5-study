# Understanding checklist

Ticked when I can explain the item myself, not when it is built.

## Phase 0: setup and planning

- [ ] Why the novel's text stays in `private/` and only word counts are in the repo
- [ ] What a word splitter does, and why counting Japanese words needs one
- [ ] Why the reading column in `novel-words.csv` is only a guess
- [ ] The three parts of an eval: inputs, a way to run them, a way to grade
- [ ] Why correct sentences belong in an eval for a tutor
- [ ] Why a small score gap on 25 cases run once proves nothing
- [ ] Why the server, not the browser, holds the AWS credentials
- [ ] Why "off" on ECS Express means deleting the service

## Phase 1: a playable corner

- [ ] Why the dialogue box is HTML on top of the canvas and not drawn in Three.js
- [ ] What `{紙|かみ}` turns into in the browser, and why the reading stays out of the plain text
- [ ] What the content tests can check about the Japanese, and what they cannot
- [ ] Why one press of Enter skipped line 1, and what `preventDefault` changed
- [ ] Why the server listens on `0.0.0.0` in the container but the port is still private to this Mac
- [ ] Why the image is built in two stages

## Phase 2: voices

- [ ] Why the audio is made ahead of time and the VOICEVOX engine is not in the game's image
- [ ] How the reading check finds a misread kanji, and what it still cannot tell me
- [ ] Why the file name contains a hash of the text and the voice
- [ ] Why the audio has its own terms, separate from the code's licence

## Phase 2: dictation and meanings

- [ ] Why the dictation marks a missing character with a blank instead of showing it
- [ ] Why a word's dictionary entry and sense are picked by hand
- [ ] Why the glossary has a different licence from the code, and what that licence asks for

## Phase 2: three shops and progress

- [ ] What "45% of the novel's kanji use" means, and why it is not 45% of its kanji
- [ ] Why the reading check stopped on 話した although the audio was right, and how katakana settles it
- [ ] Why the browser gets `novel-kanji.json` and not the word list with character names
- [ ] Why each figure has an invisible box around it

## Phase 3: the look

- [ ] Why the scene is drawn three times (shape, colour, light) before the picture appears
- [ ] How the shader finds where to put an ink line
- [ ] Why the noise is calculated once and stored, and what that did to the drawing time
- [ ] Why the hand-drawn border is a separate layer behind the text
- [ ] Why the sky can move without the room being drawn again, and what the stored room's alpha is for
- [ ] Why the sky fades to bare paper beside the room
- [ ] Why wood grain thinner than a pixel turned into dots, and why the line is now measured in pixels
- [ ] Why the eggs turned black although their colour and light were right
- [ ] Why 25% fewer draw calls did not make the game noticeably faster

## Phase 3b: people who answer back

- [ ] What happens to the list of lines when a reply is chosen, and why the choice comes back after a misunderstanding
- [ ] Why a misunderstanding does not change the "4 / 12" count
- [ ] Why the first reply is not selected automatically when the choices appear
- [ ] Why the writing follows the voice's own position instead of a timer
- [ ] Why counting kana is enough to time a Japanese line, and what ょ, っ and ー count as
- [ ] Why the hidden characters already take up their space

## Background music

- [ ] Why the music waits for a click before it starts
- [ ] Why its volume is set with Web Audio and not on the audio element
- [ ] Why it waits a moment after a voice before getting louder
- [ ] What CC0 allows, and how that differs from CC BY

## Movement

- [ ] Why the stage asks for every frame but draws only some of them
- [ ] Why 30 drawings a second, and how that number was measured
- [ ] Why the smoke moves in 12 steps a second and not smoothly
- [ ] Why a line's `moves` sit in the dialogue file, and why adding them does not change its voice file
- [ ] Why the arms turn around the shoulder and not around their own middle

## Turning the room

- [ ] Why the camera goes around the room instead of the room turning
- [ ] How the game decides which two walls to hide
- [ ] Why the two new walls cast no shadow
- [ ] Why the arrow keys have to turn with the camera

## Portraits

- [ ] Why the portraits are HTML on top of the canvas and not part of the Three.js scene
- [ ] How the game knows who stands on the right when three people talk
- [ ] Why a line without a speaker matched the paper, and what fixed it

## Fixes from the code review

- [ ] Why files in `/assets/` can be kept for a year, but `index.html` must be checked every time
- [ ] Why sound files are not compressed, although the script shrinks to about a quarter
- [ ] Why the voice list is written before the old audio is deleted, and what went wrong in the other order
- [ ] Why selecting text also counts as a click, and why つぎ must ignore that rule
- [ ] Why switching off "listen first" must look at the line on screen and not only at the other switch
- [ ] Why `server.close()` alone can wait forever, and why the limit is 5 seconds and not 15
- [ ] Why a switch counted as typing, and what tells a text box and a checkbox apart
- [ ] Why writing to a temporary name and then renaming is safer than writing to the final name
- [ ] Why replacing every 日 with one reading rejects a correct answer, and what comparing it in place changes

## The café garden and evening light

- [ ] Why each leaf uses the direction of the ball under it, and what the ink would draw otherwise
- [ ] Why the wind comes in gusts and does not blow all the time
- [ ] Why the lamps shine in red, although they look yellow on screen
- [ ] Why the trees outside are turned a certain way next to a wall

# lyric-scenes

Your Spotify lyrics as big kinetic text over a little story in the snow (sad pack: 7 scenes,
the background changes every 4 sung lines).

## Run it on your Mac
1. Install Node.js (nodejs.org) if you don't have it.
2. In this folder: `npm install` then `npm start`
3. Click **Demo (no Spotify)** to see it straight away.

## Connect Spotify
1. Go to developer.spotify.com/dashboard and create an app (any name).
2. In the app settings add this Redirect URI exactly: `http://127.0.0.1:8888/callback`
3. Copy the app's **Client ID** into the first screen, click **Connect Spotify**, approve in your browser.
4. Play a song in Spotify. Lyrics come from LRCLIB (synced lines), then are cut into short phrases.

## Keys
F fullscreen · T keep window on top · N / P next / previous scene · [ and ] shift lyric timing by 0.1s
(saved) · S show/hide setup panel

## Tweaks
- Lines per scene: `LINES_PER_SCENE` in renderer/lyrics.js
- Scenes: renderer/scenes.js (`SAD_PACK`). A new mood = another list of 7 scenes.
- Songs with no synced lyrics still get the scenes, just without text.

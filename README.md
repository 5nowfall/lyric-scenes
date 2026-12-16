# Lyric Scenes

**Your Spotify songs as big, kinetic black-and-white lyrics on your Mac.**

The lyrics are timed to the song as it plays, in short serif phrases that flip between black and white on the beat. Put it full screen on a second monitor or behind your desk while music plays.

![Lyric Scenes demo](demo.gif)

Free and open source · macOS · made by [5nowfall](https://github.com/5nowfall)

---

## Download

1. Go to **[Releases](../../releases/latest)** and download `Lyric-Scenes.zip`.
2. Unzip it and drag **Lyric Scenes** into your **Applications** folder.
3. The first time, **right-click the app → Open → Open**.
   macOS warns that it's from an unidentified developer because the app isn't signed with a paid Apple developer account. This only happens once.

Want to see it before connecting Spotify? Click **Demo (no Spotify)** on the first screen.

## Connect your Spotify (about 3 minutes, once)

Spotify needs every user to make their own free "developer app". It only gives Lyric Scenes permission to see what's playing.

1. Go to **[developer.spotify.com/dashboard](https://developer.spotify.com/dashboard)**, log in with your Spotify account and click **Create app**.
2. Fill it in:
   - **App name:** anything, e.g. `lyric-scenes`
   - **App description:** anything, e.g. `Lyrics on my Mac`
   - **Redirect URI:** paste `http://127.0.0.1:8888/callback` and click **Add**
   - Tick **Web API**, accept the terms and click **Save**
3. Open the app's **Settings** and copy the **Client ID**.
4. In Lyric Scenes, paste the Client ID and click **Connect Spotify**, then approve in your browser.
5. Play a song in Spotify. The lyrics start within a few seconds.

Your Client ID and login stay on your Mac. Nothing is sent anywhere except to Spotify and the lyrics service.

## Keys

| Key | What it does |
|---|---|
| `F` | Full screen |
| `T` | Keep the window on top of other windows |
| `C` | Colours: black-and-white flipping → black only → white only |
| `[` and `]` | Lyrics a bit early / late (0.1 s). Hold Shift for 0.5 s. Saved per song |
| `S` | Show or hide the setup panel |

## Good to know

- **Lyrics come from [LRCLIB](https://lrclib.net),** a free, community-made library of synced lyrics. If a song has no synced lyrics there, nothing shows for that song.
- **Timing a little off?** Press `[` or `]` until it lines up. It remembers your adjustment for that song.
- **Light on your Mac:** the app sleeps between phrases and does nothing while hidden or minimised.
- **Spotify Free and Premium both work.** It only reads what's playing; it can't control playback.

## Run it from the code

You'll need [Node.js](https://nodejs.org) (the LTS version).

```bash
git clone https://github.com/5nowfall/lyric-scenes.git
cd lyric-scenes
npm install
npm start
```

To build your own `Lyric Scenes.app` in Applications, run `bash make-app.sh`. Run it again after any change.

## Credits

- Lyrics: [LRCLIB](https://lrclib.net)
- Font: [Gloock](https://fonts.google.com/specimen/Gloock) (SIL Open Font License)
- Built with [Electron](https://www.electronjs.org)

## License

[MIT](LICENSE) © 5nowfall. Free to use, change and share.

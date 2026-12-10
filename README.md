<h1 style="display: flex; align-items: center; gap: 10px;">
  <img src="github-assets/logo.png" width="25"> Similartists 🎵
</h1>


A web application that helps you discover new artists similar to your favorites using the MusicBrainz / ListenBrainz datahost and the Spotify API.

![Example](github-assets/similartists.gif)

## Features

- Get similar artists recommendations
- View artist details (short Wikipedia description)
- Open the artist on Spotify
- Clean and intuitive user interface
  
## Technologies

- Vue.js
- Vue Router
- Vite
- Vercel Serverless Functions (Spotify auth + API proxies)
- MusicBrainz + ListenBrainz Labs (similar artists)
- Spotify API (artist images + links)
- Wikipedia API (artist descriptions)

## How to initialize

1. **Install Node.js** (if you don't have it), then install dependencies:
   ```bash
   npm install
   ```

2. **Create a `.env` file** in the project root:
   ```env
   SPOTIFY_CLIENT_ID=your_spotify_client_id
   SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
   ```
   Do **not** prefix these with `VITE_`. They are only read by the serverless functions in `api/`, so the secret never reaches the browser.

3. **Install the Vercel CLI and link the project** (once):
   ```bash
   npm i -g vercel
   vercel login
   vercel link
   ```

4. **Start the app with the API functions:**
   ```bash
   vercel dev
   ```

5. Open http://localhost:3000, click "Find", and enter an artist name.

> `npm run dev` alone only starts Vite. The MusicBrainz/ListenBrainz proxies work, but `/api/spotify-token` does not, so images and Spotify links will fail.

### Available scripts

| Script | Purpose |
|---|---|
| `vercel dev` | Run Vite and the `api/` functions locally |
| `npm run dev` | Start only the Vite dev server (no Spotify token endpoint) |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build locally |

## Deploying to Vercel

1. Push the repository to GitHub and import it in Vercel (framework preset: **Vite**).
2. In **Settings → Environment Variables**, add `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` for Production (and Preview if needed).
3. Deploy. If you change an env var later, **redeploy**, because changes only apply to new deployments.

The `api/` folder contains the serverless functions:

| Route | Purpose |
|---|---|
| `/api/spotify-token` | Gets a Spotify client-credentials token using the server-side env vars |
| `/api/musicbrainz` | Proxies MusicBrainz artist search (name → MBID) |
| `/api/listenbrainz` | Proxies ListenBrainz Labs similar-artists lookup |

`vercel.json` rewrites `/search` to `index.html` so refreshing that page works.

## API keys you need

| Service | Key needed? | Where to get it | Notes |
|---|---|---|---|
| Spotify | Client ID + Client Secret | https://developer.spotify.com/dashboard | Used for artist images and Spotify links. Stored as server-side env vars only. |
| MusicBrainz | None | — | Resolves artist name → MBID. The proxy sends a `User-Agent` header. |
| ListenBrainz Labs | None | https://labs.api.listenbrainz.org | Used for similar-artist recommendations. No key required. |
| Wikipedia | None | https://en.wikipedia.org/w/api.php | Used for short artist descriptions. No key required. |

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- [MusicBrainz](https://musicbrainz.org/) and [ListenBrainz Labs](https://labs.api.listenbrainz.org) for similar-artist data
- [Spotify API](https://developer.spotify.com/documentation/web-api) for artist images and links
- [Wikipedia API](https://en.wikipedia.org/w/api.php) for artist descriptions

## Contact me

Erick Alexsandro - [Email](mailto:erickalexsandrocontato@gmail.com)

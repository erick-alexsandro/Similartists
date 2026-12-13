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

- Next.js (App Router)
- React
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
   MUSICBRAINZ_CONTACT=Similartists/1.0 (your-email@example.com)
   ```
   Do **not** prefix these with `VITE_`. They are only read by the server-side route handlers, so the secret never reaches the browser.

3. **Start the app:**
   ```bash
   npm run dev
   ```

4. Open http://localhost:3000, click "Find", and enter an artist name.

### Available scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start Next.js dev server (API routes included) |
| `npm run build` | Build for production |
| `npm run start` | Start the production server locally |
| `npm run test` | Run unit tests (vitest) |
| `npm run test:e2e` | Run e2e tests (Playwright) |
| `npm run lint` | Run ESLint |

## Deploying to Vercel

1. Push the repository to GitHub and import it in Vercel (framework preset: **Next.js**).
2. In **Settings → Environment Variables**, add `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `MUSICBRAINZ_CONTACT` for Production (and Preview if needed).
3. Deploy. If you change an env var later, **redeploy**, because changes only apply to new deployments.

## Routes

| Route | Purpose |
|---|---|
| `/` | Landing page (MainPage + About section) |
| `/search` | Artist search (Finder component, calls `GET /api/similar?name=`) |
| `/api/similar` | BFF endpoint: one browser request per search, aggregates MusicBrainz → ListenBrainz → Spotify + Wikipedia |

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

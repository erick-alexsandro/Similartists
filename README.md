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
- Vuex
- Vue Router
- MusicBrainz + ListenBrainz Labs (similar artists)
- Spotify API (artist images + links)
- Wikipedia API (artist descriptions)

## Usage

1. Click on the "Find" button
2. Enter an artist name
3. Check the results

## How to initialize

1. **Install Node.js** (if you don't have it), then install dependencies:
   ```bash
   npm install
   ```

2. **Create a `.env` file** in the project root:
   ```env
   VITE_SPOTIFY_CLIENT_ID=your_spotify_client_id
   VITE_SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
   ```

3. **Start the dev server:**
   ```bash
   npm run dev
   ```

4. Open the URL Vite prints (usually `http://localhost:5173`), click "Find", and enter an artist name.

### Available scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start Vite dev server (with local API proxies) |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build locally |

## API keys you need

| Service | Key needed? | Where to get it | Notes |
|---|---|---|---|
| Spotify | Client ID + Client Secret | https://developer.spotify.com/dashboard | Used for artist images and Spotify links. |
| MusicBrainz | None | — | Used to resolve artist name → MBID. Sends a `User-Agent` header. |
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

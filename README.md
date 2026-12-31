# sonarr-naw

A modern, mobile-first frontend for [Sonarr](https://sonarr.tv), built with Next.js and Tailwind CSS.

This first version is read-only: browse your shows, then open a show to see its seasons and episodes.

- Poster grid with search, filters (continuing, ended, missing episodes) and sorting (title, next airing, recently added)
- Show pages with collapsible seasons, download progress, and each episode's air date and status
- Interactive search for an episode or a whole season: compare releases, see why Sonarr rejected any, and grab one
- Add new shows from the Library page, with the same options as Sonarr's Add New (root folder, monitoring, quality profile, series type, season folders, tags)
- Point a show at the folder its seasons and episodes are in, then scan it: see which files Sonarr already links, which it can match, and pick the episode for any file it can't read. Files are linked where they are; nothing is moved, renamed, deleted or searched
- Remove a show from its page, and choose whether to delete its files too (off by default)
- Light and dark mode, safe-area aware, and installable to your phone's home screen
- Your Sonarr API key stays on the server. The browser only talks to this app, which calls Sonarr for you.

Works with Sonarr v4 (and v3), which both use the `/api/v3` API.

## Run with Docker

1. Install [Docker](https://docs.docker.com/get-started/get-docker/) with Docker Compose on the computer or server that will run the app.
2. Clone this repo and create your settings file:

   ```sh
   git clone https://github.com/fnoori/sonarr-naw.git
   cd sonarr-naw
   cp .env.example .env
   ```

3. Edit `.env`:
   - `SESSION_SECRET`: required. Generate one with `openssl rand -hex 32`.
   - `SONARR_URL` and `SONARR_API_KEY`: optional. Set both to skip the sign-in screen. Set only `SONARR_URL` to keep the sign-in screen but skip typing the address. If Sonarr runs on the same machine, use `http://host.docker.internal:8989`. If Sonarr runs in another container, use that container's name or the machine's LAN IP.
   - `TZ`: your time zone, so air dates are shown correctly.
   - `APP_PORT`: optional. The port the app is served on, 3000 by default. Change it if something else already uses 3000, for example `APP_PORT=3100`.

   > **Don't use `localhost` for Sonarr.** Inside Docker, `localhost` means the container itself, not the machine running Docker. This applies to the sign-in screen too. Use one of these:
   > - Sonarr installed directly on the same machine: `http://host.docker.internal:8989`
   > - Sonarr in its own container: the machine's network IP, like `http://192.168.1.50:8989` (or put both containers on the same Docker network and use `http://sonarr:8989`)
   > - If you set a URL base in Sonarr, add it to the end, like `http://host.docker.internal:8989/sonarr`

4. Start it:

   ```sh
   docker compose up -d --build
   ```

5. Open `http://<server-ip>:3000` on your phone (or the `APP_PORT` you chose). Add it to your Home Screen for an app-like experience (see below).

To update later: `git pull && docker compose up -d --build`.

### Add it to your phone's Home Screen

1. Open the app's address in your phone's browser and sign in if asked.
2. Open the browser's **Share** or menu button, then tap **Add to Home Screen** (some browsers call it **Install app**).
3. Open it from the new Sonarr icon. It runs full screen, without the browser's address bar.

The Home Screen app may keep its own cookies, separate from the browser, so you may need to sign in once more inside it. After that the sign-in lasts 90 days, and survives restarts as long as `SESSION_SECRET` stays the same. If you change the app's address or port, remove the icon and add it again.

### Troubleshooting

Run `docker logs sonarr-naw`. On startup it says whether it's using `SONARR_URL` or the sign-in screen. Every failed call to Sonarr is logged with the address it tried and the error, such as `ECONNREFUSED` (wrong port or Sonarr not running), `ENOTFOUND` (wrong host name) or a 401 (wrong API key). The sign-in screen shows the same problem in plain words.

### Sign-in options

- **Sign-in screen (default):** enter the username and password you use for Sonarr itself (and the Sonarr address, unless `SONARR_URL` is set). This server checks them with Sonarr's own sign-in (Forms or Basic authentication), then reads the API key that Sonarr gives its web UI. The password is never stored. The address and API key are kept in an encrypted, HTTP-only cookie for 90 days, and the API key never reaches the browser. Sonarr needs a username and password set (Settings → General → Security).
- The sign-in screen doesn't accept an API key. To use one, set `SONARR_API_KEY` (below).
- **Environment variables:** set `SONARR_URL` and `SONARR_API_KEY`. There's no sign-in screen on your home network, so anyone who can reach the app's port there can browse your library. Visitors through Cloudflare still have to sign in.

If you put the app behind HTTPS (for example a reverse proxy), set `SECURE_COOKIES=true`. Behind a Cloudflare Tunnel the cookie is made HTTPS-only automatically.

### Reaching it from the internet (Cloudflare Tunnel)

- **Set `SONARR_URL`.** Without it, sign-in through Cloudflare is turned off, because otherwise anyone could make the app connect to any address on your home network. With it, the address field is hidden and can't be changed.
- Visitors through Cloudflare always have to sign in, even when `SONARR_API_KEY` is set (unless you set `ALLOW_PUBLIC_WITHOUT_SIGN_IN=true`, which you shouldn't).
- Failed sign-ins are limited to 5 per IP address and 30 in total every 15 minutes.
- Put **Cloudflare Access** in front of the hostname (Zero Trust → Access → Applications → Self-hosted, with a policy that allows only your email). Then nobody reaches the sign-in screen without first passing Cloudflare's own login.
- Point the tunnel at the app only (for example `http://localhost:3000`), never at Sonarr itself.
- Use a strong `SESSION_SECRET` (`openssl rand -hex 32`). Changing it signs everyone out.

## Develop

```sh
npm install
node scripts/mock-sonarr.mjs   # fake Sonarr on :8989, API key "devkey"
npm run dev                    # http://localhost:3000
```

Sign in with `http://localhost:8989/sonarr` and `admin` / `secret` to use the mock data, or point it at your real Sonarr.

The mock answers interactive searches after `MOCK_SEARCH_DELAY_MS` (default 3000). Show 5 never finds releases, show 6 always fails, the 4th single-episode release of a search fails to grab, and results expire after `MOCK_RELEASE_TTL_MS` (default 30 minutes). On the Add page, searching for `harbor` finds new and existing shows, and `error` fails. "Midnight Harbor" points at a folder that doesn't exist; its files are in `/data/media/tv/Midnight.Harbor.S01-S05.Complete`, some with names Sonarr can't read, to try the folder picker and scan.

## Interactive search rules

- Search runs only when you tap a search button, and only through Sonarr's interactive release search (`GET /api/v3/release`). Grabbing uses `POST /api/v3/release`.
- No automatic search: the app never starts Sonarr's search commands. Adding a show always sends `searchForMissingEpisodes` and `searchForCutoffUnmetEpisodes` as false.
- Indexers are read-only: the app never adds, edits, deletes or tests them.

## How it's built

- `src/lib/sonarr/` is the Sonarr API client. All calls run on the server with the `X-Api-Key` header.
- `src/app/api/image` proxies Sonarr's cover art (only `/MediaCover/...` paths), so images load without exposing the key.
- `src/app/page.tsx` is the shows list, and `src/app/series/[id]/page.tsx` is the show page.
- The Docker image uses Next.js `standalone` output on `node:22-alpine`, which builds natively for the host's CPU architecture.

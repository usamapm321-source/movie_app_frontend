# Deploying the movie-app frontend (Sphero)

This branch (`deploy`) carries the production Docker setup. App code lives on `main`; `deploy` is `main`
plus these files.

| | |
|---|---|
| Public URL | http://173.212.241.165:3100 |
| Server checkout | `/root/movie-app-frontend` (branch `deploy`) |
| Image / container | `movie-app-frontend:N` / `movie-app-frontend-N` |
| Port | `0.0.0.0:3100` -> container `:80` (nginx) |
| API | same-origin: nginx proxies `/api/` to `http://host.docker.internal:8100` (the movie-app backend) |

## How it fits together

- Vite builds a static bundle; nginx serves it with an SPA fallback (`try_files $uri /index.html`),
  immutable caching for `/assets/*` and `no-cache` for `index.html`.
- `VITE_API_URL` is empty, so the browser calls `/api/...` on the same origin. Stream playlists
  (`/api/stream/proxy?url=...`), images (`/api/images?src=...`) and subtitles all resolve through the proxy.
  No CORS entry is needed on the backend.
- The container is started with `--add-host=host.docker.internal:host-gateway`, so the proxy keeps working
  when the backend container is replaced.
- `/api/stream/` and `/api/` are unbuffered with 300 s read/send timeouts; request bodies up to 20 MB.
- The admin session cookie is HttpOnly, `SameSite=Strict`, and only `Secure` over HTTPS, so admin login works
  over plain HTTP through the proxy.

## The server has no GitHub access

Code travels as a git bundle. On your machine, from this repo:

```bash
git fetch origin
git switch deploy && git merge --ff-only origin/deploy    # bring in main first if needed: git merge main
git bundle create movie-app-frontend.bundle refs/heads/deploy   # full ref: "deploy" is also a folder name
scp movie-app-frontend.bundle root@173.212.241.165:/root/movie-app-frontend.bundle
```

## Redeploy (N = current release, N+1 = new one)

On the server:

```bash
cd /root/movie-app-frontend
git fetch bundle                    # remote "bundle" = /root/movie-app-frontend.bundle
git reset --hard bundle/deploy      # this checkout only holds deploy builds; no local edits
deploy/start.sh N+1                 # builds movie-app-frontend:N+1, stops N, starts N+1, waits for health
```

If the new container is not healthy within about a minute, `start.sh` stops it and starts the previous one again.

## Rollback

```bash
cd /root/movie-app-frontend
deploy/start.sh N --no-build        # stops N+1, starts the existing movie-app-frontend-N
```

Or by hand: `docker stop movie-app-frontend-<new> && docker start movie-app-frontend-<old>`.

## Checks

```bash
curl -fsS http://127.0.0.1:3100/healthz
curl -fsS http://127.0.0.1:3100/api/movies/count
docker logs --tail 50 movie-app-frontend-N
```

## Cleaning up old releases

Keep the previous release for rollback. Older ones can be removed by name only:
`docker rm movie-app-frontend-<old> && docker rmi movie-app-frontend:<old>`. Never prune.

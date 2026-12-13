# Grovebound

A small Three.js creature-collector clicker game.

## Project layout

- `index.html` contains the app shell and the Three.js import map.
- `styles.css` contains layout, visual styling, and responsive rules.
- `src/main.js` starts the game, builds the clearing, and handles UI/state.
- `src/creatures.js` contains the encounter roster and procedural character models.
- `assets/models/` stores imported GLB character assets such as `squirtle.glb`.
- `server/index.js` serves the app and handles OpenID Connect sign-in, sessions, and progress APIs.
- `server/database.js` manages SQLite users, provider identities, sessions, and game progress.
- `data/grovebound.sqlite` is created automatically and is excluded from Git.

## Run locally

Install dependencies, copy `.env.example` to `.env`, add credentials for the providers you want to enable, then start the app:

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Open `http://localhost:8000`. Without provider credentials, the sign-in screen stays locked and the game cannot be opened.

## OAuth setup

Register each provider as a web application and add these exact callback URLs:

- Google: `http://localhost:8000/auth/callback/google`
- Apple: `http://localhost:8000/auth/callback/apple`
- Microsoft: `http://localhost:8000/auth/callback/microsoft`

Set the corresponding client ID and secret in `.env`. For Apple, `APPLE_CLIENT_SECRET` must be a client-secret JWT signed with the private key from your Apple Developer Services ID configuration. Set `MICROSOFT_TENANT_ID` to `common` for multi-tenant accounts or to your tenant ID to restrict sign-in.

For deployment, set `APP_BASE_URL` to the public HTTPS origin and register matching HTTPS callback URLs with each identity provider. Keep `.env` and the SQLite database private, persist the `data/` directory, and terminate TLS at the hosting platform or trusted reverse proxy.

The app uses OpenID Connect authorization-code sign-in with PKCE, state, and nonce validation. Session cookies are HTTP-only; game progress is stored per account in SQLite. Signing in with a different provider creates a separate account rather than automatically linking identities.

The first successful sign-in with a provider automatically creates an account. Returning users sign in with that same provider; no separate password or registration form is used.
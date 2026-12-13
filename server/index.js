import 'dotenv/config';
import express from 'express';
import * as oidc from 'openid-client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import {
  database,
  defaultProgress,
  findOrCreateUser,
  getProgress,
  knownCreatures,
  saveProgress,
} from './database.js';

const app = express();
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseUrl = new URL(process.env.APP_BASE_URL || 'http://localhost:8000');
const isSecureCookie = baseUrl.protocol === 'https:' || ['localhost', '127.0.0.1', '::1'].includes(baseUrl.hostname);
const sessionCookie = 'grovebound_session';
const flowCookie = 'grovebound_oauth_flow';
const sessionLifetimeMs = 30 * 24 * 60 * 60 * 1000;
const providerDefinitions = {
  google: {
    label: 'Google',
    issuer: 'https://accounts.google.com',
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  },
  apple: {
    label: 'Apple',
    issuer: 'https://appleid.apple.com',
    clientId: process.env.APPLE_CLIENT_ID,
    clientSecret: process.env.APPLE_CLIENT_SECRET,
  },
  microsoft: {
    label: 'Microsoft',
    issuer: `https://login.microsoftonline.com/${process.env.MICROSOFT_TENANT_ID || 'common'}/v2.0`,
    clientId: process.env.MICROSOFT_CLIENT_ID,
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
  },
};
const providerConfigs = new Map();

if (process.env.NODE_ENV === 'production' && baseUrl.protocol !== 'https:') {
  throw new Error('APP_BASE_URL must use HTTPS in production.');
}

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Cache-Control': 'no-store',
  });
  next();
});
app.use(express.json({ limit: '32kb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '8kb' }));

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const randomToken = () => randomBytes(32).toString('base64url');
const cookieValue = (req, name) => {
  const entry = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
};
const callbackUri = (provider) => new URL(`/auth/callback/${provider}`, baseUrl).href;
const providerEnabled = (provider) => Boolean(provider.clientId && provider.clientSecret);

function setSessionCookie(res, token) {
  res.cookie(sessionCookie, token, {
    httpOnly: true,
    secure: isSecureCookie,
    sameSite: 'lax',
    path: '/',
    maxAge: sessionLifetimeMs,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(sessionCookie, { httpOnly: true, secure: isSecureCookie, sameSite: 'lax', path: '/' });
}

function clearFlowCookie(res) {
  res.clearCookie(flowCookie, { httpOnly: true, secure: isSecureCookie, sameSite: 'none', path: '/auth/callback' });
}

function getUserFromRequest(req) {
  const rawToken = cookieValue(req, sessionCookie);
  if (!rawToken) return null;
  const row = database.prepare(`
    SELECT users.id, users.display_name AS displayName, users.email, sessions.expires_at AS expiresAt
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
  `).get(sha256(rawToken));
  if (!row) return null;
  if (row.expiresAt <= Date.now()) {
    database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
    return null;
  }
  return { id: row.id, displayName: row.displayName, email: row.email };
}

function requireUser(req, res, next) {
  req.user = getUserFromRequest(req);
  if (!req.user) return res.status(401).json({ error: 'sign_in_required' });
  next();
}

function requireSameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (origin && origin !== baseUrl.origin) return res.status(403).json({ error: 'invalid_origin' });
  next();
}

async function getProviderConfig(provider) {
  const definition = providerDefinitions[provider];
  if (!definition || !providerEnabled(definition)) return null;
  if (!providerConfigs.has(provider)) {
    const pending = oidc.discovery(
      new URL(definition.issuer),
      definition.clientId,
      { client_secret: definition.clientSecret },
      oidc.ClientSecretPost(definition.clientSecret),
    );
    providerConfigs.set(provider, pending);
    pending.catch(() => providerConfigs.delete(provider));
  }
  return providerConfigs.get(provider);
}

function validateProgress(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid progress payload.');
  const integer = (key, minimum, maximum, fallback) => {
    const value = input[key] ?? fallback;
    if (!Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Error(`Invalid ${key}.`);
    return value;
  };
  if (!Array.isArray(input.caught) || input.caught.length > 1000) throw new Error('Invalid caught list.');
  const caught = input.caught.map((entry) => {
    const creature = knownCreatures[entry?.name];
    if (!creature) throw new Error('Unknown creature in progress.');
    return { name: entry.name, kind: creature.kind, icon: creature.icon };
  });
  return {
    nectar: integer('nectar', 0, 1_000_000_000, defaultProgress.nectar),
    bond: integer('bond', 0, 1000, defaultProgress.bond),
    caught,
    tapPower: integer('tapPower', 1, 1000, defaultProgress.tapPower),
    autoRate: integer('autoRate', 0, 1000, defaultProgress.autoRate),
    encounter: integer('encounter', 0, 1_000_000_000, defaultProgress.encounter),
    tapLevel: integer('tapLevel', 0, 1000, defaultProgress.tapLevel),
    autoLevel: integer('autoLevel', 0, 1000, defaultProgress.autoLevel),
  };
}

app.get('/api/auth/providers', (_req, res) => {
  res.json({
    providers: Object.entries(providerDefinitions).map(([id, provider]) => ({
      id,
      label: provider.label,
      enabled: providerEnabled(provider),
    })),
  });
});

app.get('/api/auth/session', (req, res) => {
  const user = getUserFromRequest(req);
  if (!user) return res.json({ authenticated: false });
  return res.json({ authenticated: true, user, progress: getProgress(user.id) });
});

app.get('/api/progress', requireUser, (req, res) => {
  res.json({ progress: getProgress(req.user.id) });
});

app.put('/api/progress', requireSameOrigin, requireUser, (req, res) => {
  try {
    const progress = validateProgress(req.body);
    saveProgress(req.user.id, progress);
    return res.json({ progress });
  } catch (error) {
    return res.status(400).json({ error: 'invalid_progress', message: error.message });
  }
});

app.post('/api/auth/logout', requireSameOrigin, requireUser, (req, res) => {
  const rawToken = cookieValue(req, sessionCookie);
  database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
  clearSessionCookie(res);
  res.status(204).end();
});

app.get('/auth/:provider', async (req, res) => {
  const { provider } = req.params;
  if (!providerDefinitions[provider]) return res.sendStatus(404);
  if (!providerEnabled(providerDefinitions[provider])) return res.redirect('/?authError=not-configured');

  try {
    const config = await getProviderConfig(provider);
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const codeVerifier = oidc.randomPKCECodeVerifier();
    const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
    const flowToken = randomToken();
    const now = Date.now();

    database.prepare('DELETE FROM oauth_transactions WHERE expires_at <= ?').run(now);
    database.prepare(`
      INSERT INTO oauth_transactions (flow_hash, provider, state, nonce, code_verifier, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(sha256(flowToken), provider, state, nonce, codeVerifier, now + 5 * 60 * 1000);

    res.cookie(flowCookie, flowToken, {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: 'none',
      path: '/auth/callback',
      maxAge: 5 * 60 * 1000,
    });
    const parameters = {
      redirect_uri: callbackUri(provider),
      scope: 'openid email profile',
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      state,
      nonce,
    };
    if (provider === 'apple') parameters.response_mode = 'form_post';
    return res.redirect(302, oidc.buildAuthorizationUrl(config, parameters).href);
  } catch (error) {
    console.error(`Unable to start ${provider} authentication:`, error);
    return res.redirect('/?authError=provider');
  }
});

async function finishAuthentication(req, res) {
  const { provider } = req.params;
  if (!providerDefinitions[provider]) return res.sendStatus(404);
  if (provider === 'apple' ? req.method !== 'POST' : req.method !== 'GET') return res.sendStatus(405);

  const flowToken = cookieValue(req, flowCookie);
  if (!flowToken) return res.redirect('/?authError=expired');

  const flowHash = sha256(flowToken);
  const transaction = database.prepare('SELECT * FROM oauth_transactions WHERE flow_hash = ?').get(flowHash);
  database.prepare('DELETE FROM oauth_transactions WHERE flow_hash = ?').run(flowHash);
  clearFlowCookie(res);

  if (!transaction || transaction.provider !== provider || transaction.expires_at <= Date.now()) {
    return res.redirect('/?authError=expired');
  }

  try {
    const params = req.method === 'POST' ? req.body : req.query;
    if (params.error) return res.redirect('/?authError=cancelled');
    const callbackUrl = new URL(req.originalUrl.split('?')[0], baseUrl);
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === 'string') callbackUrl.searchParams.set(key, value);
    }
    const config = await getProviderConfig(provider);
    if (!config) return res.redirect('/?authError=not-configured');
    const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
      pkceCodeVerifier: transaction.code_verifier,
      expectedState: transaction.state,
      expectedNonce: transaction.nonce,
    });
    const claims = tokens.claims();
    if (!claims?.sub) throw new Error('Identity provider returned no subject claim.');
    const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : null;
    const displayName = [claims.given_name, claims.family_name].filter((part) => typeof part === 'string').join(' ')
      || (typeof claims.name === 'string' ? claims.name : null)
      || (typeof claims.preferred_username === 'string' ? claims.preferred_username : null)
      || email
      || providerDefinitions[provider].label;
    const user = findOrCreateUser(provider, claims.sub, email, displayName);
    const rawSession = randomToken();
    database.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(sha256(rawSession), user.id, Date.now() + sessionLifetimeMs, Date.now());
    setSessionCookie(res, rawSession);
    return res.redirect(303, '/');
  } catch (error) {
    console.error(`${provider} authentication callback failed:`, error);
    return res.redirect('/?authError=callback');
  }
}

app.get('/auth/callback/:provider', (req, res) => { void finishAuthentication(req, res); });
app.post('/auth/callback/:provider', (req, res) => { void finishAuthentication(req, res); });

app.get('/', (_req, res) => res.sendFile(join(projectRoot, 'index.html')));
app.get('/styles.css', (_req, res) => res.sendFile(join(projectRoot, 'styles.css')));
app.get('/src/main.js', (_req, res) => res.sendFile(join(projectRoot, 'src', 'main.js')));
app.get('/src/creatures.js', (_req, res) => res.sendFile(join(projectRoot, 'src', 'creatures.js')));
app.use('/assets', express.static(join(projectRoot, 'assets'), { dotfiles: 'deny', fallthrough: false, index: false }));
app.use((_req, res) => res.status(404).send('Not found'));
app.use((error, _req, res, _next) => {
  if (res.headersSent) return;
  const status = error.status === 404 ? 404 : error.status === 413 ? 413 : 500;
  if (status === 500) console.error('Request failed:', error);
  res.status(status).json({ error: status === 413 ? 'request_too_large' : 'request_failed' });
});

const port = Number(process.env.PORT || 8000);
const server = app.listen(port, () => {
  console.log(`Grovebound listening on ${baseUrl.origin}`);
  if (!existsSync(join(projectRoot, 'index.html'))) console.warn('index.html is not present in the project root.');
});

function shutdown() {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
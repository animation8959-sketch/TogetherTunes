import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { store } from '../db/store.js';
import { AuthRequest, requireAuth, signToken } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { loginSchema, signupSchema } from '../middleware/validation.js';

export const authRouter = Router();

const googleAuthSchema = z.object({
  credential: z.string().min(20),
});

interface GoogleTokenInfo {
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  aud?: string;
  iss?: string;
  exp?: string;
}

const VALID_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

export function validateGoogleTokenClaims(
  claims: GoogleTokenInfo,
  expectedClientId: string,
  nowSec = Math.floor(Date.now() / 1000),
): { ok: true; sub: string; email: string; name: string; picture?: string } | { ok: false; error: string } {
  if (!claims.sub || !claims.email) return { ok: false, error: 'Google token is missing account identity' };
  const verified = claims.email_verified === true || claims.email_verified === 'true';
  if (!verified) return { ok: false, error: 'Google email address must be verified' };
  if (!claims.iss || !VALID_ISSUERS.has(claims.iss)) return { ok: false, error: 'Invalid Google token issuer' };
  if (expectedClientId && claims.aud !== expectedClientId) return { ok: false, error: 'Google token audience mismatch' };
  const exp = Number(claims.exp || 0);
  if (exp > 0 && exp < nowSec) return { ok: false, error: 'Google token has expired — please try again' };
  return {
    ok: true,
    sub: claims.sub,
    email: claims.email.toLowerCase(),
    name: claims.name || claims.email.split('@')[0],
    picture: claims.picture,
  };
}

authRouter.get('/providers', (_req, res) => {
  res.json({
    googleEnabled: Boolean(config.googleClientId),
    googleClientId: config.googleClientId || null,
  });
});

authRouter.post('/google', authLimiter, async (req, res) => {
  const parsed = googleAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid Google ID token credential is required' });
    return;
  }
  if (!config.googleClientId) {
    res.status(503).json({
      error: 'Google/Gmail Sign-In is not configured on this server yet. Set GOOGLE_CLIENT_ID in backend .env.',
    });
    return;
  }

  try {
    const verifyUrl = new URL('https://oauth2.googleapis.com/tokeninfo');
    verifyUrl.searchParams.set('id_token', parsed.data.credential);
    const verifyRes = await fetch(verifyUrl.toString(), { signal: AbortSignal.timeout(7000) });
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Google could not verify this sign-in token' });
      return;
    }
    const claims = (await verifyRes.json()) as GoogleTokenInfo;
    const checked = validateGoogleTokenClaims(claims, config.googleClientId);
    if (!checked.ok) {
      res.status(401).json({ error: checked.error });
      return;
    }

    let user = store.findUserByGoogleSub(checked.sub) || store.findUserByEmail(checked.email);
    if (user) {
      if (!user.googleSub) {
        user = store.linkGoogleAccount(user.id, checked.sub, checked.picture) || user;
      }
    } else {
      user = store.createUser({
        email: checked.email,
        passwordHash: '', // OAuth-only account; cannot log in via empty password
        authProvider: 'google',
        googleSub: checked.sub,
        displayName: checked.name,
        avatarUrl: checked.picture,
      });
    }

    const token = signToken(user);
    res.json({ token, user: store.sanitizeUser(user) });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Unable to contact Google verification service' });
  }
});

authRouter.post('/signup', authLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup input' });
    return;
  }
  const { email, password, displayName, city } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  if (store.findUserByEmail(normalizedEmail)) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = store.createUser({ email: normalizedEmail, passwordHash, authProvider: 'local', displayName, city });
  const token = signToken(user);
  res.status(201).json({ token, user: store.sanitizeUser(user) });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Email and password are required' });
    return;
  }
  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const user = store.findUserByEmail(normalizedEmail);
  if (!user) {
    res.status(401).json({ error: 'No account found with this email' });
    return;
  }
  if (!user.passwordHash) {
    res.status(401).json({ error: 'This account uses Gmail Sign-In. Please click "Sign in with Gmail".' });
    return;
  }
  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Incorrect password — please try again' });
    return;
  }
  const token = signToken(user);
  res.json({ token, user: store.sanitizeUser(user) });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  const user = store.findUserById(req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: store.sanitizeUser(user) });
});

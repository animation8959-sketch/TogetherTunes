import jwt from 'jsonwebtoken';
import { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { store } from '../db/store.js';

export interface AuthRequest extends Request {
  user?: { id: string; email: string; displayName: string };
}

export function signToken(user: { id: string; email: string; displayName: string }): string {
  return jwt.sign({ sub: user.id, email: user.email, name: user.displayName }, config.jwtSecret, {
    expiresIn: '14d',
  });
}

export function verifyJwt(token: string): { id: string; email: string; displayName: string } | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub: string; email: string; name: string };
    return { id: payload.sub, email: payload.email, displayName: payload.name };
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : queryToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const decoded = verifyJwt(token);
  if (!decoded) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }
  const exists = store.findUserById(decoded.id);
  if (!exists) {
    res.status(401).json({ error: 'Account no longer exists' });
    return;
  }
  req.user = { id: exists.id, email: exists.email, displayName: exists.displayName };
  next();
}

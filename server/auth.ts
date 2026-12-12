import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Token is derived from the PIN, so it survives restarts and changing ADMIN_PIN logs everyone out. */
export function adminToken(pin: string) {
  return crypto.createHmac('sha256', pin).update('xmas-leaderboard-admin').digest('hex');
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function checkPin(adminPin: string, pin: unknown) {
  return adminPin !== '' && safeEqual(String(pin ?? ''), adminPin);
}

export function requireAdmin(adminPin: string) {
  const expected = adminPin ? adminToken(adminPin) : null;
  return (req: Request, res: Response, next: NextFunction) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
    if (!expected || !safeEqual(token, expected)) return res.status(401).json({ error: 'Admin PIN required' });
    next();
  };
}

import crypto from 'node:crypto';

/** Kunci tabel LoginThrottle untuk satu email. Dipakai juga oleh scripts/reset-password.ts. */
export const kunciLogin = (email: string): string =>
  crypto.createHash('sha256').update(`login:${email.trim().toLowerCase()}`).digest('hex');

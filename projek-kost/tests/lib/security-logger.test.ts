import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const akun = { email: 'budi@example.com', role: 'PENYEWA', password: 'hash-uji' };
vi.mock('@/lib/prisma', async () => ({
  prisma: {
    user: { findUnique: async () => akun },
    revokedSession: (await import('../mocks/revoked-session')).buatTabelRevokedSession(),
  },
}));

import { bangunSetCookieSesi, buatTokenSesi, cabutTokenSesi, bacaSesiDariRequest } from '@/lib/session';
import { catatKejadian, samarkanEmail, targetLogin } from '@/lib/security-logger';

describe('Log keamanan terstruktur', () => {
  let folder: string;
  const baca = () =>
    readFileSync(path.join(folder, 'log.jsonl'), 'utf8').trim().split('\n').map((b) => JSON.parse(b));
  const permintaan = (token?: string) =>
    new Request('http://localhost/api/v1/auth/me?email=budi@example.com', {
      headers: {
        'x-real-ip': '10.0.0.9',
        'x-request-id': 'req-1',
        ...(token ? { cookie: bangunSetCookieSesi(token).split(';')[0] } : {}),
      },
    });

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'rstay-log-'));
    vi.stubEnv('SECURITY_LOG_FILE', path.join(folder, 'log.jsonl'));
    vi.stubEnv('CRYPTO_PEPPER', 'pepper-khusus-pengujian-minimal-32-karakter');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  });

  it('mencatat waktu UTC, request_id, IP, dan path tanpa query string', async () => {
    await catatKejadian('auth.login.failed', { status_code: 401, ...targetLogin('Budi@Example.com') }, permintaan());
    const [k] = baca();
    expect(k.ts).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    expect(k).toMatchObject({
      event: 'auth.login.failed',
      request_id: 'req-1',
      source_ip: '10.0.0.9',
      path: '/api/v1/auth/me',
      target: 'b***@example.com',
    });
    expect(k.target_ref).toBe(targetLogin('budi@example.com').target_ref);
  });

  it('menyensor kunci rahasia, menyamarkan email, dan menahan penyisipan baris log', async () => {
    await catatKejadian('authz.denied', {
      password: 'rahasia-sekali',
      nik: '3171000000000001',
      reason: 'dicoba oleh siti@example.com\n{"event":"palsu"}',
    });
    const isi = readFileSync(path.join(folder, 'log.jsonl'), 'utf8');
    expect(isi).not.toMatch(/rahasia-sekali|3171000000000001|siti@/);
    expect(isi.trim().split('\n')).toHaveLength(1);
    expect(samarkanEmail('siti@example.com')).toBe('s***@example.com');
  });

  it('membedakan tanda tangan palsu dan sesi pasca-logout, tanpa menulis token atau ID sesi', async () => {
    const { token, sessionId } = buatTokenSesi(akun.email, akun.role, 'user-1', akun.password);
    expect(await bacaSesiDariRequest(permintaan(token))).not.toBeNull();
    expect(await bacaSesiDariRequest(permintaan(`${token.split('.')[0]}.palsu`))).toBeNull();
    await cabutTokenSesi(token);
    expect(await bacaSesiDariRequest(permintaan(token))).toBeNull();

    const log = baca();
    expect(log.map((k) => [k.event, k.reason])).toEqual([
      ['auth.session.invalid', 'bad_signature'],
      ['auth.session.revoked_replay', 'revoked'],
    ]);
    expect(log[0].actor).toBeUndefined(); // isi token palsu tidak dipercaya
    expect(log[1].actor).toBe('user-1');
    expect(JSON.stringify(log)).not.toContain(sessionId);
    expect(JSON.stringify(log)).not.toContain(token.split('.')[1]);
  });

  it('kegagalan menulis log tidak menggagalkan request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('SECURITY_LOG_FILE', path.join(folder, 'tidak', 'ada', 'log.jsonl'));
    await expect(catatKejadian('auth.logout')).resolves.toBeUndefined();
  });
});

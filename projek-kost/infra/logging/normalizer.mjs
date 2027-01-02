// Menyeragamkan log Nginx, aplikasi, dan PostgreSQL ke satu bentuk: ts (ISO-8601 UTC), source, event, ...

const samarkanEmail = (teks) =>
  teks.replace(/([^\s@"'<>(])[^\s@"'<>]*@([^\s@"'<>)]+)/g, '$1***@$2');

function dariNginx(b) {
  return {
    ts: new Date(Number(b.epoch) * 1000).toISOString(),
    source: 'nginx',
    event: 'http.access',
    request_id: b.request_id,
    source_ip: b.source_ip,
    method: b.method,
    path: samarkanEmail(String(b.path)),
    status_code: Number(b.status),
    duration_s: Number(b.duration),
    pattern: b.pattern || undefined,
  };
}

const POLA_SQL =
  /^(?:statement|execute [^:]*):\s*(INSERT INTO|UPDATE|DELETE FROM|TRUNCATE(?: TABLE)?|DROP \w+(?: IF EXISTS)?|ALTER \w+|CREATE \w+(?: IF NOT EXISTS)?)\s+((?:"[^"]+"|\w+)(?:\.(?:"[^"]+"|\w+))?)/i;

/** Isi perintah SQL tidak disimpan karena bisa memuat data pribadi; hanya jenis perintah dan objeknya. */
function dariPostgres(b) {
  const dasar = {
    ts: new Date(String(b.timestamp).replace(' ', 'T').replace(' UTC', 'Z')).toISOString(),
    source: 'postgres',
    source_ip: b.remote_host,
    db_user: b.user,
    application: b.application_name || undefined,
  };
  const sql = POLA_SQL.exec(b.message ?? '');
  if (sql) {
    return {
      ...dasar,
      event: 'db.statement',
      action: sql[1].toUpperCase(),
      resource: sql[2].replaceAll('"', ''),
    };
  }
  if (/^(statement|execute)/.test(b.message ?? '')) return null;
  if (b.state_code === '28P01') return { ...dasar, event: 'db.auth.failed', state_code: b.state_code };
  if (['ERROR', 'FATAL', 'PANIC'].includes(b.error_severity)) {
    return {
      ...dasar,
      event: 'db.error',
      level: b.error_severity,
      state_code: b.state_code,
      message: samarkanEmail(String(b.message)).slice(0, 160),
    };
  }
  return /ready to accept|shut down|shutdown/.test(b.message ?? '')
    ? { ...dasar, event: 'db.lifecycle', message: b.message }
    : null;
}

const PENGUBAH = { nginx: dariNginx, app: (b) => b, postgres: dariPostgres };

/** Baris yang tidak bisa dibaca dicatat sebagai kejadian, bukan dibuang diam-diam. */
export function normalisasi(sumber, baris) {
  try {
    const hasil = PENGUBAH[sumber](JSON.parse(baris));
    if (hasil && Number.isNaN(Date.parse(hasil.ts))) throw new Error('waktu tidak sah');
    return hasil;
  } catch {
    return { ts: new Date().toISOString(), source: sumber, event: 'log.unparseable', panjang: baris.length };
  }
}

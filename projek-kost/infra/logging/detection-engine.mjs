// Mesin aturan deteksi berbasis jendela waktu. Memakai waktu kejadian (ts), bukan waktu baca,
// sehingga hasil pemutaran ulang log sama dengan hasil langsung.

const NAMA = {
  'RULE-001': 'Brute-force login',
  'RULE-002': 'Percobaan akses admin atau data pengguna lain',
  'RULE-003': 'Cookie sesi palsu atau sesi yang sudah logout dipakai ulang',
  'RULE-004': 'Pemindaian web atau percobaan injeksi',
  'RULE-005': 'Penghapusan data beruntun oleh satu akun',
};
const MAKS_BUKTI = 10;

export class MesinDeteksi {
  #aturan;
  #kirim;
  #jendela = new Map(); // "RULE|kunci" -> kejadian di dalam jendela waktu
  #jeda = new Map(); // "RULE|kunci" -> waktu (ms) peringatan berikutnya boleh dikirim
  #urut = 0;

  constructor(aturan, kirim) {
    this.#aturan = aturan;
    this.#kirim = kirim;
  }

  proses(k) {
    if (k.event === 'auth.login.failed') this.#loginGagal(k);
    else if (k.event === 'auth.login.success') this.#loginBerhasil(k);
    else if (k.event === 'authz.denied') this.#hitungBilaAlasan('RULE-002', 'tinggi', k);
    else if (k.event?.startsWith('auth.session.')) this.#hitungBilaAlasan('RULE-003', 'tinggi', k);
    else if (k.event === 'http.access') this.#aksesWeb(k);
    else if (k.event?.startsWith('data.') && k.action === 'delete' && this.#aturan['RULE-005']) {
      this.#hitung('RULE-005', 'kritis', [`actor:${k.actor}`], k);
    }
  }

  #loginGagal(k) {
    this.#hitung('RULE-001', 'tinggi', [`ip:${k.source_ip}`, k.target_ref && `target:${k.target_ref}`], k);
  }

  #loginBerhasil(k) {
    const a = this.#aturan['RULE-001'];
    if (!a.reset_saat_berhasil) return;
    const kunciTarget = `RULE-001|target:${k.target_ref}`;
    const samaPelaku = (x) => x.source_ip === k.source_ip && x.target_ref === k.target_ref;
    const gagal = this.#segar(kunciTarget, Date.parse(k.ts), a.jendela_detik).filter(samaPelaku);
    // Akun ditahan setelah 5 kegagalan (lib/login.ts), jadi login hanya bisa berhasil setelah paling banyak 4
    if (gagal.length >= (a.ambang_kritis ?? a.ambang)) {
      this.#peringatan('RULE-001', 'kritis', `target:${k.target_ref}`, [...gagal, k], {
        nama: 'Login BERHASIL setelah brute-force (dugaan akun diambil alih)',
        jumlah: gagal.length,
      });
    }
    // Hanya kegagalan dari IP dan akun yang sama yang dihapus. Dengan begitu penyerang tidak bisa mengosongkan
    // hitungan lewat login ke akunnya sendiri, dan login pemilik asli tidak menghapus jejak penyerang.
    for (const id of [kunciTarget, `RULE-001|ip:${k.source_ip}`]) {
      this.#jendela.set(id, (this.#jendela.get(id) ?? []).filter((x) => !samaPelaku(x)));
    }
  }

  #hitungBilaAlasan(rule, keparahan, k) {
    if (!this.#aturan[rule].alasan.includes(k.reason)) return;
    this.#hitung(rule, keparahan, [`ip:${k.source_ip}`, k.actor && `actor:${k.actor}`], k);
  }

  #aksesWeb(k) {
    const a = this.#aturan['RULE-004'];
    // Pola berbahaya langsung dilaporkan dan tidak terpengaruh daftar path yang diabaikan
    if (k.pattern) this.#hitung('RULE-004', 'sedang', [`pola:${k.source_ip}`], k, 1);
    else if (a.status.includes(k.status_code) && !a.path_diabaikan.includes(k.path)) {
      this.#hitung('RULE-004', 'sedang', [`ip:${k.source_ip}`], k);
    }
  }

  #segar(kunci, kini, jendelaDetik) {
    return (this.#jendela.get(kunci) ?? []).filter((x) => kini - Date.parse(x.ts) < jendelaDetik * 1000);
  }

  /** Satu kejadian dihitung pada beberapa kunci (IP, target), tetapi hanya menghasilkan satu peringatan. */
  #hitung(rule, keparahan, daftarKunci, k, ambang = this.#aturan[rule].ambang) {
    const { jendela_detik } = this.#aturan[rule];
    const kini = Date.parse(k.ts);
    const kunci = daftarKunci.filter(Boolean).map((x) => `${rule}|${x}`);
    let pemicu = null;
    for (const id of kunci) {
      const isi = [...this.#segar(id, kini, jendela_detik), k];
      this.#jendela.set(id, isi);
      if (isi.length >= ambang && (!pemicu || isi.length > pemicu.isi.length)) pemicu = { id, isi };
    }
    if (!pemicu || kunci.some((id) => (this.#jeda.get(id) ?? 0) > kini)) return;
    for (const id of kunci) this.#jeda.set(id, kini + jendela_detik * 1000);
    this.#peringatan(rule, keparahan, pemicu.id.split('|')[1], pemicu.isi);
    this.#bersihkan(kini);
  }

  #peringatan(rule, keparahan, kunci, bukti, ganti = {}) {
    const akhir = bukti.at(-1);
    this.#urut += 1;
    this.#kirim({
      alert_id: `A-${akhir.ts.slice(0, 19).replace(/[-:]/g, '')}Z-${String(this.#urut).padStart(3, '0')}`,
      rule_id: rule,
      nama: NAMA[rule],
      severity: keparahan,
      ts: akhir.ts,
      versi_aturan: this.#aturan.versi,
      kunci,
      source_ip: akhir.source_ip,
      jumlah: bukti.length,
      jendela_detik: this.#aturan[rule].jendela_detik,
      awal: bukti[0].ts,
      bukti: bukti.slice(-MAKS_BUKTI),
      ...ganti,
    });
  }

  /** Membuang kunci lama supaya memori tidak bertambah terus. */
  #bersihkan(kini) {
    const batas = kini - 600_000;
    for (const [id, isi] of this.#jendela) {
      if (!isi.length || Date.parse(isi.at(-1).ts) < batas) this.#jendela.delete(id);
    }
    for (const [id, sampai] of this.#jeda) if (sampai < batas) this.#jeda.delete(id);
  }
}

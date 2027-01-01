"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  CalendarCheck,
  CircleAlert,
  CircleCheck,
  Clock,
  DoorClosed,
  DoorOpen,
  LoaderCircle,
  LogOut,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { getAuthUser, AuthUser } from "@/lib/auth-client";
import { useDashboard } from "@/lib/dashboardContext";
import type { Tenant } from "@/types/dashboard";
import type { Room } from "@/types/room";
import { getAllReservationsAction, updateReservationStatusAction, deleteReservationAction } from "@/actions/booking";
import { getRoomsAction, createRoomAction, updateRoomAction, deleteRoomAction } from "@/actions/room";
import KtpModal from "@/components/dashboard/KtpModal";
import ReservationTable, { type IncomingReservation } from "@/components/dashboard/ReservationTable";
import RoomFormModal, { type DataKamar } from "@/components/dashboard/RoomFormModal";
import RoomTable from "@/components/dashboard/RoomTable";
import TenantTable, { type AksiPenghuni } from "@/components/dashboard/TenantTable";
import { DiscountModal, MoveRoomModal, TenantFormModal } from "@/components/dashboard/TenantModals";
import { inputClass, KakiModal, KartuAngka, Modal, Tombol } from "@/components/dashboard/ui";

type Tab = "reservasi" | "kamar" | "penghuni";

const TAB: Record<Tab, { label: string; Ikon: LucideIcon; cari: string }> = {
  reservasi: { label: "Reservasi", Ikon: CalendarCheck, cari: "Cari nama, email, atau kamar" },
  kamar: { label: "Kamar", Ikon: BedDouble, cari: "Cari nama kamar, lokasi, atau tipe" },
  penghuni: { label: "Penghuni", Ikon: Users, cari: "Cari nama, NIK, atau nomor kamar" },
};

interface Konfirmasi {
  judul: string;
  isi: React.ReactNode;
  tombol: string;
  Ikon: LucideIcon;
  jalankan: () => void | Promise<void>;
}

export default function PenyewaPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const { tenants, rooms, addTenant, updateTenant, checkoutTenant, moveTenantRoom, addDiscount } = useDashboard();

  const [tab, setTab] = useState<Tab>("reservasi");
  const [cari, setCari] = useState("");

  const [reservasi, setReservasi] = useState<IncomingReservation[]>([]);
  const [memuatReservasi, setMemuatReservasi] = useState(true);
  const [idDiproses, setIdDiproses] = useState<string | null>(null);

  const [kamar, setKamar] = useState<Room[]>([]);
  const [memuatKamar, setMemuatKamar] = useState(true);
  const [formKamar, setFormKamar] = useState<{ kamar: Room | null } | null>(null);

  const [modalPenghuni, setModalPenghuni] = useState<
    { jenis: "add" } | { jenis: Exclude<AksiPenghuni, "checkout">; penghuni: Tenant } | null
  >(null);
  const [konfirmasi, setKonfirmasi] = useState<Konfirmasi | null>(null);
  const [menjalankan, setMenjalankan] = useState(false);

  const [notis, setNotis] = useState<{ sukses: boolean; pesan: string } | null>(null);
  const jedaNotis = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Pesan sukses hilang sendiri; pesan gagal menunggu ditutup agar sempat dibaca
  const beriTahu = useCallback((sukses: boolean, pesan: string) => {
    clearTimeout(jedaNotis.current);
    setNotis({ sukses, pesan });
    if (sukses) jedaNotis.current = setTimeout(() => setNotis(null), 4000);
  }, []);
  useEffect(() => () => clearTimeout(jedaNotis.current), []);

  useEffect(() => {
    getAuthUser().then((user) => {
      if (!user) {
        router.push("/login?redirect=/dashboard/penyewa");
      } else {
        setCurrentUser(user);
        setIsAuthChecking(false);
      }
    });
  }, [router]);

  const muatKamar = useCallback(async () => {
    try {
      const res = await getRoomsAction();
      if (res.success && res.data) setKamar(res.data);
      else beriTahu(false, "Data kamar gagal dimuat.");
    } catch {
      beriTahu(false, "Data kamar gagal dimuat. Periksa koneksi lalu muat ulang halaman.");
    } finally {
      setMemuatKamar(false);
    }
  }, [beriTahu]);

  useEffect(() => {
    if (currentUser?.role !== "admin") return;
    getAllReservationsAction()
      .then((res) => {
        if (res.success && res.data) setReservasi(res.data as unknown as IncomingReservation[]);
        else beriTahu(false, "Data reservasi gagal dimuat.");
      })
      .catch(() => beriTahu(false, "Data reservasi gagal dimuat. Periksa koneksi lalu muat ulang halaman."))
      .finally(() => setMemuatReservasi(false));
    muatKamar();
  }, [currentUser, muatKamar, beriTahu]);

  const ubahStatusReservasi = async (id: string, status: string) => {
    setIdDiproses(id);
    try {
      const res = await updateReservationStatusAction(id, status);
      if (!res.success) return beriTahu(false, res.message || "Gagal memperbarui status reservasi.");
      setReservasi((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      beriTahu(true, status === "CONFIRMED" ? "Reservasi disetujui." : "Reservasi ditolak.");
      // Menyetujui reservasi ikut mengubah ketersediaan kamar
      await muatKamar();
    } catch {
      beriTahu(false, "Gagal memperbarui status reservasi. Periksa koneksi lalu coba lagi.");
    } finally {
      setIdDiproses(null);
    }
  };

  const hapusReservasi = (r: IncomingReservation) =>
    setKonfirmasi({
      judul: "Hapus reservasi?",
      isi: (
        <>
          Riwayat reservasi <strong>{r.fullName}</strong> untuk {r.room?.name || "kamar ini"} akan dihapus permanen.
        </>
      ),
      tombol: "Hapus",
      Ikon: Trash2,
      jalankan: async () => {
        const res = await deleteReservationAction(r.id);
        if (!res.success) return beriTahu(false, res.message || "Gagal menghapus reservasi.");
        setReservasi((prev) => prev.filter((x) => x.id !== r.id));
        beriTahu(true, "Reservasi dihapus.");
        await muatKamar();
      },
    });

  const hapusKamar = (room: Room) =>
    setKonfirmasi({
      judul: "Hapus kamar?",
      isi: (
        <>
          <strong>{room.name}</strong> dan seluruh riwayat reservasinya akan dihapus permanen.
        </>
      ),
      tombol: "Hapus",
      Ikon: Trash2,
      jalankan: async () => {
        const res = await deleteRoomAction(room.id);
        if (!res.success) return beriTahu(false, res.message);
        setKamar((prev) => prev.filter((r) => r.id !== room.id));
        beriTahu(true, res.message);
        const terbaru = await getAllReservationsAction();
        if (terbaru.success && terbaru.data) setReservasi(terbaru.data as unknown as IncomingReservation[]);
      },
    });

  const simpanKamar = async (data: DataKamar) => {
    try {
      const lama = formKamar?.kamar;
      const res = lama ? await updateRoomAction(lama.id, data) : await createRoomAction(data);
      if (!res.success) {
        if (res.errors) return res.errors;
        setFormKamar(null);
        beriTahu(false, res.message);
        return;
      }
      setFormKamar(null);
      beriTahu(true, res.message);
      await muatKamar();
    } catch {
      setFormKamar(null);
      beriTahu(false, "Kamar gagal disimpan. Periksa koneksi lalu coba lagi.");
    }
  };

  const aksiPenghuni = (jenis: AksiPenghuni, penghuni: Tenant) => {
    if (jenis !== "checkout") return setModalPenghuni({ jenis, penghuni });
    setKonfirmasi({
      judul: "Keluarkan penghuni?",
      isi: (
        <>
          <strong>{penghuni.nama}</strong> akan dikeluarkan dari kamar {penghuni.roomNumber}. Tindakan ini tidak dapat
          dibatalkan.
        </>
      ),
      tombol: "Keluarkan",
      Ikon: LogOut,
      jalankan: () => checkoutTenant(penghuni.id),
    });
  };

  const jalankanKonfirmasi = async () => {
    if (!konfirmasi) return;
    setMenjalankan(true);
    try {
      await konfirmasi.jalankan();
    } catch {
      beriTahu(false, "Tindakan gagal. Periksa koneksi lalu coba lagi.");
    } finally {
      setMenjalankan(false);
      setKonfirmasi(null);
    }
  };

  if (isAuthChecking) {
    return (
      // key: cegah React memakai ulang elemen ini untuk isi halaman (tercatat sebagai pergeseran tata letak)
      <div key="memuat" role="status" className="flex min-h-screen items-center justify-center gap-2 text-sm text-slate-600">
        <LoaderCircle className="h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
        Memeriksa hak akses...
      </div>
    );
  }

  // Tampilan untuk selain admin. Pembatasan sebenarnya ada di proxy.ts dan Server Action
  if (currentUser?.role !== "admin") {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <ShieldAlert className="mb-4 h-12 w-12 text-red-700" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-slate-900">Halaman ini khusus pengelola</h1>
        <p className="mb-6 mt-2 max-w-md text-sm text-slate-600">
          Akun {currentUser?.name || "Anda"} terdaftar sebagai penyewa, jadi tidak bisa membuka dashboard pengelola.
        </p>
        <Link
          href="/profile"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Kembali ke profil
        </Link>
      </div>
    );
  }

  const menunggu = reservasi.filter((r) => r.status === "PENDING").length;
  const tersedia = kamar.filter((r) => r.isAvailable).length;
  const jumlah: Record<Tab, number | null> = {
    reservasi: memuatReservasi ? null : reservasi.length,
    kamar: memuatKamar ? null : kamar.length,
    penghuni: tenants.length,
  };
  const kataKunci = cari.trim().toLowerCase();
  const kamarPenghuniTersedia = rooms.filter((r) => r.status === "Tersedia");
  const tutupModalPenghuni = () => setModalPenghuni(null);

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Dashboard Pengelola</h1>
            <p className="mt-1 text-sm text-slate-600">Kelola reservasi, kamar, dan penghuni R-Stay.</p>
          </div>
          <Link
            href="/verifikasi-bukti"
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:self-auto"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Kunci &amp; Verifikasi Bukti
          </Link>
        </div>

        <div aria-live="polite">
          {notis && (
            <div
              className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold ${
                notis.sukses
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {notis.sukses ? (
                <CircleCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              ) : (
                <CircleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}
              <span className="flex-1">{notis.pesan}</span>
              <button
                type="button"
                aria-label="Tutup pesan"
                onClick={() => setNotis(null)}
                className="cursor-pointer rounded p-1 hover:opacity-70"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <KartuAngka label="Menunggu persetujuan" nilai={memuatReservasi ? null : menunggu} Ikon={Clock} />
          <KartuAngka label="Total kamar" nilai={memuatKamar ? null : kamar.length} Ikon={BedDouble} />
          <KartuAngka label="Kamar tersedia" nilai={memuatKamar ? null : tersedia} Ikon={DoorOpen} />
          <KartuAngka label="Kamar penuh" nilai={memuatKamar ? null : kamar.length - tersedia} Ikon={DoorClosed} />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div role="group" aria-label="Bagian dashboard" className="flex border-b border-slate-200 px-2 sm:px-4">
            {(Object.keys(TAB) as Tab[]).map((nama) => {
              const { label, Ikon } = TAB[nama];
              const aktif = tab === nama;
              return (
                <button
                  key={nama}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => {
                    setTab(nama);
                    setCari("");
                  }}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-2 border-b-2 px-2 py-3.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 sm:flex-none sm:px-4 ${
                    aktif
                      ? "border-blue-600 text-blue-700"
                      : "border-transparent text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Ikon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {label}
                  {jumlah[nama] !== null && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 max-sm:hidden">
                      {jumlah[nama]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={TAB[tab].cari}
                placeholder={TAB[tab].cari}
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                className={`${inputClass} pl-9`}
              />
            </div>
            {tab === "kamar" && (
              <Tombol warna="utama" Ikon={Plus} onClick={() => setFormKamar({ kamar: null })}>
                Tambah Kamar
              </Tombol>
            )}
            {tab === "penghuni" && (
              <Tombol warna="utama" Ikon={Plus} onClick={() => setModalPenghuni({ jenis: "add" })}>
                Tambah Penghuni
              </Tombol>
            )}
          </div>

          {tab === "reservasi" && (
            <ReservationTable
              data={reservasi}
              kataKunci={kataKunci}
              memuat={memuatReservasi}
              idDiproses={idDiproses}
              onUbahStatus={ubahStatusReservasi}
              onHapus={hapusReservasi}
            />
          )}
          {tab === "kamar" && (
            <RoomTable
              data={kamar}
              kataKunci={kataKunci}
              memuat={memuatKamar}
              onEdit={(room) => setFormKamar({ kamar: room })}
              onHapus={hapusKamar}
            />
          )}
          {tab === "penghuni" && (
            <TenantTable
              data={tenants}
              kataKunci={kataKunci}
              onAksi={aksiPenghuni}
              onLunas={(t) => updateTenant({ ...t, statusBayar: "Lunas" })}
            />
          )}
        </section>
      </div>

      {formKamar && (
        <RoomFormModal
          kamar={formKamar.kamar}
          semuaKamar={kamar}
          onSimpan={simpanKamar}
          onClose={() => setFormKamar(null)}
        />
      )}

      {(modalPenghuni?.jenis === "add" || modalPenghuni?.jenis === "edit") && (
        <TenantFormModal
          penghuni={modalPenghuni.jenis === "edit" ? modalPenghuni.penghuni : null}
          kamarTersedia={kamarPenghuniTersedia}
          onClose={tutupModalPenghuni}
          onSimpan={(data) => {
            if (modalPenghuni.jenis === "edit") updateTenant({ ...modalPenghuni.penghuni, ...data });
            else addTenant(data);
            tutupModalPenghuni();
          }}
        />
      )}
      {modalPenghuni?.jenis === "move" && (
        <MoveRoomModal
          penghuni={modalPenghuni.penghuni}
          kamarTersedia={kamarPenghuniTersedia}
          onClose={tutupModalPenghuni}
          onPindah={(roomId) => {
            moveTenantRoom(modalPenghuni.penghuni.id, roomId);
            tutupModalPenghuni();
          }}
        />
      )}
      {modalPenghuni?.jenis === "discount" && (
        <DiscountModal
          penghuni={modalPenghuni.penghuni}
          onClose={tutupModalPenghuni}
          onTerapkan={(nominal) => {
            addDiscount(modalPenghuni.penghuni.id, nominal);
            tutupModalPenghuni();
          }}
        />
      )}
      {modalPenghuni?.jenis === "ktp" && (
        <KtpModal
          tenantName={modalPenghuni.penghuni.nama}
          nik={modalPenghuni.penghuni.nik}
          imageUrl={modalPenghuni.penghuni.ktpImage}
          onClose={tutupModalPenghuni}
        />
      )}

      {konfirmasi && (
        <Modal judul={konfirmasi.judul} lebar="max-w-md" onClose={() => !menjalankan && setKonfirmasi(null)}>
          <p className="text-sm leading-relaxed text-slate-700">{konfirmasi.isi}</p>
          <KakiModal>
            <Tombol disabled={menjalankan} onClick={() => setKonfirmasi(null)}>
              Batal
            </Tombol>
            <Tombol warna="hapus" Ikon={konfirmasi.Ikon} sibuk={menjalankan} onClick={jalankanKonfirmasi}>
              {konfirmasi.tombol}
            </Tombol>
          </KakiModal>
        </Modal>
      )}
    </div>
  );
}

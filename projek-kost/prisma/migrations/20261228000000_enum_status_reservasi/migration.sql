-- Ditulis manual: versi otomatis Prisma menghapus lalu membuat ulang kolom, sehingga status lama hilang.
-- Bila ada nilai di luar tiga status ini, perubahan tipe gagal dan tidak ada yang berubah.
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');

ALTER TABLE "Reservation" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Reservation" ALTER COLUMN "status" TYPE "ReservationStatus" USING ("status"::"ReservationStatus");
ALTER TABLE "Reservation" ALTER COLUMN "status" SET DEFAULT 'PENDING'::"ReservationStatus";

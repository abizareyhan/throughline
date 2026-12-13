import type en from "../en/admin";
import type { Translation } from "../types";

const id: Translation<typeof en> = {
  "admin.metaTitle": "Pengaturan instans · Throughline",
  "admin.title": "Pengaturan instans",
  "admin.validation.usernameShort": "Nama pengguna minimal 2 karakter",
  "admin.validation.passwordShort": "Kata sandi minimal 8 karakter.",
  "admin.saved": "Pengaturan instans disimpan.",
  "admin.created": "Akun {name} telah dibuat. Bagikan kata sandinya kepada pemilik akun; kata sandi dapat diubah di Pengaturan akun.",
  "admin.missingAccount": "Akun tersebut tidak ada.",
  "admin.lastAdmin": "Harus ada setidaknya satu admin. Jadikan orang lain admin terlebih dahulu.",
  "admin.nowAdmin": "{name} sekarang menjadi admin.",
  "admin.noLongerAdmin": "{name} tidak lagi menjadi admin.",
  "admin.passwordSet": "Kata sandi baru untuk {name} telah diatur.",
  "admin.unknownAction": "Tindakan tidak dikenal",

  "admin.stats.accounts": { other: "{count} akun" },
  "admin.stats.worlds": { other: "{count} dunia" },
  "admin.stats.documents": { other: "{count} dokumen" },
  "admin.stats.setUp": "disiapkan {date}",

  "admin.server.title": "Server",
  "admin.server.description": "Throughline di-host sendiri: tanpa paket, tanpa batasan, dan data Anda tetap berada di mesin ini.",
  "admin.server.name": "Nama server",
  "admin.server.demoLogin": "Login demo",
  "admin.server.demoLoginHint": "Menampilkan “{button}” di halaman masuk. Matikan di server publik; kata sandi demo bersifat publik.",

  "admin.accounts.title": "Akun",
  "admin.accounts.description": "Atur ulang kata sandi yang terlupa di sini; server yang di-host sendiri tidak mengirim email.",
  "admin.accounts.you": "Anda",
  "admin.accounts.joined": "bergabung {date}",
  "admin.accounts.removeAdmin": "Cabut admin",
  "admin.accounts.makeAdmin": "Jadikan admin",
  "admin.accounts.resetPassword": "Atur ulang kata sandi",
  "admin.accounts.newPassword": "Kata sandi baru (min. 8)",
  "admin.accounts.setPassword": "Atur",

  "admin.add.title": "Tambah akun",
  "admin.add.description": "Berguna saat pendaftaran ditutup.",
  "admin.add.tempPassword": "Kata sandi sementara",
  "admin.add.makeAdmin": "Jadikan admin juga",
  "admin.add.submit": "Tambah akun",
};

export default id;

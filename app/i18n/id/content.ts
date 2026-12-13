import type en from "../en/content";
import type { Translation } from "../types";

const id: Translation<typeof en> = {
  "content.switch.label": "Bahasa konten",
  "content.switch.writeIn": "Tulis dalam bahasa {language}",
  "content.switch.default": "Bahasa {language} (utama)",
  "content.bar.writingIn": "Menulis dalam bahasa {language}",
  "content.bar.blocks": { other: "{done} / {count} blok dalam bahasa {language}" },
  "content.bar.note": "Isi: {state}",
  "content.bar.translated": "sudah diterjemahkan",
  "content.bar.notTranslated": "belum diterjemahkan",
  "content.bar.titleMissing": "Judul belum diterjemahkan",
  "content.bar.translateAll": "Terjemahkan semua",
  "content.bar.translateAllHint": "Mulai setiap blok yang belum diterjemahkan dari salinan teks bahasa {language}",
  "content.bar.shared": "Media, sematan, angka, tautan kartu, dan kotak centang sama untuk semua bahasa.",
  "content.untranslated": "Belum diterjemahkan ke bahasa {language} — menampilkan bahasa {source}.",
  "content.translate": "Terjemahkan",
  "content.translateHint": "Mulai versi bahasa {language} dari salinan teks bahasa {source}",
  "content.aliasesFrom": "Alias {source}",
  "content.optionLabels": "Label opsi dalam bahasa {language}",
  "content.propName": "Nama dalam bahasa {language}",
  "content.sharedValue": "Sama untuk semua bahasa",

  "content.settings.title": "Bahasa",
  "content.settings.description": "Tulis dunia Anda dalam lebih dari satu bahasa. Bahasa utama adalah bahasa teks yang sudah ada; bahasa lain adalah terjemahan yang bisa dipilih pembaca di wiki.",
  "content.settings.default": "Bahasa utama",
  "content.settings.defaultHint": "Bahasa asli teks Anda. Mengubahnya hanya mengganti label teks yang ada — tidak menerjemahkan apa pun.",
  "content.settings.enabled": "Terjemahan",
  "content.settings.add": "Tambah bahasa",
  "content.settings.none": "Belum ada terjemahan — tambahkan bahasa untuk mulai menerjemahkan.",
  "content.settings.removeConfirm": "Berhenti menawarkan {language}? Terjemahan yang ada tetap disimpan dan kembali jika bahasa ini ditambahkan lagi.",
  "content.settings.howTitle": "Cara kerja terjemahan",
  "content.settings.how1": "Pilih bahasa lewat tombol EN · ID di kepala editor, lalu menulislah, atau tekan Terjemahkan pada sebuah blok untuk memulai dari salinan teks asli.",
  "content.settings.how2": "Bagian yang belum diterjemahkan memakai bahasa utama — di wiki, pembaca melihat catatan kecil “belum diterjemahkan”.",
  "content.settings.how3": "Kolaborasi berjalan per bahasa: dua orang bisa menerjemahkan bahasa berbeda dari kartu yang sama sekaligus.",
  "content.settings.saved": "Bahasa disimpan",
  "content.settings.uiNote": "Ini untuk konten dunia Anda. Bahasa aplikasi diatur oleh masing-masing orang di Pengaturan akun.",
  "content.settings.adminOnly": "Hanya pemilik dan admin yang dapat mengubah bahasa dunia.",
};

export default id;

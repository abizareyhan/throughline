import type en from "../en/polish";
import type { Translation } from "../types";

const id: Translation<typeof en> = {
  // ─── Select ─────────────────────────────────────────────────────────────
  "polish.select.placeholder": "Pilih…",
  "polish.select.noMatches": "Tidak ada yang cocok",

  // ─── Pemilih warna ──────────────────────────────────────────────────────
  "polish.color.custom": "Warna kustom",
  "polish.color.swatch": "Warna {color}",
  "polish.color.pad": "Saturasi dan kecerahan",
  "polish.color.padValue": "Saturasi {s}%, kecerahan {v}%",
  "polish.color.hue": "Rona",
  "polish.color.hex": "Warna hex",
  "polish.color.eyedropper": "Ambil warna dari layar",
  "polish.color.eyedropperShort": "Ambil dari layar",

  // ─── Pemilih ikon ───────────────────────────────────────────────────────
  "polish.icon.choose": "Pilih ikon",
  "polish.icon.searchLabel": "Cari ikon",
  "polish.icon.searchPlaceholder": "Cari di antara {count} ikon…",
  "polish.icon.clearSearch": "Hapus pencarian",
  "polish.icon.groups": "Grup ikon",
  "polish.icon.icons": "Ikon",
  "polish.icon.recent": "Terbaru",
  "polish.icon.recentEmpty": "Ikon yang Anda pilih akan muncul di sini.",
  "polish.icon.noMatch": "Tidak ada ikon yang cocok dengan “{query}”.",
  "polish.icon.group.people": "Orang",
  "polish.icon.group.places": "Tempat",
  "polish.icon.group.nature": "Alam",
  "polish.icon.group.creatures": "Makhluk",
  "polish.icon.group.conflict": "Konflik",
  "polish.icon.group.magic": "Sihir & mitos",
  "polish.icon.group.objects": "Benda",
  "polish.icon.group.travel": "Perjalanan",
  "polish.icon.group.tech": "Sains & teknologi",
  "polish.icon.group.time": "Waktu & peristiwa",
  "polish.icon.group.arts": "Seni & media",
  "polish.icon.group.symbols": "Simbol",

  // ─── Pemeriksa kontras tema (Info Dunia → Tema) ─────────────────────────
  "polish.contrast.text": "Teks",
  "polish.contrast.muted": "Teks sekunder",
  "polish.contrast.accent": "Aksen",
  "polish.contrast.readable": "Mudah dibaca · {list}",
  "polish.contrast.okRow": "{label|lower} {ratio}:1",
  "polish.contrast.badRow": "{label} {ratio}:1 (perlu {min}:1)",
  "polish.contrast.warnTitle": "Sebagian teks akan sulit dibaca",
  "polish.contrast.warnBody": "{rows} pada panel di atas latar ini.",
  "polish.contrast.fix": "Perbaiki kontras",
};

export default id;

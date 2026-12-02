// SLIPSTREAM RIDGE — program penyerahan entri (Node 22, standard library saja).
//
// Tugas program ini sempit dan disengaja: ia TIDAK menjalankan game dan TIDAK me-render ulang
// apa pun. Ia hanya menyerahkan berkas yang sudah jadi di repo ini ke folder output grader:
//   1. menyalin game/ (file statis yang dibuka browser offline) apa adanya,
//   2. menyalin screenshots/ (render nyata dari kode game) apa adanya,
//   3. menulis dossier.json dari kedua folder itu dengan library vendor make.fun.
// Di dalam grader folder output adalah /output; di luar grader, MAKEFUN_OUTPUT_DIR
// menggantikannya, misalnya:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Karena dossier dibangun dari isi output oleh library yang sama yang dipakai scorer,
// byte dossier di sini sama dengan byte yang scorer hitung ulang dari berkas yang sama.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

/** Folder tempat berkas ini berada: akar repo entri, tempat game/ dan screenshots/ tinggal. */
function entryRoot(): string {
  return fileURLToPath(new URL('.', import.meta.url));
}

/** Folder tujuan penyerahan: /output di grader, atau penggantinya dari environment. */
function dropFolder(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  return fromEnv === undefined ? '/output' : fromEnv;
}

/**
 * Batas yang dipakai scorer (reference/gate.json). Hanya text_max_bytes yang membentuk byte
 * dossier; batas lain membuat program ini menolak entri yang scorer juga akan tolak: lebih dari
 * 4 screenshot atau satu screenshot di atas 256 KiB, lebih dari 993 entri di game/ atau total
 * 48 MiB berkas game, atau path di bawah game/ yang lebih dari 1000 byte. Angka 993 memberi
 * ruang bagi screenshots/ dan dossier.json di dalam batas 1000 entri milik /output sendiri.
 */
function scorerCaps(): DossierCaps {
  return {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
}

/**
 * Salin satu pohon folder secara rekursif, tanpa mengubah isinya. Guard: sumber harus ada
 * sebelum penyalinan dimulai, supaya folder yang hilang gagal dengan pesan yang menyebut
 * path-nya, bukan error mentah dari cpSync.
 */
function mirrorTree(source: string, target: string): void {
  if (!existsSync(source)) {
    throw new Error(`main.ts: nothing to hand in: ${source} does not exist`);
  }
  cpSync(source, target, { recursive: true });
}

/**
 * Serahkan entri: buat folder output, salin game/ dan screenshots/ ke dalamnya, lalu tulis
 * dossier.json. Bila buildDossier menolak (DossierError), cetak semua alasan penolakan ke
 * stderr dan tandai proses gagal; error lain diteruskan apa adanya.
 */
function handIn(): void {
  const root = entryRoot();
  const drop = dropFolder();
  const caps = scorerCaps();

  mkdirSync(drop, { recursive: true });
  mirrorTree(join(root, 'game'), join(drop, 'game'));
  mkdirSync(join(drop, 'screenshots'), { recursive: true });
  const shotsSource = join(root, 'screenshots');
  if (existsSync(shotsSource)) mirrorTree(shotsSource, join(drop, 'screenshots'));

  try {
    writeFileSync(join(drop, 'dossier.json'), buildDossier(drop, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier berhenti pada penolakan pertama; laporan di bawah menyebut semuanya.
    // Grader tidak memperlihatkan output run ini, jadi run lokal adalah tempat membacanya.
    console.error(refusalText(drop, 'game', caps, err));
    process.exitCode = 1;
  }
}

handIn();

// ---- laporan penolakan dossier: blok ini sama di setiap main.ts kit game dan app make.fun ----

/** Angka dengan pemisah ribuan en-US, untuk pesan yang dibaca manusia. */
function grouped(value: number): string {
  return value.toLocaleString('en-US');
}

/** Apakah path menunjuk ke direktori (false juga bila path tidak ada). */
function isFolder(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

interface TreeWalk {
  files: { path: string; bytes: number }[];
  folders: string[];
  entries: number;
  deepCounts: Map<string, number>;
  tooLong: string[];
  problems: string[];
}

/**
 * Telusuri pohon di bawah `base` secara rekursif, persis seperti buildDossier menelusurinya:
 * setiap berkas, folder, dan tautan adalah satu entri, dan ukuran berkas dijumlahkan.
 * `rel` adalah path relatif dari akar pohon ('' untuk akar itu sendiri).
 */
function walkTree(base: string, rootName: 'game' | 'app', rel: string, maxPathBytes: number, acc: TreeWalk): void {
  let listing;
  try {
    listing = readdirSync(rel === '' ? base : join(base, rel), { withFileTypes: true });
  } catch {
    acc.problems.push(`dossier: ${rel === '' ? `${rootName}/` : `${rootName}/${rel}/`} cannot be read`);
    return;
  }
  for (const item of listing) {
    const relPath = rel === '' ? item.name : `${rel}/${item.name}`;
    const pathBytes = Buffer.byteLength(relPath);
    if (pathBytes > maxPathBytes) {
      acc.tooLong.push(`dossier cap: ${rootName}/${relPath} is a path of ${grouped(pathBytes)} bytes (max ${grouped(maxPathBytes)})`);
    }
    acc.entries++;
    const stat = lstatSync(join(base, relPath));
    if (stat.isDirectory()) {
      acc.folders.push(relPath);
      walkTree(base, rootName, relPath, maxPathBytes, acc);
    } else if (stat.isFile()) {
      acc.files.push({ path: relPath, bytes: stat.size });
    } else {
      acc.problems.push(`dossier: ${rootName}/${relPath} is a symbolic link or special file (${rootName}/ holds plain files and directories only)`);
    }
    // Entri di bawah folder tingkat atas dihitung per folder teratas, untuk menyebut
    // dari mana jumlah entri yang melewati batas berasal.
    if (rel !== '') {
      const top = relPath.split('/')[0]!;
      acc.deepCounts.set(top, (acc.deepCounts.get(top) ?? 0) + 1);
    }
  }
}

/** Semua masalah pada pohon game/app di dalam folder output, satu baris per masalah. */
function treeProblems(drop: string, rootName: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const capOf = (key: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${rootName}_${key}`];
  const maxEntries = capOf('max_files') ?? Infinity;
  const maxTreeBytes = capOf('max_bytes') ?? Infinity;
  const maxPathBytes = capOf('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  const treeDir = join(drop, rootName);

  if (!isFolder(treeDir)) {
    found.push(`dossier: ${rootName}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
    return found;
  }

  const walk: TreeWalk = { files: [], folders: [], entries: 0, deepCounts: new Map(), tooLong: [], problems: [] };
  walkTree(treeDir, rootName, '', maxPathBytes, walk);
  found.push(...walk.problems);
  found.push(...walk.tooLong.slice(0, 5));
  if (walk.tooLong.length > 5) {
    found.push(`dossier cap: ... and ${grouped(walk.tooLong.length - 5)} more paths under ${rootName}/ over ${grouped(maxPathBytes)} bytes`);
  }
  if (walk.entries > maxEntries) {
    const busiest = [...walk.deepCounts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([top, count]) => `${rootName}/${top}/ (${grouped(count)})`);
    found.push(
      `dossier cap: ${rootName}/ has ${grouped(walk.entries)} files and directories (max ${grouped(maxEntries)})${busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''}`,
    );
  }
  const totalBytes = walk.files.reduce((sum, f) => sum + f.bytes, 0);
  if (totalBytes > maxTreeBytes) {
    const biggest = [...walk.files]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 3)
      .map((f) => `${rootName}/${f.path} (${grouped(f.bytes)} bytes)`);
    found.push(`dossier cap: ${rootName}/'s files come to ${grouped(totalBytes)} bytes (max ${grouped(maxTreeBytes)}); the largest: ${biggest.join(', ')}`);
  }
  const index = walk.files.find((f) => f.path === 'index.html');
  if (walk.folders.includes('index.html')) {
    found.push(`dossier: ${rootName}/index.html is a directory, not the page`);
  } else if (index === undefined) {
    found.push(`dossier: ${rootName}/index.html is missing (the page a browser opens, at ${rootName}/'s root)`);
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: ${rootName}/index.html is ${grouped(index.bytes)} bytes (max ${grouped(INDEX_HTML_MAX_BYTES)})`);
  }
  return found;
}

/** Semua masalah pada screenshots/ di dalam folder output, satu baris per masalah. */
function screenshotProblems(drop: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const shotsDir = join(drop, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isFolder(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return found;
  }
  let names: string[];
  try {
    names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('dossier: screenshots/ cannot be read');
    return found;
  }
  if (names.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (names.length > maxShots) {
    found.push(`dossier cap: screenshots/ has ${grouped(names.length)} files (max ${grouped(maxShots)}): ${names.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(path).size;
    if (size > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} is ${grouped(size)} bytes (max ${grouped(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const looksPng = head.equals(pngMagic);
    const looksJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!looksPng && !looksJpeg) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
  return found;
}

/**
 * Setiap penolakan yang akan dilakukan buildDossier terhadap folder output, satu baris per
 * penolakan, padahal buildDossier sendiri berhenti pada yang pertama: batas yang dilewati
 * (`dossier cap:`) beserta path dan ukuran terukurnya, atau aturan lain yang dilanggar
 * berkas (`dossier:`). Hanya daftar isi folder dan 8 byte pertama tiap screenshot yang dibaca.
 */
function collectRefusals(drop: string, rootName: 'game' | 'app', caps: DossierCaps): string[] {
  return [...treeProblems(drop, rootName, caps), ...screenshotProblems(drop, caps)];
}

/** Teks yang dicetak ke stderr saat buildDossier menolak: semua penolakan, lalu kata-kata buildDossier sendiri. */
function refusalText(drop: string, rootName: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = collectRefusals(drop, rootName, caps);
  } catch {
    // Berkas yang hilang di tengah penelusuran: kata-kata buildDossier di bawah tetap menyebut penolakannya.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const reasons = found.length === 1 ? '1 reason' : `${found.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${reasons}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

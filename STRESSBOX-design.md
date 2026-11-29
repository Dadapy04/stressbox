# STRESSBOX — Design Doc Final
### Bounty: make.fun — "Make the best physics sandbox game"
### Target submit: **Senin, 30 Nov 2026, 09:00 WIB** (batas keras 10:00 WIB)

> Dokumen ini adalah **spesifikasi desain**, bukan kode final. Semua kode final ditulis ulang dari nol
> di sesi yang direkam (aturan authorship make.fun). Dokumen ini harus bisa diikuti tanpa menebak:
> setiap angka, warna, urutan fase, dan isi screenshot ditetapkan di sini.

**Isi dokumen:**
[0. Ringkasan keputusan](#0-ringkasan-keputusan-baca-ini-dulu) ·
[1. Konsep & alasan menang](#1-konsep-yang-dipilih--alasan-menang) ·
[2. Fisika & tools wajib](#2-spesifikasi-fisika--toolsbuild-menu-wajib) ·
[3. Rencana 4 screenshot](#3-rencana-4-screenshot-inti-dari-kemenangan) ·
[4. Arsitektur & langkah implementasi](#4-arsitektur-file--langkah-implementasi) ·
[5. Yang bikin kalah](#5-yang-bikin-kalah--daftar-larangan) ·
[6. Checklist submit](#6-checklist-submit-30-nov-2026-sebelum-0900-wib)

---

## 0. Ringkasan keputusan (baca ini dulu)

| Keputusan | Nilai |
|---|---|
| Nama game | **STRESSBOX** — *a structural stress sandbox* |
| Genre | Sandbox fisika 2D rigid-body, konstruksi + kehancuran, tanpa level/tanpa skor |
| Teknologi | Canvas2D + TypeScript, **engine fisika ditulis sendiri** (nol dependency, nol aset biner) |
| Build | `tsc --module none --outFile game/js/game.js` → satu file classic script, jalan dari `file://` |
| Entry | `main.ts` = static server Node 22 (hanya builtin, sintaks erasable) |
| Screenshot | 4 buah, 1600×1000 CSS / 3200×2000 PNG, diambil lewat **capture mode deterministik** di dalam game |
| Signature visual | Balok **menyala sesuai beban** (hijau → amber → merah), garis beban beranimasi, debu/spark saat patah |
| Target performa | 250 body + 150 joint, sim ≤ 5 ms, render ≤ 6 ms, 60 fps di laptop biasa |

**Pitch satu kalimat:** *Bangun rig dari balok, roda, kabel, pendorong; nyalakan simulasi; lihat beban
mengalir sebagai cahaya — lalu runtuhkan dengan bandul, batu, atau meriam.*

---

## 1. Konsep yang dipilih & alasan menang

### 1.1 Kenapa STRESSBOX

Juri AI **tidak memainkan game**. Ia melihat 4 screenshot + outline source, lalu membandingkan dua game
dalam satu pairing, berulang sampai terbentuk win rate. Artinya pemenang bukan yang paling dalam, tapi
yang **paling jelas membuktikan dirinya dalam 4 bingkai diam dan satu daftar nama file**.

STRESSBOX menang karena tiga hal yang semuanya terbaca dari still:

1. **Bingkai yang hidup tanpa video.** Warna beban, garis muat beranimasi, jejak hantu (ghost trail),
   debu, spark, dan angka di HUD membuat satu frame diam terlihat "sedang berjalan". Kompetitor yang
   screenshot-nya cuma kotak abu-abu di grid abu-abu akan kalah di meta ini.
2. **Signature visual yang tidak bisa ditiru dengan mudah.** *Stress coloring* — balok berubah warna
   menurut rasio beban terhadap kekuatan material — hanya mungkin kalau constraint joint menyimpan
   impuls. Ini bukti kedalaman fisika yang langsung terbaca, bahkan di thumbnail 400 px.
3. **Outline source yang terbaca "engine asli".** Nama file seperti `physics/solver.ts`,
   `physics/manifold.ts`, `physics/joints.ts`, `sim/stress.ts`, `scenarios/crane.ts` memberi juri
   bukti bahwa ini engine buatan sendiri, bukan `matter.js` yang di-`import`. Itu menang di kriteria
   **original + technical depth** sekaligus.

### 1.2 Konsep yang ditolak (dan alasannya)

| Konsep | Kenapa ditolak |
|---|---|
| *Falling-sand / powder paint* (seperti Sandspiel) | Paling banyak pesaingnya di bounty "sandbox", langsung terbaca "tiruan", dan toolbar build keyboard+mouse tidak jadi pusat. Menang cepat, kalah di originalitas. |
| *Ragdoll launcher* (ala People Playground / Happy Wheels) | Derivatif, gampang terbaca gore, dan fisika-nya cuma satu: impuls. Tidak ada cerita "sandbox lengkap". |
| *Stacking boxes* dengan matter.js | Teknis kelihatan malas (library di outline), dan tidak ada satu fitur pun yang khas. |
| *3D physics sandbox* (three.js/rapier) | Butuh library besar, sering butuh network/wasm di `file://`, dan 3D buatan sendiri dengan solver 3D stabil itu 4–5× kerjaan. Screenshot 3D amatir kalah cantik dari 2D vector yang rapi. |
| *Poly-Bridge-style puzzle* | Itu **puzzle**, bukan sandbox, dan mirip game komersial (Poly Bridge / Besiege) → risiko "tiruan" tinggi. |

### 1.3 Pembeda orisinalitas (tulis ini di `game/README.md`)

> **Ini bukan bridge-builder dan bukan game teka-teki.** Tidak ada level, tidak ada budget, tidak ada
> skor. Ini laboratorium rig bebas: semua bagian bisa disentuh, semua sambungan bisa patah, dan setiap
> balok menampilkan beban yang ia tanggung. Tidak ada manusia, tidak ada ragdoll, tidak ada senjata
> yang diarahkan ke karakter — kehancurannya struktural dan industrial.

---

## 2. Spesifikasi fisika & tools/build menu (WAJIB)

### 2.1 Konstanta engine (jangan dikira-kira, pakai angka ini)

```
Dunia: y-up, meter. Gravity default = -9.81 m/s² (slider 0..25).
1 m = 48 px pada zoom 1.0.  Snap grid = 0.25 m.
DT = 1/120 s.  Accumulator, maks 5 langkah per frame (spiral-of-death guard).
VEL_ITER = 8    POS_ITER = 3
BAUMGARTE = 0.2   POS_SLOP = 0.005 m   RESTITUTION_THRESHOLD = 1.0 m/s
SLEEP_LIN = 0.06 m/s   SLEEP_ANG = 0.08 rad/s   SLEEP_TIME = 0.5 s
Broadphase = spatial hash, sel 1.0 m.  Manifold maks 2 titik (poly-poly), 1 (circle-poly/circle-circle).
Warm start cache: key = (idA, idB, featureId) → np, tp × 2 titik.
Friction gabung = sqrt(fA*fB). Restitution gabung = max(rA, rB).
```

### 2.2 Urutan langkah solver (pseudocode acuan)

```
step(dt):
  1. integrateForces: v += (g + Fext/m)*dt ; v *= 1/(1+dt*linDamp) ; w sama
  2. broadphase → pasangan AABB; narrowphase → manifold (SAT + clipping), pakai ulang cache warm start
  3. for i in 0..VEL_ITER:  solveContacts()  ;  solveJoints()
       (velocity constraint + bias Baumgarte, restitution dihitung sekali di awal)
  4. integratePositions: x += v*dt ; angle += w*dt
  5. for i in 0..POS_ITER: positionProjection()  // pseudo-velocity, hanya posisi
  6. sleep/wake bookkeeping (island-based)
  7. stress.update(dt) → event fracture
  8. hash.update() setiap 60 tick (uji determinisme)
```

### 2.3 Body & bentuk

- Tipe: `static` | `dynamic`. Static punya `invMass = invI = 0`.
- Bentuk: `circle{r}`, `polygon{verts ≤ 8, convex}`, dan `cap` (beam = rounded rect yang direpresentasikan
  sebagai polygon 8 titik dengan sudut terpangkas 0.06 m — bukan capsule, supaya SAT tetap sederhana).
- Massa & inersia dihitung dari **densitas area** material (kg/m²) × luas, bukan diisi manual.
- Field per body: `pos, angle, vel, angVel, prevPos, prevAngle` (prev* dipakai untuk ghost trail & CCD-lite).

### 2.4 Material (tabel wajib — dipakai untuk warna, berat, dan patah)

| Material | Densitas (kg/m²) | Kekuatan (kN) | Friction | Restitution | Brittle? | Warna `#` |
|---|---|---|---|---|---|---|
| Steel | 8.0 | 320 | 0.55 | 0.10 | tidak | `#a8bcd4` |
| Wood | 2.5 | 90 | 0.65 | 0.15 | ya (0.90) | `#c89a5e` |
| Cable | 0.6 | 60 (hanya tarik) | 0.30 | 0.05 | ya (0.85) | `#e6d7a4` |
| Rubber | 3.0 | 120 | 0.95 | 0.75 | tidak | `#6f8296` |
| Concrete | 10.0 | 40 | 0.70 | 0.05 | ya (0.60) | `#8d95a3` |

**Beam default:** tebal 0.22 m, panjang = hasil drag, kedua ujungnya otomatis dibuat joint `weld`
ke body yang ter-snap. Balok duduk di lapisan render **di atas** body biasa (digambar sebagai batang
dengan bevel 2 px), tapi secara fisika tetap rigid body poligon.

### 2.5 Joint (semua breakable lewat ambang impuls)

| Joint | DOF | Dipakai untuk |
|---|---|---|
| `weld` | 3 (2 titik + sudut) | sambungan kaku balok, rangka |
| `pin` / revolute | 2 | engsel, sendi katapel, roda |
| `rod` | 1 (jarak rigid) | truss, rangka kaku ringan |
| `spring` | 1 (soft, k, c) | suspensi, piston, trampolin |
| `rope` | 1 (hanya tarik, `L ≤ Lmax`) | kabel, tali bandul |
| `motor` | angular, target ω, torsi maks | roda penggerak |

Setiap joint: `maxImpulse` (dari kekuatan material × luas penampang), `impulseAvg` (EMA α=0.2),
`ratio = impulseAvg/dt / maxImpulse`.

**Aturan patah:** `ratio > 1.0` selama **0.06 s** (atau `> brittleFactor` untuk material getas) →
joint dihapus, 2 event: `flashCross` di titik putus (umur 1.2 s) + 6–10 partikel spark/chip.

### 2.6 Model beban (fitur signature)

- Warna balok = ramp `ratio`: `0.0 #3ddc97` → `0.6 #ffd166` → `0.85 #ff8a3d` → `≥1.0 #ff2f5e`.
- Balok dengan `ratio > 0.15` mendapat **garis beban beranimasi**: dash 0.35 m yang bergerak dari ujung
  ke ujung dengan kecepatan `0.6 + 2.4*ratio` m/s. Ini yang membuat still terlihat "hidup".
- Glow: gambar stroke 8 px alpha 0.10 + stroke 3 px alpha 0.35 + garis inti 1.5 px penuh. (Jangan pakai
  `shadowBlur` — lambat.)

### 2.7 Toys / alat uji (semua di toolbar kanan "TEST")

- **Wrecking ball**: bandul 400 kg yang bisa diseret mouse, dilepas → ayunan. Kabel `rope`.
- **Boulder drop**: klik → bola 200 kg jatuh dari kursor.
- **Cannon**: klik-tahan untuk arah + power, lepas → bola 60 kg dengan kecepatan 8–40 m/s.
- **Wind gust**: dorongan horizontal transien 0.4 s pada semua body (tombol tahan).
- **Quake**: ground diberi sinusoid horizontal (A = 0.12 m, f = 3 Hz) selama 2 s.
- **Gravity slider**: 0..25 m/s², ditampilkan di HUD.
- **Slow-mo**: `SPACE` = 0.25×; **step**: `.` = maju 1 tick; **pause**: `P`.

### 2.8 Tools build (toolbar kiri-bawah, 10 tombol, `1`–`0`)

| # | Tool | Interaksi mouse | Detail |
|---|---|---|---|
| 1 | **Beam** | drag A→B | snap grid 0.25 m + snap anchor (≤0.30 m) ke body lain; preview garis putus-putus + anchordot menyala; readout: `panjang · sudut · massa · kekuatan` |
| 2 | **Plate** | drag rect | static/dynamic toggle `Tab` |
| 3 | **Wheel+Motor** | klik | scroll = radius (0.2–0.8 m), `R` = balik arah, slider torsi 0..800 N·m |
| 4 | **Thruster** | klik+drag arah | power 0..3000 N, api berkedip |
| 5 | **Ballast** | klik | bola berat 100/200/400 kg (scroll) yang otomatis weld ke body di bawahnya |
| 6 | **Rope** | drag A→B | sag, hanya tarik |
| 7 | **Spring** | drag A→B | k = 200..4000 N/m, `[` `]` atur |
| 8 | **Weld / Grab** | drag / klik-tahan | weld: satukan 2 body; grab: pegas ke kursor, lepas = lempar |
| 9 | **Eraser** | klik / drag | hapus body + joint-nya |
| 0 | **Parts palette** | klik tile | domino, ramp, seesaw, catapult, crate stack, plank (masing-masing 3–8 body + joint) |

Material: `SHIFT+1..5` atau `M` cycle. Undo/redo: `Z`/`Y` (command stack, 200 langkah).
`X` hapus semua dynamic, `F` fit kamera, `H` photo mode (sembunyikan gizmo, sisakan HUD),
`Cmd/Ctrl+S` simpan rig (JSON di textarea), `L` load.

### 2.9 Determinisme (wajib, ini yang menyelamatkan screenshot)

- Tidak ada `Math.random` di luar `SB.rng` (mulberry32, seed 1337, di-reset per skenario).
- Fixed dt, iterasi array (bukan `Set`/`Map`), urutan pembuatan body deterministik.
- `SB.World.hash()` = FNV-1a atas posisi yang dibulatkan 1e-4, dicetak tiap 60 tick di console.
- Uji: jalankan skenario yang sama 2×, hash di tick 600 harus identik. **Tulis hasil tes ini ke README**
  — juri membaca outline source dan ini sinyal kualitas yang murah.

### 2.10 HUD (wajib, ini bukti "game lengkap" di still)

- Kiri-atas: chip `STRESSBOX` + nama skenario + `t=…s`.
- Kanan-atas: panel statistik mono — `BODIES`, `JOINTS`, `CONTACTS`, `SIM ms`, `PEAK LOAD ×`, `FAILED`.
- Bawah: toolbar 10 ikon (glyph vector digambar di canvas, 1.5 px stroke) + label + nomor.
- Bawah-toolbar: strip material 5 swatch, dan baris hint keyboard.
- Kanan-bawah: chip status dinamis (`AIRBORNE`, `SIM READY`, `YIELDING 3`, `COLLAPSE`).
- Semua teks minimal **14 px** pada kanvas 1600 px lebar (juri mungkin memperkecil gambar).

### 2.11 Art direction (tentukan sekali, jangan diubah di akhir)

```
BG: radial gradient #0b1220 → #070b14
Grid minor rgba(110,160,255,.07) tiap 0.5 m ; major rgba(110,160,255,.14) tiap 2.5 m
Ground: fill #101a2b, garis atas 2 px #2b3d5c, hatch rgba(255,255,255,.04)
Accent: amber #ffb347 · cyan #5ad2ff · gagal #ff3d7f · aman #3ddc97
Teks: #e8eef8 ; sekunder rgba(232,238,248,.55)
Font: label `700 13px ui-sans-serif…` uppercase + letter-spacing .08em ;
      angka `500 14px ui-monospace, "SF Mono", Menlo, monospace` (nol aset font, sistem saja)
Body: fill = warna material 0.85 alpha, garis 1.5 px versi 1.35× lebih terang, bevel atas 2 px putih 0.12.
Wheel: hub lingkaran + 6 jari (berputar mengikuti `angle`) + cincin tipis cyan.
Particles: pool 800 — dust (lingkaran lembut, abu-cokelat), spark (garis additive 0.2 s),
           chip (polygon kecil = serpihan balok), smoke.
Ghost trail: ring buffer 12 transform / 33 ms untuk body dengan kecepatan > 3 m/s, alpha 0.05.
Screen shake: 4 px, decay 250 ms saat fracture.
```

---

## 3. Rencana 4 screenshot (inti dari kemenangan)

**Format:** 4 PNG. Kanvas CSS 1600×1000, `devicePixelRatio` dipaksa **2** → backing 3200×2000.
Simpan PNG 3200×2000; bila form submit membatasi ukuran, submit versi 1600×1000 hasil downscale
sekali (high-quality resample) — **jangan pernah mengedit isi gambar**. Tanpa kursor, tanpa garis debug.

Keempat bingkai harus **berbeda sistem**, bukan empat variasi satu adegan. Pemetaan ke requirement:

| File | Requirement | Status yang ditampilkan |
|---|---|---|
| `screenshots/01-ramp-jump.png` | (1) scene part yang dibangun **sedang bergerak** | bergerak |
| `screenshots/02-cantilever-collapse.png` | (2) struktur **runtuh** | hancur |
| `screenshots/03-the-editor.png` | (3) **toolbar build/spawn** | membangun |
| `screenshots/04-the-machine.png` | (4) **hasil konstruksi pemain** | selesai |

### Screenshot 1 — "RAMP JUMP" (bergerak)
- Skenario `ramp`, `t = 1.85 s`, timescale 0.35×, kamera `(14.0, 5.5)` zoom `0.90`, lalu pause.
- Isi: ramp 3 balok steel + 2 plate; buggy buatan pemain (chassis = 3 balok + 1 plate), 4 roda motor
  radius 0.35 m. Buggy **di udara**, keempat roda lepas dari ramp, hidung naik 12°, `SPEED 13.8 m/s`.
- Cue gerak: 7 ghost trail buggy (alpha 0.06, jarak 40 ms), 40 partikel debu di ujung ramp, roda
  berputar (jari roda terlihat blur oleh 2 ghost arc), ground shadow di bawah buggy yang terpisah.
- HUD: `RAMP JUMP · t=1.85s` | `BODIES 62 · JOINTS 41 · CONTACTS 38` | chip `AIRBORNE` | `SPEED 13.8 m/s`.
- Toolbar tampil ringkas di bawah (tetap ada — mengingatkan ini editor, bukan animasi).

### Screenshot 2 — "CANTILEVER COLLAPSE" (runtuh) ← gambar terkuat
- Skenario `crane`, `t = 2.40 s`, timescale 1×, kamera `(0, 6.0)` zoom `0.75`, pause.
- Isi: jembatan truss 24 m (chord atas + chord bawah + 12 diagonal, steel), 3 boulder 200 kg jatuh di
  tengah bentang. Segmen tengah **sudah putus dan sedang jatuh**: 9 potong balok berputar, 4 joint
  merah (`ratio 1.31–1.42`), 5 amber. Dua `flashCross` magenta di titik putus, 18 spark, plume debu
  dari tanah.
- Komposisi: garis gagal di kuadran kiri-tengah; sisa jembatan masih utuh di kanan → kontras
  "sebelum/sesudah" dalam satu bingkai.
- HUD: `PEAK LOAD 1.42×` | `FAILED JOINTS 4` | `DEBRIS 9` | `CONTACTS 118` | chip `COLLAPSE`.

### Screenshot 3 — "THE EDITOR" (toolbar build/spawn)
- Skenario `sandbox` pada `t = 0` (pause), kamera `(8.0, 4.0)` zoom `1.00`.
- Isi: **UI penuh** — toolbar 10 tool dengan tool **1 (Beam)** aktif dan tersorot; strip material 5
  swatch dengan Steel terpilih; **parts palette terbuka** berisi 6 tile dengan thumbnail vector
  (domino, ramp, seesaw, catapult, crate stack, plank).
- Di kanvas: tower setengah jadi (5 balok) + 2 crate + 1 roda terpasang; **drag beam sedang berjalan**:
  garis putus-putus dari tower ke tanah, dua anchordot menyala, dan chip readout dekat kursor:
  `4.25 m · 0° · 2.4 t · 310 kN`.
- Baris hint terlihat: `1–0 tools · SHIFT+1–5 material · SPACE slow-mo · . step · H photo`.
- **Jangan ada bayangan kursor palsu/UI palsu** — semua elemen harus nyata dari game.

### Screenshot 4 — "THE MACHINE" (hasil konstruksi)
- Skenario `machine` (Rube-Goldberg 3 tahap), `t = 0.15 s`, kamera zoom `0.55` supaya seluruh rig masuk.
- Isi: gantry tower + rope + hook menggantung wrecking ball, catapult, ladang 18 domino, buggy di atas
  ramp, menara crate 8 tingkat — **semua utuh**, beban hijau/amber-hijau.
- Cue gerak kecil: bandul baru dilepas (`t=0.15`) dengan 4 ghost trail → terlihat hidup, bukan T-pose.
- HUD: `RIG #04 · GHOST GANTRY` | `BODIES 214 · JOINTS 137` | chip `ALL MEMBERS NOMINAL` | `3 STAGES ARMED`.
- Ini juga gambar hero kalau butuh satu thumbnail.

### 3.1 Cara mengambil screenshot (deterministik, tanpa alat luar)
Modul `ui/capture.ts`:
- URL: `game/index.html?scene=<nama>&t=<detik>&shot=1` → load skenario, step sampai
  `tick = round(t*120)`, pause, set kamera dari deklarasi skenario, sembunyikan gizmo & kursor,
  render satu frame, tampilkan badge `FRAME LOCKED t=1.85`.
- `&dl=1` → `canvas.toBlob()` → auto-download `<namafile>.png` (bekerja juga di `file://`).
- Shortcut di dalam game: `Shift+C` = capture frame saat ini (untuk shot 3 & 4 yang butuh UI nyata).
- Fallback headless (opsional, kalau Chrome tersedia): 
  `chrome --headless=new --window-size=1600,1000 --screenshot=01.png "file:///…/game/index.html?scene=ramp&t=1.85&shot=1"`.
- Simpan daftar URL capture ke `game/README.md` supaya siapa pun bisa reproduksi.

### 3.2 QA screenshot (cek sebelum submit)
- [ ] 4 file berbeda status (bergerak / hancur / membangun / selesai) — bukan 4 variasi.
- [ ] Teks HUD terbaca saat gambar diperkecil 50%.
- [ ] Tiap gambar punya ≥ 3 angka di HUD (bukti simulasi, bukan ilustrasi).
- [ ] Tidak ada ruang mati > 40%; subjek menyentuh minimal 2 dari 4 garis sepertiga.
- [ ] Tidak ada artefak: garis debug, body nyangkut di grid, teks terpotong, sprite kosong.
- [ ] Ukuran file ≤ 1.5 MB masing-masing.

---

## 4. Arsitektur file & langkah implementasi

### 4.1 Pohon file (dikirim persis seperti ini)

```
main.ts                     # Node 22: static server tanpa dependency (hanya node:*)
README.md                   # cara jalan, kontrol, ringkasan arsitektur, hasil uji determinisme
tsconfig.json               # module none, target es2020, outFile game/js/game.js
game/
  index.html                # <script src="js/game.js" defer></script>  (classic script, BUKAN module)
  css/style.css             # reset + layout kanvas full-viewport, letterbox 16:10
  js/game.js                # hasil build tsc (di-commit agar game jalan tanpa tooling)
  README.md                 # kontrol + daftar URL capture + arsitektur
  src/
    boot.ts                 # entry: kanvas, DPR, loop, wiring, header komentar panjang
    core/math2d.ts          # vec2, mat2, rotasi, clamp, lerp, aabb, ray
    core/rng.ts             # mulberry32 (seed 1337), reset per skenario
    core/loop.ts            # accumulator fixed-step, timescale, pause, single-step
    core/pool.ts            # object pool partikel & manifold (nol alokasi di loop)
    core/command.ts         # command stack undo/redo (add/remove body & joint)
    physics/body.ts         # body, shape, massa/inersia dari densitas
    physics/world.ts        # step(), broadphase hash, island, sleep, hash()
    physics/manifold.ts     # contact point, feature id, warm-start cache
    physics/collide_circle.ts
    physics/collide_poly.ts # SAT + reference/incident clipping
    physics/solver.ts       # sequential impulse, bias, friction cone, NGS projection
    physics/joints.ts       # weld/pin/rod/spring/rope/motor + break limit
    physics/materials.ts    # tabel material + ramp warna beban
    build/editor.ts         # state machine tool, preview drag, snapping
    build/tools.ts          # 10 tool: beam/plate/wheel/thruster/ballast/rope/spring/weld/erase/parts
    build/parts.ts          # prefab: domino, ramp, seesaw, catapult, crate stack, plank
    build/history.ts        # undo/redo + save/load rig JSON
    sim/stress.ts           # EMA impuls → rasio beban → fracture event
    sim/toys.ts             # wrecking ball, boulder, cannon, wind, quake, gravity
    sim/fx.ts               # partikel, ghost trail, spark, flashCross, screen shake
    render/theme.ts         # SEMUA warna & skala tipe di satu file
    render/camera.ts        # pan/zoom/fit, world↔screen
    render/canvas.ts        # DPR, resize, layer, batching
    render/draw.ts          # body/beam/wheel/thruster/rope, glow beban
    render/icons.ts         # 10 glyph vector (stroke 1.5 px)
    render/hud.ts           # toolbar, panel statistik, hint, chip status
    ui/input.ts             # mouse/keyboard state + keymap
    ui/capture.ts           # ?scene=&t=&shot=&dl= deterministik
    scenarios/index.ts      # registry
    scenarios/sandbox.ts
    scenarios/ramp.ts
    scenarios/crane.ts
    scenarios/machine.ts
screenshots/
  01-ramp-jump.png  02-cantilever-collapse.png  03-the-editor.png  04-the-machine.png
```

**Catatan modul `main.ts`** (asumsi yang harus ditulis di README): `main.ts` adalah *host*, bukan game.
Ia hanya `http.createServer` yang menyajikan folder `game/` di `http://localhost:8080` dan mencetak
instruksi. Aturan keras: **hanya `node:*`, tanpa dependency, tanpa enum/namespace/parameter-property**
(semua sintaks harus *erasable*) supaya jalan di Node 22 via `--experimental-strip-types` maupun `tsx`.
Game sendiri **tidak bergantung** pada `main.ts` — membuka `game/index.html` dari disk harus jalan.

**Alasan `namespace SB` + `--outFile` (bukan ESM):** `file://` memblokir `type="module"` (CORS), dan
kita butuh "offline dari file statis". Satu classic script = aman di `file://`, di server, dan di
headless. Tulis alasan ini sebagai komentar di `boot.ts` — juri membaca source.

### 4.2 Fase implementasi (urut, dengan gerbang verifikasi)

| Fase | Isi | Verifikasi (gerbang, jangan lanjut kalau gagal) | ± menit |
|---|---|---|---|
| **P0** | `index.html`, `boot.ts`, `loop.ts`, `math2d`, `rng`, `camera`, `theme`, grid + ground | kanvas 1600×1000 letterbox, grid tajam, pan/zoom mulus, 60 fps kosong | 45 |
| **P1** | `body`, `world`, broadphase, circle/poly collide, `manifold`, `solver` | **Tes tumpukan:** 12 crate 0.5 m bertumpuk diam 10 s, drift < 1 cm, tidak ada jitter > 0.05 m/s | 90 |
| **P2** | `joints` (6 tipe) + motor + break limit | **Tes roda:** roda motor di tanah mencapai 6 m/s ±5%. **Tes truss:** rangka rod menahan 200 kg tanpa patah | 60 |
| **P3** | `editor`, `tools` (10), `parts`, `history` + semua keymap | **Tes loop:** taruh 6 balok pakai mouse, undo 6, redo 6, save JSON, reload → hash body identik | 60 |
| **P4** | `stress`, `fx`, `toys` | **Tes patah:** jembatan + 3×200 kg → ≥3 joint patah di t=1.5–3.0 s; tanpa beban → 0 patah dalam 10 s | 45 |
| **P5** | `hud`, `icons` | toolbar 10 tool + panel statistik + hint; semua teks ≥14 px & terbaca di 50% | 45 |
| **P6** | `scenarios` × 4 + kamera & `t` per skenario | tiap skenario bisa diload via URL, `t` terekam, hasil visual layak | 45 |
| **P7** | `capture`, `main.ts`, `README` | 4 PNG keluar dengan nama benar, dua kali capture → piksel sama (±AA) | 30 |
| **P8** | QA screenshot, fix komposisi, submit | checklist §3.2 lulus, submit ≥12 jam sebelum deadline | 30 |

Total ± 7½ jam kerja agen + buffer. **Garis potong darurat:** kalau waktu < 50%, buang save/load JSON,
buang sound, buang water/fluid, sederhanakan parts palette ke 4 tile. **Yang tidak boleh dibuang:**
stress coloring, 10 tool inti, 4 skenario, capture mode, HUD.

### 4.3 Stretch (hanya kalau P0–P8 sudah selesai dan ada >1 jam sisa)
1. **Air dangkal** (800 partikel position-based + buoyancy pada polygon) → skenario ke-5, screenshot
   bonus. Cantik, tapi jangan dikerjakan sebelum 4 screenshot wajib terkunci.
2. **Sound**: WebAudio prosedural (thud, crack, hiss) — 60 baris, tanpa file. Juri tidak mendengar,
   jadi ini prioritas paling bawah.

### 4.4 Tes penerimaan (tulis hasilnya di `game/README.md`)
1. Tumpukan 12 crate stabil (drift < 1 cm / 10 s).
2. Roda motor 6 m/s ±5%.
3. Determinisme: skenario `crane` 2×, hash tick 600 identik.
4. Ambang patah jembatan sesuai §4.2 P4.
5. Undo/redo 6 langkah + save/load identik.
6. Perf: 200 body + 150 joint → sim ≤ 6 ms, render ≤ 6 ms.
7. Smoke test `file://`: buka `game/index.html` dari disk, console bersih.
8. Reproduksi screenshot: URL yang sama 2× → piksel sama.

---

## 5. Yang bikin kalah — daftar larangan

**Fatal (langsung kalah):**
1. **ESM + `file://`** → layar kosong. Pakai classic script hasil `--outFile`. Ini penyebab kegagalan
   paling umum untuk game "static offline".
2. **Dependency dari CDN / `import` library fisika** → melanggar offline dan menghapus klaim orisinalitas.
3. **Kode dari sesi lain / repo lain / dokumen ini ditempel** → melanggar aturan authorship.
   Semua kode diketik di sesi yang direkam; simpan transcript; narasikan keputusan.
4. **Screenshot palsu** (mockup Figma, edit manual, render terpisah) → harus capture dari game berjalan.
5. **Canvas fullscreen tanpa UI yang terlihat** → requirement (3) gagal, juri tidak tahu ini sandbox.
6. **Screenshot tanpa gerak** (grid kosong, scene diam, tanpa debu/trail) → kalah di meta "stills saja".

**Hampir fatal (menurunkan win rate banyak):**
7. Tiruan yang dikenali: falling-sand powder, ragdoll/manusia, stickman, blood, senjata ke karakter.
8. Puzzle bertingkat + budget + skor (terbaca "Poly Bridge clone").
9. 3D setengah jadi.
10. Terlalu banyak sistem setengah jadi (fluid + 3D + AI + sound) sampai tidak ada satu pun yang rapi.
11. `Math.random` / `Date.now` di dalam sim → screenshot tidak bisa direproduksi, buang waktu build.
12. `shadowBlur` per body, 1000 body, alokasi objek di loop → frame drop di mesin juri → screenshot blur/janky.
13. Teks HUD < 12 px → hilang saat diperkecil.
14. README menjanjikan fitur yang tidak ada di screenshot.
15. Mouse-only atau keyboard-only. Requirement menyebut **keyboard + mouse**; tunjukkan keduanya di shot 3.
16. Aset biner besar / web font / audio autoplay yang diblokir browser.
17. Empat screenshot yang isinya mirip semua.
18. Menganggap juri bisa memainkan game — ia tidak bisa. Jika tidak terlihat di gambar atau terbaca di
    outline source, fitur itu **tidak ada** bagi penilaian.

**Waktu:**
19. Mengerjakan polish sebelum P1/P2 lulus → engine bergetar, semua screenshot jelek.
20. Submit di menit terakhir (deadline 30 Nov 2026 10:00 WIB = 03:00 UTC). Target kirim 09:00 WIB.

---

## 6. Checklist submit (30 Nov 2026, sebelum 09:00 WIB)

- [ ] `main.ts` jalan di Node 22 (`node --experimental-strip-types main.ts`) dan menyajikan game.
- [ ] `game/index.html` jalan saat dibuka langsung dari disk (tanpa server, console bersih).
- [ ] `game/js/game.js` di-commit dan sinkron dengan `game/src/**`.
- [ ] 4 PNG di `screenshots/` dengan nama persis seperti §3, isi sesuai rencana.
- [ ] `game/README.md`: kontrol lengkap, daftar URL capture, arsitektur, hasil 8 tes penerimaan,
      dan paragraf orisinalitas (§1.3).
- [ ] Transcript sesi build tersimpan bersama deliverable.
- [ ] Tidak ada `.env`, kunci, atau file raksasa yang ikut terkirim.
- [ ] Submit + konfirmasi visual bahwa keempat gambar ter-upload dan judul/deskripsi sesuai aturan bounty.

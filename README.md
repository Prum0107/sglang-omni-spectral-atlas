# SGLang-Omni · 3D Spectral Atlas (2026–2027)

Full-bleed interactive **3D WebGL Optical Prism Dispersion Chamber** (Three.js) and **Elemental Spectrum Specimen Cards** for `sgl-project/sglang-omni` contributors.

Inspired in spirit by `@BBuf`'s `sglang-40k-atlas`, built from scratch with an architectural 3D optical spectroscopy metaphor tailored to SGLang-Omni's multimodal pipeline.

## Snapshot (`2026-12-21`)

- **Repository**: `sgl-project/sglang-omni` (`5f15b476`)
- **Stars / Forks**: `2,333★` / `902`
- **First-Parent Commits**: `2,390` (`2026-01-06` → `2026-12-21`)
- **Verified Contributors**: `280` (case-canonicalized via GitHub API, co-authors included, bots excluded)
- **Clean Alive LOC**: `1,653,080` (`Voxt/testdata/`, `Voxt/third_party/`, `sglang_omni/vendor/`, and lockfiles filtered out from footprint metrics)

## 3D Interactive Features

- **Full-Bleed 3D Optical Prism Chamber (`bench3d.js`, Three.js)**:
  - Floating 3D beveled crystal glass prism refracting an incoming white photon beam into **8 luminous volumetric spectral planes** (`656.3 nm H-α Pipeline` through `410.2 nm H-δ Docs`).
  - **280 illuminated 3D quartz crystal spires** rising out of their spectral planes (height & brilliance scaled by real Spectral Index), connected across bands by glowing **3D volumetric harmonic laser arcs**.
  - **Cinematic 3D Camera Choreography**: drag to orbit, scroll to zoom, click any of the 8 bands to swoop in close with floating non-overlapping `@handle` pins, or click any crystal spire to glide directly to it.
  - **Live 3D Formation Morph**: smoothly morph the entire optical chamber in real time between **`PRISM FAN`**, **`INTENSITY`**, and **`3D RING` (360° circular spectrometer)**!
  - **Chronological 3D `DISPERSE` Replay**: panoramic camera sweep with a glowing 3D scanning laser sheet growing each contributor's spire out of its spectral band on the exact day of their first commit.
- **Collapsible Museum-Grade Specimen Card**:
  - Auto-derived element symbol (`Zh`, `Pr`, `Ra`, ...), spectral class (`O / B / A / F / G / K`), interactive Personal Emission Spectrum & 50-week cadence bars, 3D card flip to the 4-axis calibration dossier, direct `?u=<handle>` link, and client-side `1200×1680` HD PNG export.
  - Collapse (`✕`) for unobstructed full-screen 3D flight.
- **Dual Theme, Bilingual & Harmonics**:
  - Switch between **Obsidian Emission Chamber** (dark) and **Archival Paper Absorption Plate** (light), toggle **EN / 中**, and optionally enable Web Audio API optical harmonics (`♪`).

## Run Locally

```bash
python3 -m http.server 8789 --bind 127.0.0.1
# Open http://127.0.0.1:8789/
```

## Refresh Data from Upstream

```bash
git --git-dir=.cache/sglang-omni.git fetch origin main:main
python3 scripts/fetch_github_data.py
python3 scripts/build_spectral_data.py
```

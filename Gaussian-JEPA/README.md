# Gaussian-JEPA project page

This directory serves `https://amazingren.github.io/Gaussian-JEPA/` from the
existing `Amazingren/Amazingren.github.io` repository. Changes are confined to
this project directory; other personal/project pages must remain untouched.

## Version contract

- The page describes the **current probabilistic CVPR manuscript**:
  Gaussian prediction, sharp geo/app targets, a soft last-six-layer target,
  one EMA teacher pass, and beta-NLL with beta 1.
- The existing public arXiv v1 and reference-code repository describe the
  **earlier deterministic version**. Their links, citation and release status
  are identified explicitly. Do not imply that the current model's weights or
  implementation have been released merely because reference code is public.
- The current manuscript is the authority for the page's result snapshot.
  Cross-version differences are expected. Do not substitute historical result
  summaries or earlier best-seed tables for the current paper's values.
- When arXiv and code are updated, update both resource labels and citation
  metadata together. Do not claim conference acceptance.

## Content and assets

`results.json` records the measured data and the manuscript table associated
with each group. The HTML keeps primary results readable without JavaScript;
the interactive chart uses the JSON values. Keep these representations aligned.
The synchronized manuscript snapshot for this update is `a580efc`.

Current assets are in `assets/current/`:

- `framework.webp` and `teaser.webp`: renders of the current standalone figure
  PDFs, **not** figures from the earlier website. No manuscript build is used.
- `uncertainty/*`: actual render/sigma pairs from `fig/sigma_all/`; names retain
  the object identifiers. Colors are normalized per object (5–95% quantiles).
- `completion/main_1..8.webp`: the eight native embedded renders in
  `fig/completion.pdf`, displayed with the PDF's original image transforms.
  In particular the PDF's negative vertical image scale is retained; raw image
  extraction without that transform would show these cases upside down.
- `completion/case_XX_N.webp`: four unchanged native archived images for each
  supplementary case, from `fig/completion_supp/case_XX.pdf`. These archived
  supplementary renders have lower native resolution than the main examples.
- `sigma_calibration.webp`, `glimpse.webp`, `colorbar.webp`: existing measured
  plots and the original color scale, converted for web delivery.
- Institution marks: the official assets documented in the manuscript's
  `fig/affiliations/README.md`; MBZUAI uses its cropped official icon.

The original evidence figures and measurements are unchanged. The live 3D
hero described below adds a fresh single-object display inference from the
paper checkpoint; it does not add a benchmark or change a reported score.
The completion pool is selected for paired gain;
the page identifies this selection and reports all-object aggregate scores.

## Interactions

1. **Covariance encoding:** a clearly labeled single-Gaussian 2D schematic.
   Four proper rotations with corresponding scale permutations preserve
   `Sigma = [[5, 4], [4, 5]]`. Do not interpolate rotation/scale states into
   invalid encodings. This is an explanation, not an experimental render.
2. **Partial retrieval:** five discrete measured missing ratios. The full
   predictor has no recorded 0%-missing result, so display `Not run`, not a
   fabricated value. Encoder and predictor rows use five and three observation
   seeds respectively. Target-space pooling and imagined-token gains are
   reported separately.
3. **Completion cases:** switches among actual main/supplementary examples.
4. **Uncertainty blending:** blends existing registered render/map pairs; it
   neither performs inference nor changes predictions.
5. Method-stage explanations, figure enlargement, clipboard citation, dark
   theme, keyboard controls and reduced-motion support.

## Live 3D hero

`splat-viewer.js` renders all **32,415 original chair Gaussians** with WebGL 2.
It projects their anisotropic covariances, applies a Gaussian alpha kernel and
blends them in back-to-front order. `splat-sort-worker.js` sorts the centers in
a worker so pointer input does not wait on sorting. There is no external 3D
library, CDN or inference service. The binary display asset is 2,074,560 bytes.

- Drag through 360 degrees; pinch on touch devices to zoom. Wheel zoom activates
  after focusing/clicking the canvas so ordinary page scrolling is preserved.
- Asset / Predicted sigma switches appearance on **the same geometry and camera**.
  Predictions are fixed; rotating the camera does not rerun the model.
- Auto rotate / pause, reset, keyboard arrows, plus/minus and zero are supported.
  Space toggles auto rotation. Reduced-motion preferences disable auto rotation.
- Drawing stops when the viewer is offscreen or the tab is hidden. Static
  renders remain available without JavaScript/WebGL, on loading failure and
  while a lost graphics context is restored. These states are labeled honestly.

The 3D map is a **new display export**, not a replay of the old PNG's mask draws.
It uses the exact paper checkpoint `pd6x_o2dual_s0_rcp/ckpt-epoch-300.pth`, SHA256
`bf444b66e1c9e6d17182cef4ee178dea221d06b9fb931daa51bab3ec9d6bb9c8`, obtained from
the project's documented checkpoint backup. All model keys loaded strictly.
The unchanged research model ran on CPU, without training or GPU allocation.

`tools/export_sigma_cpu.py` builds the default 8K-candidate → 1K-FPS → 64-token,
32-neighbor input with explicit CPU FPS/KNN, and uses the existing block sampler
and variance heads. Mask seed 0 takes 12 draws to give every token at least two
hidden observations. The scalar is the mean of geo/app predicted variances,
averaged while hidden, as in the paper's uncertainty-map exporter. Three-nearest
inverse-squared interpolation maps it to the full asset; the same within-object
5–95% normalization colors it. CPU FPS tie ordering and mask draws need not
reproduce the historical CUDA render. This export is not a new calibration run.

`tools/export_viewer_asset.py` validates the raw asset/cache alignment and writes
`assets/current/viewer/chair_0940.bin` plus its format, hashes, camera and full
provenance in `chair_0940.json`. It also accepts an existing trusted paper cache.
The two fallback WebPs in that directory are captures of the same live renderer,
using the same display data and camera. No colors are inferred from a 2D image.
Raw caches and checkpoints must remain outside this public site directory.

The final browser checks cover both color modes preserving the camera, more than
a full drag revolution, zoom, touch pinch, auto/pause, reset, keyboard, WebGL
context loss/restoration, no-WebGL and no-JavaScript fallbacks, dark theme,
reduced motion and 320/390/768/1440px layouts. Numerical export checks cover
finite values, positive covariance, opacity bounds and the checkpoint hash.

The page is self-contained HTML/CSS/JavaScript; there is no build tool,
third-party runtime, analytics or model backend. Serve the repository root
with a local HTTP server and visit `/Gaussian-JEPA/` for review. Verify desktop,
390px mobile, tablet, dark theme and reduced motion before publishing.

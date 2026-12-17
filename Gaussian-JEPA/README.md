# Gaussian-JEPA project page

The hero paper/code links include inline arXiv and GitHub SVG marks from
[Simple Icons](https://github.com/simple-icons/simple-icons), distributed under
CC0. The icon and visible label belong to the same keyboard-accessible link;
the SVGs are decorative for screen readers and require no external icon font.

This directory serves `https://amazingren.github.io/Gaussian-JEPA/` from the
existing `Amazingren/Amazingren.github.io` repository. Changes are confined to
this project directory; other personal/project pages must remain untouched.

## Version contract

- The page describes the **current probabilistic CVPR manuscript**:
  Gaussian prediction, sharp geo/app targets, a soft last-six-layer target,
  one EMA teacher pass, and beta-NLL with beta 1.
- All reader-facing arXiv abstract and PDF URLs omit a version suffix, so they
  automatically follow the latest public revision. Do not pin homepage links
  to v1/v2 or add separate older-paper links. Update citation metadata and the
  manuscript-preparation note when the replacement is actually public.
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
- Observe / Predict / Uncertainty follows **one actual mask and the same camera**.
  Three consecutive seed-0 masks can be selected; no favorable-mask search is
  used. Changing the camera never changes or reruns a prediction.
- Observe highlights exactly the original Gaussians contained in the 32 visible
  token groups. Shared group members count once (584 / 593 / 596 unique input
  Gaussians for the three masks). Teal and increased display opacity mark input;
  the pale full asset is an optional reference and is not given to the online
  encoder. The two small branches show context prediction versus EMA targets.
- Predict adds query-position annotations for the 32 hidden tokens. Click a
  gold query or use the token selector to inspect an actual predicted mean and
  variance against the EMA teacher target, on coordinate 0 of the learned geo
  target. The curve is an exact 1D marginal of that head's isotropic Gaussian,
  not a semantic coordinate, generated geometry or a latent-space embedding plot.
- Uncertainty maps the **current mask's conditional** mean geo/app variance onto
  hidden reference regions; visible reference regions are gray. A fixed 5–95%
  scale across all three masks permits comparison. Reference / Variance switches
  the same camera between native appearance and uncertainty. The geometry is
  always reference, not a decoded prediction. A link connects the display to
  the existing full-test-set calibration, not a new per-example accuracy claim.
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
The story extension saves the first three complete masks, their actual query
centers and group membership, predicted geo coordinate-0 means / variances,
teacher targets and geo/app-averaged per-token variances and errors. Computing
the teacher targets does not change the mask sequence or aggregate map:
the original twelve-draw `sigma_full` array is verified bit-for-bit unchanged.

`tools/export_viewer_asset.py` validates the raw asset/cache alignment and writes
`assets/current/viewer/chair_0940.bin` plus its format, hashes, camera and full
provenance in `chair_0940.json`. It also accepts an existing trusted paper cache.
The two fallback WebPs in that directory are captures of the same live renderer,
using the same display data and camera. No colors are inferred from a 2D image.
Raw caches and checkpoints must remain outside this public site directory.

After the base asset export, `tools/export_story_asset.py` validates the saved
input indices and attaches the story. In each 16-float base record, slot 14 is
the nearest FPS-token index for display partitioning, and slot 15 stores three
bits indicating exact membership in each mask's visible primitive union.
`chair_0940_masks.bin` adds 388,980 bytes of conditional display values and
`chair_0940_story.json` records actual masks, features and the shared color scale.
Hidden-region interpolation uses three nearest hidden token-neighborhood
centroids. Nearest-FPS-center partitioning is a display rule, not the possibly
overlapping input grouping. The original aggregate variance remains in slot 13
for backward compatibility; the story uses the separate conditional texture.

`hero-story.js` connects the task navigation, token selector, curve and reference
labels; `splat-viewer.js` preserves the camera while updating the matching 3D
state. Nine fixed-view WebPs capture the same masks and stages for non-WebGL
browsers. Their query annotations have no fixed selection highlight, so the
latent selector remains truthful. The guide checkbox is disabled in that mode.

The final browser checks cover both color modes preserving the camera, more than
a full drag revolution, zoom, touch pinch, auto/pause, reset, keyboard, WebGL
context loss/restoration, no-WebGL and no-JavaScript fallbacks, dark theme,
reduced motion and 320/390/768/1440px layouts. Numerical export checks cover
finite values, positive covariance, opacity bounds and the checkpoint hash.
Story checks additionally verify exact visible-member unions, the 32 hidden
tokens in each mask, the 11/9/7/5 blocks, per-token mean/variance/teacher readouts,
conditional-region assignment and all nine fallback images. No manuscript,
method implementation or benchmark result is changed by this website update.

The page is self-contained HTML/CSS/JavaScript; there is no build tool,
third-party runtime, analytics or model backend. Serve the repository root
with a local HTTP server and visit `/Gaussian-JEPA/` for review. Verify desktop,
390px mobile, tablet, dark theme and reduced motion before publishing.

The exhibit presentation in `editorial.css` follows the structural styles in
`styles.css`: a pale slate cover, restrained warm accents, an enlarged white 3D
stage, and quiet reading sections with flat frames and rules. Authors sit directly
under the paper title in clearly readable type; institution marks follow the
names inside the same heading area, before the explanatory text and controls.
This hierarchy applies on desktop and mobile. Scientific maps retain their original
color scales; retrieval readouts match the unchanged series colors. The latent
curve uses blue and the teacher target uses brown. The design references were
SHARP, Nerfies and World Labs: demonstrations carry the visual story. No assets,
source code or branding from those sites are used here.

`presentation.js` adds an explicitly started 18-second tour: six seconds per
real task state, with rotation using the existing viewer controls. Manual input,
Escape, leaving the exhibit, hiding the tab or reaching the end stops the tour.
The tour stops rotation it started itself; it respects prior user rotation.
Reduced-motion users get the same sequence without rotation or transition
animation. Fixed-view fallbacks support the same guided sequence. A thin reading
progress line and active navigation reflect the visitor's actual page position.
This presentation changes no model values, masks, camera math or results.

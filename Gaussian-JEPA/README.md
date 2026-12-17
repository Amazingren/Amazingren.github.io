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

No new model outputs, measurements, scene captures or generated scientific
images are introduced. The completion pool is selected for paired gain;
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

The page is self-contained HTML/CSS/JavaScript; there is no build tool,
third-party runtime, analytics or model backend. Serve the repository root
with a local HTTP server and visit `/Gaussian-JEPA/` for review. Verify desktop,
390px mobile, tablet, dark theme and reduced motion before publishing.

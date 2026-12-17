(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  let story, step = 0, mask = 0, selected = -1, reference = true, mode = "sigma";
  const texts = [
    ["32 visible tokens → predict 32 hidden tokens", "Learn from the visible part.", "Teal highlights the actual Gaussian groups supplied to the context encoder. The pale full chair is only a visual guide; the encoder does not receive it."],
    ["Visible features → a distribution over hidden features", "Predict features of what is missing.", "Gold points locate the hidden token queries. Select one to inspect its predicted latent distribution against the full-object teacher target. The model predicts features, not the pale geometry."],
    ["The same context · uncertainty of its hidden regions", "Show what the context leaves uncertain.", "Color maps predicted variance onto hidden regions of the full reference asset. Gray regions correspond to visible tokens. The geometry is a display reference, not a generated completion."]
  ];
  function format(x) { return Number(x).toFixed(2); }
  function distribution() {
    if (!story) return;
    const token = story.cases[mask].tokens.find(t => t.index === selected);
    const tokens = story.cases.flatMap(c => c.tokens);
    let lo = Math.min(...tokens.map(t => Math.min(t.mu - 3 * Math.sqrt(t.variance_geo), t.target - .2)));
    let hi = Math.max(...tokens.map(t => Math.max(t.mu + 3 * Math.sqrt(t.variance_geo), t.target + .2)));
    lo = Math.floor(lo); hi = Math.ceil(hi);
    const px = x => 18 + (x - lo) / (hi - lo) * 404;
    const peak = Math.max(...tokens.map(t => 1 / Math.sqrt(2 * Math.PI * t.variance_geo)));
    const density = x => Math.exp(-.5 * (x-token.mu)**2 / token.variance_geo) / Math.sqrt(2 * Math.PI * token.variance_geo);
    const py = x => 75 - density(x) / peak * 61;
    let path = "";
    for (let i = 0; i <= 180; i++) { const x = lo + (hi-lo)*i/180; path += (i ? "L" : "M") + px(x).toFixed(2) + " " + py(x).toFixed(2); }
    const ticks = [lo, 0, hi].filter((x,i,a) => a.indexOf(x)===i && x>=lo && x<=hi);
    $("#latent-distribution").innerHTML = '<path d="'+path+'L422 75L18 75Z" fill="#dff0e8"/>'
      + '<path d="'+path+'" stroke="#087b69" fill="none" stroke-width="2"/>'
      + '<path d="M18 75H422" stroke="#cad7cd"/>'
      + '<path d="M'+px(token.mu)+' 75V'+py(token.mu)+'" stroke="#087b69" stroke-dasharray="3 3"/>'
      + '<circle cx="'+px(token.target)+'" cy="75" r="4" fill="#b96533" stroke="white" stroke-width="1.5"/>'
      + ticks.map(x => '<text x="'+px(x)+'" y="93" text-anchor="middle" fill="#63766d" font-size="9">'+x+'</text>').join('');
    $("#latent-readout").textContent = "μ " + format(token.mu) + "   ·   σ² " + format(token.variance_geo) + "   ·   ● teacher " + format(token.target);
    $("#latent-distribution").setAttribute("aria-label", "Hidden token " + (selected+1) + ": predicted mean " + format(token.mu) + ", variance " + format(token.variance_geo) + "; EMA teacher target " + format(token.target) + ". One learned geo feature coordinate.");
  }
  function update() {
    if (!story) return;
    const current = story.cases[mask];
    $$('[data-story-step]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.storyStep)===step)));
    $$('[data-hero]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hero===mode)));
    ["#story-observe", "#story-predict", "#story-uncertainty"].forEach((s,i) => { $(s).hidden = step!==i; });
    $("#story-map-controls").hidden = step!==2;
    $("#story-map-controls .color-scale").hidden = mode!=="sigma";
    $("#reference-control").hidden = step===2;
    $("#story-kicker").textContent = texts[step][0];
    $("#story-title").textContent = texts[step][1];
    $("#story-description").textContent = step===2 && mode==='render'
      ? "This is the original full asset, shown only as a reference. Switch to Variance σ² to see predictions for the selected context."
      : texts[step][2];
    $("#story-mask-count").textContent = (mask+1) + " / " + story.cases.length;
    $("#story-input-count").textContent = "32 visible tokens cover " + current.context_unique_gaussians + " unique Gaussians of the 1K draw; neighboring groups overlap.";
    $("#story-view-label").textContent = step===0 ? "Teal: input · Pale: reference" : step===1 ? "Gold: hidden queries · Pale: reference" : mode==='sigma' ? "Color: hidden uncertainty · Gray: visible" : "Original full asset · reference only";
    if (!current.tokens.some(t => t.index===selected)) selected = current.tokens[0].index;
    $("#story-token").replaceChildren(...current.tokens.map(t => {
      const o = document.createElement('option'); o.value = t.index; o.textContent = String(t.index+1); return o;
    }));
    $("#story-token").value = String(selected);
    const imageKind = step===2 && mode==='render' ? 'render' : 'mask_'+mask+'_'+step;
    $("#hero-image").src = "assets/current/viewer/chair_0940_"+imageKind+".webp?v=story1";
    $("#hero-image").alt = step===0 ? "Real visible groups in teal; full geometry is a pale reference" : step===1 ? "Visible context and gold hidden-token query locations; geometry is reference" : mode==='render' ? "Original full asset, reference only" : "Conditional predicted variance for the current mask on reference geometry";
    $("#story-caption").textContent = step===2 && mode==='sigma'
      ? "Same input and mask as steps 1–2. One fixed color scale across all three contexts. Variance is mean geo/app; the map is not an anomaly score."
      : "Actual masks and predictions from the paper checkpoint. Three consecutive masks share one input draw. Full geometry is reference, never a generated completion.";
    distribution();
    document.dispatchEvent(new CustomEvent("gaussian-story-state",{detail:{step,mask,selected,reference,mode}}));
  }
  $$('[data-story-step]').forEach(b => b.addEventListener('click', () => { step=Number(b.dataset.storyStep); update(); }));
  $$('[data-hero]').forEach(b => b.addEventListener('click', () => { mode=b.dataset.hero; update(); }));
  $("#story-next-mask").addEventListener('click', () => { mask=(mask+1)%story.cases.length; selected=story.cases[mask].tokens[0].index; update(); });
  $("#story-reference").addEventListener('change', e => { reference=e.target.checked; update(); });
  $("#story-token").addEventListener('change', e => { selected=Number(e.target.value); update(); });
  document.addEventListener('gaussian-story-select', e => { selected=e.detail; update(); });
  document.addEventListener('gaussian-story-ready', e => {
    story=e.detail;
    $$('[data-story-step]').forEach(b => { b.disabled=false; });
    $("#story-next-mask").disabled=false;
    update();
  });
  document.addEventListener('gaussian-viewer-capability', e => {
    $("#story-reference").disabled = !e.detail;
    if (!e.detail) { reference=true; $("#story-reference").checked=true; update(); }
  });
})();

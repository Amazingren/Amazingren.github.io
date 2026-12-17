(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const themeToggle = $("#theme-toggle");
  function updateThemeButton() {
    const dark = document.documentElement.dataset.theme === "dark";
    themeToggle.setAttribute("aria-pressed", String(dark));
    themeToggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  }
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("gaussian-jepa-theme", next); } catch (_) {}
    updateThemeButton();
  });
  updateThemeButton();

  $$("[data-hero]").forEach((button) => button.addEventListener("click", () => {
    $$("[data-hero]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
    const kind = button.dataset.hero;
    $("#hero-image").src = "assets/current/viewer/chair_0940_" + kind + ".webp";
    $("#hero-mode-label").textContent = kind === "sigma" ? "Predicted uncertainty" : "Original Gaussian asset";
    $("#hero-image").alt = kind === "sigma"
      ? "Predicted uncertainty on a folding chair, colored from low to high sigma"
      : "Original rendered folding-chair asset";
    document.dispatchEvent(new CustomEvent("gaussian-hero-mode", { detail: kind }));
  }));

  let encoding = 0;
  let animationTimer = null;
  function changeEncoding() {
    encoding = (encoding + 1) % 4;
    const angle = 45 + 90 * encoding;
    const sx = encoding % 2 ? 1 : 3;
    const sy = encoding % 2 ? 3 : 1;
    const r = angle * Math.PI / 180;
    const c = Math.cos(r), s = Math.sin(r);
    // A proper rotation with the corresponding scale permutation preserves Sigma.
    const covariance = [
      [c * c * sx * sx + s * s * sy * sy, c * s * (sx * sx - sy * sy)],
      [c * s * (sx * sx - sy * sy), s * s * sx * sx + c * c * sy * sy]
    ];
    $("#covariance-demo").dataset.covariance = JSON.stringify(covariance);
    $("#basis").setAttribute("transform", "translate(220 145) rotate(" + -angle + ")");
    const x = (112 * sx / 3).toFixed(2), y = (112 * sy / 3).toFixed(2);
    $("#basis-x").setAttribute("d", "M0 0H" + x + "l-8 -4m8 4l-8 4");
    $("#basis-y").setAttribute("d", "M0 0V-" + y + "l-4 8m4 -8l4 8");
    $("#rotation-value").textContent = angle + "°";
    $("#scale-value").textContent = "[" + sx + ", " + sy + "]";
    // Fade between valid discrete encodings; do not interpolate invalid bases.
    if (!reducedMotion) $("#basis").animate([{ opacity: .25 }, { opacity: 1 }], { duration: 450 });
  }
  $("#covariance-demo").dataset.covariance = JSON.stringify([[5, 4], [4, 5]]);
  $("#change-encoding").addEventListener("click", changeEncoding);
  function stopEncoding() {
    clearInterval(animationTimer);
    animationTimer = null;
    $("#play-encoding").textContent = "Play animation";
    $("#play-encoding").setAttribute("aria-pressed", "false");
  }
  $("#play-encoding").addEventListener("click", () => {
    if (animationTimer) { stopEncoding(); return; }
    changeEncoding();
    animationTimer = setInterval(changeEncoding, 2400);
    $("#play-encoding").textContent = "Pause animation";
    $("#play-encoding").setAttribute("aria-pressed", "true");
  });
  if (reducedMotion) {
    $("#play-encoding").disabled = true;
    $("#play-encoding").textContent = "Reduced motion enabled";
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopEncoding(); });

  const explanations = {
    context: "A 1K-Gaussian draw becomes 64 local tokens. Four disjoint blocks of 11, 9, 7 and 5 tokens are hidden; the online encoder reads their 32-token complement.",
    targets: "The EMA teacher encodes the entire object once. Two grounded projections provide sharp targets, and the normalized average of the last six teacher layers provides a soft target. Both projections see geometry and appearance.",
    distribution: "For every hidden token, the shared predictor outputs a mean and a scalar variance in each of the three target spaces. At β = 1, the direct mean gradient matches latent regression; the variance estimates prediction error."
  };
  $$("[data-step]").forEach((button) => button.addEventListener("click", () => {
    $$("[data-step]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
    $("#step-explanation").textContent = explanations[button.dataset.step];
  }));

  const caseConfigs = {
    guitar: { images: [1, 2, 3, 4].map((n) => "main_" + n), name: "Guitar", main: true },
    lamp: { images: [5, 6, 7, 8].map((n) => "main_" + n), name: "Lamp", main: true },
    "02": { images: [1, 2, 3, 4].map((n) => "case_02_" + n), name: "Case 02", main: false },
    "03": { images: [1, 2, 3, 4].map((n) => "case_03_" + n), name: "Case 03", main: false },
    "06": { images: [1, 2, 3, 4].map((n) => "case_06_" + n), name: "Case 06", main: false }
  };
  const roles = ["Partial input", "Gaussian-MAE completion", "Gaussian-JEPA completion", "Full reference asset"];
  $$("[data-case]").forEach((button) => button.addEventListener("click", () => {
    const config = caseConfigs[button.dataset.case];
    $$("[data-case]").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
    $$("#completion-grid img").forEach((img, i) => {
      img.src = "assets/current/completion/" + config.images[i] + ".webp";
      img.alt = config.name + ": " + roles[i];
    });
    $("#case-note").textContent = (config.main
      ? "Favorable main-paper case. "
      : "Supplementary ranked-pool case, selected for paired gain with one object per category. ")
      + "Seed-0 decoder, 50% visible. The full asset is a reference, not the target. Aggregate results use all 520 held-out objects, not the selected visualization cases.";
  }));

  $("#uncertainty-blend").addEventListener("input", (event) => {
    const value = Number(event.target.value);
    $(".uncertainty-gallery").style.setProperty("--blend", value / 100);
    $("#blend-output").textContent = value + "%";
  });

  const dialog = $("#figure-dialog");
  let zoomTrigger = null;
  $$("[data-zoom]").forEach((button) => button.addEventListener("click", () => {
    zoomTrigger = button;
    $("#dialog-image").src = button.dataset.zoom;
    dialog.showModal();
    document.body.style.overflow = "hidden";
  }));
  $("#close-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => {
    document.body.style.overflow = "";
    if (zoomTrigger) zoomTrigger.focus({ preventScroll: true });
  });

  $("#copy-citation").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#citation-bibtex").textContent);
      $("#copy-status").textContent = "BibTeX copied.";
    } catch (_) {
      const range = document.createRange();
      range.selectNodeContents($("#citation-bibtex"));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      $("#copy-status").textContent = "BibTeX selected. Use your browser’s copy command.";
    }
  });

  const svgNS = "http://www.w3.org/2000/svg";
  function element(name, attrs = {}, text = "") {
    const node = document.createElementNS(svgNS, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    if (text) node.textContent = text;
    return node;
  }
  fetch("results.json", { cache: "no-cache" }).then((response) => {
    if (!response.ok) throw new Error("Results file unavailable");
    return response.json();
  }).then((data) => {
    const partial = data.partial;
    const chart = $("#retrieval-chart");
    const x = (value) => 58 + value / 85 * 630;
    const y = (value) => 292 - value / 100 * 265;
    const series = [
      { key: "mae", name: "Gaussian-MAE", color: "#8d9697" },
      { key: "pj", name: "Point-JEPA-All", color: "#b586b9" },
      { key: "ours", name: "Gaussian-JEPA", color: "#087b69" },
      { key: "imagined", name: "Gaussian-JEPA with imagined latents", color: "#bc6c31" }
    ];
    let cursor;
    const displayScore = (key, value, index) => value.toFixed(key === "pj" && index > 0 ? 1 : 2);
    function updateSelected() {
      const index = Number($("#missing-range").value);
      const ratio = partial.missing[index];
      $("#missing-output").textContent = ratio + "%";
      $("#missing-range").setAttribute("aria-valuetext", ratio + " percent missing");
      if (cursor) { cursor.setAttribute("x1", x(ratio)); cursor.setAttribute("x2", x(ratio)); }
      const showImagination = $("#show-imagination").checked;
      series.forEach(({ key }) => {
        const value = partial[key][index];
        const output = $("#score-" + key);
        output.textContent = key === "imagined" && !showImagination ? "Hidden" : value === null ? "Not run" : displayScore(key, value, index) + "%";
      });
      $$(".chart-point").forEach((point) => {
        const selected = Number(point.dataset.index) === index;
        point.querySelector("circle").setAttribute("r", selected ? 5.7 : 3.5);
      });
    }
    function drawChart() {
      const previous = chart.querySelector(".chart-content");
      if (previous) previous.remove();
      const root = element("g", { class: "chart-content" });
      const fontSize = window.innerWidth < 600 ? 22 : 12;
      for (let tick = 0; tick <= 100; tick += 20) {
        root.append(element("line", { x1: 58, x2: 688, y1: y(tick), y2: y(tick), class: "chart-grid" }));
        root.append(element("text", { x: 45, y: y(tick) + 4, "text-anchor": "end", class: "chart-axis", style: "font-size:" + fontSize + "px" }, String(tick)));
      }
      partial.missing.forEach((tick) => {
        root.append(element("text", { x: x(tick), y: 318, "text-anchor": "middle", class: "chart-axis", style: "font-size:" + fontSize + "px" }, tick + "%"));
      });
      root.append(element("text", { x: 58, y: 14, class: "chart-axis", style: "font-size:" + fontSize + "px" }, "Retrieval R@1 (%)"));
      root.append(element("text", { x: 373, y: 351, "text-anchor": "middle", class: "chart-axis", style: "font-size:" + fontSize + "px" }, "Missing content"));
      cursor = element("line", { x1: 0, x2: 0, y1: 24, y2: 292, class: "chart-cursor" });
      root.append(cursor);
      const showImagination = $("#show-imagination").checked;
      series.forEach(({ key, name, color }) => {
        if (key === "imagined" && !showImagination) return;
        let path = "", drawing = false;
        partial[key].forEach((value, i) => {
          if (value === null) { drawing = false; return; }
          path += (drawing ? " L" : "M") + x(partial.missing[i]) + " " + y(value);
          drawing = true;
        });
        root.append(element("path", { d: path, class: "chart-series", stroke: color, ...(key === "imagined" ? { "stroke-dasharray": "7 5" } : {}) }));
        partial[key].forEach((value, i) => {
          if (value === null) return;
          const point = element("g", { class: "chart-point", "data-index": i, tabindex: 0, role: "button", "aria-label": name + ": " + value.toFixed(2) + "% retrieval at " + partial.missing[i] + "% missing" });
          point.append(element("circle", { cx: x(partial.missing[i]), cy: y(value), r: 3.5, fill: color, stroke: "var(--surface)", "stroke-width": 1.2 }));
          point.append(element("title", {}, name + ": " + value.toFixed(2) + "%"));
          const select = () => { $("#missing-range").value = String(i); updateSelected(); };
          point.addEventListener("click", select);
          point.addEventListener("focus", select);
          point.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(); } });
          root.append(point);
        });
      });
      chart.append(root);
      $(".legend-imagined").hidden = !showImagination;
      updateSelected();
    }
    $("#missing-range").addEventListener("input", updateSelected);
    $("#show-imagination").addEventListener("change", drawChart);
    drawChart();
  }).catch(() => {
    $("#retrieval-desc").textContent = "The interactive chart could not load. The recorded 55% missing results remain shown below.";
    $("#missing-range").disabled = true;
    $("#show-imagination").disabled = true;
  });
})();

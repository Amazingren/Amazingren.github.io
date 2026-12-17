(() => {
  "use strict";
  const canvas = document.querySelector("#hero-canvas");
  const stage = document.querySelector("#hero-stage");
  const status = document.querySelector("#viewer-status");
  const rotateButton = document.querySelector("#viewer-rotate");
  const resetButton = document.querySelector("#viewer-reset");
  const poster = document.querySelector("#hero-image");
  const hint = document.querySelector("#viewer-hint");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const vertexSource = `#version 300 es
    precision highp float;
    precision highp int;
    in vec2 corner;
    in uint splatIndex;
    uniform highp sampler2D splats;
    uniform sampler2D colorMap;
    uniform vec3 cameraRight, cameraUp, cameraBack;
    uniform vec2 viewport;
    uniform float distance, focal, sigmaMode;
    out vec2 gaussianPosition;
    out vec4 gaussianColor;
    vec4 record(int offset) {
      int t = int(splatIndex) * 4 + offset;
      return texelFetch(splats, ivec2(t % 1024, t / 1024), 0);
    }
    void main() {
      vec4 a = record(0), b = record(1), c = record(2), d = record(3);
      vec3 p = vec3(dot(cameraRight, a.xyz), dot(cameraUp, a.xyz), distance - dot(cameraBack, a.xyz));
      if (p.z < .15) { gl_Position = vec4(2., 2., 2., 1.); gaussianColor = vec4(0.); gaussianPosition = vec2(0.); return; }
      mat3 covariance = mat3(b.x, b.y, b.z, b.y, b.w, c.x, b.z, c.x, c.y);
      // J * Sigma * J^T: project the actual anisotropic 3D covariance.
      vec3 jx = focal / p.z * (cameraRight + cameraBack * p.x / p.z);
      vec3 jy = focal / p.z * (cameraUp + cameraBack * p.y / p.z);
      float xx = dot(jx, covariance * jx) + .3;
      float yy = dot(jy, covariance * jy) + .3;
      float xy = dot(jx, covariance * jy);
      float mid = .5 * (xx + yy), spread = length(vec2(.5 * (xx - yy), xy));
      float major = max(.1, mid + spread), minor = max(.1, mid - spread);
      vec2 axis = abs(xy) > 1e-6 ? normalize(vec2(xy, major - xx)) : (xx >= yy ? vec2(1., 0.) : vec2(0., 1.));
      vec2 axis2 = vec2(-axis.y, axis.x);
      vec2 offset = 3. * (corner.x * sqrt(major) * axis + corner.y * sqrt(minor) * axis2);
      vec2 pixel = focal * p.xy / p.z + offset;
      gl_Position = vec4(2. * pixel / viewport, 0., 1.);
      gaussianPosition = corner * 3.;
      vec3 rgb = vec3(c.zw, d.x);
      if (sigmaMode > .5 && d.y >= 0.) rgb = texture(colorMap, vec2(clamp(d.y, 0., 1.), .5)).rgb;
      gaussianColor = vec4(rgb, a.w);
    }`;
  const fragmentSource = `#version 300 es
    precision highp float;
    in vec2 gaussianPosition;
    in vec4 gaussianColor;
    out vec4 outColor;
    void main() {
      float r2 = dot(gaussianPosition, gaussianPosition);
      if (r2 > 9.) discard;
      float alpha = min(.99, gaussianColor.a * exp(-.5 * r2));
      if (alpha < 1. / 255.) discard;
      outColor = vec4(gaussianColor.rgb, alpha);
    }`;

  let gl, program, data, metadata, orderBuffer, worker, uniforms, colorImage;
  let ready = false, loading = true, lost = false, visible = true, auto = false, mode = "sigma";
  let azimuth = 40 * Math.PI / 180, elevation = 25 * Math.PI / 180, distance = 3.25;
  let frame = 0, lastTime = 0, revision = 0, sortBusy = false, sortAgain = false;
  const pointers = new Map();
  let lastPinch = 0;

  function showPoster(message) {
    stage.classList.remove("viewer-ready");
    canvas.hidden = true;
    status.textContent = message;
    rotateButton.disabled = true;
    resetButton.disabled = true;
    hint.textContent = "Fixed-view render";
    document.querySelector("#hero-mode-label").textContent = mode === "sigma" ? "Predicted uncertainty · fixed view" : "Original Gaussian asset · fixed view";
  }
  function useCurrentMode() {
    if (!ready || lost) return;
    if (mode === "sigma" && !metadata.sigma) {
      showPoster("Paper σ image · 3D available under Asset");
      return;
    }
    canvas.hidden = false;
    stage.classList.add("viewer-ready");
    status.textContent = "Live 3D · " + metadata.count.toLocaleString("en") + " Gaussians";
    rotateButton.disabled = reduced;
    resetButton.disabled = false;
    hint.textContent = "Drag to rotate · Pinch / scroll to zoom";
    document.querySelector("#hero-mode-label").textContent = mode === "sigma" ? "Predicted uncertainty · live 3D" : "Original Gaussian asset · live 3D";
    schedule();
  }
  function basis() {
    const ca = Math.cos(azimuth), sa = Math.sin(azimuth), ce = Math.cos(elevation), se = Math.sin(elevation);
    return { right: [-sa, ca, 0], up: [-se * ca, -se * sa, ce], back: [ce * ca, ce * sa, se] };
  }
  function sort() {
    if (!worker || lost) return;
    if (sortBusy) { sortAgain = true; return; }
    sortBusy = true;
    worker.postMessage({ back: basis().back, revision: ++revision });
  }
  function schedule() {
    if (!frame && ready && !lost && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(time) {
    frame = 0;
    if (!ready || lost || !visible || document.hidden || canvas.hidden) return;
    if (auto && lastTime) { azimuth += Math.min(time - lastTime, 50) * .00018; sort(); }
    lastTime = time;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(stage.clientWidth * ratio));
    const height = Math.max(1, Math.round(stage.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    const b = basis();
    gl.uniform3fv(uniforms.cameraRight, b.right);
    gl.uniform3fv(uniforms.cameraUp, b.up);
    gl.uniform3fv(uniforms.cameraBack, b.back);
    gl.uniform2f(uniforms.viewport, width, height);
    gl.uniform1f(uniforms.distance, distance);
    gl.uniform1f(uniforms.focal, height * .5 / Math.tan(metadata.camera.fov * Math.PI / 360));
    gl.uniform1f(uniforms.sigmaMode, mode === "sigma" ? 1 : 0);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, metadata.count);
    canvas.dataset.azimuth = String(azimuth);
    canvas.dataset.elevation = String(elevation);
    canvas.dataset.distance = String(distance);
    canvas.dataset.mode = mode;
    if (auto) schedule();
  }
  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function setupGL() {
    gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false });
    if (!gl) throw Error("WebGL 2 unavailable");
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    uniforms = Object.fromEntries(["cameraRight", "cameraUp", "cameraBack", "viewport", "distance", "focal", "sigmaMode"].map(n => [n, gl.getUniformLocation(program, n)]));
    const cornerBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const cornerLocation = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(cornerLocation);
    gl.vertexAttribPointer(cornerLocation, 2, gl.FLOAT, false, 0, 0);
    orderBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, orderBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, Uint32Array.from({ length: metadata.count }, (_, i) => i), gl.DYNAMIC_DRAW);
    const indexLocation = gl.getAttribLocation(program, "splatIndex");
    gl.enableVertexAttribArray(indexLocation);
    gl.vertexAttribIPointer(indexLocation, 1, gl.UNSIGNED_INT, 0, 0);
    gl.vertexAttribDivisor(indexLocation, 1);
    const height = Math.ceil(metadata.count * 4 / 1024);
    const padded = new Float32Array(1024 * height * 4); padded.set(data);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, height, 0, gl.RGBA, gl.FLOAT, padded);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, "splats"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, colorImage);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, "colorMap"), 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST); gl.clearColor(1, 1, 1, 1);
  }
  function stopAuto() {
    auto = false; lastTime = 0;
    rotateButton.textContent = "Auto rotate";
    rotateButton.setAttribute("aria-pressed", "false");
  }
  function reset() {
    stopAuto();
    azimuth = metadata.camera.azimuth * Math.PI / 180;
    elevation = metadata.camera.elevation * Math.PI / 180;
    distance = metadata.camera.distance;
    sort(); schedule();
  }
  function zoom(factor) { distance = Math.max(1.8, Math.min(6, distance * factor)); schedule(); }
  function pinchDistance() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  canvas.addEventListener("pointerdown", e => {
    if (!ready || canvas.hidden || e.button > 0) return;
    stopAuto(); canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) lastPinch = pinchDistance();
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", e => {
    const old = pointers.get(e.pointerId);
    if (!old) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      azimuth -= (e.clientX - old.x) * .009;
      elevation = Math.max(-1.45, Math.min(1.45, elevation + (e.clientY - old.y) * .009));
      sort(); schedule();
    } else if (pointers.size === 2) {
      const d = pinchDistance();
      if (d > 0 && lastPinch > 0) zoom(lastPinch / d);
      lastPinch = d;
    }
  });
  function release(e) {
    pointers.delete(e.pointerId); lastPinch = 0;
    if (!pointers.size) canvas.classList.remove("dragging");
  }
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => canvas.addEventListener(type, release));
  canvas.addEventListener("wheel", e => {
    // Let normal page scrolling pass until the visitor focuses the viewer.
    if (document.activeElement !== canvas || !ready || canvas.hidden) return;
    e.preventDefault(); stopAuto(); zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * .0015));
  }, { passive: false });
  canvas.addEventListener("keydown", e => {
    if (!ready || lost) return;
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "0", " "];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    if (e.key === " " && !reduced) { rotateButton.click(); return; }
    stopAuto();
    if (e.key === "0") { reset(); return; }
    if (e.key === "+" || e.key === "=") zoom(.9);
    if (e.key === "-") zoom(1.1);
    if (e.key === "ArrowLeft") azimuth += .1;
    if (e.key === "ArrowRight") azimuth -= .1;
    if (e.key === "ArrowUp") elevation = Math.min(1.45, elevation + .1);
    if (e.key === "ArrowDown") elevation = Math.max(-1.45, elevation - .1);
    sort(); schedule();
  });
  rotateButton.addEventListener("click", () => {
    if (!ready || reduced || canvas.hidden) return;
    auto = !auto; lastTime = 0;
    rotateButton.textContent = auto ? "Pause rotation" : "Auto rotate";
    rotateButton.setAttribute("aria-pressed", String(auto)); schedule();
  });
  resetButton.addEventListener("click", reset);
  document.addEventListener("gaussian-hero-mode", e => {
    mode = e.detail; stopAuto();
    if (!ready || lost) {
      if (!loading) showPoster("3D unavailable · showing a fixed view");
      return;
    }
    useCurrentMode();
  });
  document.addEventListener("visibilitychange", () => { lastTime = 0; if (!document.hidden) schedule(); });
  new ResizeObserver(schedule).observe(stage);
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; lastTime = 0; if (visible) schedule(); }).observe(stage);
  canvas.addEventListener("webglcontextlost", e => {
    e.preventDefault(); lost = true; stopAuto(); cancelAnimationFrame(frame); frame = 0;
    showPoster("3D paused · showing a fixed view");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    try { lost = false; setupGL(); sortBusy = false; sort(); useCurrentMode(); }
    catch (_) { showPoster("3D unavailable · showing a fixed view"); }
  });

  async function init() {
    try {
      document.querySelector(".viewer-toolbar").hidden = false;
      hint.textContent = "Loading the interactive 3D view";
      status.textContent = "Loading real 3D asset…";
      const response = await fetch("assets/current/viewer/chair_0940.json?v=20261217-3d1");
      if (!response.ok) throw Error("Asset metadata unavailable");
      metadata = await response.json();
      if (metadata.format !== "gaussian-jepa-webgl-v1" || !Number.isInteger(metadata.count) || metadata.count < 1 || metadata.count > 200000 || metadata.stride_floats !== 16 || !/^[\w-]+\.bin$/.test(metadata.data)) throw Error("Invalid asset metadata");
      const binary = await fetch("assets/current/viewer/" + metadata.data + "?v=" + encodeURIComponent(metadata.data_sha256));
      if (!binary.ok) throw Error("Asset unavailable");
      const buffer = await binary.arrayBuffer();
      if (buffer.byteLength !== metadata.count * 64) throw Error("Invalid asset length");
      data = new Float32Array(buffer);
      colorImage = new Image(); colorImage.src = "assets/current/colorbar.webp";
      await colorImage.decode();
      setupGL();
      worker = new Worker("splat-sort-worker.js?v=20261217-3d1");
      const positions = new Float32Array(metadata.count * 3);
      for (let i = 0; i < metadata.count; i++) positions.set(data.subarray(i * 16, i * 16 + 3), i * 3);
      worker.postMessage({ positions: positions.buffer }, [positions.buffer]);
      worker.onmessage = e => {
        sortBusy = false;
        if (lost) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, orderBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint32Array(e.data.order));
        if (sortAgain) { sortAgain = false; sort(); }
        schedule();
      };
      worker.onerror = () => { ready = false; stopAuto(); showPoster("3D unavailable · showing a fixed view"); };
      loading = false; ready = true; reset(); useCurrentMode();
      canvas.dataset.ready = "true";
      canvas.dataset.hasSigma = String(Boolean(metadata.sigma));
    } catch (e) {
      loading = false; ready = false; showPoster("3D unavailable · showing a fixed view");
      console.warn("Gaussian viewer:", e.message);
    }
  }
  // The paper render remains available during loading, without WebGL, or on context loss.
  poster.addEventListener("load", () => { if (!ready || lost) stage.classList.remove("viewer-ready"); });
  init();
})();

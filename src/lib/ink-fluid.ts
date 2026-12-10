// De inkt achter de site: een kleine vloeistofsimulatie op de grafische kaart (WebGL2).
//
// Hoe het werkt, in het kort:
//   - een raster van snelheden (hoe de "vloeistof" stroomt) en een fijner raster met inkt die erin meedrijft;
//   - elke beeld: inkt en snelheid schuiven mee met de stroming, kleine wervels worden heel licht versterkt zodat het zacht krult,
//     en een drukberekening houdt de vloeistof samenhangend (anders lijkt het op uitlopende verf in plaats van rook);
//   - de muis (of een vinger) duwt de vloeistof en laat inkt achter: hoe sneller, hoe meer;
//   - beweegt er niets, dan roert een onzichtbaar punt traag rond zodat er altijd iets leeft.
//
// Zuinig: het raster is klein (64 tot 112 cellen aan de korte kant), het beeld wordt op halve resolutie getekend
// (rook is toch zacht, en de filmkorrel ligt erover), en alles stopt in een tabblad op de achtergrond of als er
// een project open staat. Bij "minder beweging" tekent het één stil beeld en stopt het.
// Geen WebGL2? Dan zie je gewoon de effen achtergrond.

export interface InkOptions {
  /** Hoe donker de inkt wordt, 0 tot 1. */
  intensity: number;
  /** Eén stil beeld in plaats van beweging. */
  still: boolean;
}

export interface InkHandle {
  pause(): void;
  resume(): void;
  setIntensity(value: number): void;
  /** Kleuren opnieuw lezen (na het wisselen van licht/donker thema). */
  refreshColors(): void;
  destroy(): void;
}

const VERTEX = `#version 300 es
in vec2 position;
uniform vec2 texel;
out vec2 uv, uvL, uvR, uvT, uvB;
void main() {
  uv = position * 0.5 + 0.5;
  uvL = uv - vec2(texel.x, 0.0);
  uvR = uv + vec2(texel.x, 0.0);
  uvT = uv + vec2(0.0, texel.y);
  uvB = uv - vec2(0.0, texel.y);
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv, uvL, uvR, uvT, uvB;
out vec4 color;
`;

// Een zachte vlek toevoegen (duw of inkt) rond een punt
const SPLAT = `${HEAD}
uniform sampler2D target;
uniform float aspect, radius;
uniform vec2 point;
uniform vec4 value;
void main() {
  vec2 d = uv - point;
  d.x *= aspect;
  color = texture(target, uv) + value * exp(-dot(d, d) / radius);
}`;

// Alles meeschuiven met de stroming, en wat laten uitdoven
const ADVECT = `${HEAD}
uniform sampler2D velocity, source;
uniform vec2 simTexel;
uniform float dt;
uniform vec4 fade;
void main() {
  vec2 from = uv - dt * texture(velocity, uv).xy * simTexel;
  color = texture(source, from) / (1.0 + fade * dt);
}`;

// Aan de randen kaatst de stroming terug
const DIVERGENCE = `${HEAD}
uniform sampler2D velocity;
void main() {
  vec2 c = texture(velocity, uv).xy;
  float l = uvL.x < 0.0 ? -c.x : texture(velocity, uvL).x;
  float r = uvR.x > 1.0 ? -c.x : texture(velocity, uvR).x;
  float t = uvT.y > 1.0 ? -c.y : texture(velocity, uvT).y;
  float b = uvB.y < 0.0 ? -c.y : texture(velocity, uvB).y;
  color = vec4(0.5 * (r - l + t - b), 0.0, 0.0, 1.0);
}`;

const CURL = `${HEAD}
uniform sampler2D velocity;
void main() {
  float l = texture(velocity, uvL).y;
  float r = texture(velocity, uvR).y;
  float t = texture(velocity, uvT).x;
  float b = texture(velocity, uvB).x;
  color = vec4(0.5 * (r - l - t + b), 0.0, 0.0, 1.0);
}`;

// Kleine wervels iets versterken: daardoor krult de rook in plaats van uit te smeren
const VORTICITY = `${HEAD}
uniform sampler2D velocity, curl;
uniform float strength, dt;
void main() {
  float l = texture(curl, uvL).x;
  float r = texture(curl, uvR).x;
  float t = texture(curl, uvT).x;
  float b = texture(curl, uvB).x;
  float c = texture(curl, uv).x;
  vec2 force = 0.5 * vec2(abs(t) - abs(b), abs(r) - abs(l));
  force /= length(force) + 0.0001;
  force *= strength * c * vec2(1.0, -1.0);
  vec2 v = texture(velocity, uv).xy + force * dt;
  color = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`;

const PRESSURE = `${HEAD}
uniform sampler2D pressure, divergence;
void main() {
  float l = texture(pressure, uvL).x;
  float r = texture(pressure, uvR).x;
  float t = texture(pressure, uvT).x;
  float b = texture(pressure, uvB).x;
  color = vec4((l + r + t + b - texture(divergence, uv).x) * 0.25, 0.0, 0.0, 1.0);
}`;

const GRADIENT = `${HEAD}
uniform sampler2D pressure, velocity;
void main() {
  float l = texture(pressure, uvL).x;
  float r = texture(pressure, uvR).x;
  float t = texture(pressure, uvT).x;
  float b = texture(pressure, uvB).x;
  color = vec4(texture(velocity, uv).xy - 0.5 * vec2(r - l, t - b), 0.0, 1.0);
}`;

const SCALE = `${HEAD}
uniform sampler2D source;
uniform float amount;
void main() { color = texture(source, uv) * amount; }`;

// Tekenen: r = hoeveel inkt, g = hoeveel daarvan nog accentkleur heeft. Een zacht licht van linksboven op de
// glooiing van de inkt geeft de slierten wat diepte. Voorvermenigvuldigd met de dekking, op een doorzichtig canvas.
const DISPLAY = `${HEAD}
uniform sampler2D dye;
uniform vec3 ink, accent;
uniform float intensity;
void main() {
  // Een zachte vervaging over vijf punten: geen harde randjes, ook niet als het beeld wordt uitgerekt
  vec2 l = texture(dye, uvL).rg, r = texture(dye, uvR).rg, t = texture(dye, uvT).rg, b = texture(dye, uvB).rg;
  vec2 d = (texture(dye, uv).rg * 4.0 + l + r + t + b) / 8.0;
  vec3 normal = normalize(vec3(r.x - l.x, t.x - b.x, 0.5));
  float light = dot(normal, normalize(vec3(-0.45, 0.6, 0.65)));
  float amount = 1.0 - exp(-d.r * 1.6);
  float alpha = amount * intensity * (0.96 + 0.08 * light);
  vec3 tone = mix(ink, accent, clamp(d.g / (d.r + 0.0001), 0.0, 1.0));
  color = vec4(tone * alpha, alpha);
}`;

interface Target {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
}

interface Double {
  read: Target;
  write: Target;
  swap(): void;
}

interface Program {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const coarse = () => window.matchMedia("(pointer: coarse)").matches;

export function createInk(canvas: HTMLCanvasElement, options: InkOptions): InkHandle | null {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "low-power",
  });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;
  // Zwevendekommagetallen in de rasters: zonder deze uitbreiding kan het niet
  if (!gl.getExtension("EXT_color_buffer_half_float") && !gl.getExtension("EXT_color_buffer_float")) return null;

  // Een gsm of tablet krijgt een kleiner raster
  const small = coarse() || Math.min(window.innerWidth, window.innerHeight) < 600;
  const SIM = small ? 64 : 112;          // cellen aan de korte kant voor de stroming
  const DYE = small ? 320 : 512;         // cellen aan de korte kant voor de inkt
  const ITERATIONS = small ? 12 : 18;    // stappen in de drukberekening
  const RENDER_SCALE = 0.5;              // het canvas tekent op halve resolutie, de browser rekt het zacht uit

  // ---- shaders ----
  function compile(type: number, source: string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  function program(fragment: string, names: string[]): Program {
    const p = gl.createProgram()!;
    gl.attachShader(p, vertex);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragment));
    gl.bindAttribLocation(p, 0, "position");
    gl.linkProgram(p);
    const uniforms: Program["uniforms"] = {};
    for (const name of ["texel", ...names]) uniforms[name] = gl.getUniformLocation(p, name);
    return { program: p, uniforms };
  }

  const splatP = program(SPLAT, ["target", "aspect", "radius", "point", "value"]);
  const advectP = program(ADVECT, ["velocity", "source", "simTexel", "dt", "fade"]);
  const divergenceP = program(DIVERGENCE, ["velocity"]);
  const curlP = program(CURL, ["velocity"]);
  const vorticityP = program(VORTICITY, ["velocity", "curl", "strength", "dt"]);
  const pressureP = program(PRESSURE, ["pressure", "divergence"]);
  const gradientP = program(GRADIENT, ["pressure", "velocity"]);
  const scaleP = program(SCALE, ["source", "amount"]);
  const displayP = program(DISPLAY, ["dye", "ink", "accent", "intensity"]);
  if (!gl.getProgramParameter(displayP.program, gl.LINK_STATUS) || !gl.getProgramParameter(advectP.program, gl.LINK_STATUS)) return null;

  // Eén driehoek die het hele beeld bedekt
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);

  // ---- rasters ----
  function target(width: number, height: number, internal: number, format: number): Target {
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, fbo, width, height };
  }
  function double(width: number, height: number, internal: number, format: number): Double {
    const d: Double = {
      read: target(width, height, internal, format),
      write: target(width, height, internal, format),
      swap() { const t = d.read; d.read = d.write; d.write = t; },
    };
    return d;
  }
  function free(t: Target) {
    gl.deleteTexture(t.texture);
    gl.deleteFramebuffer(t.fbo);
  }

  const size = (short: number) => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const ratio = w / h;
    return ratio >= 1 ? [Math.round(short * ratio), short] : [short, Math.round(short / ratio)];
  };

  let velocity: Double, dye: Double, pressure: Double, divergence: Target, curl: Target;
  let simW = 0, simH = 0;
  function allocate() {
    if (velocity) [velocity.read, velocity.write, dye.read, dye.write, pressure.read, pressure.write, divergence, curl].forEach(free);
    [simW, simH] = size(SIM);
    const [dyeW, dyeH] = size(DYE);
    velocity = double(simW, simH, gl.RG16F, gl.RG);
    dye = double(dyeW, dyeH, gl.RG16F, gl.RG);
    pressure = double(simW, simH, gl.R16F, gl.RED);
    divergence = target(simW, simH, gl.R16F, gl.RED);
    curl = target(simW, simH, gl.R16F, gl.RED);
  }

  function fitCanvas() {
    const w = Math.max(1, Math.round((canvas.clientWidth || window.innerWidth) * RENDER_SCALE));
    const h = Math.max(1, Math.round((canvas.clientHeight || window.innerHeight) * RENDER_SCALE));
    canvas.width = w;
    canvas.height = h;
  }

  allocate();
  fitCanvas();
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) return null;

  // ---- tekenen ----
  function use(p: Program, texelW: number, texelH: number) {
    gl.useProgram(p.program);
    gl.uniform2f(p.uniforms.texel, 1 / texelW, 1 / texelH);
    return p.uniforms;
  }
  let unit = 0;
  function bind(location: WebGLUniformLocation | null, t: Target) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.texture);
    gl.uniform1i(location, unit);
    unit++;
  }
  function draw(output: Target | null) {
    if (output) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, output.fbo);
      gl.viewport(0, 0, output.width, output.height);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    unit = 0;
  }

  // ---- kleuren uit de site (--foreground en --accent), via een canvasje van 1 pixel zodat elke notatie werkt ----
  let ink = [0, 0, 0];
  let accent = [0, 0, 0];
  function readColor(name: string) {
    const probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    const c = probe.getContext("2d", { willReadFrequently: true });
    if (!c) return [0, 0, 0];
    // Via een onzichtbaar element: zo rekent de browser var(), light-dark() en het thema zelf uit
    const probeElement = document.createElement("span");
    probeElement.style.cssText = `position:absolute;visibility:hidden;color:var(${name})`;
    document.body.append(probeElement);
    c.fillStyle = getComputedStyle(probeElement).color || "#000";
    probeElement.remove();
    c.fillRect(0, 0, 1, 1);
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
    return [r / 255, g / 255, b / 255];
  }
  function refreshColors() {
    ink = readColor("--foreground");
    accent = readColor("--accent");
  }
  refreshColors();

  let intensity = options.intensity;
  let shownIntensity = intensity;

  function splat(x: number, y: number, dx: number, dy: number, amount: number, radius: number) {
    const aspect = simW / simH;
    let u = use(splatP, simW, simH);
    bind(u.target, velocity.read);
    gl.uniform1f(u.aspect, aspect);
    gl.uniform2f(u.point, x, y);
    gl.uniform4f(u.value, dx, dy, 0, 0);
    gl.uniform1f(u.radius, radius);
    draw(velocity.write);
    velocity.swap();

    if (amount <= 0) return;
    u = use(splatP, dye.read.width, dye.read.height);
    bind(u.target, dye.read);
    gl.uniform1f(u.aspect, aspect);
    gl.uniform2f(u.point, x, y);
    gl.uniform4f(u.value, amount, amount * 0.8, 0, 0);
    gl.uniform1f(u.radius, radius * 0.8);
    draw(dye.write);
    dye.swap();
  }

  function step(dt: number) {
    let u = use(curlP, simW, simH);
    bind(u.velocity, velocity.read);
    draw(curl);

    u = use(vorticityP, simW, simH);
    bind(u.velocity, velocity.read);
    bind(u.curl, curl);
    gl.uniform1f(u.strength, 4);
    gl.uniform1f(u.dt, dt);
    draw(velocity.write);
    velocity.swap();

    u = use(divergenceP, simW, simH);
    bind(u.velocity, velocity.read);
    draw(divergence);

    u = use(scaleP, simW, simH);
    bind(u.source, pressure.read);
    gl.uniform1f(u.amount, 0.8);
    draw(pressure.write);
    pressure.swap();

    u = use(pressureP, simW, simH);
    gl.uniform1i(u.divergence, 1);
    for (let i = 0; i < ITERATIONS; i++) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, divergence.texture);
      bind(u.pressure, pressure.read);
      draw(pressure.write);
      pressure.swap();
    }

    u = use(gradientP, simW, simH);
    bind(u.pressure, pressure.read);
    bind(u.velocity, velocity.read);
    draw(velocity.write);
    velocity.swap();

    u = use(advectP, simW, simH);
    bind(u.velocity, velocity.read);
    bind(u.source, velocity.read);
    gl.uniform2f(u.simTexel, 1 / simW, 1 / simH);
    gl.uniform1f(u.dt, dt);
    gl.uniform4f(u.fade, 0.25, 0.25, 0, 0);
    draw(velocity.write);
    velocity.swap();

    u = use(advectP, dye.read.width, dye.read.height);
    bind(u.velocity, velocity.read);
    bind(u.source, dye.read);
    gl.uniform2f(u.simTexel, 1 / simW, 1 / simH);
    gl.uniform1f(u.dt, dt);
    // De inkt dooft in een paar seconden uit; de accentkleur sneller, zodat oude slierten neutraal worden
    gl.uniform4f(u.fade, 0.55, 1.4, 0, 0);
    draw(dye.write);
    dye.swap();
  }

  function render() {
    const u = use(displayP, dye.read.width, dye.read.height);
    bind(u.dye, dye.read);
    gl.uniform3f(u.ink, ink[0], ink[1], ink[2]);
    gl.uniform3f(u.accent, accent[0], accent[1], accent[2]);
    gl.uniform1f(u.intensity, shownIntensity);
    draw(null);
  }

  // ---- het onzichtbare roerpunt: twee trage lussen over het scherm ----
  let clock = Math.random() * 100;
  const stirrers = [
    { fx: 0.071, fy: 0.053, px: 0, py: 1.3, last: null as null | [number, number] },
    { fx: 0.049, fy: 0.067, px: 2.1, py: 0.4, last: null as null | [number, number] },
  ];
  function ambient(dt: number) {
    for (const s of stirrers) {
      const x = 0.5 + 0.38 * Math.sin(clock * s.fx * 6.283 + s.px) * Math.cos(clock * 0.013 + s.py);
      const y = 0.5 + 0.34 * Math.sin(clock * s.fy * 6.283 + s.py);
      if (s.last) {
        const vx = ((x - s.last[0]) / dt) * simW;
        const vy = ((y - s.last[1]) / dt) * simH;
        splat(x, y, vx * dt * 5 * ambientLevel, vy * dt * 5 * ambientLevel, 0.03 * dt * 60 * ambientLevel, 0.008);
      }
      s.last = [x, y];
    }
  }

  // ---- de aanwijzer ----
  let pointer: { x: number; y: number; t: number } | null = null;
  const queue: [number, number, number, number, number][] = [];
  let lastTouch = -Infinity;
  let ambientLevel = 1;
  function onMove(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = 1 - (event.clientY - rect.top) / rect.height;
    const now = event.timeStamp;
    lastTouch = performance.now();
    if (pointer && now - pointer.t < 100) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const speed = Math.hypot(dx * rect.width, dy * rect.height); // in pixels sinds vorige keer
      const amount = Math.min(0.35, speed * 0.005);
      // Duw in cellen per seconde, begrensd zodat een snelle zwiep niet alles opblaast
      const scale = Math.min(1, 40 / (speed + 0.001));
      queue.push([x, y, dx * simW * 60 * scale * 0.9, dy * simH * 60 * scale * 0.9, amount]);
    }
    pointer = { x, y, t: now };
  }
  const onLeave = () => { pointer = null; };

  // ---- de lus ----
  let frame = 0;
  let running = false;
  let paused = false;
  let previous = 0;

  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    const elapsed = now - previous;
    // Hooguit 60 beelden per seconde, ook op een scherm van 120 Hz
    const idle = now - lastTouch > 1200;
    const budget = 15;
    if (elapsed < budget) return;
    previous = now;
    const dt = Math.min(elapsed / 1000, 1 / 30);
    clock += dt;

    // Het roerpunt valt stil terwijl jij roert, en komt daarna zacht terug
    ambientLevel += ((idle ? 1 : 0) - ambientLevel) * Math.min(1, dt * 1.5);
    shownIntensity += (intensity - shownIntensity) * Math.min(1, dt * 3);

    if (ambientLevel > 0.02) ambient(dt);
    else stirrers.forEach((s) => { s.last = null; });
    for (const [x, y, dx, dy, amount] of queue.splice(0)) splat(x, y, dx, dy, amount, 0.0045);
    step(dt);
    render();
  }

  function start() {
    if (running || paused || options.still || document.hidden) return;
    running = true;
    previous = performance.now();
    frame = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(frame);
  }

  // Meteen al wat inkt, zodat de pagina niet leeg begint: een paar seconden vooruit rekenen
  function warmUp(steps: number) {
    for (let i = 0; i < steps; i++) {
      clock += 1 / 30;
      ambient(1 / 30);
      step(1 / 30);
    }
    render();
  }
  warmUp(options.still ? 150 : 45);
  start();

  // Andere grootte: alleen opnieuw opbouwen als de breedte verandert of de hoogte flink (de adresbalk van een gsm
  // die in- en uitschuift telt niet: dan rekt de browser het beeld gewoon wat uit)
  let lastW = canvas.clientWidth;
  let lastH = canvas.clientHeight;
  let resizeTimer = 0;
  function onResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === lastW && Math.abs(h - lastH) < lastH * 0.25) return;
      lastW = w;
      lastH = h;
      fitCanvas();
      allocate();
      stirrers.forEach((s) => { s.last = null; });
      warmUp(options.still ? 150 : 30);
    }, 150);
  }

  const onVisibility = () => (document.hidden ? stop() : start());
  const onLost = (event: Event) => { event.preventDefault(); stop(); canvas.style.display = "none"; };

  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  document.addEventListener("pointerleave", onLeave);
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    pause() { paused = true; stop(); },
    resume() { paused = false; start(); },
    setIntensity(value) {
      intensity = value;
      if (options.still || !running) { shownIntensity = value; render(); }
    },
    refreshColors() { refreshColors(); render(); },
    destroy() {
      stop();
      window.clearTimeout(resizeTimer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

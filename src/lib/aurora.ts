// De aurora achter de site: zachte kleurbanden die traag golven, zoals noorderlicht, getekend op de grafische kaart.
// Rond de muis (of je vinger) buigen de banden wat mee. De kleuren staan in components/site/backdrop.tsx.
// Zuinig: alles is zacht, dus het wordt getekend op een kwart van de resolutie en de browser rekt het uit.
// Pauzeert in een tabblad op de achtergrond en als er een project open staat; bij "minder beweging" één stil beeld.

export interface BackdropHandle {
  pause(): void;
  resume(): void;
  setIntensity(value: number): void;
  destroy(): void;
}

export interface AuroraOptions {
  /** Hoe sterk de kleur is, 0 tot 1. */
  intensity: number;
  still: boolean;
  /** Vijf kleuren, rgb van 0 tot 1. */
  colors: number[][];
}

const VERTEX = `#version 300 es
in vec2 position;
out vec2 uv;
void main() { uv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform float time, aspect, intensity;
uniform vec2 pointer;
uniform float pull;
uniform vec3 c0, c1, c2, c3, c4;
`;


const AURORA = `${HEAD}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
vec3 ramp(float x) {
  x = clamp(x, 0.0, 1.0) * 4.0;
  if (x < 1.0) return mix(c0, c1, x);
  if (x < 2.0) return mix(c1, c2, x - 1.0);
  if (x < 3.0) return mix(c2, c3, x - 2.0);
  return mix(c3, c4, x - 3.0);
}
void main() {
  vec2 p = vec2(uv.x * aspect, uv.y) * 0.9;
  // Rond de aanwijzer buigen de banden mee
  vec2 m = vec2(pointer.x * aspect, pointer.y) * 0.9;
  vec2 toward = p - m;
  p += vec2(-toward.y, toward.x) * exp(-dot(toward, toward) / 0.08) * 0.35 * pull;
  float t = time * 0.035;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t));
  float f = fbm(p + 1.8 * q + vec2(t * 0.6, 0.0));
  // Banden: zacht oplichtend waar f in het midden zit
  float band = smoothstep(0.3, 0.62, f) * (1.0 - smoothstep(0.62, 0.95, f) * 0.6);
  vec3 tone = ramp(q.x * 1.3 - 0.15 + f * 0.4);
  float alpha = band * intensity;
  color = vec4(tone * alpha, alpha);
}`;

export function createAurora(canvas: HTMLCanvasElement, options: AuroraOptions): BackdropHandle | null {
  const context = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;
  const SCALE = 0.25;

  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, AURORA));
  gl.bindAttribLocation(program, 0, "position");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const uTime = u("time"), uAspect = u("aspect"), uIntensity = u("intensity"), uPointer = u("pointer"), uPull = u("pull");

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  options.colors.slice(0, 5).forEach((c, i) => gl.uniform3f(u(`c${i}`), c[0], c[1], c[2]));

  function fit() {
    canvas.width = Math.max(1, Math.round((canvas.clientWidth || window.innerWidth) * SCALE));
    canvas.height = Math.max(1, Math.round((canvas.clientHeight || window.innerHeight) * SCALE));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(uAspect, canvas.width / canvas.height);
  }
  fit();

  let intensity = options.intensity;
  let shown = intensity;
  let time = Math.random() * 200;
  // De aanwijzer: waar hij is, en hoe sterk hij trekt (zakt weg als je stilhoudt)
  const target = { x: 0.5, y: 0.5 };
  const eased = { x: 0.5, y: 0.5 };
  let pull = 0;
  let lastMove = -Infinity;

  function draw() {
    gl.uniform1f(uTime, time);
    gl.uniform1f(uIntensity, shown);
    gl.uniform2f(uPointer, eased.x, eased.y);
    gl.uniform1f(uPull, pull);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let frame = 0, running = false, paused = false, previous = 0;
  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    const elapsed = now - previous;
    if (elapsed < 15) return;
    previous = now;
    const dt = Math.min(elapsed / 1000, 1 / 20);
    time += dt;
    const follow = Math.min(1, dt * 2.5);
    eased.x += (target.x - eased.x) * follow;
    eased.y += (target.y - eased.y) * follow;
    const active = now - lastMove < 2500 ? 0.45 : 0;
    pull += (active - pull) * Math.min(1, dt * 0.8);
    shown += (intensity - shown) * Math.min(1, dt * 3);
    draw();
  }
  function start() {
    if (running || paused || options.still || document.hidden) return;
    running = true;
    previous = performance.now();
    frame = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(frame); }

  function onMove(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    target.x = (event.clientX - rect.left) / rect.width;
    target.y = 1 - (event.clientY - rect.top) / rect.height;
    lastMove = performance.now();
  }
  let resizeTimer = 0;
  const onResize = () => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { fit(); draw(); }, 150); };
  const onVisibility = () => (document.hidden ? stop() : start());

  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);

  draw();
  start();

  return {
    pause() { paused = true; stop(); },
    resume() { paused = false; start(); },
    setIntensity(value) { intensity = value; if (!running) { shown = value; draw(); } },
    destroy() {
      stop();
      window.clearTimeout(resizeTimer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

// Ambient fluid behind the page, ported from Leyden's fluid.js (MIT, same author): a
// stable-fluids velocity solver on WebGL2 where each pixel is tinted by how fast the fluid
// moves there. The cursor drives the brush; when it rests, an auto-pilot glides instead.

export interface FluidOptions {
  background: string; // page colour the flow is mixed over
  palette: string[]; // slow → fast
  strength: number; // how strongly the flow shows over the background
}

const CFG = {
  resolution: 0.5,
  mouseForce: 15,
  cursorSize: 300,
  dt: 0.011,
  iterationsPoisson: 38,
  dissipation: 0.992,
  autoSpeed: 0.28,
  autoIntensity: 6.4,
  takeoverDuration: 0.25,
  autoResumeDelay: 350,
  autoRampDuration: 1.4,
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const FULL_VS = `#version 300 es
in vec2 aPos; out vec2 uv;
void main(){ uv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
const BRUSH_VS = `#version 300 es
in vec2 aPos; uniform vec2 center, scale, px; out vec2 vUv;
void main(){ vec2 pos = aPos * .5 * scale * 2. * px + center; vUv = aPos * .5 + .5; gl_Position = vec4(pos, 0., 1.); }`;
const FS = (body: string) => `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; in vec2 vUv; out vec4 o;
${body}`;

const SRC: Record<string, [string, string]> = {
  // BFECC advection: trace back, forward again, correct half the error, trace back once more.
  advect: [FULL_VS, FS(`uniform sampler2D velocity; uniform float dt, dissipation; uniform vec2 fboSize;
void main(){
  vec2 ratio = max(fboSize.x, fboSize.y) / fboSize;
  vec2 v0 = texture(velocity, uv).xy;
  vec2 back = uv - v0 * dt * ratio;
  vec2 v1 = texture(velocity, back).xy;
  vec2 err = (back + v1 * dt * ratio) - uv;
  vec2 fixedUv = uv - err / 2.;
  vec2 v2 = texture(velocity, fixedUv).xy;
  o = vec4(texture(velocity, fixedUv - v2 * dt * ratio).xy * dissipation, 0., 0.);
}`)],
  brush: [BRUSH_VS, FS(`uniform vec2 force;
void main(){ vec2 c = (vUv - .5) * 2.; float d = 1. - min(length(c), 1.); d *= d; o = vec4(force * d, 0., 1.); }`)],
  divergence: [FULL_VS, FS(`uniform sampler2D velocity; uniform vec2 px; uniform float dt;
void main(){
  float x0 = texture(velocity, uv - vec2(px.x, 0.)).x, x1 = texture(velocity, uv + vec2(px.x, 0.)).x;
  float y0 = texture(velocity, uv - vec2(0., px.y)).y, y1 = texture(velocity, uv + vec2(0., px.y)).y;
  o = vec4((x1 - x0 + y1 - y0) / 2. / dt);
}`)],
  poisson: [FULL_VS, FS(`uniform sampler2D pressure, divergence; uniform vec2 px;
void main(){
  float p0 = texture(pressure, uv + vec2(px.x * 2., 0.)).r, p1 = texture(pressure, uv - vec2(px.x * 2., 0.)).r;
  float p2 = texture(pressure, uv + vec2(0., px.y * 2.)).r, p3 = texture(pressure, uv - vec2(0., px.y * 2.)).r;
  o = vec4((p0 + p1 + p2 + p3) / 4. - texture(divergence, uv).r);
}`)],
  project: [FULL_VS, FS(`uniform sampler2D pressure, velocity; uniform vec2 px; uniform float dt;
void main(){
  float p0 = texture(pressure, uv + vec2(px.x, 0.)).r, p1 = texture(pressure, uv - vec2(px.x, 0.)).r;
  float p2 = texture(pressure, uv + vec2(0., px.y)).r, p3 = texture(pressure, uv - vec2(0., px.y)).r;
  o = vec4(texture(velocity, uv).xy - vec2(p0 - p1, p2 - p3) * .5 * dt, 0., 1.);
}`)],
  // Colour by speed; a touch of noise keeps the gradients from banding.
  display: [FULL_VS, FS(`uniform sampler2D velocity, palette; uniform vec3 bg; uniform float time, strength;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float l = clamp(length(texture(velocity, uv).xy), 0., 1.);
  vec3 c = mix(bg, texture(palette, vec2(l, .5)).rgb, l * strength);
  c += (h(gl_FragCoord.xy + fract(time)) - .5) * (2. / 255.);
  o = vec4(c, 1.);
}`)],
};

type Target = { tex: WebGLTexture; fb: WebGLFramebuffer };
type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

/** Starts the fluid on `canvas`. Returns a stop function, or null when WebGL2 is unavailable. */
export function startFluid(canvas: HTMLCanvasElement, opts: FluidOptions): { stop: () => void; burst: (x: number, y: number) => void } | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  const BG = rgb(opts.background).map((v) => v / 255);

  function compile(type: number, src: string) {
    const s = gl!.createShader(type)!;
    gl!.shaderSource(s, src);
    gl!.compileShader(s);
    if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) ?? "shader");
    return s;
  }
  const programs: Record<string, Program> = {};
  for (const [name, [vs, fs]] of Object.entries(SRC)) {
    const p = gl.createProgram()!;
    // Each fragment shader keeps only the varying its vertex shader writes (uv or vUv).
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, vs === FULL_VS ? fs.replace(" in vec2 vUv;", "") : fs.replace("in vec2 uv; ", "")));
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "program");
    const u: Program["u"] = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i)!.name;
      u[n] = gl.getUniformLocation(p, n);
    }
    programs[name] = { p, u };
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const draw = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  const paletteTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, paletteTex);
  const pal = new Uint8Array(opts.palette.flatMap((hex) => [...rgb(hex), 255]));
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, opts.palette.length, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pal);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  function target(w: number, h: number): Target {
    const tex = gl!.createTexture()!;
    gl!.bindTexture(gl!.TEXTURE_2D, tex);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, w, h, 0, gl!.RGBA, gl!.HALF_FLOAT, null);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    const fb = gl!.createFramebuffer()!;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, tex, 0);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    return { tex, fb };
  }

  // vel0 holds the velocity between frames; vel1 is the advected + forced copy.
  let W = 1, H = 1, px = [1, 1];
  let fbo: Record<"vel0" | "vel1" | "div" | "p0" | "p1", Target> | null = null;
  function init() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    W = Math.max(1, Math.round(canvas.clientWidth * CFG.resolution));
    H = Math.max(1, Math.round(canvas.clientHeight * CFG.resolution));
    px = [1 / W, 1 / H];
    if (fbo) Object.values(fbo).forEach((t) => { gl!.deleteTexture(t.tex); gl!.deleteFramebuffer(t.fb); });
    fbo = { vel0: target(W, H), vel1: target(W, H), div: target(W, H), p0: target(W, H), p1: target(W, H) };
  }

  let unit = 0;
  function bind(name: string, dst: Target | null) {
    const prog = programs[name];
    gl!.useProgram(prog.p);
    unit = 0;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, dst ? dst.fb : null);
    if (dst) gl!.viewport(0, 0, W, H);
    else gl!.viewport(0, 0, canvas.width, canvas.height);
    return prog.u;
  }
  function tex(loc: WebGLUniformLocation | null, t: WebGLTexture | null) {
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.bindTexture(gl!.TEXTURE_2D, t);
    gl!.uniform1i(loc, unit++);
  }

  // Add one brush stroke of force into vel1 (additive blending), centred in NDC.
  function brush(cx: number, cy: number, fx: number, fy: number, size = CFG.cursorSize) {
    const rx = size * px[0], ry = size * px[1];
    const x = Math.min(Math.max(cx, -1 + rx + px[0] * 2), 1 - rx - px[0] * 2);
    const y = Math.min(Math.max(cy, -1 + ry + px[1] * 2), 1 - ry - px[1] * 2);
    const u = bind("brush", fbo!.vel1);
    gl!.uniform2f(u.force, fx, fy);
    gl!.uniform2f(u.center, x, y);
    gl!.uniform2f(u.scale, size, size);
    gl!.uniform2fv(u.px, px);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE);
    draw();
    gl!.disable(gl!.BLEND);
  }

  const bursts: [number, number, number, number, number][] = [];

  function step(force: [number, number] | null) {
    const f = fbo!;
    let u = bind("advect", f.vel1);
    tex(u.velocity, f.vel0.tex);
    gl!.uniform1f(u.dt, CFG.dt);
    gl!.uniform1f(u.dissipation, CFG.dissipation);
    gl!.uniform2f(u.fboSize, W, H);
    draw();

    if (force) brush(mouse.x, mouse.y, force[0], force[1]);
    for (const b of bursts.splice(0)) brush(...b);

    u = bind("divergence", f.div);
    tex(u.velocity, f.vel1.tex);
    gl!.uniform2fv(u.px, px);
    gl!.uniform1f(u.dt, CFG.dt);
    draw();

    // Jacobi iterations, warm-started from last frame's pressure; an even count ends in p0.
    for (let i = 0; i < CFG.iterationsPoisson; i++) {
      const [src, dst] = i % 2 === 0 ? [f.p0, f.p1] : [f.p1, f.p0];
      u = bind("poisson", dst);
      tex(u.pressure, src.tex);
      tex(u.divergence, f.div.tex);
      gl!.uniform2fv(u.px, px);
      draw();
    }

    u = bind("project", f.vel0);
    tex(u.pressure, f.p0.tex);
    tex(u.velocity, f.vel1.tex);
    gl!.uniform2fv(u.px, px);
    gl!.uniform1f(u.dt, CFG.dt);
    draw();
  }

  function render(t: number) {
    const u = bind("display", null);
    tex(u.velocity, fbo!.vel0.tex);
    tex(u.palette, paletteTex);
    gl!.uniform3fv(u.bg, BG);
    gl!.uniform1f(u.time, t * 0.001);
    gl!.uniform1f(u.strength, opts.strength);
    draw();
  }

  // The brush position: the cursor, or the auto-pilot. All positions are NDC (-1..1, y up).
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, ox: 0, oy: 0, auto: false, take: null as null | { fx: number; fy: number; tx: number; ty: number; start: number } };
  let lastUser = performance.now() - CFG.autoResumeDelay;
  const pilot = { active: false, x: 0, y: 0, tx: 0, ty: 0, hx: 1, hy: 0, last: 0, since: 0 };
  const pickTarget = () => { pilot.tx = (Math.random() * 2 - 1) * 0.8; pilot.ty = (Math.random() * 2 - 1) * 0.8; };
  pickTarget();

  const onMove = (e: PointerEvent) => {
    const nx = (e.clientX / innerWidth) * 2 - 1, ny = -((e.clientY / innerHeight) * 2 - 1);
    lastUser = performance.now();
    pilot.active = false;
    if (mouse.auto && !mouse.take) {
      // Ease from wherever the auto-pilot was to the cursor, instead of jumping.
      mouse.take = { fx: mouse.x, fy: mouse.y, tx: nx, ty: ny, start: performance.now() };
      mouse.auto = false;
      return;
    }
    mouse.tx = nx;
    mouse.ty = ny;
  };
  addEventListener("pointermove", onMove, { passive: true });

  function updatePilot(now: number) {
    if (now - lastUser < CFG.autoResumeDelay) { pilot.active = false; mouse.auto = false; return; }
    if (!pilot.active) {
      pilot.active = true;
      pilot.x = mouse.x; pilot.y = mouse.y;
      pilot.last = now; pilot.since = now;
      const l = Math.hypot(pilot.tx - pilot.x, pilot.ty - pilot.y) || 1;
      pilot.hx = (pilot.tx - pilot.x) / l; pilot.hy = (pilot.ty - pilot.y) / l;
    }
    mouse.auto = true;
    let dt = (now - pilot.last) / 1000;
    pilot.last = now;
    if (dt > 0.2) dt = 0.016;
    let dx = pilot.tx - pilot.x, dy = pilot.ty - pilot.y;
    if (Math.hypot(dx, dy) < 0.25) { pickTarget(); dx = pilot.tx - pilot.x; dy = pilot.ty - pilot.y; }
    const dl = Math.hypot(dx, dy) || 1;
    // Turn the heading gradually toward the target, so the path curves instead of zig-zagging.
    const k = 1 - Math.exp(-0.8 * dt);
    pilot.hx += (dx / dl - pilot.hx) * k;
    pilot.hy += (dy / dl - pilot.hy) * k;
    const hl = Math.hypot(pilot.hx, pilot.hy) || 1;
    pilot.hx /= hl; pilot.hy /= hl;
    const r = Math.min(1, (now - pilot.since) / (CFG.autoRampDuration * 1000));
    const ramp = r * r * (3 - 2 * r);
    pilot.x = Math.max(-1, Math.min(1, pilot.x + pilot.hx * CFG.autoSpeed * dt * ramp));
    pilot.y = Math.max(-1, Math.min(1, pilot.y + pilot.hy * CFG.autoSpeed * dt * ramp));
    mouse.x = mouse.tx = pilot.x;
    mouse.y = mouse.ty = pilot.y;
  }

  // This frame's force, or null when the brush hasn't moved.
  function updateMouse(now: number, dt: number): [number, number] | null {
    if (mouse.take) {
      const e = (now - mouse.take.start) / (CFG.takeoverDuration * 1000);
      if (e >= 1) {
        mouse.x = mouse.tx = mouse.take.tx; mouse.y = mouse.ty = mouse.take.ty;
        mouse.ox = mouse.x; mouse.oy = mouse.y;
        mouse.take = null;
        return null;
      }
      const s = e * e * (3 - 2 * e);
      mouse.x = mouse.tx = mouse.take.fx + (mouse.take.tx - mouse.take.fx) * s;
      mouse.y = mouse.ty = mouse.take.fy + (mouse.take.ty - mouse.take.fy) * s;
    } else if (!mouse.auto) {
      const k = 1 - Math.exp(-6 * Math.min(0.05, dt));
      mouse.x += (mouse.tx - mouse.x) * k;
      mouse.y += (mouse.ty - mouse.y) * k;
    }
    let dx = mouse.x - mouse.ox, dy = mouse.y - mouse.oy;
    mouse.ox = mouse.x; mouse.oy = mouse.y;
    if (mouse.auto && !mouse.take) { dx *= CFG.autoIntensity; dy *= CFG.autoIntensity; }
    if (dx === 0 && dy === 0) return null;
    return [(dx / 2) * CFG.mouseForce, (dy / 2) * CFG.mouseForce];
  }

  let running = false, last = 0;
  function frame(t: number) {
    if (!running) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    updatePilot(performance.now());
    step(updateMouse(performance.now(), dt));
    render(t);
    requestAnimationFrame(frame);
  }
  const start = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  const pause = () => { running = false; };
  const onVisibility = () => (document.hidden ? pause() : start());

  init();
  let resizeTimer: ReturnType<typeof setTimeout>;
  const ro = new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(init, 150); });
  ro.observe(canvas);
  document.addEventListener("visibilitychange", onVisibility);
  start();

  return {
    stop: () => {
      pause();
      ro.disconnect();
      removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    },
    // A ring of force around a point in viewport pixels, e.g. when a payment lands.
    burst: (x: number, y: number) => {
      const cx = (x / innerWidth) * 2 - 1, cy = -((y / innerHeight) * 2 - 1);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        bursts.push([cx + Math.cos(a) * 0.08, cy + Math.sin(a) * 0.12, Math.cos(a) * 0.35, Math.sin(a) * 0.35, 90]);
      }
    },
  };
}

/** Pushes the page's fluid outward from the centre of `el` (handled by the Fluid component). */
export function burstFrom(el: Element | null) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  dispatchEvent(new CustomEvent("tender:burst", { detail: { x: r.left + r.width / 2, y: r.top + r.height / 2 } }));
}

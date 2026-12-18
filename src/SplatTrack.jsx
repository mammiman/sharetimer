import React, { useEffect, useRef, useState } from 'react';
import RaceTrack from './RaceTrack.jsx';
import { pickCircuit, travelled } from './track.js';
import { buildScene, lerpTexels, lineAt, themeOf, STRIDE } from './splatScene.js';

const VERT = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uData;
uniform mat4 uView;
uniform vec2 uViewport;
uniform vec2 uFocal;
uniform float uProgress;
uniform float uTime;
uniform vec3 uCar;
in vec2 aCorner;
in uint aIndex;
out vec4 vColor;
out vec2 vPos;
out float vSharp;

ivec2 texel(int i, int k) {
  int t = i * 4 + k;
  return ivec2(t & 1023, t >> 10);
}

void main() {
  int i = int(aIndex);
  vec4 d0 = texelFetch(uData, texel(i, 0), 0);
  vec4 d1 = texelFetch(uData, texel(i, 1), 0);
  vec4 q = texelFetch(uData, texel(i, 2), 0);
  vec4 d3 = texelFetch(uData, texel(i, 3), 0);
  float kind = d1.w;
  float u = d0.w;
  vec3 pos = d0.xyz;
  if (kind > 2.5 && kind < 3.5) pos += uCar;

  vec3 col = d3.rgb;
  float alpha = d3.a;
  bool lit = u >= 0.0 && u <= uProgress;
  if (kind > 0.5 && kind < 1.5) {
    if (lit) col = mix(col, vec3(0.2, 0.2, 0.23), 0.66);
  } else if (kind > 4.5 && kind < 5.5) {
    alpha *= lit ? 0.35 : 1.0;
  } else if (kind > 3.5 && kind < 4.5) {
    alpha *= 0.55 + 0.45 * sin(uTime * 1.4 + float(i) * 1.7);
  } else if (kind > 2.5 && kind < 3.5) {
    alpha *= 0.85 + 0.15 * sin(uTime * 6.0);
  }

  vec4 cam = uView * vec4(pos, 1.0);
  float tz = -cam.z;
  if (tz < 0.05) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); vColor = vec4(0.0); vPos = vec2(0.0); return; }

  vec4 qq = q;
  float x = qq.x, y = qq.y, z = qq.z, w = qq.w;
  mat3 R = mat3(
    1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + w * z), 2.0 * (x * z - w * y),
    2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x),
    2.0 * (x * z + w * y), 2.0 * (y * z - w * x), 1.0 - 2.0 * (x * x + y * y)
  );
  mat3 M = mat3(R[0] * d1.x, R[1] * d1.y, R[2] * d1.z);
  mat3 Sigma = M * transpose(M);

  mat3 W = mat3(uView);
  vec3 j0 = vec3(uFocal.x / tz, 0.0, uFocal.x * cam.x / (tz * tz));
  vec3 j1 = vec3(0.0, uFocal.y / tz, uFocal.y * cam.y / (tz * tz));
  vec3 a = j0 * W;
  vec3 b = j1 * W;
  float c00 = dot(a, Sigma * a) + 0.3;
  float c01 = dot(a, Sigma * b);
  float c11 = dot(b, Sigma * b) + 0.3;

  float mid = 0.5 * (c00 + c11);
  float rad = length(vec2(0.5 * (c00 - c11), c01));
  float l1 = mid + rad;
  float l2 = max(mid - rad, 0.1);
  vec2 v1 = abs(c01) < 1e-5 ? (c00 >= c11 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) : normalize(vec2(c01, l1 - c00));
  vec2 v2 = vec2(v1.y, -v1.x);
  vec2 major = min(sqrt(2.0 * l1), 700.0) * v1;
  vec2 minor = min(sqrt(2.0 * l2), 700.0) * v2;

  vec4 clip = vec4(0.0);
  // projection handled in JS: pass focal and aspect so clip = (fx*x/tz, fy*y/tz) in pixels
  vec2 centrePx = vec2(uFocal.x * cam.x / tz, uFocal.y * cam.y / tz);
  vec2 ndc = (centrePx + aCorner.x * major + aCorner.y * minor) * 2.0 / uViewport;
  float depth = clamp(tz / 40.0, 0.0, 0.99);
  gl_Position = vec4(ndc, depth * 2.0 - 1.0, 1.0);

  float fade = smoothstep(0.05, 0.4, tz);
  vColor = vec4(col, alpha * fade);
  vPos = aCorner;
  vSharp = (kind > 0.5 && kind < 1.5) || (kind > 2.5 && kind < 3.5) || kind > 6.5 ? 1.0 : 0.0;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vPos;
in float vSharp;
out vec4 outColor;
void main() {
  float r2 = dot(vPos, vPos);
  if (r2 > 4.0) discard;
  float g = mix(exp(-r2), exp(-pow(r2 / 1.7, 3.0)), vSharp);
  float a = vColor.a * g;
  if (a < 0.004) discard;
  outColor = vec4(vColor.rgb * a, a);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
  return s;
}

function lookAt(eye, target, up = [0, 1, 0]) {
  const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(...f); f[0] /= fl; f[1] /= fl; f[2] /= fl;
  let s = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
  const sl = Math.hypot(...s); s = [s[0] / sl, s[1] / sl, s[2] / sl];
  const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
  return new Float32Array([
    s[0], u[0], -f[0], 0,
    s[1], u[1], -f[1], 0,
    s[2], u[2], -f[2], 0,
    -(s[0] * eye[0] + s[1] * eye[1] + s[2] * eye[2]),
    -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]),
    f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2],
    1,
  ]);
}

function viewPoint(view, p) {
  return [
    view[0] * p[0] + view[4] * p[1] + view[8] * p[2] + view[12],
    view[1] * p[0] + view[5] * p[1] + view[9] * p[2] + view[13],
    view[2] * p[0] + view[6] * p[1] + view[10] * p[2] + view[14],
  ];
}

function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl2');
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
  gl.useProgram(prog);
  const U = n => gl.getUniformLocation(prog, n);
  const uni = { data: U('uData'), view: U('uView'), viewport: U('uViewport'), focal: U('uFocal'), progress: U('uProgress'), time: U('uTime'), car: U('uCar') };

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const cornerBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-2, -2, 2, -2, -2, 2, 2, 2]), gl.STATIC_DRAW);
  const aCorner = gl.getAttribLocation(prog, 'aCorner');
  gl.enableVertexAttribArray(aCorner);
  gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);

  const idxBuf = gl.createBuffer();
  const aIndex = gl.getAttribLocation(prog, 'aIndex');
  gl.bindBuffer(gl.ARRAY_BUFFER, idxBuf);
  gl.enableVertexAttribArray(aIndex);
  gl.vertexAttribIPointer(aIndex, 1, gl.UNSIGNED_INT, 0, 0);
  gl.vertexAttribDivisor(aIndex, 1);

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(uni.data, 0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);

  let count = 0;
  let rows = 0;
  return {
    gl, uni, idxBuf,
    init(n) {
      count = n;
      rows = Math.ceil((n * 4) / 1024);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, rows, 0, gl.RGBA, gl.FLOAT, null);
      return new Float32Array(1024 * rows * 4);
    },
    update(data) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, rows, gl.RGBA, gl.FLOAT, data);
    },
    setOrder(order) {
      gl.bindBuffer(gl.ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, order, gl.DYNAMIC_DRAW);
    },
    draw(w, h, fx, fy, view, progress, time, car) {
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniformMatrix4fv(uni.view, false, view);
      gl.uniform2f(uni.viewport, w, h);
      gl.uniform2f(uni.focal, fx, fy);
      gl.uniform1f(uni.progress, progress);
      gl.uniform1f(uni.time, time);
      gl.uniform3f(uni.car, car[0], car[1], car[2]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    },
    dispose() {
      const ext = gl.getExtension('WEBGL_lose_context');
      ext && ext.loseContext();
    },
  };
}

function sortOrder(texels, count, view, car, order, keys) {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < count; i++) {
    const o = i * STRIDE;
    let x = texels[o], y = texels[o + 1], z = texels[o + 2];
    if (texels[o + 7] === 3) { x += car[0]; y += car[1]; z += car[2]; }
    const k = view[2] * x + view[6] * y + view[10] * z + view[14];
    keys[i] = k;
    if (texels[o + 7] === 6) continue; // map plate: always drawn first
    if (k < min) min = k;
    if (k > max) max = k;
  }
  for (let i = 0; i < count; i++) if (texels[i * STRIDE + 7] === 6) keys[i] = min;
  const BINS = 65535;
  const scale = max > min ? BINS / (max - min) : 0;
  const counts = new Uint32Array(BINS + 2);
  for (let i = 0; i < count; i++) counts[((keys[i] - min) * scale) | 0]++;
  for (let i = 1; i < counts.length; i++) counts[i] += counts[i - 1];
  // ascending view-space z: farthest (most negative) first = back to front
  for (let i = count - 1; i >= 0; i--) order[--counts[((keys[i] - min) * scale) | 0]] = i;
}

function SplatCanvas({ timer, now, children, label, previewDuration }) {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const live = useRef({ timer, now });
  live.current = { timer, now };
  const [failed, setFailed] = useState(false);
  const circuit = pickCircuit(previewDuration ?? timer.duration);
  const target = useRef(circuit);
  target.current = circuit;
  const [hr, hg, hb] = themeOf(circuit);
  const themeStyle = { '--theme': `rgb(${Math.round(hr * 255)} ${Math.round(hg * 255)} ${Math.round(hb * 255)})` };

  useEffect(() => {
    let renderer;
    try { renderer = createRenderer(canvas.current); } catch { setFailed(true); return undefined; }
    const first = buildScene(target.current);
    const count = first.count;
    const padded = renderer.init(count);
    const texels = padded.subarray(0, count * STRIDE);
    texels.set(first.texels);
    renderer.update(padded);
    const order = new Uint32Array(count);
    const keys = new Float32Array(count);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const morph = { id: first.id, from: null, to: null, start: 0, active: false, lineStart: first.lineStart };

    const cam = { az: 0.6, pitch: 0.82, drag: false, lastX: 0, lastY: 0 };
    let visible = true, raf = 0, frame = 0, lastTs = 0;
    const t0 = performance.now();
    const fovY = 0.84;

    const onDown = e => { cam.drag = true; cam.lastX = e.clientX; cam.lastY = e.clientY; canvas.current.setPointerCapture?.(e.pointerId); };
    const onMove = e => {
      if (!cam.drag) return;
      cam.az -= (e.clientX - cam.lastX) * 0.006;
      cam.pitch = Math.min(1.35, Math.max(0.35, cam.pitch + (e.clientY - cam.lastY) * 0.004));
      cam.lastX = e.clientX; cam.lastY = e.clientY;
    };
    const onUp = () => { cam.drag = false; };
    const el = canvas.current;
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0 });
    io.observe(wrap.current);

    const project = (view, p, w, h, fx, fy) => {
      const v = viewPoint(view, p);
      const tz = -v[2];
      return [w / 2 + (fx * v[0]) / tz, h / 2 - (fy * v[1]) / tz, tz];
    };

    const render = ts => {
      raf = requestAnimationFrame(render);
      if (!visible || document.hidden) return;

      // Morph towards whichever circuit is currently wanted (selected or hovered)
      const want = target.current;
      if (want.id !== morph.id) {
        const dest = buildScene(want);
        morph.id = want.id;
        morph.to = dest.texels;
        morph.from = texels.slice();
        morph.start = ts;
        morph.active = true;
      }
      if (morph.active) {
        const p = reduce ? 1 : Math.min(1, (ts - morph.start) / 900);
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        lerpTexels(texels, morph.from, morph.to, e, count);
        renderer.update(padded);
        if (p >= 1) morph.active = false;
      }

      const rect = wrap.current.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(2, Math.round(rect.width * dpr));
      const h = Math.max(2, Math.round(rect.height * dpr));
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      const time = (ts - t0) / 1000;
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
      lastTs = ts;
      if (!reduce && !cam.drag) cam.az += 0.028 * dt;
      const aspect = w / h;
      const dist = 3.1 * Math.max(1, 1.45 / aspect);
      const eye = [
        dist * Math.cos(cam.pitch) * Math.sin(cam.az),
        dist * Math.sin(cam.pitch),
        dist * Math.cos(cam.pitch) * Math.cos(cam.az),
      ];
      const view = lookAt(eye, [0, 0, 0]);
      const fy = (h / 2) / Math.tan(fovY / 2);
      const fx = fy;

      const { timer: tm, now: nw } = live.current;
      const f = travelled(tm, nw) ?? 0;
      const car = lineAt(texels, morph.lineStart, Math.min(f, 0.9999));

      if (frame++ % 2 === 0 || morph.active) { sortOrder(texels, count, view, car, order, keys); renderer.setOrder(order); }
      renderer.draw(w, h, fx, fy, view, f, time, car);

    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      renderer.dispose();
    };
  }, []);

  if (failed) return <RaceTrack timer={timer} now={now} label={label}>{children}</RaceTrack>;

  const f = travelled(timer, now);
  return <div className="splat-track" ref={wrap} style={themeStyle} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((f ?? 0) * 100)}>
    <canvas ref={canvas} className="splat-canvas"/>
    {children && <div className="splat-overlay">{children}</div>}
    <span className="splat-name">{circuit.name}</span>
  </div>;
}

export default function SplatTrack(props) {
  if (travelled(props.timer, props.now) === null) return null;
  return <SplatCanvas {...props}/>;
}

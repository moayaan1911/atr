"use client";

import { useEffect, useRef } from "react";

/*
 * A real tunnel, in raw WebGL, no library.
 *
 * The geometry is a cone of rings plus a field of stars, built once in world
 * units. The vertex shader wraps each ring's depth with mod(), derives its radius
 * from that depth and projects everything through a perspective matrix, so the
 * rings genuinely recede into the distance while the camera flies forward. Two
 * draw calls per frame, both additive: stars, then rings.
 */

const RINGS = 132;
const SEGMENTS = 44;
const STARS = 900;
const SPAN = 84;
const SPEED = 6.2;
const FOV = Math.PI / 3;
const TAU = Math.PI * 2;

const RING_VERT = `
attribute vec3 a_pos;
attribute float a_seed;
uniform mat4 u_proj;
uniform float u_t;
uniform float u_span;
uniform float u_speed;
uniform vec2 u_sway;
varying float v_fade;
varying float v_seed;
varying float v_depth;

void main() {
  float z = mod(a_pos.z + u_t * u_speed, u_span);
  float radius = 0.72 + z * 0.26;
  vec2 xy = a_pos.xy * radius;
  xy += u_sway * (0.30 + (1.0 - z / u_span) * 0.85);
  gl_Position = u_proj * vec4(xy, -z, 1.0);

  float nearFade = smoothstep(0.0, 7.0, z);
  float farFade = 1.0 - smoothstep(u_span * 0.42, u_span * 0.95, z);
  v_fade = nearFade * farFade;
  v_seed = a_seed;
  v_depth = z;
}
`;

const RING_FRAG = `
precision highp float;
varying float v_fade;
varying float v_seed;
varying float v_depth;

void main() {
  vec3 violet = vec3(0.545, 0.482, 1.0);
  vec3 blue = vec3(0.431, 0.659, 1.0);
  vec3 col = mix(violet, blue, fract(v_seed * 3.7));
  float pulse = 0.60 + 0.40 * sin(v_depth * 0.32 + v_seed * 6.28318);
  gl_FragColor = vec4(col * pulse, v_fade * 0.52);
}
`;

const STAR_VERT = `
attribute vec3 a_pos;
attribute float a_seed;
uniform mat4 u_proj;
uniform float u_t;
uniform float u_span;
uniform float u_speed;
varying float v_alpha;

void main() {
  float z = mod(a_pos.z + u_t * u_speed * 0.55, u_span);
  gl_Position = u_proj * vec4(a_pos.xy, -z, 1.0);
  gl_PointSize = 1.4 + a_seed * 2.2;
  v_alpha = smoothstep(0.0, 4.0, z) * (1.0 - smoothstep(u_span * 0.35, u_span * 0.95, z));
}
`;

const STAR_FRAG = `
precision highp float;
varying float v_alpha;

void main() {
  gl_FragColor = vec4(vec3(0.90, 0.93, 1.0), v_alpha * 0.85);
}
`;

/** Deterministic pseudo random, so a reload looks the same. */
function hash(value: number): number {
  const x = Math.sin(value * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Column major perspective matrix, the layout WebGL expects. */
function perspective(fovY: number, aspect: number, near: number, far: number) {
  const f = 1 / Math.tan(fovY / 2);
  const range = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (near + far) * range, -1,
    0, 0, near * far * range * 2, 0,
  ]);
}

/** Ring cone: unit circle points at increasing depth. */
function buildRings() {
  const positions: number[] = [];
  const seeds: number[] = [];

  for (let ring = 0; ring < RINGS; ring += 1) {
    const z = (ring / RINGS) * SPAN;
    const seed = hash(ring + 1);
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      const a0 = (segment / SEGMENTS) * TAU;
      const a1 = ((segment + 1) / SEGMENTS) * TAU;
      positions.push(Math.cos(a0), Math.sin(a0), z);
      positions.push(Math.cos(a1), Math.sin(a1), z);
      seeds.push(seed, seed);
    }
  }

  return {
    positions: new Float32Array(positions),
    seeds: new Float32Array(seeds),
    count: RINGS * SEGMENTS * 2,
  };
}

/** Stars scattered through the volume around the tunnel. */
function buildStars() {
  const positions: number[] = [];
  const seeds: number[] = [];

  for (let star = 0; star < STARS; star += 1) {
    const angle = hash(star * 1.7) * TAU;
    const radius = 0.5 + hash(star * 3.1) * 9.5;
    const z = hash(star * 5.3) * SPAN;
    positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
    seeds.push(hash(star * 7.9));
  }

  return {
    positions: new Float32Array(positions),
    seeds: new Float32Array(seeds),
    count: STARS,
  };
}

/**
 * The live portal behind the page. Rings fly toward the camera, stars drift past,
 * and a soft scrim keeps the middle calm so copy on top keeps its contrast.
 */
export default function PortalBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });

    if (!gl) {
      canvas.style.display = "none";
      return;
    }

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const link = (vertexSource: string, fragmentSource: string) => {
      const vertex = compile(gl.VERTEX_SHADER, vertexSource);
      const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
      if (!vertex || !fragment) return null;
      const program = gl.createProgram();
      if (!program) return null;
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
      return program;
    };

    const ringProgram = link(RING_VERT, RING_FRAG);
    const starProgram = link(STAR_VERT, STAR_FRAG);
    if (!ringProgram || !starProgram) {
      canvas.style.display = "none";
      return;
    }

    const rings = buildRings();
    const stars = buildStars();

    const ringPosBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ringPosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, rings.positions, gl.STATIC_DRAW);

    const ringSeedBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ringSeedBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, rings.seeds, gl.STATIC_DRAW);

    const starPosBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starPosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, stars.positions, gl.STATIC_DRAW);

    const starSeedBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starSeedBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, stars.seeds, gl.STATIC_DRAW);

    const ringLoc = {
      proj: gl.getUniformLocation(ringProgram, "u_proj"),
      time: gl.getUniformLocation(ringProgram, "u_t"),
      span: gl.getUniformLocation(ringProgram, "u_span"),
      speed: gl.getUniformLocation(ringProgram, "u_speed"),
      sway: gl.getUniformLocation(ringProgram, "u_sway"),
      pos: gl.getAttribLocation(ringProgram, "a_pos"),
      seed: gl.getAttribLocation(ringProgram, "a_seed"),
    };

    const starLoc = {
      proj: gl.getUniformLocation(starProgram, "u_proj"),
      time: gl.getUniformLocation(starProgram, "u_t"),
      span: gl.getUniformLocation(starProgram, "u_span"),
      speed: gl.getUniformLocation(starProgram, "u_speed"),
      pos: gl.getAttribLocation(starProgram, "a_pos"),
      seed: gl.getAttribLocation(starProgram, "a_seed"),
    };

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let projection = perspective(FOV, 1, 0.1, SPAN + 10);

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * 0.85;
      const width = Math.max(Math.floor(canvas.clientWidth * ratio), 1);
      const height = Math.max(Math.floor(canvas.clientHeight * ratio), 1);
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      projection = perspective(FOV, width / height, 0.1, SPAN + 10);
    };

    resize();

    const draw = (seconds: number) => {
      gl.clearColor(0.02, 0.03, 0.075, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(starProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, starPosBuffer);
      gl.enableVertexAttribArray(starLoc.pos);
      gl.vertexAttribPointer(starLoc.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, starSeedBuffer);
      gl.enableVertexAttribArray(starLoc.seed);
      gl.vertexAttribPointer(starLoc.seed, 1, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(starLoc.proj, false, projection);
      gl.uniform1f(starLoc.time, seconds);
      gl.uniform1f(starLoc.span, SPAN);
      gl.uniform1f(starLoc.speed, SPEED);
      gl.drawArrays(gl.POINTS, 0, stars.count);

      gl.useProgram(ringProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, ringPosBuffer);
      gl.enableVertexAttribArray(ringLoc.pos);
      gl.vertexAttribPointer(ringLoc.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, ringSeedBuffer);
      gl.enableVertexAttribArray(ringLoc.seed);
      gl.vertexAttribPointer(ringLoc.seed, 1, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(ringLoc.proj, false, projection);
      gl.uniform1f(ringLoc.time, seconds);
      gl.uniform1f(ringLoc.span, SPAN);
      gl.uniform1f(ringLoc.speed, SPEED);
      gl.uniform2f(
        ringLoc.sway,
        Math.sin(seconds * 0.21) * 0.55,
        Math.cos(seconds * 0.17) * 0.42
      );
      gl.drawArrays(gl.LINES, 0, rings.count);
    };

    let frame = 0;
    const start = performance.now();

    const loop = (now: number) => {
      draw((now - start) / 1000);
      frame = requestAnimationFrame(loop);
    };

    if (reduced) draw(6.5);
    else frame = requestAnimationFrame(loop);

    const onVisibility = () => {
      if (reduced) return;
      cancelAnimationFrame(frame);
      if (!document.hidden) frame = requestAnimationFrame(loop);
    };

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.deleteBuffer(ringPosBuffer);
      gl.deleteBuffer(ringSeedBuffer);
      gl.deleteBuffer(starPosBuffer);
      gl.deleteBuffer(starSeedBuffer);
      gl.deleteProgram(ringProgram);
      gl.deleteProgram(starProgram);
    };
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-20 bg-[radial-gradient(120%_90%_at_50%_0%,#131c46_0%,#080d20_45%,#04050d_100%)]"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_50%_42%,rgba(5,7,19,0.72)_0%,rgba(5,7,19,0.34)_26%,rgba(5,7,19,0)_56%)]"
      />
    </>
  );
}
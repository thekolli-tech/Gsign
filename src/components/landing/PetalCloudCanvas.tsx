import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface PetalCloudCanvasProps {
  /** Reads continuous 0..5 chapter progress for the current scroll position */
  getProgress: () => number;
  isDark: boolean;
}

const TAU = Math.PI * 2;
const YAW = [-0.28, 0.34, -0.18, 0.12, -0.42, 0.08];
const PITCH = [0.08, -0.14, 0.12, -0.22, 0.2, 0.04];

export const PetalCloudCanvas: React.FC<PetalCloudCanvasProps> = ({ getProgress, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getProgressRef = useRef(getProgress);
  getProgressRef.current = getProgress;
  const themeUniformsRef = useRef<{
    uA: { value: THREE.Color };
    uB: { value: THREE.Color };
    uC: { value: THREE.Color };
  } | null>(null);

  useEffect(() => {
    if (!themeUniformsRef.current) return;
    themeUniformsRef.current.uA.value.set(isDark ? '#e8a8b8' : '#7a1e33');
    themeUniformsRef.current.uB.value.set(isDark ? '#9e3f55' : '#c86b82');
    themeUniformsRef.current.uC.value.set(isDark ? '#ffe4e9' : '#d4945a');
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
    } catch {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    cam.position.z = 11;

    const N = window.innerWidth < 700 ? 9000 : 22000;
    const rnd = Math.random;
    const j = (a: number) => (rnd() - 0.5) * a;

    // Continuous 3D calligraphic signet stroke
    const inkSignet = new THREE.CatmullRomCurve3(
      [
        [-2.0, -0.4, 0.35],
        [-1.3, 0.9, 0.5],
        [-0.7, 1.1, 0.45],
        [-1.4, -0.7, 0.3],
        [-0.5, 0.15, 0.4],
        [0.15, -0.55, 0.48],
        [0.65, 0.35, 0.52],
        [1.1, -0.3, 0.44],
        [1.55, 0.25, 0.46],
        [2.25, -0.05, 0.38],
      ].map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2])),
    );

    const shapes: Array<(i: number) => [number, number, number]> = [
      // 0 (Preamble): Crisp 3D Parchment Document Scroll + Glowing Clauses & Signature
      () => {
        const r = rnd();
        if (r < 0.25) {
          // Crisp rectangular document perimeter frame
          const side = rnd() < 0.55;
          const signSide = rnd() < 0.5 ? -1 : 1;
          return side
            ? [1.55 * signSide + j(0.05), j(4.1), 0.12 + j(0.05)]
            : [j(3.1), 2.05 * signSide + j(0.05), 0.12 + j(0.05)];
        }
        if (r < 0.65) {
          // 7 crisp horizontal clause lines
          const line = Math.floor(rnd() * 7);
          const lx = -1.15 + rnd() * (line === 0 ? 1.35 : 2.3);
          const ly = 1.45 - line * 0.41 + j(0.03);
          return [lx, ly, Math.sin(lx * 1.1) * 0.18 + 0.16];
        }
        if (r < 0.82) {
          // Signature stroke at bottom of scroll
          const pt = inkSignet.getPoint(rnd());
          return [pt.x * 0.45 - 0.15, pt.y * 0.35 - 1.35, 0.24];
        }
        // Subtle parchment backing fill
        const u = j(3.05);
        const v = j(4.0);
        return [u, v, Math.sin(u * 1.1) * 0.16 - 0.08];
      },

      // 1 (Problem): 10 Tightly-Formed Exploded Loose Paper Pages in 3D Space
      (i) => {
        const page = i % 10;
        const a = page * 1.95;
        const orbitR = 0.55 + (page % 3) * 0.62;
        const cx = Math.cos(a) * orbitR;
        const cy = Math.sin(a * 1.25) * 1.85;
        const cz = Math.sin(page * 3.1) * 1.35;
        // Edge-weighted miniature page rectangle
        const onBorder = rnd() < 0.45;
        const px = onBorder
          ? (rnd() < 0.5 ? (rnd() < 0.5 ? -0.45 : 0.45) : j(0.9))
          : j(0.86);
        const py = onBorder
          ? (rnd() < 0.5 ? j(1.15) : (rnd() < 0.5 ? -0.58 : 0.58))
          : j(1.12);
        const c = Math.cos(a);
        const s = Math.sin(a);
        return [cx + px * c - py * s, cy + px * s + py * c, cz + px * 0.45];
      },

      // 2 (Solution): Architectural Ink Loom — Sweeping 3D Möbius / Twisted Ribbon + Spine
      (i) => {
        if (i % 5 === 0) {
          // Glowing central axial spine
          const y = j(5.4);
          const a = rnd() * TAU;
          return [Math.cos(a) * 0.11, y, Math.sin(a) * 0.11];
        }
        const t = rnd();
        const twist = t * TAU * 2.5 + (i % 3) * (TAU / 3);
        const ribbonW = j(0.58);
        const rad = 1.25 + ribbonW * Math.cos(twist * 0.5);
        return [
          Math.cos(twist) * rad,
          2.65 - t * 5.3 + ribbonW * 0.15,
          Math.sin(twist) * rad,
        ];
      },

      // 3 (Offerings): Interlocking Concentric Astrolabe Gimbal Rings + Core
      (i) => {
        const ringIdx = i % 6;
        if (ringIdx === 5) {
          // Faceted central core
          const u = rnd() * TAU;
          const v = Math.acos(j(2));
          const rad = 0.68 + j(0.06);
          return [
            rad * Math.sin(v) * Math.cos(u),
            rad * Math.cos(v),
            rad * Math.sin(v) * Math.sin(u),
          ];
        }
        // 5 tilted orbital gimbal rings
        const a = rnd() * TAU;
        const majorR = 1.35 + ringIdx * 0.32;
        const tube = j(0.09);
        const x0 = (majorR + tube) * Math.cos(a);
        const y0 = (majorR + tube) * Math.sin(a);
        const z0 = j(0.08);
        const tiltX = (ringIdx - 2) * 0.42;
        const tiltY = ringIdx * 0.55;
        const cy1 = y0 * Math.cos(tiltX) - z0 * Math.sin(tiltX);
        const cz1 = y0 * Math.sin(tiltX) + z0 * Math.cos(tiltX);
        const cx2 = x0 * Math.cos(tiltY) + cz1 * Math.sin(tiltY);
        const cz2 = -x0 * Math.sin(tiltY) + cz1 * Math.cos(tiltY);
        return [cx2, cy1, cz2];
      },

      // 4 (Pricing): Ascending Stepped Monolith Amphitheater (5 Tiers, Tier 4 Crowned for Complete AI)
      (i) => {
        const k = i % 5;
        const isAiCrown = k === 3 && i % 10 === 3;
        if (isAiCrown) {
          // Floating halo ring above the Complete AI monolith
          const a = rnd() * TAU;
          return [0.95 + Math.cos(a) * 0.52, 1.55 + j(0.06), Math.sin(a) * 0.52];
        }
        const heights = [1.1, 1.85, 2.5, 3.35, 2.9];
        const h = heights[k];
        const xBase = (k - 2) * 0.95;
        const zBase = (k - 2) * -0.25;
        // Hexagonal prism surface
        const edge = Math.floor(rnd() * 6);
        const t = rnd();
        const a1 = (edge / 6) * TAU;
        const a2 = ((edge + 1) / 6) * TAU;
        const rad = 0.34;
        const px = THREE.MathUtils.lerp(Math.cos(a1), Math.cos(a2), t) * rad;
        const pz = THREE.MathUtils.lerp(Math.sin(a1), Math.sin(a2), t) * rad;
        return [xBase + px, -2.0 + rnd() * h, zBase + pz];
      },

      // 5 (Closing): Embossed Imperial Wax Seal Medallion + Raised 3D Calligraphic Signet
      (i) => {
        const mod = i % 5;
        if (mod === 0 || mod === 1) {
          // 3D cursive ink signet hovering in front of the seal
          const pt = inkSignet.getPoint(rnd());
          return [pt.x + j(0.06), pt.y + j(0.06), pt.z + j(0.05)];
        }
        if (mod === 2) {
          // Scalloped raised outer wax rim
          const a = rnd() * TAU;
          const rimR = 2.45 + Math.sin(a * 14) * 0.12 + j(0.08);
          return [Math.cos(a) * rimR, Math.sin(a) * rimR, -0.25 + j(0.14)];
        }
        // Concentric inner wax seal disc
        const a = rnd() * TAU;
        const discR = Math.sqrt(rnd()) * 2.28;
        const groove = Math.sin(discR * 6.5) * 0.08;
        return [Math.cos(a) * discR, Math.sin(a) * discR, -0.4 + groove + j(0.05)];
      },
    ];

    const geo = new THREE.BufferGeometry();
    shapes.forEach((fn, k) => {
      const arr = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        arr.set(fn(i), i * 3);
      }
      geo.setAttribute(k ? `s${k}` : 'position', new THREE.BufferAttribute(arr, 3));
    });

    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) seed[i] = rnd();
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));

    const uniforms = {
      uP: { value: 0 },
      uT: { value: 0 },
      uS: { value: 1 },
      uM: { value: new THREE.Vector2(9, 9) },
      uA: { value: new THREE.Color(isDark ? '#e8a8b8' : '#7a1e33') },
      uB: { value: new THREE.Color(isDark ? '#9e3f55' : '#c86b82') },
      uC: { value: new THREE.Color(isDark ? '#ffe4e9' : '#d4945a') },
      uAsp: { value: 1 },
    };
    themeUniformsRef.current = { uA: uniforms.uA, uB: uniforms.uB, uC: uniforms.uC };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec3 s1, s2, s3, s4, s5;
        attribute float seed;
        uniform float uP, uT, uS, uAsp;
        uniform vec2 uM;
        varying float vS, vD;

        float w(float i, float k) { return 1. - step(.5, abs(i - k)); }
        vec3 at(float i) {
          return position * w(i, 0.)
               + s1 * w(i, 1.)
               + s2 * w(i, 2.)
               + s3 * w(i, 3.)
               + s4 * w(i, 4.)
               + s5 * w(i, 5.);
        }

        void main() {
          float i = min(floor(uP), 4.);
          float f = clamp((uP - i - seed * .36) / .64, 0., 1.);
          f = f * f * f * (f * (f * 6. - 15.) + 10.);
          vec3 p = mix(at(i), at(i + 1.), f);
          float b = sin(f * 3.14159);
          p += b * 1.15 * vec3(sin(seed * 43. + p.y * 1.8), cos(seed * 67. + p.x * 1.6), sin(seed * 29. + p.x + p.y));
          p += .026 * vec3(sin(uT + seed * 60.), cos(uT * .85 + seed * 90.), sin(uT * 1.25 + seed * 30.));

          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;

          // Magnetic pointer swirl + gentle radial repulsion
          vec2 d = gl_Position.xy / gl_Position.w - uM;
          d.x *= uAsp;
          float dist = length(d);
          float force = smoothstep(.26, 0., dist);
          vec2 dir = normalize(d + .0001);
          vec2 swirl = vec2(-dir.y, dir.x);
          gl_Position.xy += (dir * .075 + swirl * .055) * force * gl_Position.w;

          gl_PointSize = uS * (.52 + seed * .82 + step(.96, seed) * 1.45) / -mv.z;
          vS = seed;
          vD = clamp((-mv.z - 9.) / 4., 0., 1.);
        }
      `,
      fragmentShader: `
        uniform vec3 uA, uB, uC;
        uniform float uT;
        varying float vS, vD;

        void main() {
          vec2 c = gl_PointCoord - .5;
          float a = vS * 6.28 + uT * (vS - .5) * 1.1;
          c = mat2(cos(a), -sin(a), sin(a), cos(a)) * c;
          float d = length(c * vec2(1., 1.55));
          float al = smoothstep(.52, .22, d);
          if (al < .01) discard;
          vec3 col = mix(uA, uB, smoothstep(.3, .85, vS));
          col = mix(col, uC, step(.92, vS) * .9);
          gl_FragColor = vec4(col, al * (1. - vD * .42));
        }
      `,
    });

    const cloud = new THREE.Points(geo, mat);
    cloud.frustumCulled = false;
    scene.add(cloud);

    let baseX = 0;
    let baseY = 0;
    let baseScale = 1;
    let W = 0;
    let H = 0;

    const handleResize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      renderer.setSize(W, H);
      cam.aspect = uniforms.uAsp.value = W / Math.max(1, H);
      cam.updateProjectionMatrix();
      const vh = 2 * 11 * Math.tan((cam.fov * Math.PI) / 360);
      const vw = vh * cam.aspect;
      const portrait = cam.aspect < 0.85;
      baseX = portrait ? 0 : vw * 0.185;
      baseY = portrait ? vh * 0.22 : 0;
      baseScale = portrait ? Math.min(0.55, vw / 6.0) : Math.min(0.95, vw / 12.2);
      uniforms.uS.value = (portrait ? 0.82 : 1.32) * H * dpr * 0.011;
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    const mouse = new THREE.Vector2(9, 9);
    const onPointerMove = (e: PointerEvent) => {
      mouse.set((e.clientX / Math.max(1, W)) * 2 - 1, 1 - (e.clientY / Math.max(1, H)) * 2);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') mouse.set(9, 9);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let p = getProgressRef.current();
    let v = 0;
    let tx = 0;
    let ty = 0;
    let last = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const targetP = getProgressRef.current();

      if (reducedMotion) {
        p = targetP;
      } else {
        const w = 10;
        v += ((targetP - p) * w * w - 2 * w * v) * dt;
        p += v * dt;
      }

      const q = Math.max(0, Math.min(5, p));
      const i = Math.min(4, Math.floor(q));
      const f = q - i;
      const eased = f * f * (3 - 2 * f);
      const time = reducedMotion ? 0 : now / 1000;
      const k = 1 - Math.exp(-dt * 4);
      const pointerActive = Math.abs(mouse.x) <= 1;

      tx += ((pointerActive && !reducedMotion ? mouse.x : 0) - tx) * k;
      ty += ((pointerActive && !reducedMotion ? mouse.y : 0) - ty) * k;

      uniforms.uP.value = q;
      uniforms.uT.value = time;
      uniforms.uM.value.lerp(mouse, pointerActive ? 0.12 : 1);

      const spin =
        Math.max(0, 1 - Math.abs(q - 2)) * time * 0.38 +
        Math.max(0, 1 - Math.abs(q - 3)) * time * 0.22;

      cloud.rotation.set(
        PITCH[i] + (PITCH[i + 1] - PITCH[i]) * eased - ty * 0.16,
        YAW[i] + (YAW[i + 1] - YAW[i]) * eased + tx * 0.26 + spin + Math.sin(time * 0.35) * 0.06,
        0,
      );
      cloud.position.set(baseX, baseY, 0);
      cloud.scale.setScalar(baseScale);

      renderer.render(scene, cam);
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      geo.dispose();
      mat.dispose();
      renderer.dispose();
      themeUniformsRef.current = null;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
};

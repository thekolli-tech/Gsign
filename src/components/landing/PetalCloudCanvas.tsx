import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface PetalCloudCanvasProps {
  /** Reads continuous 0..5 chapter progress for the current scroll position */
  getProgress: () => number;
  isDark: boolean;
}

const TAU = Math.PI * 2;
const YAW = [-0.38, 0.25, 0, 0, -0.45, 0];
const PITCH = [0.06, -0.1, 0.08, -0.35, 0.18, 0];

export const PetalCloudCanvas: React.FC<PetalCloudCanvasProps> = ({ getProgress, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getProgressRef = useRef(getProgress);
  getProgressRef.current = getProgress;
  const themeUniformsRef = useRef<{ uA: { value: THREE.Color }; uB: { value: THREE.Color } } | null>(null);

  useEffect(() => {
    if (!themeUniformsRef.current) return;
    themeUniformsRef.current.uA.value.set(isDark ? '#e8a8b8' : '#7a1e33');
    themeUniformsRef.current.uB.value.set(isDark ? '#9e3f55' : '#c86b82');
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

    const N = window.innerWidth < 700 ? 7000 : 15000;
    const rnd = Math.random;
    const j = (a: number) => (rnd() - 0.5) * a;

    const sign = new THREE.CatmullRomCurve3(
      [
        [-2.2, -0.5],
        [-1.5, 1.1],
        [-0.9, 1.2],
        [-1.6, -0.8],
        [-1.9, -0.3],
        [-0.8, 0.1],
        [-0.4, -0.7],
        [0, 0.3],
        [0.3, -0.5],
        [0.7, 0.2],
        [1, -0.4],
        [1.3, 0.1],
        [1.4, -1],
        [1, -0.9],
        [1.7, -0.2],
        [2.4, 0.1],
      ].map((pt) => new THREE.Vector3(pt[0], pt[1], 0)),
    );

    const shapes: Array<(i: number) => [number, number, number]> = [
      // 0: Agreement document with text lines & signature
      () => {
        const r = rnd();
        if (r < 0.2) {
          const s = rnd() < 0.57;
          const e = rnd() < 0.5 ? -1 : 1;
          return s ? [1.6 * e, j(4.4), j(0.1)] : [j(3.2), 2.2 * e, j(0.1)];
        }
        if (r < 0.72) {
          const n = Math.floor(rnd() * 8);
          const w = n === 0 ? 1.5 : n % 4 === 3 ? 1.4 : 2.5;
          return [-1.25 + rnd() * w, 1.55 - n * 0.34 + j(n ? 0.05 : 0.14), j(0.06)];
        }
        if (r < 0.88) {
          const p = sign.getPoint(rnd());
          return [p.x * 0.4 - 0.3, p.y * 0.3 - 1.45, 0.15];
        }
        return [j(3.2), j(4.4), j(0.05) - 0.15];
      },
      // 1: 14 scattered loose pages
      (i) => {
        const s = i % 14;
        const a = s * 2.4;
        const cx = Math.cos(a) * (0.6 + s * 0.16);
        const cy = Math.sin(a * 1.3) * 2.3;
        const x = j(0.8);
        const y = j(1.05);
        const c = Math.cos(a);
        const n = Math.sin(a);
        return [cx + x * c - y * n, cy + x * n + y * c, Math.sin(s * 5) * 1.8 + x * 0.5];
      },
      // 2: Spinning double thread (draft to vault)
      (i) => {
        const t = rnd();
        const a = t * TAU * 3 + (i % 2) * Math.PI;
        const r = 1.15;
        return [Math.cos(a) * r + j(0.14), 2.7 - t * 5.4 + j(0.14), Math.sin(a) * r + j(0.14)];
      },
      // 3: 5 orbiting capability spheres around a central core
      (i) => {
        if (i % 6 === 5) {
          const u = rnd() * TAU;
          const v = Math.acos(j(2));
          return [
            0.8 * Math.sin(v) * Math.cos(u),
            0.8 * Math.cos(v),
            0.8 * Math.sin(v) * Math.sin(u),
          ];
        }
        const k = i % 6;
        const a = (k / 5) * TAU;
        const u = rnd() * TAU;
        const v = Math.acos(j(2));
        const r = 0.42;
        return [
          Math.cos(a) * 2.1 + r * Math.sin(v) * Math.cos(u),
          Math.sin(a) * 2.1 + r * Math.cos(v),
          r * Math.sin(v) * Math.sin(u),
        ];
      },
      // 4: 5 rising plan columns
      (i) => {
        const k = i % 5;
        const h = 1 + k * 0.75;
        const a = rnd() * TAU;
        const r = rnd() < 0.8 ? 0.33 : rnd() * 0.33;
        return [(k - 2) * 0.95 + Math.cos(a) * r, -2.1 + rnd() * h, Math.sin(a) * r];
      },
      // 5: Flowing signature & verification seal
      (i) => {
        if (i % 4 === 0) {
          const a = rnd() * TAU;
          const r = rnd() < 0.7 ? 2.65 : 2.9;
          return [Math.cos(a) * r + j(0.05), Math.sin(a) * r + j(0.05), -0.4];
        }
        const p = sign.getPoint(rnd());
        return [p.x * 0.95 + j(0.08), p.y * 1.1 + j(0.08), j(0.12)];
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
      uAsp: { value: 1 },
    };
    themeUniformsRef.current = { uA: uniforms.uA, uB: uniforms.uB };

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
          float f = clamp((uP - i - seed * .35) / .65, 0., 1.);
          f = f * f * f * (f * (f * 6. - 15.) + 10.);
          vec3 p = mix(at(i), at(i + 1.), f);
          float b = sin(f * 3.14159);
          p += b * 1.1 * vec3(sin(seed * 40. + p.y * 1.7), cos(seed * 71. + p.x * 1.5), sin(seed * 23. + p.x + p.y));
          p += .025 * vec3(sin(uT + seed * 60.), cos(uT * .8 + seed * 90.), sin(uT * 1.2 + seed * 30.));
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          vec2 d = gl_Position.xy / gl_Position.w - uM;
          d.x *= uAsp;
          float push = smoothstep(.22, 0., length(d));
          gl_Position.xy += normalize(d + .0001) * push * .09 * gl_Position.w;
          gl_PointSize = uS * (.55 + seed * .8 + step(.985, seed) * 1.6) / -mv.z;
          vS = seed;
          vD = clamp((-mv.z - 9.) / 4., 0., 1.);
        }
      `,
      fragmentShader: `
        uniform vec3 uA, uB;
        uniform float uT;
        varying float vS, vD;

        void main() {
          vec2 c = gl_PointCoord - .5;
          float a = vS * 6.28 + uT * (vS - .5);
          c = mat2(cos(a), -sin(a), sin(a), cos(a)) * c;
          float d = length(c * vec2(1., 1.7));
          float al = smoothstep(.5, .36, d);
          if (al < .01) discard;
          gl_FragColor = vec4(mix(uA, uB, smoothstep(.45, 1., vS)), al * (1. - vD * .55));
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
      const portrait = cam.aspect < 0.8;
      baseX = portrait ? 0 : vw * 0.23;
      baseY = portrait ? vh * 0.2 : 0;
      baseScale = portrait ? Math.min(0.52, vw / 6.2) : Math.min(1, vw / 12);
      uniforms.uS.value = (portrait ? 0.55 : 0.95) * H * dpr * 0.011;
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
        const w = 7;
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
        Math.max(0, 1 - Math.abs(q - 2)) * time * 0.35 +
        Math.max(0, 1 - Math.abs(q - 3)) * Math.sin(time * 0.4) * 0.3;

      cloud.rotation.set(
        PITCH[i] + (PITCH[i + 1] - PITCH[i]) * eased - ty * 0.15,
        YAW[i] + (YAW[i + 1] - YAW[i]) * eased + tx * 0.25 + spin + Math.sin(time * 0.35) * 0.06,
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

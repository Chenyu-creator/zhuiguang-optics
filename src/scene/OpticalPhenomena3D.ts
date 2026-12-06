import * as THREE from 'three';
import type { OpticalPhenomenonId } from '../data/opticsScientists';
import type { AudioEnergy } from '../audio/bgmEngine';

const SPECTRUM_HEX = [
  '#FF3355', // Red
  '#FF8A2B', // Orange
  '#FFD447', // Yellow
  '#3AE374', // Green
  '#22D3EE', // Cyan
  '#4F86FF', // Blue
  '#A855F7', // Violet
];

const _tmpVec = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();
const _upVec = new THREE.Vector3(0, 1, 0);
const _tmpDir = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _tmpTan = new THREE.Vector3();
const _tmpNorm = new THREE.Vector3();
const _tmpBinorm = new THREE.Vector3();
const _tmpMid = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

function createStarFlareTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const h = size / 2;

  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255, 254, 250, 1)');
  g.addColorStop(0.16, 'rgba(255, 240, 200, 0.85)');
  g.addColorStop(0.42, 'rgba(245, 205, 130, 0.28)');
  g.addColorStop(0.75, 'rgba(180, 130, 60, 0.05)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle optical diffraction cross spikes
  ctx.save();
  ctx.translate(h, h);
  const spike = ctx.createLinearGradient(-h, 0, h, 0);
  spike.addColorStop(0, 'rgba(255,255,255,0)');
  spike.addColorStop(0.45, 'rgba(255,248,230,0.45)');
  spike.addColorStop(0.5, 'rgba(255,255,255,0.95)');
  spike.addColorStop(0.55, 'rgba(255,248,230,0.45)');
  spike.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spike;
  ctx.fillRect(-h, -1.2, size, 2.4);
  ctx.rotate(Math.PI / 2);
  ctx.fillRect(-h * 0.72, -1.0, size * 0.72, 2.0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Volumetric GLSL optical beam shader:
 * Soft feathered cylindrical halo + blazing white-hot filament core + animated flowing energy waves.
 * Eliminates all flat/plastic solid cylinder artifacts!
 */
function createVolumetricBeamMaterial(
  colorHex: string | number,
  opacity = 0.78,
  flowSpeed = 3.2,
  fadeEnds = true,
  coreColorHex: string | number = '#FFFDF7',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uCoreColor: { value: new THREE.Color(coreColorHex) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uFlowSpeed: { value: flowSpeed },
      uFadeEnds: { value: fadeEnds ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uFlowSpeed;
      uniform float uFadeEnds;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float facing = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float core = pow(facing, 3.6);
        float sheath = pow(facing, 1.25);
        float flow = 0.80 + 0.20 * sin(vUv.y * 22.0 - uTime * uFlowSpeed);
        float pulse = 0.90 + 0.10 * sin(vUv.y * 7.0 - uTime * uFlowSpeed * 0.45);
        float endFade = mix(1.0, smoothstep(0.0, 0.07, vUv.y) * smoothstep(1.0, 0.86, vUv.y), uFadeEnds);
        vec3 col = mix(uColor, uCoreColor, core * 0.78) * flow * pulse;
        float alpha = (sheath * 0.65 + core * 0.55) * uOpacity * endFade;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Translucent crystalline Fresnel glass shader (for prisms, ruby crystal rod, biconvex lens, Snell block).
 */
function createCrystalGlassMaterial(tintHex: string, rimHex: string, fillAlpha = 0.14): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTint: { value: new THREE.Color(tintHex) },
      uRim: { value: new THREE.Color(rimHex) },
      uFillAlpha: { value: fillAlpha },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform vec3 uRim;
      uniform float uFillAlpha;
      uniform float uTime;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.2);
        float shimmer = 0.88 + 0.12 * sin(vUv.y * 14.0 - uTime * 3.0);
        vec3 col = mix(uTint, uRim, fresnel * 0.92) * shimmer;
        float alpha = clamp(uFillAlpha + fresnel * 0.62, 0.0, 0.85);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Seamless 7-color physical rainbow dispersion sheet shader for Newton's Prism.
 * Uses NormalBlending + calibrated saturation (<= 0.84) so UnrealBloom NEVER washes the 7 colors out to white!
 */
function createPrismRainbowSheetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpectral: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSpectral;
      varying vec2 vUv;

      vec3 spectralColor(float t) {
        // Crisp 7-band physical ROYGBIV ramp: t=0 Violet (bottom) -> t=1 Red (top)
        // Kept below 0.85 peak luminance so every color band remains vivid and distinct!
        vec3 c0 = vec3(0.54, 0.18, 0.88); // Violet
        vec3 c1 = vec3(0.18, 0.36, 0.90); // Indigo-Blue
        vec3 c2 = vec3(0.06, 0.72, 0.86); // Cyan
        vec3 c3 = vec3(0.14, 0.78, 0.38); // Green
        vec3 c4 = vec3(0.90, 0.76, 0.14); // Yellow
        vec3 c5 = vec3(0.92, 0.44, 0.10); // Orange
        vec3 c6 = vec3(0.88, 0.14, 0.24); // Red
        float s = clamp(t, 0.0, 1.0) * 6.0;
        if (s < 1.0) return mix(c0, c1, smoothstep(0.08, 0.92, s));
        if (s < 2.0) return mix(c1, c2, smoothstep(0.08, 0.92, s - 1.0));
        if (s < 3.0) return mix(c2, c3, smoothstep(0.08, 0.92, s - 2.0));
        if (s < 4.0) return mix(c3, c4, smoothstep(0.08, 0.92, s - 3.0));
        if (s < 5.0) return mix(c4, c5, smoothstep(0.08, 0.92, s - 4.0));
        return mix(c5, c6, smoothstep(0.08, 0.92, s - 5.0));
      }

      void main() {
        // vUv.x = distance along beam (0 at prism exit -> 1 far right)
        // vUv.y = spectral band across fan (0 bottom violet -> 1 top red)
        float edgeV = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float lenFade = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.65, 1.0, vUv.x) * 0.42);
        // Subtle 7-band optical filament structure so each color band reads crisply
        float bandGroove = 0.84 + 0.16 * pow(0.5 + 0.5 * cos((vUv.y * 7.0 - 0.5) * 6.28318), 0.75);
        float wave = 0.90 + 0.10 * sin(vUv.x * 18.0 - uTime * 4.8 + vUv.y * 5.0);

        vec3 rainbow = spectralColor(vUv.y);
        vec3 gold = mix(vec3(0.62, 0.42, 0.16), vec3(0.88, 0.76, 0.46), vUv.y);
        vec3 col = mix(gold, rainbow, uSpectral);

        // Very short white-to-spectrum split right at the glass exit boundary
        float whiteMix = exp(-vUv.x * 16.0) * 0.65;
        col = mix(col, vec3(0.92, 0.90, 0.86), whiteMix);

        float alpha = edgeV * lenFade * bandGroove * wave * 0.78;
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Swirling 3D golden-azure temporal rewind hyperspace portal shader (00:05 time-rewind).
 */
function createTimeRewindPortalMaterial(layerOffset = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLayer: { value: layerOffset },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLayer;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float a = atan(p.y, p.x);
        // Counter-clockwise temporal rewind tunnel spiral
        float twist = a - 6.5 * pow(1.0 - r, 1.45) + uTime * (4.2 + uLayer * 1.4);
        float arms = pow(0.5 + 0.5 * sin(twist * 5.0), 2.2);
        float fineStreaks = pow(0.5 + 0.5 * sin(a * 24.0 - r * 14.0 + uTime * 9.0), 4.0);
        float pulseRings = pow(0.5 + 0.5 * sin(r * 22.0 + uTime * 11.0), 3.0);

        float centerHole = smoothstep(0.06, 0.22, r);
        float outerCut = smoothstep(1.0, 0.42, r);
        float coreRing = exp(-pow((r - 0.16) / 0.045, 2.0));

        vec3 colDeepBlue = vec3(0.08, 0.28, 0.78);
        vec3 colCyan = vec3(0.16, 0.74, 0.92);
        vec3 colGold = vec3(0.94, 0.72, 0.30);
        vec3 colCore = vec3(0.98, 0.93, 0.78);

        vec3 col = mix(colGold, colCyan, smoothstep(0.18, 0.65, r));
        col = mix(col, colDeepBlue, smoothstep(0.60, 0.95, r));
        col += colGold * fineStreaks * 0.55;
        col = mix(col, colCore, coreRing * 0.85);

        float intensity = (arms * 0.55 + fineStreaks * 0.42 + pulseRings * 0.22) * centerHole * outerCut + coreRing * 0.7;
        float alpha = clamp(intensity * (0.68 - uLayer * 0.18), 0.0, 0.86);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Volumetric 3D Fresnel spherical shockwave shell shader for Opening Supernova Ignition.
 */
function createSupernovaShellMaterial(colorHex: string, rimHex: string, opacity = 0.55): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uRim: { value: new THREE.Color(rimHex) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uRim;
      uniform float uTime;
      uniform float uOpacity;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.35);
        float ripple = 0.78 + 0.22 * sin(vLocalPos.y * 16.0 - uTime * 4.5 + vLocalPos.x * 9.0);
        vec3 col = mix(uColor, uRim, fresnel) * ripple;
        float alpha = clamp(fresnel * uOpacity * 1.35, 0.0, 0.82);
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Swirling 3D equatorial golden-sapphire accretion aura shader for Opening Supernova Ignition.
 */
function createOpeningNebulaDiscMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float a = atan(p.y, p.x);

        float swirl = a + 4.8 * pow(1.0 - r, 1.35) - uTime * 0.95;
        float spiralArms = pow(0.5 + 0.5 * sin(swirl * 4.0), 1.9);
        float filaments = pow(0.5 + 0.5 * sin(a * 16.0 - r * 12.0 - uTime * 3.2), 3.0);
        float ringWave = 0.72 + 0.28 * sin(r * 18.0 - uTime * 5.0);

        float innerGlow = exp(-r * 3.8);
        float outerCut = smoothstep(1.0, 0.32, r);

        vec3 colCore = vec3(0.98, 0.90, 0.68);
        vec3 colGold = vec3(0.92, 0.66, 0.22);
        vec3 colCyan = vec3(0.14, 0.68, 0.92);
        vec3 colViolet = vec3(0.46, 0.24, 0.86);

        vec3 col = mix(colGold, colCyan, smoothstep(0.24, 0.68, r));
        col = mix(col, colViolet, smoothstep(0.64, 0.95, r));
        col = mix(col, colCore, innerGlow * 0.85);
        col *= ringWave;

        float mask = (innerGlow * 0.75 + (spiralArms * 0.52 + filaments * 0.26) * smoothstep(0.08, 0.28, r)) * outerCut;
        float alpha = clamp(mask * 0.62 * uPulse, 0.0, 0.78);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Full-screen volumetric 3D swirling cosmic nebula vortex shader (Frame 18 — fixes Screenshot 4!).
 */
function createWarpVortexMaterial(layerOffset = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 1.0 },
      uLayer: { value: layerOffset },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      uniform float uLayer;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float spin = uTime * (1.25 + uLayer * 0.25);
        // Logarithmic galaxy spiral warp
        float swirlAngle = angle + 4.4 * pow(1.0 - r, 1.25) - spin + uLayer * 1.4;

        vec2 spiralUv = vec2(cos(swirlAngle), sin(swirlAngle)) * r * 3.2;
        float n1 = fbm(spiralUv + vec2(uTime * 0.35, -uTime * 0.25));
        float n2 = fbm(spiralUv * 1.8 - vec2(uTime * 0.5, uTime * 0.3));

        // Four lush luminous spiral arms
        float arms = 0.5 + 0.5 * sin(swirlAngle * 3.0 + n1 * 4.2);
        arms = pow(arms, 1.55);

        float radialGlow = exp(-r * 2.4) * 1.35 + (1.0 - smoothstep(0.15, 0.98, r)) * (0.45 + arms * 0.78);
        float nebulaMask = radialGlow * (0.55 + n2 * 0.65);

        // Storyboard Frame 18 palette: blazing white core -> electric cyan/aqua -> vivid magenta/violet outer swirl
        vec3 colCore = vec3(1.0, 0.98, 0.96);
        vec3 colCyan = vec3(0.12, 0.92, 0.96);
        vec3 colMagenta = vec3(0.96, 0.22, 0.68);
        vec3 colViolet = vec3(0.48, 0.24, 0.96);

        vec3 col = mix(colCyan, colMagenta, smoothstep(0.16, 0.62, r + (n1 - 0.5) * 0.22));
        col = mix(col, colViolet, smoothstep(0.55, 0.92, r));
        col = mix(col, colCore, exp(-r * 5.2) * 0.95 + pow(arms, 3.0) * exp(-r * 2.2) * 0.45);

        float outerCut = smoothstep(1.0, 0.58, r);
        float alpha = clamp(nebulaMask * outerCut * (0.58 - uLayer * 0.12) * uPulse, 0.0, 0.92);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Volumetric Gravitational Lensing Einstein Ring & Swirling Accretion Corona Shader (Frame 19!).
 */
function createBlackHoleCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float a = atan(p.y, p.x);

        // Crisp pitch-black interior event horizon (r < 0.34)
        float horizonCut = smoothstep(0.32, 0.355, r);
        // Blazing thin golden-white Einstein photon ring at r = 0.375
        float photonRing = exp(-pow((r - 0.375) / 0.032, 2.0));
        // Soft swirling golden-amber -> royal violet outer gravitational lensing halo
        float swirl = 0.85 + 0.15 * sin(a * 3.0 - uTime * 1.4 + r * 8.0);
        float innerHalo = exp(-pow((r - 0.44) / 0.12, 2.0)) * swirl;
        float outerViolet = exp(-pow((r - 0.58) / 0.22, 2.0)) * (0.8 + 0.2 * sin(a * 2.0 + uTime * 0.9));

        vec3 col = vec3(0.0);
        col += vec3(1.0, 0.96, 0.86) * photonRing * 1.35;
        col += vec3(0.96, 0.74, 0.36) * innerHalo * 0.72;
        col += vec3(0.62, 0.32, 0.94) * outerViolet * 0.48;

        float outerFade = smoothstep(1.0, 0.65, r);
        float alpha = clamp((photonRing * 0.95 + innerHalo * 0.65 + outerViolet * 0.42) * horizonCut * outerFade * uPulse, 0.0, 0.96);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Full-screen concentric rainbow plasma halo shader for Finale.
 * Uses NormalBlending with a pitch-dark clear velvet center (r < 0.45) so the title & epilogue subtitle
 * are 100% razor-sharp, framed by a saturated, non-clipping 7-color spectral ring!
 */
function createFinaleHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec2 vUv;

      vec3 rainbow(float t) {
        // Rich jewel-toned ROYGBIV capped <= 0.80 so bloom never blows out to white
        vec3 c0 = vec3(0.84, 0.18, 0.30); // Crimson inner
        vec3 c1 = vec3(0.88, 0.56, 0.16); // Amber-Gold
        vec3 c2 = vec3(0.16, 0.74, 0.44); // Emerald
        vec3 c3 = vec3(0.08, 0.68, 0.84); // Cyan
        vec3 c4 = vec3(0.24, 0.40, 0.88); // Sapphire Blue
        vec3 c5 = vec3(0.56, 0.20, 0.84); // Violet outer
        float s = clamp(t, 0.0, 1.0) * 5.0;
        if (s < 1.0) return mix(c0, c1, s);
        if (s < 2.0) return mix(c1, c2, s - 1.0);
        if (s < 3.0) return mix(c2, c3, s - 2.0);
        if (s < 4.0) return mix(c3, c4, s - 3.0);
        return mix(c4, c5, s - 4.0);
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float a = atan(p.y, p.x);

        // Keep center r < 0.43 completely clear dark velvet space for razor-sharp typography!
        float innerCut = smoothstep(0.41, 0.53, r);
        float outerCut = smoothstep(1.0, 0.72, r);
        float bandT = clamp((r - 0.46) / 0.46, 0.0, 1.0);
        float ringEnvelope = exp(-pow((r - 0.67) / 0.195, 2.0));

        // Living multi-harmonic swirling chromatic aurora & spiral plasma streams
        float spiralA = 0.72 + 0.28 * sin(a * 5.0 - uTime * 2.25 + r * 18.0);
        float spiralB = 0.78 + 0.22 * cos(a * 3.0 + uTime * 1.55 - r * 12.0);
        float radialWave = 0.84 + 0.16 * sin(r * 28.0 - uTime * 3.4);

        // Two bright prismatic caustic arcs racing continuously around the halo circumference
        float arcComet = pow(0.5 + 0.5 * sin(a * 2.0 - uTime * 1.65 + r * 6.0), 4.0) * 0.52;
        float counterArc = pow(0.5 + 0.5 * cos(a * 3.0 + uTime * 1.2 - r * 8.0), 5.0) * 0.34;

        // Luminous inner eclipse rim with traveling golden-white plasma glint
        float rimGlint = 0.68 + 0.32 * sin(a * 2.0 - uTime * 2.4) + 0.2 * cos(a * 5.0 + uTime * 1.8);
        float eclipseRim = exp(-pow((r - 0.495) / 0.0085, 2.0)) * 0.68 * rimGlint;

        float colorShift = clamp(bandT + 0.08 * sin(a * 3.0 - uTime * 1.1), 0.0, 1.0);
        vec3 baseSpectrum = rainbow(colorShift);
        vec3 col =
          baseSpectrum * (0.92 * spiralA * spiralB * radialWave + arcComet + counterArc) +
          vec3(0.96, 0.91, 0.78) * eclipseRim;

        float alpha = clamp(
          (ringEnvelope * (0.78 + arcComet * 0.35) * innerCut * outerCut + eclipseRim * 0.82) * uPulse,
          0.0,
          0.90
        );
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function makeLineMat(color: string | number, opacity = 0.48): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

function createAstrolabeRings(radii: number[], color = '#F5D38E', opacity = 0.24): THREE.Group {
  const group = new THREE.Group();
  radii.forEach((r, idx) => {
    const geo = new THREE.TorusGeometry(r, idx === 0 ? 0.036 : 0.024, 8, 112);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: opacity * (1 - idx * 0.12),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = idx % 2 === 0 ? 0.06 * idx : -0.08 * idx;
    mesh.rotation.y = (idx - 1) * 0.07;
    group.add(mesh);
  });
  return group;
}

interface TravelingPhoton {
  sprite: THREE.Sprite;
  from: THREE.Vector3;
  mid?: THREE.Vector3;
  mid2?: THREE.Vector3;
  to: THREE.Vector3;
  speed: number;
  offset: number;
}

/**
 * Cinema-grade, full-viewport volumetric 3D Three.js optical physics models.
 * Every beam, crystal, dispersion fan, laser, cosmic vortex, and Einstein ring uses
 * custom GLSL volumetric shaders with continuous 60fps 3D motion — zero flat plastic shapes.
 */
export class OpticalPhenomena3D {
  public readonly root = new THREE.Group();

  private flareTex: THREE.CanvasTexture;
  private groups = new Map<OpticalPhenomenonId, THREE.Group>();
  private shaderMats: THREE.ShaderMaterial[] = [];
  private activeId: OpticalPhenomenonId | null = null;
  private spectralMode = true;

  // Dynamic handles
  private openingRaysGroup!: THREE.Group;
  private openingCoreGroup!: THREE.Group;
  private openingRingsGroup!: THREE.Group;
  private openingGyroRings: { group: THREE.Group; rx: number; ry: number; rz: number }[] = [];
  private openingShells: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; phase: number }[] = [];
  private openingNebulaMat!: THREE.ShaderMaterial;
  private openingNebulaMesh!: THREE.Mesh;
  private openingGodRays: {
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    baseLen: number;
    phase: number;
  }[] = [];
  private openingSparks: {
    sprite: THREE.Sprite;
    dir: THREE.Vector3;
    speed: number;
    offset: number;
    maxDist: number;
  }[] = [];
  private rewindPortalLayers: THREE.Mesh[] = [];
  private rewindStreaks: {
    mesh: THREE.Mesh;
    dir: THREE.Vector3;
    speed: number;
    offset: number;
    baseLen: number;
  }[] = [];
  private rewindRings!: THREE.Group;

  private pinholeRings!: THREE.Group;
  private pinholePhotons: TravelingPhoton[] = [];

  private lensRings!: THREE.Group;
  private lensAssembly!: THREE.Group;
  private lensPhotons: TravelingPhoton[] = [];

  private snellRings!: THREE.Group;
  private snellBlockGroup!: THREE.Group;
  private snellPhotons: TravelingPhoton[] = [];

  private prismGroup!: THREE.Group;
  private prismSheetMat!: THREE.ShaderMaterial;
  private prismPhotons: TravelingPhoton[] = [];

  private huygensRings: THREE.Mesh[] = [];
  private huygensWavefront!: THREE.Mesh;

  private doubleSlitWavesA: THREE.Mesh[] = [];
  private doubleSlitWavesB: THREE.Mesh[] = [];
  private doubleSlitFringes: THREE.Mesh[] = [];
  private doubleSlitIncoming: THREE.Mesh[] = [];

  private fresnelRings: THREE.Mesh[] = [];
  private fresnelScanner!: THREE.Mesh;

  private maxwellGroup!: THREE.Group;
  private maxwellEPoints!: THREE.BufferAttribute;
  private maxwellBPoints!: THREE.BufferAttribute;
  private maxwellEVecs: THREE.Mesh[] = [];
  private maxwellBVecs: THREE.Mesh[] = [];

  private michelsonRings: THREE.Mesh[] = [];
  private michelsonPulses: THREE.Sprite[] = [];

  private planckNodes: {
    sprite: THREE.Sprite;
    baseY: number;
    baseZ: number;
    phase: number;
  }[] = [];
  private planckJumpers: {
    sprite: THREE.Sprite;
    x: number;
    z: number;
    yLow: number;
    yHigh: number;
    speed: number;
    phase: number;
  }[] = [];

  private einsteinRings!: THREE.Group;
  private einsteinIncidentPhotons: TravelingPhoton[] = [];
  private einsteinEmittedPhotons: TravelingPhoton[] = [];

  private comptonIncidentPhotons: TravelingPhoton[] = [];
  private comptonCoreFlare!: THREE.Sprite;
  private comptonPulseRing!: THREE.Mesh;
  private comptonRays: {
    beam: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    photon: THREE.Sprite;
    baseDir: THREE.Vector3;
    baseLen: number;
    speed: number;
    offset: number;
    seedA: number;
    seedB: number;
    seedC: number;
  }[] = [];

  private hologramCube!: THREE.Mesh;
  private hologramOuter!: THREE.Mesh;
  private cavityPulses: { sprite: THREE.Sprite; y: number; phase: number }[] = [];

  private rubyGroup!: THREE.Group;
  private rubyBeamCore!: THREE.Mesh;
  private rubyBeamHalo!: THREE.Mesh;
  private rubyCoilMat!: THREE.ShaderMaterial;
  private rubyPulses: { sprite: THREE.Sprite; offset: number }[] = [];

  private fiberGroup!: THREE.Group;
  private fiberTubeGeo!: THREE.BufferGeometry;
  private fiberTubePos!: Float32Array;
  private fiberTubeNorm!: Float32Array;
  private fiberBouncePts: THREE.Vector3[] = [];
  private fiberBounceBeams: THREE.Mesh[] = [];
  private fiberPhotons: { sprite: THREE.Sprite; offset: number }[] = [];

  private transitionRings!: THREE.Group;

  private attoGroup!: THREE.Group;
  private attoOrbitLines: THREE.Line[] = [];
  private attoElectrons: {
    sprite: THREE.Sprite;
    rx: number;
    ry: number;
    rotX: number;
    rotY: number;
    speed: number;
    phase: number;
  }[] = [];
  private attoPulseRings: THREE.Mesh[] = [];
  private attoFlash!: THREE.Sprite;

  private warpLayers: THREE.Mesh[] = [];
  private warpMats: THREE.ShaderMaterial[] = [];
  private warpTunnelStreaks: { mesh: THREE.Mesh; speed: number; offset: number }[] = [];

  private lensingCoronaMat!: THREE.ShaderMaterial;
  private lensingDiskGroup!: THREE.Group;
  private lensingPhotons: { sprite: THREE.Sprite; curve: THREE.CatmullRomCurve3; offset: number; speed: number }[] = [];
  private lensingAccretionParticles: { sprite: THREE.Sprite; r: number; speed: number; phase: number; yOff: number }[] = [];
  private lensingRipples: THREE.Mesh[] = [];

  private finaleHaloMats: THREE.ShaderMaterial[] = [];
  private finaleHaloMainMesh!: THREE.Mesh;
  private finaleOrbitRings: {
    group: THREE.Group;
    baseRx: number;
    baseRy: number;
    precessSpeed: number;
    radius: number;
    comets: { sprite: THREE.Sprite; speed: number; phase: number }[];
  }[] = [];
  private finaleShockRings: THREE.Mesh[] = [];
  private finaleCoronaGroup!: THREE.Group;
  private finaleCoronaRays: { mesh: THREE.Mesh; baseLen: number; phase: number }[] = [];
  private finaleSwirlParticles: {
    sprite: THREE.Sprite;
    r: number;
    speed: number;
    phase: number;
    zAmp: number;
    zFreq: number;
  }[] = [];
  private finaleHorizonPulses: { sprite: THREE.Sprite; side: number; speed: number; offset: number }[] = [];

  constructor() {
    this.flareTex = createStarFlareTexture();

    this.buildOpeningBurst();
    this.buildTimeRewind();
    this.buildPinhole();
    this.buildLensEye();
    this.buildSnellRefraction();
    this.buildNewtonPrism();
    this.buildHuygensWavelets();
    this.buildDoubleSlit();
    this.buildFresnelFraunhofer();
    this.buildMaxwellEMWave();
    this.buildMichelsonInterferometer();
    this.buildPlanckQuanta();
    this.buildEinsteinPhotoelectric();
    this.buildComptonRaman();
    this.buildHologramCavity();
    this.buildRubyLaser();
    this.buildFiberOptic();
    this.buildTransitionPulse();
    this.buildAttosecondTweezers();
    this.buildWarpVortex();
    this.buildGravitationalLensing();
    this.buildFinaleRainbowHalo();

    for (const grp of this.groups.values()) {
      grp.visible = false;
      this.root.add(grp);
    }
  }

  private register(id: OpticalPhenomenonId, group: THREE.Group) {
    this.groups.set(id, group);
  }

  private createVolBeam(
    from: THREE.Vector3,
    to: THREE.Vector3,
    radius: number,
    colorHex: string | number,
    opacity = 0.72,
    flowSpeed = 3.2,
    fadeEnds = true,
    coreColorHex: string | number = '#FFFDF7',
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = Math.max(0.001, dir.length());
    const geo = new THREE.CylinderGeometry(radius, radius, len, 10, 1, true);
    const mat = createVolumetricBeamMaterial(colorHex, opacity, flowSpeed, fadeEnds, coreColorHex);
    this.shaderMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  }

  private createPhotonFlare(colorHex: string | number, size = 1.0, opacity = 0.9): THREE.Sprite {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.flareTex,
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sp.scale.setScalar(size);
    return sp;
  }

  // 1. Opening Monumental 3D Supernova Light Singularity & Multi-Axis Gyroscopic Armillary Astrolabe!
  private buildOpeningBurst() {
    const g = new THREE.Group();

    // A. Swirling 3D tilted golden-sapphire accretion vortex disc (true volumetric 3D depth)
    this.openingNebulaMat = createOpeningNebulaDiscMaterial();
    this.shaderMats.push(this.openingNebulaMat);
    const discGeo = new THREE.PlaneGeometry(36, 36, 28, 28);
    const discPos = discGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < discPos.count; i++) {
      const x = discPos.getX(i);
      const y = discPos.getY(i);
      const rNorm = Math.min(1, Math.hypot(x, y) / 18.0);
      discPos.setZ(i, Math.sin(rNorm * Math.PI * 1.5) * 1.6 - Math.pow(1 - rNorm, 1.8) * 2.2);
    }
    discGeo.computeVertexNormals();
    this.openingNebulaMesh = new THREE.Mesh(discGeo, this.openingNebulaMat);
    this.openingNebulaMesh.rotation.set(0.58, -0.22, 0);
    g.add(this.openingNebulaMesh);

    // B. Sculptural 3D Crystalline Light Core (inner diamond icosahedron + Fresnel crystal shell + core flare)
    this.openingCoreGroup = new THREE.Group();
    const innerCoreMat = createCrystalGlassMaterial('#F59E0B', '#FFFDF7', 0.42);
    this.shaderMats.push(innerCoreMat);
    const innerCrystal = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 1), innerCoreMat);
    this.openingCoreGroup.add(innerCrystal);

    const outerCage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.55, 0),
      new THREE.MeshBasicMaterial({
        color: '#FCE3AE',
        wireframe: true,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.openingCoreGroup.add(outerCage);
    this.openingCoreGroup.add(this.createPhotonFlare('#FFF5D6', 6.8, 0.86));
    this.openingCoreGroup.add(this.createPhotonFlare('#38BDF8', 10.5, 0.34));
    g.add(this.openingCoreGroup);

    // C. 3 Expanding 3D Spherical Fresnel Supernova Shockwave Shells!
    this.openingShells = [];
    const shellGeo = new THREE.SphereGeometry(1.0, 32, 24);
    const shellPalettes = [
      { col: '#F59E0B', rim: '#FFF6DC' },
      { col: '#0EA5E9', rim: '#BAE6FD' },
      { col: '#A855F7', rim: '#F5D38E' },
    ];
    for (let i = 0; i < 3; i++) {
      const mat = createSupernovaShellMaterial(shellPalettes[i].col, shellPalettes[i].rim, 0.55);
      this.shaderMats.push(mat);
      const mesh = new THREE.Mesh(shellGeo, mat);
      g.add(mesh);
      this.openingShells.push({ mesh, mat, phase: i / 3 });
    }

    // D. Monumental 5-Axis True 3D Gyroscopic Armillary Astrolabe (orthogonal & diagonal 3D planes!)
    this.openingRingsGroup = new THREE.Group();
    this.openingGyroRings = [];
    const gyroSpecs = [
      { r: 5.4, tube: 0.085, col: '#FFF6DC', tiltX: 0.18, tiltY: 0.12, rx: 0.35, ry: 0.55, rz: 0.25 },
      { r: 8.2, tube: 0.075, col: '#F5D38E', tiltX: Math.PI * 0.42, tiltY: 0.28, rx: -0.28, ry: 0.42, rz: -0.32 },
      { r: 11.2, tube: 0.068, col: '#38BDF8', tiltX: -Math.PI * 0.36, tiltY: Math.PI * 0.35, rx: 0.22, ry: -0.36, rz: 0.28 },
      { r: 14.4, tube: 0.058, col: '#F5D38E', tiltX: Math.PI * 0.22, tiltY: -Math.PI * 0.42, rx: -0.18, ry: -0.24, rz: 0.19 },
      { r: 17.6, tube: 0.048, col: '#A78BFA', tiltX: -0.25, tiltY: 0.15, rx: 0.12, ry: 0.18, rz: -0.16 },
    ];

    for (const spec of gyroSpecs) {
      const ringPivot = new THREE.Group();
      ringPivot.rotation.set(spec.tiltX, spec.tiltY, 0);

      // Primary glowing beveled 3D torus band
      const ringMat = createVolumetricBeamMaterial(spec.col, 0.68, 2.8, false, '#FFFDF7');
      this.shaderMats.push(ringMat);
      ringPivot.add(new THREE.Mesh(new THREE.TorusGeometry(spec.r, spec.tube, 10, 128), ringMat));

      // Companion fine precision astrolabe rail offset in radius for sculptural richness
      ringPivot.add(
        new THREE.Mesh(
          new THREE.TorusGeometry(spec.r + 0.32, spec.tube * 0.34, 6, 112),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(spec.col),
            transparent: true,
            opacity: 0.32,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );

      // 4 glowing cardinal beacon nodes mounted directly on the 3D gyroscope ring
      for (let n = 0; n < 4; n++) {
        const na = (n / 4) * Math.PI * 2;
        const node = this.createPhotonFlare(spec.col, 1.35, 0.85);
        node.position.set(Math.cos(na) * spec.r, Math.sin(na) * spec.r, 0);
        ringPivot.add(node);
      }

      this.openingRingsGroup.add(ringPivot);
      this.openingGyroRings.push({ group: ringPivot, rx: spec.rx, ry: spec.ry, rz: spec.rz });
    }
    g.add(this.openingRingsGroup);

    // E. 64 Explosive Full-3D-Sphere Tapered Volumetric God-Rays (Fibonacci sphere covering ALL 3D angles!)
    this.openingRaysGroup = new THREE.Group();
    this.openingGodRays = [];
    this.openingSparks = [];

    const rayGeo = new THREE.CylinderGeometry(0.24, 0.025, 1.0, 8, 1, true);
    rayGeo.translate(0, 0.5, 0);

    const rayCount = 64;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const rayPalette = ['#FFF5D6', '#F5D38E', '#38BDF8', '#F5D38E', '#A78BFA', '#FBBF24'];

    for (let i = 0; i < rayCount; i++) {
      const y = 1 - ((i + 0.5) / rayCount) * 2;
      const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const dir = new THREE.Vector3(Math.cos(theta) * rAtY, y, Math.sin(theta) * rAtY).normalize();

      const isMajor = i % 3 === 0;
      const baseLen = isMajor ? 16.5 + (i % 4) * 3.8 : 10.5 + (i % 5) * 2.4;
      const col = rayPalette[i % rayPalette.length];
      const mat = createVolumetricBeamMaterial(col, isMajor ? 0.62 : 0.36, 4.5 + (i % 4), true, '#FFFDF7');
      this.shaderMats.push(mat);

      const mesh = new THREE.Mesh(rayGeo, mat);
      mesh.quaternion.setFromUnitVectors(_upVec, dir);
      mesh.scale.set(isMajor ? 1.15 : 0.72, baseLen, isMajor ? 1.15 : 0.72);
      this.openingRaysGroup.add(mesh);

      this.openingGodRays.push({
        mesh,
        mat,
        baseLen,
        phase: i * 0.73,
      });

      // Explosive radial supernova sparks blasting outward along 3D trajectories!
      if (i % 2 === 0) {
        const sp = this.createPhotonFlare(col, isMajor ? 1.55 : 1.05, 0.92);
        this.openingRaysGroup.add(sp);
        this.openingSparks.push({
          sprite: sp,
          dir,
          speed: 0.45 + (i % 5) * 0.14,
          offset: (i * 0.161) % 1,
          maxDist: baseLen * 1.12,
        });
      }
    }
    g.add(this.openingRaysGroup);

    this.register('opening-burst', g);
  }

  // 2. Time Rewind Hyperspace Portal (camera-facing 3D radial temporal funnel + conical warp speedlines!)
  private buildTimeRewind() {
    const g = new THREE.Group();
    this.rewindPortalLayers = [];

    const funnelSpecs = [
      { radius: 22.0, zOffset: -1.5, depth: 7.5, layerId: 0 },
      { radius: 17.5, zOffset: 2.0, depth: 5.0, layerId: 1 },
    ];
    for (const cfg of funnelSpecs) {
      const geo = new THREE.PlaneGeometry(cfg.radius * 2, cfg.radius * 2, 28, 28);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const rNorm = Math.min(1, Math.hypot(x, y) / cfg.radius);
        // Paraboloid 3D temporal funnel receding inward
        posAttr.setZ(i, -Math.pow(1 - rNorm, 1.55) * cfg.depth);
      }
      geo.computeVertexNormals();
      const mat = createTimeRewindPortalMaterial(cfg.layerId);
      this.shaderMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = cfg.zOffset;
      g.add(mesh);
      this.rewindPortalLayers.push(mesh);
    }

    // 84 conical radial 3D hyperspace speedlines shooting outward from the portal center toward the camera!
    this.rewindStreaks = [];
    const streakGeo = new THREE.CylinderGeometry(0.036, 0.068, 1.0, 6, 1, true);
    for (let i = 0; i < 84; i++) {
      const angle = (i / 84) * Math.PI * 2 + (i % 5) * 0.07;
      const spread = 0.24 + (i % 9) * 0.095;
      const dir = new THREE.Vector3(
        Math.cos(angle) * spread,
        Math.sin(angle) * spread,
        0.72 + (i % 4) * 0.1,
      ).normalize();
      const baseLen = 4.2 + (i % 4) * 2.4;
      const col = i % 3 === 0 ? '#FFF6DC' : i % 3 === 1 ? '#F5D38E' : '#38BDF8';
      const mat = createVolumetricBeamMaterial(col, 0.72, 10.0, true);
      this.shaderMats.push(mat);
      const mesh = new THREE.Mesh(streakGeo, mat);
      mesh.quaternion.setFromUnitVectors(_upVec, dir);
      mesh.scale.set(1, baseLen, 1);
      g.add(mesh);
      this.rewindStreaks.push({
        mesh,
        dir,
        speed: 1.55 + (i % 5) * 0.28,
        offset: (i * 0.137) % 1,
        baseLen,
      });
    }

    this.rewindRings = createAstrolabeRings([3.6, 7.0, 11.2, 15.8], '#F5D38E', 0.42);
    g.add(this.rewindRings);
    g.add(this.createPhotonFlare('#FFE4A3', 5.4, 0.82));
    this.register('time-rewind', g);
  }

  // 3. Mozi Pinhole Camera (小孔成像 — full-viewport golden fan + streaming light flares!)
  private buildPinhole() {
    const g = new THREE.Group();
    this.pinholeRings = createAstrolabeRings([6.0, 10.6, 15.2], '#F5D38E', 0.26);
    g.add(this.pinholeRings);

    const glassMat = createCrystalGlassMaterial('#334155', '#F5D38E', 0.14);
    this.shaderMats.push(glassMat);

    const wallTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 7.6, 5.2), glassMat);
    wallTop.position.set(0, 4.35, 0);
    g.add(wallTop);

    const wallBot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 7.6, 5.2), glassMat);
    wallBot.position.set(0, -4.35, 0);
    g.add(wallBot);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 12, 48), createVolumetricBeamMaterial('#FFF6DC', 0.9, 2.0, false));
    rim.rotation.y = Math.PI / 2;
    g.add(rim);

    this.pinholePhotons = [];
    for (let i = -10; i <= 10; i++) {
      const yL = i * 0.74;
      const zL = Math.sin(i * 0.65) * 1.8;
      const from = new THREE.Vector3(-15.5, yL, zL);
      const to = new THREE.Vector3(15.5, -yL * 0.78, -zL * 0.78);
      const isCore = Math.abs(i) <= 2;
      g.add(
        this.createVolBeam(
          from,
          to,
          isCore ? 0.08 : 0.048,
          isCore ? '#FFF5D6' : '#E8B85A',
          isCore ? 0.68 : 0.4,
          4.2,
          true,
        ),
      );
      if (i % 2 === 0) {
        const sp = this.createPhotonFlare('#FFF5D6', 1.15, 0.88);
        g.add(sp);
        this.pinholePhotons.push({
          sprite: sp,
          from,
          to,
          speed: 0.48 + (Math.abs(i) % 3) * 0.06,
          offset: ((i + 10) * 0.11) % 1,
        });
      }
    }

    g.add(this.createPhotonFlare('#FFE4A3', 3.4, 0.62));
    this.register('pinhole', g);
  }

  // 4. Alhazen Biconvex Eye Lens & Converging Golden Photons (海什木《光学书》)
  private buildLensEye() {
    const g = new THREE.Group();
    this.lensRings = createAstrolabeRings([6.2, 10.8, 15.6], '#F5D38E', 0.26);
    g.add(this.lensRings);

    this.lensAssembly = new THREE.Group();
    const lensGeo = new THREE.SphereGeometry(6.8, 40, 32);
    lensGeo.scale(0.28, 1.0, 0.92);
    const lensMat = createCrystalGlassMaterial('#0EA5E9', '#E0F2FE', 0.14);
    this.shaderMats.push(lensMat);
    const lensMesh = new THREE.Mesh(lensGeo, lensMat);
    lensMesh.position.set(-2.0, 0, 0);
    this.lensAssembly.add(lensMesh);

    const lensRim = new THREE.Mesh(
      new THREE.TorusGeometry(6.75, 0.075, 12, 72),
      createVolumetricBeamMaterial('#BAE6FD', 0.72, 2.4, false),
    );
    lensRim.rotation.y = Math.PI / 2;
    lensRim.position.set(-2.0, 0, 0);
    this.lensAssembly.add(lensRim);
    g.add(this.lensAssembly);

    const focal = new THREE.Vector3(9.2, 0, 0);
    const lensX = -2.0;
    const farRightX = 19.5;
    const postFocusRatio = (farRightX - focal.x) / (focal.x - lensX);
    this.lensPhotons = [];

    // True paraxial geometric optics: parallel rays enter biconvex lens, converge to focal point, and cross into an inverted cone!
    for (let i = -8; i <= 8; i++) {
      const y = i * 0.72;
      const z = Math.cos(i * 0.48) * 1.6 - 0.5;
      const farLeft = new THREE.Vector3(-17.5, y, z);
      const entry = new THREE.Vector3(lensX, y, z);
      const farRight = new THREE.Vector3(farRightX, -y * postFocusRatio, -z * postFocusRatio);

      g.add(this.createVolBeam(farLeft, entry, 0.055, '#E5BC6E', 0.44, 3.8, true));
      g.add(this.createVolBeam(entry, focal, 0.066, Math.abs(i) <= 2 ? '#FFF6DC' : '#F5D38E', 0.6, 4.8, false));
      g.add(this.createVolBeam(focal, farRight, 0.048, Math.abs(i) <= 2 ? '#FFF5D6' : '#E5BC6E', 0.42, 4.6, true));

      if (i % 2 === 0) {
        const sp = this.createPhotonFlare('#FFF8DC', 1.2, 0.9);
        g.add(sp);
        this.lensPhotons.push({
          sprite: sp,
          from: farLeft,
          mid: entry,
          mid2: focal,
          to: farRight,
          speed: 0.46,
          offset: ((i + 8) * 0.13) % 1,
        });
      }
    }
    const flare = this.createPhotonFlare('#FFF6DC', 3.4, 0.72);
    flare.position.copy(focal);
    g.add(flare);

    this.register('lens-eye', g);
  }

  // 5. Galileo & Snell Refraction Crystal Slab (Frame 3 — full-frame refracting rays!)
  private buildSnellRefraction() {
    const g = new THREE.Group();
    this.snellRings = createAstrolabeRings([6.4, 11.2, 16.0], '#F5D38E', 0.26);
    g.add(this.snellRings);

    this.snellBlockGroup = new THREE.Group();
    const blockGeo = new THREE.BoxGeometry(10.2, 13.0, 6.2);
    const blockMat = createCrystalGlassMaterial('#0284C7', '#7DD3FC', 0.12);
    this.shaderMats.push(blockMat);
    const block = new THREE.Mesh(blockGeo, blockMat);
    block.position.set(2.0, -0.3, 0);
    this.snellBlockGroup.add(block);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(blockGeo), makeLineMat('#7DD3FC', 0.65));
    edges.position.copy(block.position);
    this.snellBlockGroup.add(edges);
    g.add(this.snellBlockGroup);

    // Exact Snell's Law refraction through crown glass (n1 = 1.0 -> n2 = 1.52 -> n1 = 1.0)
    // Exiting rays emerge strictly parallel to incident rays with lateral displacement!
    const theta1 = THREE.MathUtils.degToRad(34);
    const nGlass = 1.52;
    const theta2 = Math.asin(Math.sin(theta1) / nGlass);
    const tan1 = Math.tan(theta1);
    const tan2 = Math.tan(theta2);
    const xIn = -3.1;
    const xOut = 7.1;
    const xStart = -15.5;
    const xEnd = 18.5;

    // Reference interface normal at x = xIn so Snell's angles θ₁ & θ₂ read clearly
    const normalPts = [new THREE.Vector3(xIn - 5.2, 0, 0), new THREE.Vector3(xIn + 5.2, 0, 0)];
    const normalGeo = new THREE.BufferGeometry().setFromPoints(normalPts);
    const normalLine = new THREE.Line(
      normalGeo,
      new THREE.LineDashedMaterial({
        color: '#94A3B8',
        dashSize: 0.45,
        gapSize: 0.35,
        transparent: true,
        opacity: 0.55,
      }),
    );
    normalLine.computeLineDistances();
    g.add(normalLine);

    this.snellPhotons = [];
    for (let i = -6; i <= 6; i++) {
      const yHit = i * 0.86 + 1.25;
      const zHit = Math.sin(i * 0.5) * 1.45;
      const yStart = yHit + (xIn - xStart) * tan1;
      const yOut = yHit - (xOut - xIn) * tan2;
      const yEnd = yOut - (xEnd - xOut) * tan1;

      const start = new THREE.Vector3(xStart, yStart, zHit);
      const hitIn = new THREE.Vector3(xIn, yHit, zHit);
      const hitOut = new THREE.Vector3(xOut, yOut, zHit);
      const end = new THREE.Vector3(xEnd, yEnd, zHit);

      g.add(this.createVolBeam(start, hitIn, 0.058, '#F5D38E', 0.52, 3.6, true));
      g.add(this.createVolBeam(hitIn, hitOut, 0.072, '#38BDF8', 0.72, 4.4, false));
      g.add(this.createVolBeam(hitOut, end, 0.052, '#BAE6FD', 0.5, 3.6, true));

      if (i % 2 === 0) {
        const sp = this.createPhotonFlare('#7DD3FC', 1.15, 0.9);
        g.add(sp);
        this.snellPhotons.push({
          sprite: sp,
          from: start,
          mid: hitIn,
          mid2: hitOut,
          to: end,
          speed: 0.44,
          offset: ((i + 6) * 0.14) % 1,
        });
      }
    }

    this.register('snell-refraction', g);
  }

  // 6. Newton's Iconic Upright 3D Equilateral Crystal Prism & Exact Snell's-Law 7-Color Dispersion Fan!
  private buildNewtonPrism() {
    const g = new THREE.Group();
    this.prismGroup = new THREE.Group();

    // True 60° equilateral glass prism (apex pointing straight UP +Y, shifted +1.6 in Y to center the downward-bent fan)
    const apexY = 6.8;
    const baseY = -2.2;
    const halfBase = (apexY - baseY) / Math.sqrt(3); // 5.196 -> exact 60° apex angle
    const triShape = new THREE.Shape();
    triShape.moveTo(0, apexY);
    triShape.lineTo(-halfBase, baseY);
    triShape.lineTo(halfBase, baseY);
    triShape.closePath();

    const prismDepth = 5.4;
    const prismGeo = new THREE.ExtrudeGeometry(triShape, {
      depth: prismDepth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 2,
    });
    prismGeo.translate(0, 0, -prismDepth / 2);

    const glassMat = createCrystalGlassMaterial('#1E3A5F', '#E2E8F0', 0.16);
    this.shaderMats.push(glassMat);
    const prismMesh = new THREE.Mesh(prismGeo, glassMat);
    this.prismGroup.add(prismMesh);

    const prismEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(prismGeo, 20),
      new THREE.LineBasicMaterial({
        color: '#E2E8F0',
        transparent: true,
        opacity: 0.85,
        blending: THREE.NormalBlending,
        depthWrite: false,
      }),
    );
    this.prismGroup.add(prismEdges);
    g.add(this.prismGroup);

    // Exact Snell's Law ray tracing through both faces of the 60° equilateral prism:
    // White ray enters left face sloping upward (+20°), refracts downward toward the base inside glass,
    // and refracts further downward on exit (Red least deflected on top, Violet most deflected on bottom!).
    const entryX = -1.95;
    const entryY = apexY + Math.sqrt(3) * entryX; // exact point on left face
    const entryPt = new THREE.Vector3(entryX, entryY, 0);
    const alphaIn = THREE.MathUtils.degToRad(20);
    const srcPt = new THREE.Vector3(
      entryX - 26.5 * Math.cos(alphaIn),
      entryY - 26.5 * Math.sin(alphaIn),
      0,
    );
    const prismApexAngle = Math.PI / 3; // 60°
    const normalTilt = Math.PI / 6; // 30°
    const thetaI1 = alphaIn + normalTilt; // 50° angle of incidence on left face

    g.add(this.createVolBeam(srcPt, entryPt, 0.22, '#FFFDF7', 0.86, 5.2, false));
    g.add(this.createVolBeam(srcPt, entryPt, 0.56, '#F5D38E', 0.22, 3.0, false));

    const exitPts: THREE.Vector3[] = [];
    const farPts: THREE.Vector3[] = [];
    const farX = 29.0;

    for (let i = 0; i < SPECTRUM_HEX.length; i++) {
      const t = i / (SPECTRUM_HEX.length - 1); // 0 = Red (lowest n), 1 = Violet (highest n)
      const nLambda = 1.46 + t * 0.22; // physical normal dispersion dn/dλ < 0
      const thetaR1 = Math.asin(Math.sin(thetaI1) / nLambda);
      const betaInternal = thetaR1 - normalTilt; // internal ray angle from +x
      const sExit =
        (apexY - entryY - Math.sqrt(3) * entryX) /
        (Math.sin(betaInternal) + Math.sqrt(3) * Math.cos(betaInternal));
      const exitX = entryX + sExit * Math.cos(betaInternal);
      const exitY = entryY + sExit * Math.sin(betaInternal);

      const thetaI2 = prismApexAngle - thetaR1; // exact prism law: θ_r1 + θ_i2 = A
      const thetaT2 = Math.asin(Math.min(0.985, nLambda * Math.sin(thetaI2)));
      const alphaOut = normalTilt - thetaT2; // strictly downward toward prism base!
      const farY = exitY + (farX - exitX) * Math.tan(alphaOut);

      const zSpread = (t - 0.5) * 2.1;
      exitPts.push(new THREE.Vector3(exitX, exitY, zSpread * 0.22));
      farPts.push(new THREE.Vector3(farX, farY, zSpread));
    }

    // Single crisp NormalBlending 7-color continuous rainbow dispersion fan locked to exact Red & Violet Snell trajectories!
    this.prismSheetMat = createPrismRainbowSheetMaterial();
    this.shaderMats.push(this.prismSheetMat);

    const redExit = exitPts[0];
    const redFar = farPts[0];
    const vioExit = exitPts[exitPts.length - 1];
    const vioFar = farPts[farPts.length - 1];

    const fanGeo = new THREE.BufferGeometry();
    const fanVerts = new Float32Array([
      redExit.x, redExit.y, 0,
      redFar.x, redFar.y, 0,
      vioExit.x, vioExit.y, 0,
      vioFar.x, vioFar.y, 0,
    ]);
    const fanUvs = new Float32Array([
      0, 1,
      1, 1,
      0, 0,
      1, 0,
    ]);
    fanGeo.setAttribute('position', new THREE.BufferAttribute(fanVerts, 3));
    fanGeo.setAttribute('uv', new THREE.BufferAttribute(fanUvs, 2));
    fanGeo.setIndex([0, 2, 1, 2, 3, 1]);
    g.add(new THREE.Mesh(fanGeo, this.prismSheetMat));

    // 7 distinct depth-layered 3D spectral rays + internal glass refraction beams + racing colored photon flares!
    this.prismPhotons = [];
    for (let i = 0; i < SPECTRUM_HEX.length; i++) {
      const exitPt = exitPts[i];
      const farPt = farPts[i];

      const innerRay = this.createVolBeam(entryPt, exitPt, 0.082, SPECTRUM_HEX[i], 0.5, 4.4, false);
      (innerRay.material as THREE.ShaderMaterial).blending = THREE.NormalBlending;
      g.add(innerRay);

      const outerRay = this.createVolBeam(exitPt, farPt, 0.135, SPECTRUM_HEX[i], 0.56, 5.2 + i * 0.2, true);
      (outerRay.material as THREE.ShaderMaterial).blending = THREE.NormalBlending;
      g.add(outerRay);

      const sp = this.createPhotonFlare(SPECTRUM_HEX[i], 1.25, 0.9);
      g.add(sp);
      this.prismPhotons.push({
        sprite: sp,
        from: srcPt,
        mid: entryPt,
        mid2: exitPt,
        to: farPt,
        speed: 0.48 + i * 0.022,
        offset: (i * 0.142) % 1,
      });
    }

    const entryFlare = this.createPhotonFlare('#FFFDF7', 2.4, 0.72);
    entryFlare.position.copy(entryPt);
    g.add(entryFlare);

    this.register('newton-prism', g);
  }

  // 7. Huygens 3D Secondary Wavelets & Advancing Wavefront Plane
  private buildHuygensWavelets() {
    const g = new THREE.Group();
    g.add(createAstrolabeRings([8.6, 13.8], '#38BDF8', 0.22));
    g.add(this.createVolBeam(new THREE.Vector3(-6.0, -10.5, 0), new THREE.Vector3(-6.0, 10.5, 0), 0.12, '#BAE6FD', 0.78, 3.0, true));

    this.huygensWavefront = this.createVolBeam(
      new THREE.Vector3(0, -10.0, 0),
      new THREE.Vector3(0, 10.0, 0),
      0.16,
      '#7DD3FC',
      0.55,
      4.0,
      true,
    );
    g.add(this.huygensWavefront);

    this.huygensRings = [];
    const emitters = 7;
    const ringsPerEmitter = 4;
    for (let e = 0; e < emitters; e++) {
      const ey = (e - (emitters - 1) / 2) * 2.8;
      const ez = Math.sin(e * 1.1) * 1.6;
      for (let r = 0; r < ringsPerEmitter; r++) {
        const geo = new THREE.TorusGeometry(1.0, 0.04, 8, 56, Math.PI);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(r % 2 === 0 ? '#38BDF8' : '#BAE6FD'),
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(-6.0, ey, ez);
        mesh.rotation.z = -Math.PI / 2;
        mesh.rotation.y = r % 2 === 0 ? 0.24 : -0.24;
        mesh.userData.phase = r / ringsPerEmitter + e * 0.04;
        g.add(mesh);
        this.huygensRings.push(mesh);
      }
    }

    this.register('huygens-wavelets', g);
  }

  // 8. Thomas Young 3D Double-Slit Interference
  private buildDoubleSlit() {
    const g = new THREE.Group();
    g.add(createAstrolabeRings([10.5, 15.6], '#38BDF8', 0.2));

    const wallX = -5.0;
    const slitSep = 3.0;

    this.doubleSlitIncoming = [];
    for (let i = 0; i < 4; i++) {
      const bar = this.createVolBeam(
        new THREE.Vector3(0, -8.0, 0),
        new THREE.Vector3(0, 8.0, 0),
        0.12,
        '#BAE6FD',
        0.48,
        2.5,
        true,
      );
      bar.userData.phase = i / 4;
      g.add(bar);
      this.doubleSlitIncoming.push(bar);
    }

    const wallMat = createCrystalGlassMaterial('#1E293B', '#F5D38E', 0.35);
    this.shaderMats.push(wallMat);
    const segments = [
      { y: 7.4, h: 6.2 },
      { y: 0, h: 4.4 },
      { y: -7.4, h: 6.2 },
    ];
    for (const seg of segments) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.32, seg.h, 5.4), wallMat);
      m.position.set(wallX, seg.y, 0);
      g.add(m);
    }

    this.doubleSlitWavesA = [];
    this.doubleSlitWavesB = [];
    for (let i = 0; i < 8; i++) {
      const meshA = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.042, 8, 56, Math.PI),
        new THREE.MeshBasicMaterial({
          color: '#38BDF8',
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      meshA.position.set(wallX, slitSep, 0);
      meshA.rotation.z = -Math.PI / 2;
      meshA.userData.phase = i / 8;
      g.add(meshA);
      this.doubleSlitWavesA.push(meshA);

      const meshB = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.042, 8, 56, Math.PI),
        new THREE.MeshBasicMaterial({
          color: '#F5D38E',
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      meshB.position.set(wallX, -slitSep, 0);
      meshB.rotation.z = -Math.PI / 2;
      meshB.userData.phase = i / 8;
      g.add(meshB);
      this.doubleSlitWavesB.push(meshB);
    }

    // Translucent 3D observation screen at x = 11.5 with true slit-parallel Z interference fringes!
    // Intensity follows I_m ∝ sinc²(β_m) at bright constructive interference orders m = -5..5
    const screenMat = createCrystalGlassMaterial('#0F172A', '#38BDF8', 0.16);
    this.shaderMats.push(screenMat);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.18, 18.8, 5.6), screenMat);
    screen.position.set(11.65, 0, 0);
    g.add(screen);

    this.doubleSlitFringes = [];
    for (let m = -5; m <= 5; m++) {
      const beta = m * 0.46;
      const sinc = beta === 0 ? 1.0 : Math.sin(beta) / beta;
      const intensity = sinc * sinc;
      const y = m * 1.62;
      const bar = this.createVolBeam(
        new THREE.Vector3(11.45, y, -2.55),
        new THREE.Vector3(11.45, y, 2.55),
        0.26 + intensity * 0.18,
        m === 0 ? '#FFF6DC' : '#38BDF8',
        0.18 + intensity * 0.72,
        2.0,
        true,
      );
      bar.userData.baseIntensity = intensity;
      g.add(bar);
      this.doubleSlitFringes.push(bar);
    }

    this.register('double-slit', g);
  }

  // 9. Fresnel Radiating Airy Diffraction Bullseye & Fraunhofer Absorption Spectrum (Frame 6!)
  private buildFresnelFraunhofer() {
    const g = new THREE.Group();
    g.add(createAstrolabeRings([12.6, 16.4], '#F5D38E', 0.22));

    this.fresnelRings = [];
    for (let i = 0; i < 11; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.042, 10, 96),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(i % 2 === 0 ? '#FFF6DC' : '#E8B85A'),
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ring.userData.phase = i / 11;
      g.add(ring);
      this.fresnelRings.push(ring);
    }

    g.add(this.createPhotonFlare('#FFF6DC', 3.4, 0.78));

    // Sleek 3D Fraunhofer solar absorption spectrum bar (700nm Red -> 390nm Violet)
    // Dark lines placed at actual solar Fraunhofer wavelengths: C (Hα 656nm), D (Na 589nm), E (Fe 527nm), b (Mg 518nm), F (Hβ 486nm), G (Fe/Ca 431nm), H&K (Ca⁺ 397/393nm)!
    const specBar = new THREE.Group();
    specBar.position.set(0, -11.4, 1.0);
    const barW = 18.0;
    const segCount = 62;
    const fraunhoferNm = [687, 656.3, 589.3, 527.0, 518.4, 486.1, 430.8, 396.8, 393.4];
    const darkIdx = new Set(
      fraunhoferNm.map((nm) => Math.round(((700 - nm) / (700 - 390)) * (segCount - 1))),
    );
    const wavelengthToColor = (nm: number): THREE.Color => {
      // Physically grounded visible spectrum mapping (700nm crimson -> 589nm amber-yellow -> 520nm green -> 486nm cyan -> 430nm indigo -> 390nm violet)
      const stops: [number, [number, number, number]][] = [
        [700, [0.76, 0.12, 0.2]],
        [640, [0.9, 0.24, 0.14]],
        [590, [0.92, 0.66, 0.12]],
        [555, [0.64, 0.84, 0.18]],
        [515, [0.14, 0.78, 0.36]],
        [485, [0.08, 0.74, 0.86]],
        [445, [0.22, 0.42, 0.9]],
        [390, [0.52, 0.2, 0.86]],
      ];
      for (let s = 0; s < stops.length - 1; s++) {
        const [nm0, c0] = stops[s];
        const [nm1, c1] = stops[s + 1];
        if (nm <= nm0 && nm >= nm1) {
          const f = (nm0 - nm) / (nm0 - nm1);
          return new THREE.Color(
            c0[0] + (c1[0] - c0[0]) * f,
            c0[1] + (c1[1] - c0[1]) * f,
            c0[2] + (c1[2] - c0[2]) * f,
          );
        }
      }
      return new THREE.Color(0.52, 0.2, 0.86);
    };
    for (let i = 0; i < segCount; i++) {
      const u = i / (segCount - 1);
      const nm = 700 - u * (700 - 390);
      const isDark = darkIdx.has(i);
      const color = isDark ? new THREE.Color('#04060C') : wavelengthToColor(nm);
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry((barW / segCount) * 0.94, 0.92, 0.24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: isDark ? 0.98 : 0.88 }),
      );
      seg.position.x = (u - 0.5) * barW;
      specBar.add(seg);
    }

    this.fresnelScanner = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.45, 0.42),
      new THREE.MeshBasicMaterial({ color: '#FFFDF7', transparent: true, opacity: 0.85 }),
    );
    specBar.add(this.fresnelScanner);
    g.add(specBar);

    this.register('fresnel-fraunhofer', g);
  }

  // 10. Maxwell Iconic Full-Span 3D Orthogonal E ⊥ B Electromagnetic Wave (Frame 7!)
  private buildMaxwellEMWave() {
    const g = new THREE.Group();
    this.maxwellGroup = new THREE.Group();
    this.maxwellGroup.rotation.y = -0.2;
    this.maxwellGroup.rotation.x = 0.14;

    g.add(createAstrolabeRings([9.6, 14.8], '#A78BFA', 0.22));
    this.maxwellGroup.add(
      this.createVolBeam(new THREE.Vector3(-20, 0, 0), new THREE.Vector3(20, 0, 0), 0.06, '#FFFDF7', 0.65, 4.0, true),
    );

    const pts = 128;
    const ePos = new Float32Array(pts * 3);
    const bPos = new Float32Array(pts * 3);
    this.maxwellEPoints = new THREE.BufferAttribute(ePos, 3);
    this.maxwellBPoints = new THREE.BufferAttribute(bPos, 3);

    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', this.maxwellEPoints);
    this.maxwellGroup.add(new THREE.Line(eGeo, makeLineMat('#F5D38E', 0.95)));

    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', this.maxwellBPoints);
    this.maxwellGroup.add(new THREE.Line(bGeo, makeLineMat('#C084FC', 0.95)));

    const vecCount = 40;
    const barGeo = new THREE.CylinderGeometry(0.042, 0.042, 1, 6);
    const eMat = createVolumetricBeamMaterial('#F5D38E', 0.68, 2.0, false);
    const bMat = createVolumetricBeamMaterial('#A78BFA', 0.68, 2.0, false);
    this.shaderMats.push(eMat, bMat);

    this.maxwellEVecs = [];
    this.maxwellBVecs = [];
    for (let i = 0; i < vecCount; i++) {
      const x = (i / (vecCount - 1) - 0.5) * 36;
      const ev = new THREE.Mesh(barGeo, eMat);
      ev.position.set(x, 0, 0);
      this.maxwellGroup.add(ev);
      this.maxwellEVecs.push(ev);

      const bv = new THREE.Mesh(barGeo, bMat);
      bv.rotation.x = Math.PI / 2;
      bv.position.set(x, 0, 0);
      this.maxwellGroup.add(bv);
      this.maxwellBVecs.push(bv);
    }

    g.add(this.maxwellGroup);
    this.register('maxwell-em-wave', g);
  }

  // 11. Hertz / Michelson Interferometer / Roentgen (Frame 8!)
  private buildMichelsonInterferometer() {
    const g = new THREE.Group();
    this.michelsonRings = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.04, 8, 84),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(i % 2 === 0 ? '#38BDF8' : '#BAE6FD'),
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      m.userData.phase = i / 9;
      g.add(m);
      this.michelsonRings.push(m);
    }

    const splitterMat = createCrystalGlassMaterial('#0EA5E9', '#E0F2FE', 0.25);
    this.shaderMats.push(splitterMat);
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 3.0), splitterMat);
    splitter.rotation.z = Math.PI / 4;
    g.add(splitter);

    const mirrorMat = createCrystalGlassMaterial('#64748B', '#FFFDF7', 0.35);
    this.shaderMats.push(mirrorMat);
    const mirrorTop = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 2.6), mirrorMat);
    mirrorTop.position.set(0, 10.6, 0);
    g.add(mirrorTop);

    const mirrorRight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.8, 2.6), mirrorMat);
    mirrorRight.position.set(10.6, 0, 0);
    g.add(mirrorRight);

    g.add(this.createVolBeam(new THREE.Vector3(-15, 0, 0), new THREE.Vector3(10.6, 0, 0), 0.09, '#38BDF8', 0.78, 5.0, false));
    g.add(this.createVolBeam(new THREE.Vector3(0, -10.6, 0), new THREE.Vector3(0, 10.6, 0), 0.09, '#7DD3FC', 0.78, 5.0, false));

    this.michelsonPulses = [];
    for (let i = 0; i < 6; i++) {
      const sp = this.createPhotonFlare(i % 2 === 0 ? '#FFFDF7' : '#38BDF8', 1.4, 0.92);
      g.add(sp);
      this.michelsonPulses.push(sp);
    }

    this.register('michelson-interferometer', g);
  }

  // 12. Planck Quantized Energy Levels Matrix (Frame 9 — luminous star-flare quanta hopping ΔE = hν!)
  private buildPlanckQuanta() {
    const g = new THREE.Group();
    g.add(createAstrolabeRings([8.6, 13.6], '#F5D38E', 0.22));

    const rowColors = ['#FF4D6D', '#FF9F43', '#FFD166', '#2ED573', '#22D3EE', '#6366F1'];
    const rows = rowColors.length;
    const cols = 7;

    this.planckNodes = [];
    this.planckJumpers = [];

    for (let r = 0; r < rows; r++) {
      const y = (r - (rows - 1) / 2) * 2.45;
      g.add(this.createVolBeam(new THREE.Vector3(-10.5, y, 0), new THREE.Vector3(10.5, y, 0), 0.036, rowColors[r], 0.45, 2.0, true));

      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * 2.85;
        const z = Math.sin(r * 1.1 + c * 0.85) * 1.8;
        const sp = this.createPhotonFlare(rowColors[r], 1.75, 0.88);
        sp.position.set(x, y, z);
        g.add(sp);
        this.planckNodes.push({ sprite: sp, baseY: y, baseZ: z, phase: r * 0.7 + c * 0.55 });
      }
    }

    for (let k = 0; k < 8; k++) {
      const rLow = k % (rows - 1);
      const rHigh = rLow + 1;
      const yLow = (rLow - (rows - 1) / 2) * 2.45;
      const yHigh = (rHigh - (rows - 1) / 2) * 2.45;
      const x = ((k % 5) - 2) * 3.5;
      const z = (k % 2 === 0 ? 1 : -1) * 1.2;
      const sp = this.createPhotonFlare('#FFFDF7', 1.45, 0.95);
      g.add(sp);
      this.planckJumpers.push({ sprite: sp, x, z, yLow, yHigh, speed: 0.78 + (k % 3) * 0.18, phase: k * 0.31 });
    }

    this.register('planck-quanta', g);
  }

  // 13. Einstein Photoelectric Effect — Vivid Violet UV Photons & Electric Cyan Photoelectron Streams (distinct from golden background river!)
  private buildEinsteinPhotoelectric() {
    const g = new THREE.Group();
    this.einsteinRings = createAstrolabeRings([6.6, 11.2, 15.6], '#38BDF8', 0.24);
    g.add(this.einsteinRings);

    const plateGeo = new THREE.BoxGeometry(0.42, 13.6, 5.4);
    const plateMat = createCrystalGlassMaterial('#0F172A', '#38BDF8', 0.42);
    this.shaderMats.push(plateMat);
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.set(-5.4, 0, 0);
    g.add(plate);

    const plateEdges = new THREE.LineSegments(new THREE.EdgesGeometry(plateGeo), makeLineMat('#7DD3FC', 0.72));
    plateEdges.position.copy(plate.position);
    g.add(plateEdges);

    // High-energy ultraviolet incident photon beams striking the metal plate at an angle
    this.einsteinIncidentPhotons = [];
    for (let i = -3; i <= 3; i++) {
      const from = new THREE.Vector3(-18.5, 6.8 + i * 1.45, i * 0.55);
      const to = new THREE.Vector3(-5.4, i * 1.55, i * 0.35);
      g.add(this.createVolBeam(from, to, 0.088, '#A855F7', 0.82, 5.4, true, '#F3E8FF'));
      const sp = this.createPhotonFlare('#D8B4FE', 1.45, 0.95);
      g.add(sp);
      this.einsteinIncidentPhotons.push({ sprite: sp, from, to, speed: 0.76, offset: ((i + 3) * 0.17) % 1 });
    }

    // Ejected electric-cyan photoelectron beams & glowing wave packets flying rightward
    this.einsteinEmittedPhotons = [];
    for (let lane = -4; lane <= 4; lane++) {
      const y = lane * 1.38;
      const z = Math.sin(lane * 0.85) * 1.4;
      const from = new THREE.Vector3(-5.2, y, z);
      const to = new THREE.Vector3(21.0, y, z);
      g.add(this.createVolBeam(from, to, 0.078, '#22D3EE', 0.76, 6.2, true, '#ECFEFF'));

      for (let k = 0; k < 2; k++) {
        const sp = this.createPhotonFlare('#67E8F9', 1.45, 0.95);
        g.add(sp);
        this.einsteinEmittedPhotons.push({
          sprite: sp,
          from,
          to,
          speed: 0.72 + (Math.abs(lane) % 3) * 0.06,
          offset: (k * 0.5 + (lane + 4) * 0.09) % 1,
        });
      }
    }

    this.register('einstein-photoelectric', g);
  }

  // 14. Compton & Raman 360° Omnidirectional 3D Spherical Scattering with Live Organic Random Jitter!
  private buildComptonRaman() {
    const g = new THREE.Group();
    const src = new THREE.Vector3(-24, 0, 0);
    const hit = new THREE.Vector3(0, 0, 0);
    g.add(this.createVolBeam(src, hit, 0.14, '#E0F2FE', 0.84, 6.5, false));
    g.add(this.createVolBeam(src, hit, 0.34, '#38BDF8', 0.24, 3.8, false));

    this.comptonIncidentPhotons = [];
    for (let k = 0; k < 3; k++) {
      const sp = this.createPhotonFlare('#FFFDF7', 1.55, 0.95);
      g.add(sp);
      this.comptonIncidentPhotons.push({ sprite: sp, from: src, to: hit, speed: 0.92, offset: k / 3 });
    }

    // Compact glowing central collision electron target (controlled size so it never washes out)
    this.comptonCoreFlare = this.createPhotonFlare('#BAE6FD', 3.4, 0.78);
    g.add(this.comptonCoreFlare);

    this.comptonPulseRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.035, 8, 56),
      new THREE.MeshBasicMaterial({
        color: '#7DD3FC',
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    g.add(this.comptonPulseRing);

    // 36 omnidirectional 3D scattered spectral beams radiating in ALL directions (Fibonacci 3D sphere!)
    // Unit cylinder translated +0.5 along Y so pivoting at (0,0,0) and scaling Y radiates cleanly outward!
    const unitRayGeo = new THREE.CylinderGeometry(0.055, 0.085, 1.0, 8, 1, true);
    unitRayGeo.translate(0, 0.5, 0);

    this.comptonRays = [];
    const rayCount = 36;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < rayCount; i++) {
      // Fibonacci sphere distribution covering all 360° directions (left, right, up, down, front, back!)
      const y = 1 - ((i + 0.5) / rayCount) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const baseDir = new THREE.Vector3(
        Math.cos(theta) * radiusAtY,
        y,
        Math.sin(theta) * radiusAtY,
      ).normalize();

      // Physical Compton angular wavelength shift Δλ ∝ (1 - cos θ):
      // Forward scatter (baseDir.x ≈ +1, θ≈0°) stays short-wavelength violet/blue; 90° shifts cyan/green;
      // Backscatter (baseDir.x ≈ -1, θ≈180°) exhibits maximum Compton redshift toward orange/crimson!
      const comptonShift = (1 - baseDir.x) * 0.5; // 0 (forward, min Δλ) -> 1 (backward, max Δλ)
      const specIdx = Math.min(
        SPECTRUM_HEX.length - 1,
        Math.max(0, Math.round((1 - comptonShift) * (SPECTRUM_HEX.length - 1))),
      );
      const col = SPECTRUM_HEX[specIdx];
      const baseLen = 12.5 + (i % 5) * 2.6;
      const mat = createVolumetricBeamMaterial(col, 0.76, 6.0 + (i % 4) * 1.2, true, '#FFFDF7');
      this.shaderMats.push(mat);

      const beam = new THREE.Mesh(unitRayGeo, mat);
      beam.quaternion.setFromUnitVectors(_upVec, baseDir);
      beam.scale.set(1, baseLen, 1);
      g.add(beam);

      const photon = this.createPhotonFlare(col, 1.38, 0.95);
      g.add(photon);

      this.comptonRays.push({
        beam,
        mat,
        photon,
        baseDir,
        baseLen,
        speed: 0.58 + (i % 6) * 0.11,
        offset: (i * 0.193) % 1,
        seedA: i * 2.17 + 0.4,
        seedB: i * 4.91 + 1.7,
        seedC: i * 7.33 + 3.1,
      });
    }

    this.register('compton-raman', g);
  }

  // 15. Townes & Gabor 3D Hologram & Optical Resonator Cavity
  private buildHologramCavity() {
    const g = new THREE.Group();
    const mirrorMat = createCrystalGlassMaterial('#9F1239', '#FDA4AF', 0.28);
    this.shaderMats.push(mirrorMat);

    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 11.0, 5.4), mirrorMat);
    mirrorL.position.set(-10.0, 0, 0);
    g.add(mirrorL);

    const mirrorR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 11.0, 5.4), mirrorMat);
    mirrorR.position.set(10.0, 0, 0);
    g.add(mirrorR);

    this.cavityPulses = [];
    for (let i = -3; i <= 3; i++) {
      const y = i * 1.35;
      g.add(this.createVolBeam(new THREE.Vector3(-10.0, y, 0), new THREE.Vector3(10.0, y, 0), 0.065, i === 0 ? '#FFFDF7' : '#FB7185', 0.65, 5.0, false));
      const sp = this.createPhotonFlare('#FFF1F2', 1.25, 0.9);
      g.add(sp);
      this.cavityPulses.push({ sprite: sp, y, phase: (i + 3) * 0.14 });
    }

    this.hologramCube = new THREE.Mesh(
      new THREE.OctahedronGeometry(4.0, 0),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', wireframe: true, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending }),
    );
    g.add(this.hologramCube);

    this.hologramOuter = new THREE.Mesh(
      new THREE.IcosahedronGeometry(5.5, 0),
      new THREE.MeshBasicMaterial({ color: '#818CF8', wireframe: true, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending }),
    );
    g.add(this.hologramOuter);

    this.register('hologram-cavity', g);
  }

  // 16. Maiman & Wang Daheng Volumetric Ruby Laser Crystal + Glowing Flashlamp + Plasma Crimson Beam (Frame 12!)
  private buildRubyLaser() {
    const g = new THREE.Group();
    this.rubyGroup = new THREE.Group();
    g.add(createAstrolabeRings([8.6, 13.8], '#FB7185', 0.24));

    // Translucent Fresnel dark-ruby crystal cylinder (zero matte plastic look!)
    const rodGeo = new THREE.CylinderGeometry(1.5, 1.5, 11.0, 32);
    rodGeo.rotateZ(Math.PI / 2);
    const rodMat = createCrystalGlassMaterial('#881337', '#FB7185', 0.24);
    this.shaderMats.push(rodMat);
    const rod = new THREE.Mesh(rodGeo, rodMat);
    rod.position.set(-3.2, 0, 0);
    this.rubyGroup.add(rod);

    // Glowing volumetric crimson energy core inside the ruby crystal
    this.rubyGroup.add(
      this.createVolBeam(new THREE.Vector3(-8.7, 0, 0), new THREE.Vector3(2.3, 0, 0), 0.72, '#F43F5E', 0.82, 7.0, true),
    );

    // 3D Helical Xenon Flashlamp Pump Coil with volumetric glowing shader!
    const coilPts: THREE.Vector3[] = [];
    const turns = 8;
    const segs = 180;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = -8.2 + u * 10.0;
      const a = u * turns * Math.PI * 2;
      coilPts.push(new THREE.Vector3(x, Math.cos(a) * 2.1, Math.sin(a) * 2.1));
    }
    const coilCurve = new THREE.CatmullRomCurve3(coilPts);
    this.rubyCoilMat = createVolumetricBeamMaterial('#FFE4E6', 0.65, 9.0, false, '#FFFDF7');
    this.shaderMats.push(this.rubyCoilMat);
    this.rubyGroup.add(new THREE.Mesh(new THREE.TubeGeometry(coilCurve, 150, 0.12, 8, false), this.rubyCoilMat));

    // Searing volumetric 694.3nm crimson laser beam firing all the way off-screen right!
    this.rubyBeamCore = this.createVolBeam(
      new THREE.Vector3(2.2, 0, 0),
      new THREE.Vector3(34, 0, 0),
      0.34,
      '#FB7185',
      0.95,
      10.0,
      false,
    );
    this.rubyGroup.add(this.rubyBeamCore);

    this.rubyBeamHalo = this.createVolBeam(
      new THREE.Vector3(2.2, 0, 0),
      new THREE.Vector3(34, 0, 0),
      1.35,
      '#E11D48',
      0.42,
      5.5,
      false,
    );
    this.rubyGroup.add(this.rubyBeamHalo);

    this.rubyPulses = [];
    for (let i = 0; i < 5; i++) {
      const sp = this.createPhotonFlare('#FFF1F2', 2.2, 0.92);
      this.rubyGroup.add(sp);
      this.rubyPulses.push({ sprite: sp, offset: i / 5 });
    }

    const exitFlare = this.createPhotonFlare('#FDA4AF', 3.8, 0.78);
    exitFlare.position.set(2.3, 0, 0);
    this.rubyGroup.add(exitFlare);

    g.add(this.rubyGroup);
    this.register('ruby-laser', g);
  }

  // 17. Charles Kao Live Snake-Undulating 3D Silica Optical Fiber + Dynamic Zig-Zag Total Internal Reflection!
  private evaluateFiberCenter(u: number, t: number, out: THREE.Vector3) {
    const x = (u - 0.5) * 40.0;
    const y =
      Math.sin(u * Math.PI * 2.35 - t * 2.45) * 4.5 +
      Math.sin(u * Math.PI * 1.15 - t * 1.35) * 1.05;
    const z = Math.cos(u * Math.PI * 1.85 - t * 1.95) * 2.8;
    out.set(x, y, z);
  }

  private updateFiberSnakeGeometry(t: number) {
    const segs = 64;
    const radial = 16;
    const radius = 1.56;
    const ringVerts = radial + 1;

    // 1. Deform the 3D sapphire-glass optical fiber cladding tube like a living swimming snake!
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const uPrev = Math.max(0, u - 0.008);
      const uNext = Math.min(1, u + 0.008);
      this.evaluateFiberCenter(u, t, _tmpPos);
      this.evaluateFiberCenter(uPrev, t, _tmpMid);
      this.evaluateFiberCenter(uNext, t, _tmpTan);
      _tmpTan.sub(_tmpMid).normalize();

      // Stable orthonormal cross-section frame (avoid twist flip)
      _tmpNorm.set(-_tmpTan.y, _tmpTan.x, 0);
      if (_tmpNorm.lengthSq() < 0.001) _tmpNorm.set(0, 1, 0);
      _tmpNorm.normalize();
      _tmpBinorm.crossVectors(_tmpTan, _tmpNorm).normalize();
      _tmpNorm.crossVectors(_tmpBinorm, _tmpTan).normalize();

      for (let j = 0; j <= radial; j++) {
        const theta = (j / radial) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const nx = _tmpNorm.x * cosT + _tmpBinorm.x * sinT;
        const ny = _tmpNorm.y * cosT + _tmpBinorm.y * sinT;
        const nz = _tmpNorm.z * cosT + _tmpBinorm.z * sinT;

        const vIdx = (i * ringVerts + j) * 3;
        this.fiberTubePos[vIdx] = _tmpPos.x + nx * radius;
        this.fiberTubePos[vIdx + 1] = _tmpPos.y + ny * radius;
        this.fiberTubePos[vIdx + 2] = _tmpPos.z + nz * radius;
        this.fiberTubeNorm[vIdx] = nx;
        this.fiberTubeNorm[vIdx + 1] = ny;
        this.fiberTubeNorm[vIdx + 2] = nz;
      }
    }
    (this.fiberTubeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.fiberTubeGeo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;

    // 2. Recompute the 27 live total-internal-reflection zig-zag bounce vertices locked inside the moving snake!
    const bounces = this.fiberBouncePts.length - 1;
    for (let k = 0; k <= bounces; k++) {
      const u = k / bounces;
      const uPrev = Math.max(0, u - 0.008);
      const uNext = Math.min(1, u + 0.008);
      this.evaluateFiberCenter(u, t, _tmpPos);
      this.evaluateFiberCenter(uPrev, t, _tmpMid);
      this.evaluateFiberCenter(uNext, t, _tmpTan);
      _tmpTan.sub(_tmpMid).normalize();

      _tmpNorm.set(-_tmpTan.y, _tmpTan.x, 0).normalize();
      _tmpBinorm.crossVectors(_tmpTan, _tmpNorm).normalize();
      _tmpNorm.crossVectors(_tmpBinorm, _tmpTan).normalize();

      const side = k % 2 === 0 ? 1.08 : -1.08;
      const depthShift = k % 3 === 0 ? 0.42 : -0.42;
      this.fiberBouncePts[k]
        .copy(_tmpPos)
        .addScaledVector(_tmpNorm, side)
        .addScaledVector(_tmpBinorm, depthShift);
    }

    // 3. Orient and scale each volumetric zig-zag laser segment cleanly between live bounce points
    for (let k = 0; k < this.fiberBounceBeams.length; k++) {
      const pA = this.fiberBouncePts[k];
      const pB = this.fiberBouncePts[k + 1];
      _tmpDir.subVectors(pB, pA);
      const len = Math.max(0.001, _tmpDir.length());
      _tmpDir.divideScalar(len);
      const beam = this.fiberBounceBeams[k];
      beam.position.copy(pA).addScaledVector(pB, 1).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(_upVec, _tmpDir);
      beam.scale.set(1, len, 1);
    }
  }

  private buildFiberOptic() {
    const g = new THREE.Group();
    this.fiberGroup = new THREE.Group();

    const segs = 64;
    const radial = 16;
    const ringVerts = radial + 1;
    const vertCount = (segs + 1) * ringVerts;

    this.fiberTubePos = new Float32Array(vertCount * 3);
    this.fiberTubeNorm = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      for (let j = 0; j <= radial; j++) {
        const idx = i * ringVerts + j;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = j / radial;
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * ringVerts + j;
        const b = (i + 1) * ringVerts + j;
        const c = (i + 1) * ringVerts + (j + 1);
        const d = i * ringVerts + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    this.fiberTubeGeo = new THREE.BufferGeometry();
    this.fiberTubeGeo.setAttribute('position', new THREE.BufferAttribute(this.fiberTubePos, 3));
    this.fiberTubeGeo.setAttribute('normal', new THREE.BufferAttribute(this.fiberTubeNorm, 3));
    this.fiberTubeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.fiberTubeGeo.setIndex(indices);

    const glassMat = createCrystalGlassMaterial('#0284C7', '#7DD3FC', 0.16);
    this.shaderMats.push(glassMat);
    const fiberMesh = new THREE.Mesh(this.fiberTubeGeo, glassMat);
    fiberMesh.frustumCulled = false;
    this.fiberGroup.add(fiberMesh);

    const bounces = 26;
    this.fiberBouncePts = [];
    for (let k = 0; k <= bounces; k++) {
      this.fiberBouncePts.push(new THREE.Vector3());
    }

    const segGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 6, 1, true);
    const bounceMat = createVolumetricBeamMaterial('#38BDF8', 0.88, 9.0, false, '#FFFDF7');
    this.shaderMats.push(bounceMat);

    this.fiberBounceBeams = [];
    for (let k = 0; k < bounces; k++) {
      const segMesh = new THREE.Mesh(segGeo, bounceMat);
      segMesh.frustumCulled = false;
      this.fiberGroup.add(segMesh);
      this.fiberBounceBeams.push(segMesh);
    }

    this.fiberPhotons = [];
    for (let i = 0; i < 14; i++) {
      const sp = this.createPhotonFlare('#E0F2FE', 1.48, 0.95);
      this.fiberGroup.add(sp);
      this.fiberPhotons.push({ sprite: sp, offset: i / 14 });
    }

    this.updateFiberSnakeGeometry(0);
    g.add(this.fiberGroup);
    this.register('fiber-optic', g);
  }

  // 18. Transition Pulse
  private buildTransitionPulse() {
    const g = new THREE.Group();
    this.transitionRings = createAstrolabeRings([4.8, 9.0, 13.8], '#F5D38E', 0.34);
    g.add(this.transitionRings);
    this.register('transition-pulse', g);
  }

  // 19. Ashkin Optical Tweezers + Mourou/Strickland CPA + Attosecond Electron Orbits (Frame 15!)
  private buildAttosecondTweezers() {
    const g = new THREE.Group();
    this.attoGroup = new THREE.Group();

    const coneMatTop = createVolumetricBeamMaterial('#A78BFA', 0.52, 4.0, true, '#F3E8FF');
    const coneMatBot = createVolumetricBeamMaterial('#C084FC', 0.52, -4.0, true, '#F3E8FF');
    this.shaderMats.push(coneMatTop, coneMatBot);

    const coneTop = new THREE.Mesh(new THREE.ConeGeometry(5.2, 14.5, 36, 1, true), coneMatTop);
    coneTop.rotation.x = Math.PI;
    coneTop.position.set(0, 7.25, 0);
    this.attoGroup.add(coneTop);

    const coneBot = new THREE.Mesh(new THREE.ConeGeometry(5.2, 14.5, 36, 1, true), coneMatBot);
    coneBot.position.set(0, -7.25, 0);
    this.attoGroup.add(coneBot);

    const orbits = [
      { rx: 7.4, ry: 3.2, rotX: 0.45, rotY: 0.25, speed: 6.4 },
      { rx: 7.4, ry: 3.2, rotX: -0.55, rotY: 1.2, speed: -7.8 },
      { rx: 7.4, ry: 3.2, rotX: 0.85, rotY: -0.8, speed: 9.0 },
    ];
    this.attoElectrons = [];
    this.attoOrbitLines = [];

    for (const o of orbits) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * o.rx, Math.sin(a) * o.ry, 0));
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), makeLineMat('#E9D5FF', 0.68));
      line.rotation.set(o.rotX, o.rotY, 0);
      this.attoGroup.add(line);
      this.attoOrbitLines.push(line);

      const sp = this.createPhotonFlare('#38BDF8', 1.45, 0.95);
      this.attoGroup.add(sp);
      this.attoElectrons.push({ sprite: sp, ...o, phase: Math.random() * Math.PI * 2 });
    }

    this.attoPulseRings = [];
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.045, 8, 64),
        new THREE.MeshBasicMaterial({
          color: '#E9D5FF',
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      r.userData.phase = i / 4;
      this.attoGroup.add(r);
      this.attoPulseRings.push(r);
    }

    this.attoFlash = this.createPhotonFlare('#F3E8FF', 3.6, 0.82);
    this.attoGroup.add(this.attoFlash);

    g.add(this.attoGroup);
    this.register('attosecond-tweezers', g);
  }

  // 20. FULL-SCREEN VOLUMETRIC 3D SWIRLING COSMIC NEBULA VORTEX + HYPERSPACE TUNNEL (Frame 18 — fixes Screenshot 4!)
  private buildWarpVortex() {
    const g = new THREE.Group();
    this.warpLayers = [];
    this.warpMats = [];

    // 3 nested curved 3D paraboloid nebula funnel surfaces so orbiting 360° reveals deep 3D cosmic swirl!
    const layerConfigs = [
      { radius: 22.0, zOffset: 0.0, depthCurve: 4.5, layerId: 0 },
      { radius: 26.0, zOffset: -4.2, depthCurve: 6.5, layerId: 1 },
      { radius: 18.0, zOffset: 3.2, depthCurve: 3.2, layerId: 2 },
    ];

    for (const cfg of layerConfigs) {
      const geo = new THREE.PlaneGeometry(cfg.radius * 2, cfg.radius * 2, 32, 32);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const rNorm = Math.min(1, Math.hypot(x, y) / cfg.radius);
        // Paraboloid 3D vortex funnel curving inward into depth!
        const z = -Math.pow(1 - rNorm, 1.6) * cfg.depthCurve;
        posAttr.setZ(i, z);
      }
      geo.computeVertexNormals();

      const mat = createWarpVortexMaterial(cfg.layerId);
      this.warpMats.push(mat);
      this.shaderMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = cfg.zOffset;
      g.add(mesh);
      this.warpLayers.push(mesh);
    }

    // 140 high-speed volumetric 3D rainbow hyperspace light streaks rushing directly toward & past the camera!
    this.warpTunnelStreaks = [];
    for (let i = 0; i < 140; i++) {
      const angle = (i / 140) * Math.PI * 2 + Math.sin(i * 3.1) * 0.2;
      const r = 4.2 + Math.pow((i % 17) / 16, 0.85) * 19.5;
      const len = 5.5 + (i % 5) * 2.8;
      const col = SPECTRUM_HEX[i % SPECTRUM_HEX.length];
      const streak = this.createVolBeam(
        new THREE.Vector3(0, 0, -len * 0.5),
        new THREE.Vector3(0, 0, len * 0.5),
        0.055 + (i % 3) * 0.02,
        col,
        0.72,
        7.0,
        true,
      );
      streak.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
      g.add(streak);
      this.warpTunnelStreaks.push({
        mesh: streak,
        speed: 0.42 + (i % 7) * 0.06,
        offset: (i * 0.073) % 1,
      });
    }

    this.register('warp-vortex', g);
  }

  // 21. Gravitational Lensing Black Hole, Keplerian Accretion Disk & Relativistic Geodesics
  private buildGravitationalLensing() {
    const g = new THREE.Group();

    // Pure pitch-black 3D Event Horizon sphere
    const horizon = new THREE.Mesh(
      new THREE.SphereGeometry(5.3, 48, 36),
      new THREE.MeshBasicMaterial({ color: '#010205' }),
    );
    g.add(horizon);

    // Volumetric GLSL Einstein ring + swirling golden/violet corona discs (orthogonal crossed planes for 3D depth)
    this.lensingCoronaMat = createBlackHoleCoronaMaterial();
    this.shaderMats.push(this.lensingCoronaMat);

    const mainCorona = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), this.lensingCoronaMat);
    g.add(mainCorona);

    this.lensingDiskGroup = new THREE.Group();
    const tiltedDisk = new THREE.Mesh(new THREE.PlaneGeometry(29, 29), this.lensingCoronaMat);
    tiltedDisk.rotation.x = Math.PI / 2 - 0.16;
    this.lensingDiskGroup.add(tiltedDisk);

    // 32 Keplerian relativistic accretion particles orbiting the tilted black-hole disk (inner faster than outer!)
    this.lensingAccretionParticles = [];
    for (let i = 0; i < 32; i++) {
      const r = 6.4 + (i / 31) * 10.2;
      const col = i % 3 === 0 ? '#FFFDF7' : i % 3 === 1 ? '#F5D38E' : '#C084FC';
      const sp = this.createPhotonFlare(col, 0.85 + (1 - i / 32) * 0.75, 0.9);
      this.lensingDiskGroup.add(sp);
      this.lensingAccretionParticles.push({
        sprite: sp,
        r,
        speed: 4.8 / Math.pow(r / 6.0, 1.35),
        phase: i * 1.93,
        yOff: ((i % 5) - 2) * 0.24,
      });
    }
    g.add(this.lensingDiskGroup);

    // 2 expanding Einstein-ring spacetime distortion ripples
    this.lensingRipples = [];
    for (let i = 0; i < 2; i++) {
      const rip = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.032, 8, 96),
        new THREE.MeshBasicMaterial({
          color: i === 0 ? '#F5D38E' : '#A78BFA',
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      rip.userData.phase = i * 0.5;
      g.add(rip);
      this.lensingRipples.push(rip);
    }

    // Full-screen horizontal relativistic light-plane flare
    g.add(this.createVolBeam(new THREE.Vector3(-34, 0, 0.2), new THREE.Vector3(34, 0, 0.2), 0.16, '#F5D38E', 0.72, 3.6, true));

    // 6 curved 3D gravitationally lensed starlight geodesics with 18 streaming photons!
    this.lensingPhotons = [];
    const geoSpecs = [
      [new THREE.Vector3(-24, 5.0, 1.2), new THREE.Vector3(-5.5, 8.6, 2.4), new THREE.Vector3(5.5, 8.1, -1.2), new THREE.Vector3(24, 2.4, 0)],
      [new THREE.Vector3(-24, -4.0, -1.0), new THREE.Vector3(-5.5, -8.8, 1.6), new THREE.Vector3(5.5, -8.1, 2.4), new THREE.Vector3(24, -2.8, 0)],
      [new THREE.Vector3(-22, 1.6, 4.8), new THREE.Vector3(0, 2.8, 9.4), new THREE.Vector3(22, -1.6, 3.4)],
      [new THREE.Vector3(-22, -1.8, -4.6), new THREE.Vector3(0, -3.2, -9.2), new THREE.Vector3(22, 1.8, -3.2)],
      [new THREE.Vector3(24, 6.2, -2.2), new THREE.Vector3(4.5, 9.8, 2.8), new THREE.Vector3(-5.5, 9.2, -1.8), new THREE.Vector3(-24, 3.4, 1.0)],
      [new THREE.Vector3(24, -5.6, 2.0), new THREE.Vector3(4.5, -9.6, -2.4), new THREE.Vector3(-5.5, -9.0, 1.8), new THREE.Vector3(-24, -3.2, -1.0)],
    ];
    for (let i = 0; i < geoSpecs.length; i++) {
      const curve = new THREE.CatmullRomCurve3(geoSpecs[i]);
      const mat = createVolumetricBeamMaterial(i % 2 === 0 ? '#E0F2FE' : '#FDE68A', 0.44, 4.2, false);
      this.shaderMats.push(mat);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.052, 6, false), mat));
      for (let k = 0; k < 3; k++) {
        const sp = this.createPhotonFlare(i % 2 === 0 ? '#FFFDF7' : '#F5D38E', 1.35, 0.95);
        g.add(sp);
        this.lensingPhotons.push({
          sprite: sp,
          curve,
          offset: (i * 0.17 + k / 3) % 1,
          speed: 0.46 + (i % 3) * 0.08,
        });
      }
    }

    this.register('gravitational-lensing', g);
  }

  // 22. Finale Living 3D Concentric Rainbow Plasma Halo, Precessing Orbital Crown & Swirling Starlight Galaxy
  // Dark velvet center (r < 9.2) keeps centered title & epilogue 100% crisp while the 3D surround pulses & orbits alive!
  private buildFinaleRainbowHalo() {
    const g = new THREE.Group();
    this.finaleHaloMats = [];

    // A. Sculpted shallow-dish 3D living plasma halo disc (NormalBlending — zero whiteout, rich swirling caustics)
    const mainMat = createFinaleHaloMaterial();
    this.finaleHaloMats.push(mainMat);
    this.shaderMats.push(mainMat);
    const discGeo = new THREE.PlaneGeometry(36, 36, 28, 28);
    const dPos = discGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dPos.count; i++) {
      const x = dPos.getX(i);
      const y = dPos.getY(i);
      const rNorm = Math.min(1, Math.hypot(x, y) / 18.0);
      dPos.setZ(i, -Math.pow(rNorm, 1.8) * 2.6);
    }
    discGeo.computeVertexNormals();
    this.finaleHaloMainMesh = new THREE.Mesh(discGeo, mainMat);
    this.finaleHaloMainMesh.position.z = -1.6;
    g.add(this.finaleHaloMainMesh);

    // B. 4 Multi-Axis Precessing 3D Spectral Orbital Rings + Racing Starlight Comets around each ring!
    this.finaleOrbitRings = [];
    const orbitalSpecs = [
      { r: 9.5, col: '#F5D38E', rx: 0.36, ry: -0.28, precessSpeed: 0.42, cometCount: 4, cometSpeed: 1.05 },
      { r: 11.4, col: '#38BDF8', rx: -0.42, ry: 0.34, precessSpeed: -0.36, cometCount: 4, cometSpeed: -0.88 },
      { r: 13.3, col: '#C084FC', rx: 0.56, ry: 0.42, precessSpeed: 0.31, cometCount: 3, cometSpeed: 0.74 },
      { r: 15.1, col: '#FB7185', rx: -0.32, ry: -0.52, precessSpeed: -0.27, cometCount: 3, cometSpeed: -0.66 },
    ];
    for (const o of orbitalSpecs) {
      const ringGroup = new THREE.Group();
      ringGroup.rotation.set(o.rx, o.ry, 0);

      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(o.r, 0.048, 10, 128),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(o.col),
          transparent: true,
          opacity: 0.48,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ringGroup.add(ringMesh);

      const comets: { sprite: THREE.Sprite; speed: number; phase: number }[] = [];
      for (let c = 0; c < o.cometCount; c++) {
        const sp = this.createPhotonFlare(c % 2 === 0 ? '#FFFDF7' : o.col, 1.85, 0.95);
        ringGroup.add(sp);
        comets.push({
          sprite: sp,
          speed: o.cometSpeed,
          phase: (c / o.cometCount) * Math.PI * 2,
        });
      }

      g.add(ringGroup);
      this.finaleOrbitRings.push({
        group: ringGroup,
        baseRx: o.rx,
        baseRy: o.ry,
        precessSpeed: o.precessSpeed,
        radius: o.r,
        comets,
      });
    }

    // C. 3 Concentric Expanding 3D Spectral Ripple Shockwaves radiating continuously outward from the halo rim
    this.finaleShockRings = [];
    const rippleColors = ['#F5D38E', '#38BDF8', '#C084FC'];
    for (let i = 0; i < 3; i++) {
      const rip = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.03, 8, 112),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(rippleColors[i]),
          transparent: true,
          opacity: 0.4,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      rip.userData.phase = i / 3;
      rip.position.z = -1.2 + i * 0.5;
      g.add(rip);
      this.finaleShockRings.push(rip);
    }

    // D. 24 Tapered Volumetric Outer Chromatic Corona Rays (strictly outside r >= 9.7 so dark center stays crystal clear!)
    this.finaleCoronaGroup = new THREE.Group();
    this.finaleCoronaRays = [];
    const unitCoronaGeo = new THREE.CylinderGeometry(0.14, 0.02, 1.0, 6, 1, true);
    unitCoronaGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const col = SPECTRUM_HEX[i % SPECTRUM_HEX.length];
      const baseLen = 5.5 + (i % 4) * 1.9;
      const mat = createVolumetricBeamMaterial(col, 0.44, 4.8 + (i % 3) * 1.2, true, '#FFFDF7');
      this.shaderMats.push(mat);

      const rayMesh = new THREE.Mesh(unitCoronaGeo, mat);
      const startR = 9.7;
      const zSpread = Math.sin(angle * 3.0) * 2.4;
      rayMesh.position.set(Math.cos(angle) * startR, Math.sin(angle) * startR, zSpread);
      const outwardDir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), zSpread * 0.06).normalize();
      rayMesh.quaternion.setFromUnitVectors(_upVec, outwardDir);
      rayMesh.scale.set(1, baseLen, 1);
      this.finaleCoronaGroup.add(rayMesh);
      this.finaleCoronaRays.push({ mesh: rayMesh, baseLen, phase: i * 0.65 });
    }
    g.add(this.finaleCoronaGroup);

    // E. 42 Swirling 3D Galaxy Starlight Particles orbiting smoothly around the outer spectral halo in deep Z!
    this.finaleSwirlParticles = [];
    for (let i = 0; i < 42; i++) {
      const r = 9.8 + (i / 41) * 10.6;
      const col = i % 4 === 0 ? '#FFFDF7' : SPECTRUM_HEX[i % SPECTRUM_HEX.length];
      const sp = this.createPhotonFlare(col, 0.9 + (i % 3) * 0.42, 0.88);
      g.add(sp);
      this.finaleSwirlParticles.push({
        sprite: sp,
        r,
        speed: (0.28 + (1 - i / 42) * 0.46) * (i % 2 === 0 ? 1 : -0.82),
        phase: i * 1.618 * Math.PI,
        zAmp: 2.2 + (i % 5) * 1.15,
        zFreq: 0.7 + (i % 4) * 0.25,
      });
    }

    // F. Split left & right horizontal horizon wings + 6 traveling golden photon pulses (leaving center unobstructed!)
    g.add(this.createVolBeam(new THREE.Vector3(-38, 0, -1.2), new THREE.Vector3(-10.2, 0, -1.2), 0.11, '#F5D38E', 0.62, 3.8, true));
    g.add(this.createVolBeam(new THREE.Vector3(10.2, 0, -1.2), new THREE.Vector3(38, 0, -1.2), 0.11, '#F5D38E', 0.62, 3.8, true));

    this.finaleHorizonPulses = [];
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const sp = this.createPhotonFlare('#FFFDF7', 1.55, 0.92);
      g.add(sp);
      this.finaleHorizonPulses.push({
        sprite: sp,
        side,
        speed: 0.42 + (i % 3) * 0.11,
        offset: (Math.floor(i / 2) / 3) % 1,
      });
    }

    this.register('finale-rainbow-halo', g);
  }

  private advancePhoton(p: TravelingPhoton, elapsed: number) {
    const u = (elapsed * p.speed + p.offset) % 1;
    if (p.mid && p.mid2) {
      if (u < 0.33) p.sprite.position.lerpVectors(p.from, p.mid, u / 0.33);
      else if (u < 0.66) p.sprite.position.lerpVectors(p.mid, p.mid2, (u - 0.33) / 0.33);
      else p.sprite.position.lerpVectors(p.mid2, p.to, (u - 0.66) / 0.34);
    } else if (p.mid) {
      if (u < 0.5) p.sprite.position.lerpVectors(p.from, p.mid, u * 2);
      else p.sprite.position.lerpVectors(p.mid, p.to, (u - 0.5) * 2);
    } else {
      p.sprite.position.lerpVectors(p.from, p.to, u);
    }
  }

  public setSpectralMode(enabled: boolean) {
    if (this.spectralMode === enabled) return;
    this.spectralMode = enabled;
    if (this.prismSheetMat) {
      this.prismSheetMat.uniforms.uSpectral.value = enabled ? 1.0 : 0.0;
    }
  }

  public update(
    phenomenon: OpticalPhenomenonId,
    localTime: number,
    elapsed: number,
    energy: AudioEnergy,
    anchor: THREE.Vector3,
    visible: boolean,
  ) {
    this.root.visible = visible;
    if (!visible) return;

    if (this.activeId !== phenomenon) {
      if (this.activeId) {
        const prev = this.groups.get(this.activeId);
        if (prev) prev.visible = false;
      }
      this.activeId = phenomenon;
      const next = this.groups.get(phenomenon);
      if (next) next.visible = true;
    }

    const activeGrp = this.groups.get(phenomenon);
    if (!activeGrp) return;

    this.root.position.copy(anchor);
    const pulse = 1 + energy.bass * 0.14 + energy.beatHit * 0.16;

    // Advance flowing light shader time across all volumetric materials
    for (let i = 0; i < this.shaderMats.length; i++) {
      const u = this.shaderMats[i].uniforms.uTime;
      if (u) u.value = elapsed;
    }

    switch (phenomenon) {
      case 'opening-burst': {
        this.openingCoreGroup.rotation.y = elapsed * 0.85;
        this.openingCoreGroup.rotation.x = elapsed * 0.52;
        this.openingCoreGroup.scale.setScalar(0.94 + energy.bass * 0.22 + energy.beatHit * 0.18);

        this.openingNebulaMat.uniforms.uPulse.value = 0.88 + energy.bass * 0.28 + energy.beatHit * 0.16;
        this.openingNebulaMesh.rotation.z = elapsed * 0.18;

        // Multi-axis 3D gyroscopic armillary rings tumbling smoothly in true 3D space
        for (let i = 0; i < this.openingGyroRings.length; i++) {
          const gr = this.openingGyroRings[i];
          gr.group.rotation.x += gr.rx * 0.012;
          gr.group.rotation.y += gr.ry * 0.012;
          gr.group.rotation.z += gr.rz * 0.012;
        }
        this.openingRingsGroup.scale.setScalar(0.97 + energy.bass * 0.08);

        // Expanding 3D spherical supernova shockwave shells!
        for (let i = 0; i < this.openingShells.length; i++) {
          const sh = this.openingShells[i];
          const p = (elapsed * 0.42 + sh.phase) % 1;
          const eased = 1 - Math.pow(1 - p, 2.1);
          sh.mesh.scale.setScalar(1.8 + eased * 18.5);
          sh.mat.uniforms.uOpacity.value = Math.sin(p * Math.PI) * (0.48 + energy.bass * 0.22);
        }

        // Explosive 64 spherical 3D god-rays pulsing and breathing with BGM rhythm
        this.openingRaysGroup.rotation.y = elapsed * 0.26;
        this.openingRaysGroup.rotation.x = Math.sin(elapsed * 0.48) * 0.22;
        for (let i = 0; i < this.openingGodRays.length; i++) {
          const ray = this.openingGodRays[i];
          const surge = 0.78 + 0.34 * Math.sin(elapsed * 3.8 + ray.phase) + energy.beatHit * 0.26;
          ray.mesh.scale.y = ray.baseLen * surge;
        }

        // High-speed 3D supernova photon sparks blasting outward in all 360° directions!
        for (let i = 0; i < this.openingSparks.length; i++) {
          const sp = this.openingSparks[i];
          const u = (elapsed * sp.speed + sp.offset) % 1;
          sp.sprite.position.copy(sp.dir).multiplyScalar(1.4 + u * sp.maxDist);
          (sp.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.95;
        }
        break;
      }

      case 'time-rewind':
        this.rewindRings.rotation.z = -elapsed * 2.2;
        this.rewindRings.scale.setScalar(0.92 + 0.12 * Math.sin(elapsed * 8.0));
        this.rewindPortalLayers.forEach((layer, idx) => {
          layer.rotation.z = -elapsed * (0.85 + idx * 0.45);
        });
        for (const s of this.rewindStreaks) {
          const u = (elapsed * s.speed + s.offset) % 1;
          // Radial burst rushing outward from the portal throat directly past the viewer!
          const dist = 1.5 + u * 30.0;
          s.mesh.position.copy(s.dir).multiplyScalar(dist);
          s.mesh.position.z -= 8.0;
          s.mesh.scale.set(1, s.baseLen * (0.65 + u * 1.15), 1);
        }
        break;

      case 'pinhole':
        this.pinholeRings.rotation.z = elapsed * 0.22;
        this.pinholeRings.rotation.y = Math.sin(elapsed * 0.45) * 0.14;
        for (const p of this.pinholePhotons) this.advancePhoton(p, elapsed);
        break;

      case 'lens-eye':
        this.lensRings.rotation.z = -elapsed * 0.2;
        this.lensAssembly.rotation.y = Math.sin(elapsed * 0.6) * 0.16;
        for (const p of this.lensPhotons) this.advancePhoton(p, elapsed);
        break;

      case 'snell-refraction':
        this.snellRings.rotation.z = elapsed * 0.18;
        this.snellBlockGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.16;
        for (const p of this.snellPhotons) this.advancePhoton(p, elapsed);
        break;

      case 'newton-prism':
        this.prismGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.2;
        this.prismGroup.rotation.x = Math.cos(elapsed * 0.5) * 0.08;
        activeGrp.scale.setScalar(0.98 + energy.bass * 0.05);
        for (const p of this.prismPhotons) this.advancePhoton(p, elapsed);
        break;

      case 'huygens-wavelets':
        this.huygensWavefront.position.x = -6.0 + ((elapsed * 0.42) % 1) * 11.5;
        for (const ring of this.huygensRings) {
          const p = ((ring.userData.phase as number) + elapsed * 0.44) % 1;
          ring.scale.setScalar(0.6 + p * 10.5);
          (ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.52;
        }
        break;

      case 'double-slit':
        for (const bar of this.doubleSlitIncoming) {
          const u = ((bar.userData.phase as number) + elapsed * 0.38) % 1;
          bar.position.x = -16.5 + u * 11.2;
        }
        for (const r of this.doubleSlitWavesA) {
          const p = ((r.userData.phase as number) + elapsed * 0.4) % 1;
          r.scale.setScalar(0.6 + p * 16.5);
          (r.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.5;
        }
        for (const r of this.doubleSlitWavesB) {
          const p = ((r.userData.phase as number) + elapsed * 0.4) % 1;
          r.scale.setScalar(0.6 + p * 16.5);
          (r.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.45;
        }
        this.doubleSlitFringes.forEach((f, idx) => {
          const base = f.userData.baseIntensity as number;
          const shimmer = 0.82 + 0.22 * Math.sin(elapsed * 5.0 - idx * 0.5);
          (f.material as THREE.ShaderMaterial).uniforms.uOpacity.value = (0.2 + base * 0.65) * shimmer;
        });
        break;

      case 'fresnel-fraunhofer':
        for (const ring of this.fresnelRings) {
          const p = ((ring.userData.phase as number) + elapsed * 0.26) % 1;
          ring.scale.setScalar(0.8 + p * 11.8);
          ring.position.z = Math.sin(p * Math.PI * 2) * 0.7;
          (ring.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.58;
        }
        this.fresnelScanner.position.x = Math.sin(elapsed * 1.15) * 8.6;
        break;

      case 'maxwell-em-wave': {
        const amp = 5.6 * (0.94 + energy.bass * 0.12);
        const k = 0.46;
        const omega = elapsed * 4.4;
        const pts = this.maxwellEPoints.count;
        for (let i = 0; i < pts; i++) {
          const x = (i / (pts - 1) - 0.5) * 36;
          const val = Math.sin(x * k - omega) * amp;
          this.maxwellEPoints.setXYZ(i, x, val, 0);
          this.maxwellBPoints.setXYZ(i, x, 0, val);
        }
        this.maxwellEPoints.needsUpdate = true;
        this.maxwellBPoints.needsUpdate = true;

        for (let i = 0; i < this.maxwellEVecs.length; i++) {
          const ev = this.maxwellEVecs[i];
          const bv = this.maxwellBVecs[i];
          const val = Math.sin(ev.position.x * k - omega) * amp;
          ev.scale.y = Math.max(0.05, Math.abs(val));
          ev.position.y = val * 0.5;
          bv.scale.y = Math.max(0.05, Math.abs(val));
          bv.position.z = val * 0.5;
        }
        this.maxwellGroup.rotation.y = -0.2 + Math.sin(elapsed * 0.42) * 0.14;
        break;
      }

      case 'michelson-interferometer':
        for (const r of this.michelsonRings) {
          const p = ((r.userData.phase as number) + elapsed * 0.3) % 1;
          r.scale.setScalar(0.9 + p * 11.4);
          (r.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.54;
        }
        this.michelsonPulses.forEach((sp, idx) => {
          const u = (elapsed * 0.72 + idx / this.michelsonPulses.length) % 1;
          const d = Math.abs(u * 2 - 1) * 10.4;
          if (idx % 2 === 0) sp.position.set(d, 0, 0);
          else sp.position.set(0, d, 0);
        });
        break;

      case 'planck-quanta':
        for (const node of this.planckNodes) {
          const s = 1.55 + 0.42 * Math.sin(elapsed * 3.4 + node.phase);
          node.sprite.scale.setScalar(s);
          node.sprite.position.z = node.baseZ + Math.sin(elapsed * 1.6 + node.phase) * 0.5;
        }
        for (const j of this.planckJumpers) {
          const cycle = (elapsed * j.speed + j.phase) % 1;
          const stepU =
            cycle < 0.5
              ? THREE.MathUtils.smoothstep(cycle, 0.15, 0.32)
              : 1 - THREE.MathUtils.smoothstep(cycle, 0.65, 0.82);
          j.sprite.position.set(j.x, THREE.MathUtils.lerp(j.yLow, j.yHigh, stepU), j.z);
          j.sprite.scale.setScalar(1.35 + Math.sin(cycle * Math.PI * 2) * 0.32);
        }
        break;

      case 'einstein-photoelectric':
        this.einsteinRings.rotation.z = elapsed * 0.18;
        for (const p of this.einsteinIncidentPhotons) this.advancePhoton(p, elapsed);
        for (const p of this.einsteinEmittedPhotons) this.advancePhoton(p, elapsed);
        break;

      case 'compton-raman': {
        for (const p of this.comptonIncidentPhotons) this.advancePhoton(p, elapsed);
        this.comptonCoreFlare.scale.setScalar(3.2 + Math.sin(elapsed * 16.0) * 0.45 + energy.beatHit * 0.65);
        const rp = (elapsed * 1.15) % 1;
        this.comptonPulseRing.scale.setScalar(0.8 + rp * 11.5);
        (this.comptonPulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - rp) * 0.55;

        // Every one of the 36 omnidirectional 3D rays randomly jitters in angle, reach, and brilliance while shooting photons outward!
        for (let i = 0; i < this.comptonRays.length; i++) {
          const ray = this.comptonRays[i];
          const jx =
            Math.sin(elapsed * 13.7 + ray.seedA) * 0.11 +
            Math.cos(elapsed * 27.3 + ray.seedB) * 0.065;
          const jy =
            Math.cos(elapsed * 15.1 + ray.seedB) * 0.11 +
            Math.sin(elapsed * 23.9 + ray.seedC) * 0.065;
          const jz =
            Math.sin(elapsed * 11.9 + ray.seedC) * 0.11 +
            Math.cos(elapsed * 31.1 + ray.seedA) * 0.065;

          _tmpDir.copy(ray.baseDir).add(_tmpVec.set(jx, jy, jz)).normalize();
          _tmpQuat.setFromUnitVectors(_upVec, _tmpDir);
          ray.beam.quaternion.copy(_tmpQuat);

          const lenFlicker =
            0.78 +
            0.24 * Math.sin(elapsed * 11.2 + ray.seedA) +
            0.14 * Math.cos(elapsed * 24.7 + ray.seedC);
          const liveLen = ray.baseLen * lenFlicker;
          ray.beam.scale.set(1, liveLen, 1);
          ray.mat.uniforms.uOpacity.value = 0.52 + 0.32 * (0.5 + 0.5 * Math.sin(elapsed * 17.5 + ray.seedB));

          const u = (elapsed * ray.speed + ray.offset) % 1;
          ray.photon.position.copy(_tmpDir).multiplyScalar(u * liveLen);
        }
        break;
      }

      case 'hologram-cavity':
        this.hologramCube.rotation.x = elapsed * 0.85;
        this.hologramCube.rotation.y = elapsed * 1.15;
        this.hologramOuter.rotation.x = -elapsed * 0.48;
        this.hologramOuter.rotation.z = elapsed * 0.62;
        for (const cp of this.cavityPulses) {
          const u = (elapsed * 0.85 + cp.phase) % 1;
          const x = (Math.abs(u * 2 - 1) * 2 - 1) * 9.6;
          cp.sprite.position.set(x, cp.y, 0);
        }
        break;

      case 'ruby-laser': {
        this.rubyCoilMat.uniforms.uOpacity.value = Math.min(0.95, 0.48 + 0.34 * Math.sin(elapsed * 13.0) + energy.beatHit * 0.25);
        this.rubyBeamHalo.scale.set(1 + energy.bass * 0.24, 1, 1 + energy.bass * 0.24);
        this.rubyBeamCore.scale.set(1 + energy.beatHit * 0.18, 1, 1 + energy.beatHit * 0.18);
        this.rubyGroup.rotation.y = Math.sin(elapsed * 0.5) * 0.12;
        for (const rp of this.rubyPulses) {
          const u = (elapsed * 1.4 + rp.offset) % 1;
          rp.sprite.position.set(2.4 + u * 31.0, 0, 0);
        }
        break;
      }

      case 'fiber-optic': {
        // Dynamically undulate the entire 3D silica glass fiber & internal zig-zag reflection like a living snake!
        this.updateFiberSnakeGeometry(elapsed);
        const segCount = this.fiberBouncePts.length - 1;
        for (const fp of this.fiberPhotons) {
          const u = (elapsed * 0.48 + fp.offset) % 1;
          const exactIdx = u * segCount;
          const idx0 = Math.min(segCount - 1, Math.floor(exactIdx));
          const frac = exactIdx - idx0;
          fp.sprite.position.lerpVectors(this.fiberBouncePts[idx0], this.fiberBouncePts[idx0 + 1], frac);
        }
        break;
      }

      case 'transition-pulse':
        this.transitionRings.rotation.z = elapsed * 0.35;
        this.transitionRings.rotation.y = Math.sin(elapsed * 0.7) * 0.22;
        this.transitionRings.scale.setScalar(0.95 + energy.bass * 0.14);
        break;

      case 'attosecond-tweezers':
        this.attoGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.22;
        this.attoOrbitLines.forEach((line, idx) => {
          line.rotation.z = elapsed * (idx % 2 === 0 ? 0.55 : -0.45);
        });
        for (const e of this.attoElectrons) {
          const a = elapsed * e.speed + e.phase;
          _tmpVec.set(Math.cos(a) * e.rx, Math.sin(a) * e.ry, 0);
          _tmpEuler.set(e.rotX, e.rotY, 0);
          _tmpVec.applyEuler(_tmpEuler);
          e.sprite.position.copy(_tmpVec);
        }
        for (const pr of this.attoPulseRings) {
          const p = ((pr.userData.phase as number) + elapsed * 0.9) % 1;
          pr.scale.setScalar(0.7 + p * 8.6);
          (pr.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.55;
        }
        this.attoFlash.scale.setScalar(3.2 + Math.sin(elapsed * 18) * 0.8 + energy.beatHit * 1.1);
        break;

      case 'warp-vortex': {
        // 88.64s -> 93.60s (4.96s): explosive entry + beat-driven surge + pre-drop singularity implosion right before 93.60s!
        const entry = 1 - Math.pow(1 - THREE.MathUtils.clamp(localTime / 0.42, 0, 1), 3.0);
        const preDropImplode =
          localTime > 4.28 ? 1 - Math.pow(THREE.MathUtils.clamp((localTime - 4.28) / 0.68, 0, 1), 2.2) * 0.56 : 1.0;
        activeGrp.scale.setScalar((0.35 + entry * 0.65) * preDropImplode * (1 + energy.beatHit * 0.09));

        this.warpMats.forEach((m) => {
          m.uniforms.uPulse.value = 0.90 + energy.bass * 0.28 + energy.beatHit * 0.36;
        });
        this.warpLayers.forEach((layer, idx) => {
          layer.rotation.z = elapsed * (0.34 + idx * 0.14) * (idx === 1 ? -1 : 1) + energy.beatHit * 0.14;
        });
        for (const st of this.warpTunnelStreaks) {
          const u = (elapsed * (st.speed * (1 + energy.beatHit * 0.25)) + st.offset) % 1;
          st.mesh.position.z = -38 + u * 64;
        }
        break;
      }

      case 'gravitational-lensing': {
        // 93.60s -> 98.56s (4.96s): thunderclap black-hole eruption on 93.60s + 4 mystery kick pulses + pre-finale contraction!
        const entry = 1 - Math.pow(1 - THREE.MathUtils.clamp(localTime / 0.4, 0, 1), 3.0);
        const preFinaleImplode =
          localTime > 4.32 ? 1 - Math.pow(THREE.MathUtils.clamp((localTime - 4.32) / 0.64, 0, 1), 2.2) * 0.52 : 1.0;
        activeGrp.scale.setScalar((0.42 + entry * 0.58) * preFinaleImplode * (1 + energy.beatHit * 0.10));

        this.lensingCoronaMat.uniforms.uPulse.value = 0.94 + energy.bass * 0.22 + energy.beatHit * 0.34;
        this.lensingDiskGroup.rotation.z = elapsed * 0.26;
        this.lensingDiskGroup.rotation.y = Math.sin(elapsed * 0.42) * 0.18 + energy.beatHit * 0.08;
        for (let i = 0; i < this.lensingAccretionParticles.length; i++) {
          const ap = this.lensingAccretionParticles[i];
          const a = elapsed * ap.speed + ap.phase;
          const rBoost = ap.r * (1 + energy.beatHit * 0.06);
          ap.sprite.position.set(Math.cos(a) * rBoost, ap.yOff + Math.sin(a * 2.0) * 0.28, Math.sin(a) * rBoost);
        }
        for (const rip of this.lensingRipples) {
          const p = ((rip.userData.phase as number) + elapsed * 0.42) % 1;
          rip.scale.setScalar(5.8 + p * 13.0);
          (rip.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * (0.40 + energy.beatHit * 0.30);
        }
        for (const lp of this.lensingPhotons) {
          const u = (elapsed * lp.speed + lp.offset) % 1;
          lp.sprite.position.copy(lp.curve.getPoint(u));
        }
        break;
      }

      case 'finale-rainbow-halo': {
        // 98.56s -> 109.2s: Explosive detonation on 98.56s + beat-locked pulses + double climax hits at 105.20s (6.64s) & 106.44s (7.88s)!
        const entryBloom = 1 - Math.pow(1 - THREE.MathUtils.clamp(localTime / 0.52, 0, 1), 3.6);
        const climaxHitA =
          localTime >= 6.64 && localTime < 7.25 ? Math.exp(-(localTime - 6.64) * 5.2) : 0;
        const climaxHitB =
          localTime >= 7.88 && localTime < 8.55 ? Math.exp(-(localTime - 7.88) * 4.8) : 0;
        const finalCadence =
          localTime >= 9.52 && localTime < 10.4 ? Math.exp(-(localTime - 9.52) * 3.2) : 0;
        const grandPunch = Math.max(energy.beatHit, climaxHitA * 1.15, climaxHitB * 1.2, finalCadence * 0.9);

        activeGrp.scale.setScalar(0.28 + entryBloom * 0.72);

        this.finaleHaloMats.forEach((m) => {
          m.uniforms.uPulse.value = 0.92 + energy.bass * 0.16 + grandPunch * 0.28;
        });
        this.finaleHaloMainMesh.rotation.z = elapsed * 0.18;
        this.finaleHaloMainMesh.scale.setScalar(0.98 + 0.025 * Math.sin(elapsed * 1.45) * pulse + grandPunch * 0.085);

        // Precess all 4 tilted 3D spectral rings across X/Y/Z with crisp beat-reactive scale & comet bursts!
        for (let i = 0; i < this.finaleOrbitRings.length; i++) {
          const ring = this.finaleOrbitRings[i];
          ring.group.rotation.x = ring.baseRx + Math.sin(elapsed * ring.precessSpeed + i) * 0.26 + grandPunch * 0.08 * (i % 2 === 0 ? 1 : -1);
          ring.group.rotation.y = ring.baseRy + Math.cos(elapsed * ring.precessSpeed * 0.85 + i * 1.4) * 0.28;
          ring.group.rotation.z = elapsed * ring.precessSpeed * 0.45;
          ring.group.scale.setScalar(1 + grandPunch * (0.045 + i * 0.015));
          for (let c = 0; c < ring.comets.length; c++) {
            const cm = ring.comets[c];
            const a = elapsed * cm.speed + cm.phase;
            cm.sprite.position.set(Math.cos(a) * ring.radius, Math.sin(a) * ring.radius, 0);
            cm.sprite.scale.setScalar(1.75 + grandPunch * 0.95);
          }
        }

        // Expanding concentric spectral ripple shockwaves boosted on every beat
        for (const rip of this.finaleShockRings) {
          const p = ((rip.userData.phase as number) + elapsed * 0.32) % 1;
          const eased = 1 - Math.pow(1 - p, 1.8);
          rip.scale.setScalar(9.3 + eased * 13.5);
          (rip.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * (0.34 + grandPunch * 0.32);
        }

        // Outer chromatic corona rays flashing sharply on every 145 BPM kick & climax hit!
        this.finaleCoronaGroup.rotation.z = -elapsed * 0.16;
        this.finaleCoronaGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.18;
        for (let i = 0; i < this.finaleCoronaRays.length; i++) {
          const ray = this.finaleCoronaRays[i];
          const surge = 0.68 + 0.32 * Math.sin(elapsed * 2.6 + ray.phase) + grandPunch * 0.62;
          ray.mesh.scale.y = ray.baseLen * surge;
        }

        // 42 swirling 3D galaxy starlight particles orbiting in rich Z-depth around the halo
        for (let i = 0; i < this.finaleSwirlParticles.length; i++) {
          const pt = this.finaleSwirlParticles[i];
          const a = elapsed * pt.speed + pt.phase;
          const z = Math.sin(elapsed * pt.zFreq + pt.phase) * pt.zAmp;
          const radialPulse = pt.r * (1 + grandPunch * 0.055);
          pt.sprite.position.set(Math.cos(a) * radialPulse, Math.sin(a) * radialPulse, z);
        }

        // Traveling golden photon pulses streaking outward along left & right horizon wings
        for (const hp of this.finaleHorizonPulses) {
          const u = (elapsed * hp.speed + hp.offset) % 1;
          hp.sprite.position.set(hp.side * (10.4 + u * 26.0), 0, -1.1);
          hp.sprite.scale.setScalar(1.45 + grandPunch * 0.75);
          (hp.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.94;
        }
        break;
      }

      default:
        break;
    }
  }

  public dispose() {
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
    this.flareTex.dispose();
  }
}

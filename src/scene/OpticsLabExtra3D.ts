import * as THREE from 'three';
import {
  computeLabMetrics,
  wavelengthToHex,
  type LabExperimentId,
  type LabParamValues,
} from '../data/opticsLabPresets';

const _colTmp = new THREE.Color();
const _colSec = new THREE.Color();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

function positionCylinderBetween(
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
) {
  _vDir.subVectors(b, a);
  const len = _vDir.length();
  if (len < 0.001) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  mesh.position.lerpVectors(a, b, 0.5);
  _vDir.divideScalar(len);
  _quat.setFromUnitVectors(_upY, _vDir);
  mesh.quaternion.copy(_quat);
  mesh.scale.set(radius, len, radius);
}

function makeRibbonPair(segs: number, color: THREE.ColorRepresentation, opacity: number) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const idx: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);

  const lineGeo = new THREE.BufferGeometry();
  const linePos = new Float32Array((segs + 1) * 3);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: Math.min(1, opacity * 3.1),
  });
  const line = new THREE.Line(lineGeo, lineMat);

  return { mesh, geo, mat, line, lineGeo, lineMat };
}

/**
 * 纯粹现象美学版 4 套电影级 3D 光学现象奇观：
 * 彻底抛弃粗糙块状铁壳，让璀璨物理现象本身成为舞台绝对主角！
 * - 07 malus-polarization：正交双丝带 3D 电磁横波 + 磁场漩涡螺旋旋光 + 极简透光检偏环
 * - 08 bohr-quantum：3D 德布罗意驻波量子轨道 + 黑体炽光星核 + 球面特征光谱能量涟漪
 * - 09 optical-tweezers：真实双曲高斯光束腰体积光阱 + 120 颗流动光场流线 + 立体阿秒闪电波面
 * - 10 geometric-lens：18 束三维焦散光锥（Caustics）+ 悬浮极简透镜环 + 实时聚焦星芒与虚实光场
 */
export class OpticsLabExtra3D {
  public readonly groups = new Map<LabExperimentId, THREE.Group>();

  // --- Lab 07: Pure 3D Orthogonal E/B Wave Ribbons + Faraday Vortex ---
  private polERibbon!: ReturnType<typeof makeRibbonPair>;
  private polBRibbon!: ReturnType<typeof makeRibbonPair>;
  private polVortexRings: THREE.Mesh[] = [];
  private polAnalyzerRing!: THREE.Group;
  private polAxisBeam!: THREE.Mesh;
  private polEndGlowMat!: THREE.ShaderMaterial;

  // --- Lab 08: 3D Standing-Wave Quantum Orbitals + Blackbody Star + Spectral Ripples ---
  private bohrStarCore!: THREE.Mesh;
  private bohrStarHaloMat!: THREE.ShaderMaterial;
  private bohrStandingLines: THREE.Line[] = [];
  private bohrStandingPos: Float32Array[] = [];
  private bohrElectron!: THREE.Mesh;
  private bohrElectronGlow!: THREE.Mesh;
  private bohrRipples: { mesh: THREE.Mesh; phase: number }[] = [];
  private bohrSpectralArcMat!: THREE.ShaderMaterial;

  // --- Lab 09: Gaussian Optical Waist + 90 Photon Streamlines + 3D Attosecond Surge ---
  private twTrapGroup!: THREE.Group;
  private twWaistMat!: THREE.ShaderMaterial;
  private twParticle!: THREE.Mesh;
  private twParticleAuraMat!: THREE.ShaderMaterial;
  private twStreamPoints!: THREE.Points;
  private twStreamSeeds: { angle: number; phase: number; speed: number; radial: number }[] = [];
  private twAttoMain!: ReturnType<typeof makeRibbonPair>;
  private twAttoEnv!: ReturnType<typeof makeRibbonPair>;
  private twSmoothX = 0;

  // --- Lab 10: 18-Ray 3D Caustic Cone + Floating Thin Lens Ring + Focal Starburst ---
  private geoSourceStar!: THREE.Mesh;
  private geoLensHalo!: THREE.Mesh;
  private geoLensDiskMat!: THREE.ShaderMaterial;
  private geoRaysIn: THREE.Mesh[] = [];
  private geoRaysOut: THREE.Mesh[] = [];
  private geoFocusStar!: THREE.Mesh;
  private geoFocusHaloMat!: THREE.ShaderMaterial;
  private geoImageFaceMat!: THREE.ShaderMaterial;
  private geoImageFace!: THREE.Mesh;

  constructor() {
    this.buildMalusPolarizationLab();
    this.buildBohrQuantumLab();
    this.buildOpticalTweezersLab();
    this.buildGeometricLensLab();
  }

  private register(id: LabExperimentId, g: THREE.Group) {
    g.visible = false;
    this.groups.set(id, g);
  }

  // ==================== LAB 07: 纯粹 3D 正交电磁横波 + 法拉第旋光涡流 ====================
  private buildMalusPolarizationLab() {
    const g = new THREE.Group();

    // 极简光轴细辉光束
    this.polAxisBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 14.4, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.polAxisBeam.rotation.z = Math.PI / 2;
    g.add(this.polAxisBeam);

    // 电场 E 与正交磁场 B 立体发光波动丝带（160 段极其顺滑）
    this.polERibbon = makeRibbonPair(160, 0xf5d38e, 0.34);
    this.polBRibbon = makeRibbonPair(160, 0x38bdf8, 0.24);
    g.add(
      this.polERibbon.mesh,
      this.polERibbon.line,
      this.polBRibbon.mesh,
      this.polBRibbon.line,
    );

    // 中央法拉第透明磁力线发光涡环（轻盈科幻，无厚重黑块）
    this.polVortexRings = [];
    for (let i = 0; i < 7; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.75 + Math.sin((i / 6) * Math.PI) * 0.35, 0.018, 12, 72),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.35,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-2.1 + i * 0.56, 0, 0);
      g.add(ring);
      this.polVortexRings.push(ring);
    }

    // 极简悬浮纤薄检偏光环（直接展示偏振透射轴方向）
    this.polAnalyzerRing = new THREE.Group();
    this.polAnalyzerRing.position.set(3.2, 0, 0);
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.95, 0.038, 16, 72),
      new THREE.MeshBasicMaterial({ color: 0xf5d38e, transparent: true, opacity: 0.85 }),
    );
    outerRing.rotation.y = Math.PI / 2;
    this.polAnalyzerRing.add(outerRing);

    // 纤细的偏振透射轴双线
    for (const zOff of [-0.14, 0.14]) {
      const axisBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 3.85, 0.02),
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      axisBar.position.set(0, 0, zOff);
      this.polAnalyzerRing.add(axisBar);
    }
    g.add(this.polAnalyzerRing);

    // 右端悬浮环形激光投影光晕（无厚框，直接发光消光）
    this.polEndGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0x38bdf8) },
        uIntensity: { value: 0.8 },
        uAngle: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        uniform float uAngle;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float disc = smoothstep(1.0, 0.0, r);
          float core = exp(-r * r * 10.0) * uIntensity;
          float ring = smoothstep(0.03, 0.0, abs(r - 0.85)) * 0.35;
          vec2 dir = vec2(sin(uAngle), cos(uAngle));
          float streak = exp(-abs(dot(p, vec2(-dir.y, dir.x))) * 16.0) * exp(-r * r * 2.4) * uIntensity * 0.7;
          vec3 col = uColor * (core * 0.9 + streak + ring) + vec3(1.0) * core * 0.75;
          float alpha = clamp((core + streak + ring) * disc, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const endFace = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), this.polEndGlowMat);
    endFace.rotation.y = -Math.PI / 2;
    endFace.position.set(7.1, 0, 0);
    g.add(endFace);

    this.register('malus-polarization', g);
  }

  private updateMalusPolarizationLab(params: LabParamValues, elapsed: number) {
    const res = computeLabMetrics('malus-polarization', params);
    const { analyzerAngle, magneticField, wavelength, faradayDeg, transFrac } = res.physics;

    _colTmp.set(wavelengthToHex(wavelength));
    _colSec.copy(_colTmp).offsetHSL(0.42, 0.05, 0.05);

    this.polAnalyzerRing.rotation.x = (analyzerAngle * Math.PI) / 180;
    const magNorm = magneticField / 3.0;
    this.polVortexRings.forEach((ring, i) => {
      ring.rotation.x = elapsed * (0.6 + magNorm * 2.5) * (i % 2 === 0 ? 1 : -1);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.08 + magNorm * 0.52;
      ring.scale.setScalar(0.92 + magNorm * 0.16);
    });

    const segs = 160;
    const faradayRad = (faradayDeg * Math.PI) / 180;
    const anaRad = (analyzerAngle * Math.PI) / 180;
    const outAmp = Math.sqrt(Math.max(0, transFrac));

    const ePos = this.polERibbon.geo.attributes.position as THREE.BufferAttribute;
    const eLine = this.polERibbon.lineGeo.attributes.position as THREE.BufferAttribute;
    const bPos = this.polBRibbon.geo.attributes.position as THREE.BufferAttribute;
    const bLine = this.polBRibbon.lineGeo.attributes.position as THREE.BufferAttribute;

    const kFreq = 1.65 + ((700 - wavelength) / 300) * 1.1;

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = -7.0 + u * 14.0;
      let polAngle = 0;
      let amp = 1.48;

      if (x > -2.2 && x <= 1.4) {
        polAngle = ((x + 2.2) / 3.6) * faradayRad;
      } else if (x > 1.4 && x <= 3.2) {
        polAngle = faradayRad;
      } else if (x > 3.2) {
        polAngle = anaRad;
        amp = 1.48 * outAmp;
      }

      const w = Math.sin(x * kFreq - elapsed * 6.4) * amp;
      const ey = Math.cos(polAngle) * w;
      const ez = Math.sin(polAngle) * w;
      // 正交磁场 B 垂直于 E
      const by = -Math.sin(polAngle) * w * 0.72;
      const bz = Math.cos(polAngle) * w * 0.72;

      ePos.setXYZ(i * 2, x, 0, 0);
      ePos.setXYZ(i * 2 + 1, x, ey, ez);
      eLine.setXYZ(i, x, ey, ez);

      bPos.setXYZ(i * 2, x, 0, 0);
      bPos.setXYZ(i * 2 + 1, x, by, bz);
      bLine.setXYZ(i, x, by, bz);
    }

    ePos.needsUpdate = true;
    eLine.needsUpdate = true;
    bPos.needsUpdate = true;
    bLine.needsUpdate = true;

    this.polERibbon.mat.color.copy(_colTmp);
    this.polERibbon.lineMat.color.copy(_colTmp).lerp(new THREE.Color(0xffffff), 0.35);
    this.polBRibbon.mat.color.copy(_colSec);
    this.polBRibbon.lineMat.color.copy(_colSec);

    this.polEndGlowMat.uniforms.uColor.value.copy(_colTmp);
    this.polEndGlowMat.uniforms.uIntensity.value = Math.max(0.03, transFrac);
    this.polEndGlowMat.uniforms.uAngle.value = anaRad;
  }

  // ==================== LAB 08: 3D 德布罗意量子驻波轨道 + 黑体恒星辉光 + 光谱涟漪 ====================
  private buildBohrQuantumLab() {
    const g = new THREE.Group();

    // 1. 中心黑体恒星核（颜色随温度 T 从红巨星平滑渐变至太阳金、炽蓝白！）
    this.bohrStarCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 36, 36),
      new THREE.MeshBasicMaterial({ color: 0xfce3ae }),
    );
    g.add(this.bohrStarCore);

    this.bohrStarHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTempColor: { value: new THREE.Color(0xf5d38e) },
        uEmitColor: { value: new THREE.Color(0xef4444) },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uTempColor;
        uniform vec3 uEmitColor;
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float f = pow(1.0 - abs(dot(vNormal, vView)), 1.8);
          float core = pow(max(0.0, dot(vNormal, vView)), 2.5);
          vec3 col = mix(uTempColor, uEmitColor, f * 0.45);
          float alpha = (f * 0.55 + core * 0.42) * (0.88 + 0.12 * sin(uTime * 3.5));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const starHalo = new THREE.Mesh(new THREE.SphereGeometry(1.95, 36, 36), this.bohrStarHaloMat);
    g.add(starHalo);

    // 2. 6 层真正的 3D 德布罗意量子驻波闭合曲线（每层精确呈 n 个驻波波腹起伏！）
    this.bohrStandingLines = [];
    this.bohrStandingPos = [];
    const pts = 180;
    for (let lv = 1; lv <= 6; lv++) {
      const arr = new Float32Array((pts + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.25,
          blending: THREE.AdditiveBlending,
        }),
      );
      line.rotation.x = Math.PI * 0.34;
      line.rotation.z = (lv - 1) * 0.18;
      g.add(line);
      this.bohrStandingLines.push(line);
      this.bohrStandingPos.push(arr);
    }

    // 3. 量子跃迁发光电子与外光晕
    this.bohrElectron = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    this.bohrElectronGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 20, 20),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.bohrElectron.add(this.bohrElectronGlow);
    g.add(this.bohrElectron);

    // 4. 跃迁释放的 4 道 3D 球面特征光子能量涟漪（向外荡开！）
    this.bohrRipples = [];
    for (let i = 0; i < 4; i++) {
      const ripple = new THREE.Mesh(
        new THREE.TorusGeometry(1.0, 0.03, 12, 84),
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      ripple.rotation.x = Math.PI * 0.34;
      g.add(ripple);
      this.bohrRipples.push({ mesh: ripple, phase: i / 4 });
    }

    // 5. 底部悬浮弧形全息黑体连续光谱 + 锐利发射谱线光带
    this.bohrSpectralArcMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uEmitNorm: { value: 0.65 },
        uEmitColor: { value: new THREE.Color(0xef4444) },
        uTempK: { value: 5778.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uEmitNorm;
        uniform vec3 uEmitColor;
        uniform float uTempK;
        varying vec2 vUv;
        vec3 spectrum(float t) {
          vec3 c1 = vec3(0.42, 0.14, 0.94);
          vec3 c2 = vec3(0.10, 0.60, 0.98);
          vec3 c3 = vec3(0.14, 0.94, 0.50);
          vec3 c4 = vec3(0.98, 0.84, 0.16);
          vec3 c5 = vec3(0.96, 0.18, 0.16);
          if (t < 0.25) return mix(c1, c2, t / 0.25);
          if (t < 0.50) return mix(c2, c3, (t - 0.25) / 0.25);
          if (t < 0.75) return mix(c3, c4, (t - 0.50) / 0.25);
          return mix(c4, c5, (t - 0.75) / 0.25);
        }
        void main() {
          float u = vUv.x;
          float v = vUv.y;
          float lamNm = mix(240.0, 880.0, u);
          float lamPeak = 2897771.0 / uTempK;
          float r = max(0.15, lamNm / lamPeak);
          float planck = pow(r, -5.0) * (exp(4.965) - 1.0) / (exp(4.965 / r) - 1.0);
          vec3 specCol = spectrum(clamp((lamNm - 360.0) / 380.0, 0.0, 1.0));
          float bandMask = smoothstep(0.0, 0.2, v) * smoothstep(1.0, 0.8, v);
          float curve = smoothstep(0.04, 0.0, abs(v - (0.15 + clamp(planck, 0.0, 1.0) * 0.72)));
          float dLine = abs(u - uEmitNorm);
          float emitLine = exp(-dLine * dLine * 1600.0);
          vec3 col = specCol * (planck * 0.35 + curve * 0.9) + mix(uEmitColor, vec3(1.0), 0.6) * emitLine * 1.6;
          float alpha = clamp((planck * 0.35 + curve * 0.8 + emitLine) * bandMask, 0.0, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const arcGeo = new THREE.PlaneGeometry(12.4, 1.8);
    const arcMesh = new THREE.Mesh(arcGeo, this.bohrSpectralArcMat);
    arcMesh.position.set(0, -2.85, 2.2);
    arcMesh.rotation.x = -0.35;
    g.add(arcMesh);

    this.register('bohr-quantum', g);
  }

  private updateBohrQuantumLab(params: LabParamValues, elapsed: number) {
    const res = computeLabMetrics('bohr-quantum', params);
    const { n1, n2, emitWavelength, temperature } = res.physics;

    const clampedLam = Math.max(220, Math.min(750, emitWavelength));
    _colTmp.set(wavelengthToHex(clampedLam));

    // 黑体温度真实颜色映射（2500K 炽红 → 5800K 太阳金白 → 7500K 冰蓝白）
    const tNorm = Math.max(0, Math.min(1, (temperature - 2500) / 5000));
    _colSec.setHSL(0.05 + tNorm * 0.54, 0.9 - tNorm * 0.3, 0.58 + tNorm * 0.22);
    (this.bohrStarCore.material as THREE.MeshBasicMaterial).color.copy(_colSec);
    this.bohrStarHaloMat.uniforms.uTempColor.value.copy(_colSec);
    this.bohrStarHaloMat.uniforms.uEmitColor.value.copy(_colTmp);
    this.bohrStarHaloMat.uniforms.uTime.value = elapsed;

    // 实时驱动 6 层 3D 德布罗意驻波轨道（波腹数严格等于量子数 n！）
    const pts = 180;
    for (let lv = 1; lv <= 6; lv++) {
      const rBase = 1.0 + lv * 0.66;
      const line = this.bohrStandingLines[lv - 1];
      const arr = this.bohrStandingPos[lv - 1];
      const mat = line.material as THREE.LineBasicMaterial;
      const isActive = lv === n2 || lv === n1;
      const amp = isActive ? 0.22 : 0.05;

      if (lv === n2) {
        mat.color.setHex(0x38bdf8);
        mat.opacity = 0.96;
      } else if (lv === n1) {
        mat.color.setHex(0xf5d38e);
        mat.opacity = 0.96;
      } else {
        mat.color.setHex(0x64748b);
        mat.opacity = 0.16;
      }

      const osc = Math.cos(elapsed * (3.6 + lv * 0.5));
      for (let i = 0; i <= pts; i++) {
        const theta = (i / pts) * Math.PI * 2;
        const wave = Math.sin(theta * lv * 2) * amp * osc;
        const r = rBase + wave;
        arr[i * 3] = Math.cos(theta) * r;
        arr[i * 3 + 1] = Math.sin(theta) * r;
        arr[i * 3 + 2] = Math.cos(theta * lv) * amp * 0.55;
      }
      line.geometry.attributes.position.needsUpdate = true;
    }

    // 电子跃迁运动
    const activeLv = (elapsed * 0.48) % 1 < 0.65 ? n2 : n1;
    const eRadius = 1.0 + activeLv * 0.66;
    const eAng = elapsed * (3.2 / Math.sqrt(activeLv));
    const activeOrbit = this.bohrStandingLines[activeLv - 1];
    _vA.set(Math.cos(eAng) * eRadius, Math.sin(eAng) * eRadius, 0).applyEuler(activeOrbit.rotation);
    this.bohrElectron.position.copy(_vA);
    (this.bohrElectronGlow.material as THREE.MeshBasicMaterial).color.copy(_colTmp);

    // 向外荡开的 3D 特征光谱能量涟漪
    this.bohrRipples.forEach((rp) => {
      const u = (elapsed * 0.42 + rp.phase) % 1;
      rp.mesh.scale.setScalar(1.2 + u * 5.6);
      const m = rp.mesh.material as THREE.MeshBasicMaterial;
      m.color.copy(_colTmp);
      m.opacity = (1 - u) * (1 - u) * 0.72;
    });

    this.bohrSpectralArcMat.uniforms.uEmitNorm.value = Math.max(
      0.04,
      Math.min(0.96, (emitWavelength - 240) / 640),
    );
    this.bohrSpectralArcMat.uniforms.uEmitColor.value.copy(_colTmp);
    this.bohrSpectralArcMat.uniforms.uTempK.value = temperature;
  }

  // ==================== LAB 09: 真实双曲高斯光束腰光阱 + 90 光子流线 + 立体阿秒脉冲 ====================
  private buildOpticalTweezersLab() {
    const g = new THREE.Group();
    this.twTrapGroup = new THREE.Group();

    // 1. 极致纯粹的双曲高斯体积光阱（LatheGeometry + 自定义体积辉光 Shader，无笨重黑筒！）
    this.twWaistMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uPower: { value: 0.65 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uPower;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float y = vUv.y * 2.0 - 1.0;
          float waist = exp(-y * y * 10.0);
          float flow = 0.82 + 0.18 * sin(vUv.y * 32.0 - uTime * 9.0);
          vec3 col = mix(vec3(0.08, 0.62, 0.98), vec3(1.0, 0.92, 0.72), waist * 0.88);
          float edgeFade = smoothstep(1.0, 0.78, abs(y));
          float alpha = (0.12 + 0.56 * waist) * (0.42 + 0.68 * uPower) * flow * edgeFade;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 40; i++) {
      const z = -3.2 + (i / 40) * 6.4;
      const w = 0.24 * Math.sqrt(1 + (z / 0.58) * (z / 0.58));
      pts.push(new THREE.Vector2(w, z));
    }
    const waistOuter = new THREE.Mesh(new THREE.LatheGeometry(pts, 56), this.twWaistMat);
    const waistInner = new THREE.Mesh(
      new THREE.LatheGeometry(
        pts.map((p) => new THREE.Vector2(p.x * 0.45, p.y)),
        36,
      ),
      this.twWaistMat,
    );
    this.twTrapGroup.add(waistOuter, waistInner);

    // 2. 焦心悬浮发光介电微球 + 菲涅耳折射光晕
    this.twParticle = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 36, 36),
      new THREE.MeshBasicMaterial({ color: 0xfff8e7 }),
    );
    this.twParticleAuraMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float rim = pow(1.0 - abs(dot(vNormal, vView)), 1.6);
          vec3 col = mix(vec3(0.22, 0.78, 1.0), vec3(0.98, 0.82, 0.48), rim);
          gl_FragColor = vec4(col, rim * (0.75 + 0.15 * sin(uTime * 5.0)));
        }
      `,
    });
    const aura = new THREE.Mesh(new THREE.SphereGeometry(0.96, 32, 32), this.twParticleAuraMat);
    this.twParticle.add(aura);
    this.twTrapGroup.add(this.twParticle);

    // 3. 90 颗沿高斯光阱高速汇聚穿行的光子流线粒子
    const count = 90;
    const pArr = new Float32Array(count * 3);
    this.twStreamSeeds = [];
    for (let i = 0; i < count; i++) {
      this.twStreamSeeds.push({
        angle: (i / count) * Math.PI * 2 * 5,
        phase: (i * 0.37) % 1,
        speed: 0.45 + (i % 5) * 0.12,
        radial: 0.4 + ((i * 0.29) % 0.75),
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    this.twStreamPoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: 0xbaf2ff,
        size: 0.14,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.twTrapGroup.add(this.twStreamPoints);
    g.add(this.twTrapGroup);

    // 4. 立体双层发光阿秒超快激光脉冲（载波丝带 + 高斯金包络）
    this.twAttoMain = makeRibbonPair(150, 0x38bdf8, 0.34);
    this.twAttoEnv = makeRibbonPair(150, 0xf5d38e, 0.18);
    g.add(
      this.twAttoMain.mesh,
      this.twAttoMain.line,
      this.twAttoEnv.mesh,
      this.twAttoEnv.line,
    );

    this.register('optical-tweezers', g);
  }

  private updateOpticalTweezersLab(params: LabParamValues, elapsed: number) {
    const res = computeLabMetrics('optical-tweezers', params);
    const { trapOffset, laserPower, pulseDuration } = res.physics;

    const targetX = trapOffset * 1.2;
    this.twSmoothX += (targetX - this.twSmoothX) * 0.14;
    this.twTrapGroup.position.x = this.twSmoothX;

    const powerNorm = (laserPower - 10) / 140;
    this.twWaistMat.uniforms.uPower.value = powerNorm;
    this.twWaistMat.uniforms.uTime.value = elapsed;
    this.twParticleAuraMat.uniforms.uTime.value = elapsed;

    const lagX = (targetX - this.twSmoothX) * -0.55;
    const jitter = (1.12 - powerNorm * 0.92) * 0.11;
    this.twParticle.position.set(
      lagX + Math.sin(elapsed * 7.4) * jitter,
      Math.cos(elapsed * 5.6) * jitter,
      Math.sin(elapsed * 6.2) * jitter,
    );

    // 驱动 90 颗光子流线沿高斯束腰上下高速汇聚穿行
    const posAttr = this.twStreamPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.twStreamSeeds.length; i++) {
      const s = this.twStreamSeeds[i];
      const u = (elapsed * s.speed + s.phase) % 1;
      const y = 3.2 - u * 6.4;
      const w = 0.24 * Math.sqrt(1 + (y / 0.58) * (y / 0.58)) * s.radial;
      const ang = s.angle + elapsed * 1.6;
      posAttr.setXYZ(i, Math.cos(ang) * w, y, Math.sin(ang) * w);
    }
    posAttr.needsUpdate = true;

    // 驱动立体阿秒超快激光脉冲（脉宽越短越像极紫外尖峰闪电！）
    const segs = 150;
    const sharpness = 2.0 + ((900 - pulseDuration) / 800) * 22.0;
    const mPos = this.twAttoMain.geo.attributes.position as THREE.BufferAttribute;
    const mLine = this.twAttoMain.lineGeo.attributes.position as THREE.BufferAttribute;
    const ePos = this.twAttoEnv.geo.attributes.position as THREE.BufferAttribute;
    const eLine = this.twAttoEnv.lineGeo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i <= segs; i++) {
      const u = (i / segs) * 2 - 1;
      const x = this.twSmoothX + u * 6.2;
      const env = Math.exp(-u * u * sharpness);
      const yCarrier = env * Math.cos(u * 30 - elapsed * 8.5) * 1.65;
      const yEnv = env * 1.68;
      const baseY = -2.35;

      mPos.setXYZ(i * 2, x, baseY, 2.3);
      mPos.setXYZ(i * 2 + 1, x, baseY + yCarrier, 2.3);
      mLine.setXYZ(i, x, baseY + yCarrier, 2.3);

      ePos.setXYZ(i * 2, x, baseY, 2.32);
      ePos.setXYZ(i * 2 + 1, x, baseY + yEnv, 2.32);
      eLine.setXYZ(i, x, baseY + yEnv, 2.32);
    }
    mPos.needsUpdate = true;
    mLine.needsUpdate = true;
    ePos.needsUpdate = true;
    eLine.needsUpdate = true;
  }

  // ==================== LAB 10: 18 束三维焦散光锥 Caustics + 聚焦星芒奇观 ====================
  private buildGeometricLensLab() {
    const g = new THREE.Group();

    // 1. 左侧悬空发光点星芒（极简纯粹光点）
    this.geoSourceStar = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff8e7 }),
    );
    const srcHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 24, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.geoSourceStar.add(srcHalo);
    g.add(this.geoSourceStar);

    // 2. 中央极简悬空水晶光环与薄透明光学透镜面
    this.geoLensHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.035, 16, 84),
      new THREE.MeshBasicMaterial({
        color: 0xf5d38e,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.geoLensHalo.rotation.y = Math.PI / 2;
    g.add(this.geoLensHalo);

    this.geoLensDiskMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uAperture: { value: 0.75 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uAperture;
        varying vec2 vUv;
        void main() {
          float r = length((vUv - 0.5) * 2.0);
          float inAp = smoothstep(uAperture + 0.03, uAperture - 0.03, r);
          float rim = smoothstep(0.04, 0.0, abs(r - uAperture));
          vec3 col = vec3(0.22, 0.74, 0.98) * (inAp * 0.16 + rim * 0.75) + vec3(0.96, 0.83, 0.55) * rim * 0.45;
          float alpha = clamp(inAp * 0.22 + rim * 0.85, 0.0, 1.0) * step(r, 1.0);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const lensDisk = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 4.7), this.geoLensDiskMat);
    lensDisk.rotation.y = Math.PI / 2;
    g.add(lensDisk);

    // 3. 18 束三维空间环形光锥射线（真正立体 360° 焦散沙漏光锥！）
    const rayGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false);
    this.geoRaysIn = [];
    this.geoRaysOut = [];
    for (let i = 0; i < 18; i++) {
      const mIn = new THREE.Mesh(
        rayGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf5d38e,
          transparent: true,
          opacity: i % 3 === 0 ? 0.8 : 0.36,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const mOut = new THREE.Mesh(
        rayGeo,
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: i % 3 === 0 ? 0.85 : 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      g.add(mIn, mOut);
      this.geoRaysIn.push(mIn);
      this.geoRaysOut.push(mOut);
    }

    // 4. 汇聚焦点处璀璨焦散星芒（Caustic Focus Starburst）
    this.geoFocusStar = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    this.geoFocusHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uReal: { value: 1 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uReal;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float core = exp(-r * r * 12.0);
          float spike = exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 3.0) + exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 3.0);
          vec3 col = mix(vec3(0.96, 0.25, 0.42), vec3(0.35, 0.85, 1.0), uReal);
          vec3 outCol = col * (core + spike * 0.75) + vec3(1.0) * core * 0.8;
          float alpha = clamp((core + spike * 0.7) * smoothstep(1.0, 0.0, r), 0.0, 1.0);
          gl_FragColor = vec4(outCol, alpha);
        }
      `,
    });
    const focusBillboard = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), this.geoFocusHaloMat);
    this.geoFocusStar.add(focusBillboard);
    g.add(this.geoFocusStar);

    // 5. 右侧极简悬空全息光斑投影面（透明无铁框，实像清晰锐利，虚像呈弥散光晕）
    this.geoImageFaceMat = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uSpread: { value: 0.14 },
        uBrightness: { value: 0.9 },
        uReal: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uSpread;
        uniform float uBrightness;
        uniform float uReal;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float ring = smoothstep(0.025, 0.0, abs(r - 0.92)) * 0.35;
          float spot = exp(-r * r / max(0.012, uSpread));
          vec3 col = mix(vec3(0.96, 0.28, 0.45), vec3(0.98, 0.85, 0.55), uReal);
          vec3 finalCol = col * (spot + ring) + vec3(1.0) * spot * 0.6;
          float alpha = clamp((spot * uBrightness + ring) * step(r, 0.96), 0.0, 1.0);
          gl_FragColor = vec4(finalCol, alpha);
        }
      `,
    });
    this.geoImageFace = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), this.geoImageFaceMat);
    this.geoImageFace.rotation.y = -Math.PI / 2;
    g.add(this.geoImageFace);

    this.register('geometric-lens', g);
  }

  private updateGeometricLensLab(params: LabParamValues, elapsed: number) {
    const res = computeLabMetrics('geometric-lens', params);
    const { u, f, aperture, v, isReal, nearFocal } = res.physics;

    const objX = -Math.min(7.2, Math.max(1.8, u * 0.115));
    const objY = 0.65;
    this.geoSourceStar.position.set(objX, objY, 0);

    const apNorm = aperture / 100;
    const apRadius = 0.55 + apNorm * 1.65;
    this.geoLensDiskMat.uniforms.uAperture.value = 0.25 + apNorm * 0.72;
    this.geoLensHalo.scale.setScalar(0.92 + ((30 - f) / 20) * 0.12);

    const focusX = isReal ? Math.min(7.2, Math.max(1.8, v * 0.115)) : 6.6;
    const focusY = isReal ? -objY * Math.min(1.6, v / u) : objY * 0.8;

    this.geoFocusStar.position.set(focusX, focusY, 0);
    this.geoFocusStar.visible = !nearFocal;
    this.geoFocusHaloMat.uniforms.uTime.value = elapsed;
    this.geoFocusHaloMat.uniforms.uReal.value = isReal ? 1.0 : 0.0;

    // 18 束三维立体沙漏焦散光锥（随物距、焦距、光阑孔径华丽开合聚焦！）
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + elapsed * 0.12;
      const ringFactor = i % 2 === 0 ? 1.0 : 0.52;
      const ly = Math.sin(ang) * apRadius * ringFactor;
      const lz = Math.cos(ang) * apRadius * ringFactor;

      _vA.set(objX, objY, 0);
      _vB.set(0, ly, lz);
      positionCylinderBetween(this.geoRaysIn[i], _vA, _vB, 0.024);

      if (nearFocal) {
        // 位于焦点时出射平行光柱
        _vA.set(0, ly, lz);
        _vB.set(7.4, ly, lz);
      } else if (isReal) {
        // 实像：精准汇聚于三维焦点星芒
        _vA.set(0, ly, lz);
        _vB.set(focusX, focusY, 0);
      } else {
        // 虚像：发散光锥
        _vA.set(0, ly, lz);
        _vB.set(7.0, ly * 1.75, lz * 1.75);
      }
      positionCylinderBetween(this.geoRaysOut[i], _vA, _vB, 0.026);
      (this.geoRaysOut[i].material as THREE.MeshBasicMaterial).color.setHex(
        isReal ? 0x38bdf8 : 0xf43f5e,
      );
    }

    this.geoImageFace.position.set(Math.min(7.4, focusX + 0.15), focusY, 0);
    this.geoImageFaceMat.uniforms.uSpread.value = nearFocal ? 0.55 : isReal ? 0.03 + apNorm * 0.04 : 0.45;
    this.geoImageFaceMat.uniforms.uBrightness.value = 0.5 + apNorm * 0.65;
    this.geoImageFaceMat.uniforms.uReal.value = isReal ? 1.0 : 0.0;
  }

  public update(id: LabExperimentId, params: LabParamValues, elapsed: number) {
    switch (id) {
      case 'malus-polarization':
        this.updateMalusPolarizationLab(params, elapsed);
        break;
      case 'bohr-quantum':
        this.updateBohrQuantumLab(params, elapsed);
        break;
      case 'optical-tweezers':
        this.updateOpticalTweezersLab(params, elapsed);
        break;
      case 'geometric-lens':
        this.updateGeometricLensLab(params, elapsed);
        break;
      default:
        break;
    }
  }
}

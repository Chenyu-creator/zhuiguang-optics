import * as THREE from 'three';
import {
  computeCauchyIndex,
  computeLabMetrics,
  solvePrismRay,
  wavelengthToHex,
  type LabExperimentId,
  type LabParamValues,
} from '../data/opticsLabPresets';
import { OpticsLabExtra3D } from './OpticsLabExtra3D';

const DEG_TO_RAD = Math.PI / 180;
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _colTmp = new THREE.Color();

interface PrismSpectralRay {
  wavelength: number;
  color: THREE.Color;
  innerMesh: THREE.Mesh;
  outerMesh: THREE.Mesh;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  isTir: boolean;
}

interface PhotoElectron {
  mesh: THREE.Mesh;
  streak: THREE.Mesh;
  startY: number;
  startZ: number;
  spreadY: number;
  spreadZ: number;
  phase: number;
  speedJitter: number;
}

interface FiberSegmentPair {
  coreBeam: THREE.Mesh;
  bounceDot: THREE.Mesh;
  leakBeam: THREE.Mesh;
}

const PRISM_SEVEN_SPECTRUM: { wavelength: number; hex: string }[] = [
  { wavelength: 650, hex: '#DC2626' }, // 深红
  { wavelength: 605, hex: '#F97316' }, // 琥珀橙
  { wavelength: 575, hex: '#EAB308' }, // 金黄
  { wavelength: 535, hex: '#10B981' }, // 翠绿
  { wavelength: 495, hex: '#06B6D4' }, // 冰青
  { wavelength: 455, hex: '#2563EB' }, // 深蓝
  { wavelength: 415, hex: '#7C3AED' }, // 幽紫
];

/**
 * Zeiss-Darkroom Precision 3D Interactive Optics Lab Engine.
 * Houses 6 physically rigorous, low-glare optical bench instruments with zero specular whiteout,
 * calibrated NormalBlending spectral rays, accurate two-interface Snell raytracing,
 * and compact footprints designed to sit cleanly inside the left 65% desktop viewport.
 */
export interface LabInteractivePart {
  partId: string;
  experimentId: LabExperimentId;
  label: string;
  hint: string;
  paramKeys: string[];
}

export class OpticsLab3D {
  public readonly root = new THREE.Group();

  private benchGroup: THREE.Group;
  private breadboardTex: THREE.CanvasTexture | null = null;
  private labGroups = new Map<LabExperimentId, THREE.Group>();
  private activeId: LabExperimentId | null = null;
  private hitMeshesByExp = new Map<LabExperimentId, THREE.Mesh[]>();
  private hitMeshByPartId = new Map<string, THREE.Mesh>();
  private hoveredPartId: string | null = null;
  private hoverHaloMesh!: THREE.LineSegments;
  private hoverHaloMat!: THREE.LineBasicMaterial;
  private dsScreenHitMesh: THREE.Mesh | null = null;
  private miMirrorHitMesh: THREE.Mesh | null = null;
  private extraLabs!: OpticsLabExtra3D;

  // --- Lab 1: Newton Prism Dispersion ---
  private prismIncidentCore!: THREE.Mesh;
  private prismIncidentSheath!: THREE.Mesh;
  private prismIncStart = new THREE.Vector3();
  private prismIncHit = new THREE.Vector3();
  private prismRays: PrismSpectralRay[] = [];
  private prismEntryNormalLine!: THREE.Line;
  private prismExitNormalLine!: THREE.Line;
  private prismFanMesh!: THREE.Mesh;
  private prismFanGeo!: THREE.BufferGeometry;
  private prismScreenMat!: THREE.ShaderMaterial;

  // --- Lab 2: Young's Double Slit ---
  private dsIncidentCore!: THREE.Mesh;
  private dsIncidentSheath!: THREE.Mesh;
  private dsTopWall!: THREE.Mesh;
  private dsMidWall!: THREE.Mesh;
  private dsBotWall!: THREE.Mesh;
  private dsWavesA: THREE.Mesh[] = [];
  private dsWavesB: THREE.Mesh[] = [];
  private dsScreenGroup!: THREE.Group;
  private dsScreenMat!: THREE.ShaderMaterial;
  private dsIntensityLine!: THREE.Line;
  private dsIntensityPos!: Float32Array;
  private dsSlitEdgeA!: THREE.Mesh;
  private dsSlitEdgeB!: THREE.Mesh;

  // --- Lab 3: Einstein Photoelectric Effect ---
  private peCathodeMat!: THREE.MeshStandardMaterial;
  private peBeamCore!: THREE.Mesh;
  private pePhotons: { mesh: THREE.Mesh; phase: number; laneY: number; laneZ: number }[] = [];
  private peElectrons: PhotoElectron[] = [];
  private peAnodeRingMat!: THREE.MeshStandardMaterial;
  private peMeterNeedle!: THREE.Mesh;

  // --- Lab 4: Michelson Interferometer ---
  private miSourceBeam!: THREE.Mesh;
  private miArm1Beam!: THREE.Mesh;
  private miArm2Beam!: THREE.Mesh;
  private miDetectBeam!: THREE.Mesh;
  private miMovableMirrorGroup!: THREE.Group;
  private miScreenMat!: THREE.ShaderMaterial;

  // --- Lab 5: Optical Fiber Total Internal Reflection ---
  private fibCoreMat!: THREE.MeshStandardMaterial;
  private fibEntryBeam!: THREE.Mesh;
  private fibExitBeam!: THREE.Mesh;
  private fibSegments: FiberSegmentPair[] = [];
  private fibPhotons: { mesh: THREE.Mesh; phase: number }[] = [];
  private fibPathPts: THREE.Vector3[] = [];
  private fibActiveSegCount = 0;

  // --- Lab 6: Ruby Laser Resonant Cavity ---
  private rlRodMat!: THREE.MeshStandardMaterial;
  private rlCoilMat!: THREE.MeshStandardMaterial;
  private rlOutputMirrorMat!: THREE.MeshStandardMaterial;
  private rlCavityBeam!: THREE.Mesh;
  private rlOutputCore!: THREE.Mesh;
  private rlOutputSheath!: THREE.Mesh;
  private rlMeterSpotMat!: THREE.MeshBasicMaterial;
  private rlMeterSpotMesh!: THREE.Mesh;
  private rlCavityPulses: { mesh: THREE.Mesh; phase: number }[] = [];
  private rlSpontaneousDots: { mesh: THREE.Mesh; phase: number; x: number; y: number; z: number }[] = [];

  constructor(_sharedFlareTex?: THREE.CanvasTexture) {
    this.root.visible = false;

    this.benchGroup = this.buildOpticalBench();
    this.root.add(this.benchGroup);

    this.buildNewtonPrismLab();
    this.buildDoubleSlitLab();
    this.buildPhotoelectricLab();
    this.buildMichelsonLab();
    this.buildFiberOpticLab();
    this.buildRubyLaserLab();
    this.extraLabs = new OpticsLabExtra3D();
    this.extraLabs.groups.forEach((group, id) => {
      this.registerLab(id, group);
    });
    this.buildInteractivePartZones();
  }

  /** 注册 6 组 3D 光学实验台的可点击交互器件包围盒与金色瞄准线框 */
  private buildInteractivePartZones() {
    const haloGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.hoverHaloMat = new THREE.LineBasicMaterial({
      color: 0xf5d38e,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    this.hoverHaloMesh = new THREE.LineSegments(haloGeo, this.hoverHaloMat);
    this.hoverHaloMesh.visible = false;
    this.hoverHaloMesh.renderOrder = 20;
    this.root.add(this.hoverHaloMesh);

    const addZone = (
      part: LabInteractivePart,
      pos: [number, number, number],
      size: [number, number, number],
    ): THREE.Mesh | null => {
      const group = this.labGroups.get(part.experimentId);
      if (!group) return null;
      const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
      const mat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.userData.labPart = part;
      mesh.userData.boxSize = size;
      group.add(mesh);

      const list = this.hitMeshesByExp.get(part.experimentId) ?? [];
      list.push(mesh);
      this.hitMeshesByExp.set(part.experimentId, list);
      this.hitMeshByPartId.set(part.partId, mesh);
      return mesh;
    };

    // 01 牛顿三棱镜色散
    addZone(
      {
        partId: 'prism-emitter',
        experimentId: 'newton-prism',
        label: '白光准直入射光源',
        hint: '调节入射角 θ₁，改变光线进入三棱镜角度',
        paramKeys: ['incidentAngle'],
      },
      [-6.8, -0.4, 0],
      [3.4, 2.8, 2.6],
    );
    addZone(
      {
        partId: 'prism-glass',
        experimentId: 'newton-prism',
        label: '等边火石玻璃三棱镜',
        hint: '调节基础折射率 n₀ 与色散强度 Δn',
        paramKeys: ['refractiveIndex', 'dispersion'],
      },
      [-1.1, 0.1, 0],
      [3.8, 3.8, 3.2],
    );

    // 02 杨氏双缝干涉
    addZone(
      {
        partId: 'ds-emitter',
        experimentId: 'double-slit',
        label: '单色相干激光光源',
        hint: '调节入射光波长 λ，切换激光色彩与条纹间距',
        paramKeys: ['wavelength'],
      },
      [-7.8, 0, 0],
      [2.6, 2.2, 2.2],
    );
    addZone(
      {
        partId: 'ds-slit-plate',
        experimentId: 'double-slit',
        label: '双狭缝金属遮板',
        hint: '调节双缝间距 d，实时改变干涉条纹疏密',
        paramKeys: ['slitSeparation'],
      },
      [-3.4, 0, 0],
      [1.4, 5.4, 3.4],
    );
    this.dsScreenHitMesh = addZone(
      {
        partId: 'ds-screen',
        experimentId: 'double-slit',
        label: '干涉条纹观察屏',
        hint: '调节缝屏距离 L，拉远或拉近观察屏',
        paramKeys: ['screenDistance'],
      },
      [4.5, 0, 0],
      [1.8, 5.4, 4.4],
    );

    // 03 爱因斯坦光电效应
    addZone(
      {
        partId: 'pe-light',
        experimentId: 'einstein-photoelectric',
        label: '紫外/可见入射光束',
        hint: '调节入射光波长 λ 与入射光强 I，验证截止频率',
        paramKeys: ['wavelength', 'intensity'],
      },
      [-1.5, 2.6, 0],
      [4.8, 2.6, 2.6],
    );
    addZone(
      {
        partId: 'pe-cathode',
        experimentId: 'einstein-photoelectric',
        label: '金属阴极光电靶板',
        hint: '切换铯/钠/锌/铂靶材与金属逸出功 W₀',
        paramKeys: ['workFunction'],
      },
      [-4.1, 0, 0],
      [2.4, 3.4, 3.2],
    );

    // 04 迈克尔逊干涉仪
    addZone(
      {
        partId: 'mi-laser',
        experimentId: 'michelson-interferometer',
        label: '单色相干光源',
        hint: '调节光源波长 λ，改变等倾干涉环颜色与灵敏度',
        paramKeys: ['wavelength'],
      },
      [-7.2, 0, 0],
      [2.8, 2.4, 2.4],
    );
    this.miMirrorHitMesh = addZone(
      {
        partId: 'mi-movable-mirror',
        experimentId: 'michelson-interferometer',
        label: '精密微调动镜 M₂',
        hint: '调节动镜微位移 Δd，观察屏心等倾环吞吐',
        paramKeys: ['mirrorShift'],
      },
      [5.1, 0, 0],
      [2.6, 3.4, 3.4],
    );

    // 05 光纤全内反射
    addZone(
      {
        partId: 'fib-entry',
        experimentId: 'fiber-optic',
        label: '端面耦合入射光束',
        hint: '调节空气端面入射角 θin，测试全内反射与漏光临界点',
        paramKeys: ['entryAngle'],
      },
      [-7.0, 0.2, 0],
      [3.4, 3.4, 2.6],
    );
    addZone(
      {
        partId: 'fib-core',
        experimentId: 'fiber-optic',
        label: '石英纤芯与低折射包层',
        hint: '调节纤芯折射率 n₁ 与包层折射率 n₂，改变数值孔径 NA',
        paramKeys: ['coreIndex', 'claddingIndex'],
      },
      [0, 0, 0],
      [8.2, 2.6, 2.6],
    );

    // 06 红宝石激光谐振腔
    addZone(
      {
        partId: 'rl-rod-pump',
        experimentId: 'ruby-laser',
        label: '红宝石晶体棒与螺旋氙灯',
        hint: '调节泵浦能量 P 与增益介质波长（694/633/532 nm）',
        paramKeys: ['pumpPower', 'wavelength'],
      },
      [-2.8, 0, 0],
      [5.8, 3.2, 3.2],
    );
    addZone(
      {
        partId: 'rl-output-mirror',
        experimentId: 'ruby-laser',
        label: '半透半反输出耦合镜',
        hint: '调节输出镜反射率 R，观察腔内增益与外部输出功率博弈',
        paramKeys: ['reflectivity'],
      },
      [1.4, 0, 0],
      [1.8, 3.4, 3.4],
    );

    // 07 马吕斯偏振与法拉第磁光旋光
    addZone(
      {
        partId: 'pol-laser',
        experimentId: 'malus-polarization',
        label: '偏振激光光源',
        hint: '调节入射偏振光波长 λ',
        paramKeys: ['wavelength'],
      },
      [-6.8, 0, 0],
      [2.8, 2.4, 2.4],
    );
    addZone(
      {
        partId: 'pol-faraday-coil',
        experimentId: 'malus-polarization',
        label: '法拉第磁光电磁铁线圈',
        hint: '调节轴向磁场强度 B，实时扭转光偏振面',
        paramKeys: ['magneticField'],
      },
      [-0.4, 0, 0],
      [3.6, 2.6, 2.6],
    );
    addZone(
      {
        partId: 'pol-analyzer',
        experimentId: 'malus-polarization',
        label: '可旋转 3D 检偏器',
        hint: '旋转检偏器转角 θ，验证 cos²θ 偏振消光',
        paramKeys: ['analyzerAngle'],
      },
      [3.2, 0, 0],
      [1.8, 3.6, 3.6],
    );

    // 08 玻尔原子能级跃迁与黑体光谱
    addZone(
      {
        partId: 'bohr-outer-orbit',
        experimentId: 'bohr-quantum',
        label: '3D 量子驻波电子轨道',
        hint: '切换电子跃迁始态 n₂ 与终态 n₁，改变驻波波腹与发射波长',
        paramKeys: ['upperLevel', 'lowerLevel'],
      },
      [0, 0, 0],
      [7.6, 5.2, 5.6],
    );
    addZone(
      {
        partId: 'bohr-spectrum-screen',
        experimentId: 'bohr-quantum',
        label: '全息黑体连续光谱带',
        hint: '调节黑体参考温度 T，改变恒星核色温与维恩峰值',
        paramKeys: ['temperature'],
      },
      [0, -2.85, 2.2],
      [11.0, 2.0, 1.4],
    );

    // 09 单光束激光光镊与阿秒脉冲
    addZone(
      {
        partId: 'tw-objective',
        experimentId: 'optical-tweezers',
        label: '高 NA 聚焦物镜与激光阱',
        hint: '调节捕获激光功率 P，控制微粒光学梯度力稳定性',
        paramKeys: ['laserPower'],
      },
      [0, 3.2, 0],
      [3.4, 2.4, 3.4],
    );
    addZone(
      {
        partId: 'tw-particle',
        experimentId: 'optical-tweezers',
        label: '悬浮捕获介电微球',
        hint: '调节光阱焦点横向位置 x，非接触拖拽微粒',
        paramKeys: ['trapOffset'],
      },
      [0, 0, 0],
      [3.2, 2.6, 3.2],
    );
    addZone(
      {
        partId: 'tw-atto-wave',
        experimentId: 'optical-tweezers',
        label: '阿秒超快光脉冲包络',
        hint: '调节脉冲宽度 τ（100~900 as），观察时频测不准压缩',
        paramKeys: ['pulseDuration'],
      },
      [0, -2.2, 2.4],
      [9.0, 2.4, 1.8],
    );

    // 10 墨子小孔 / 沈括凹镜 / 透镜几何成像
    addZone(
      {
        partId: 'geo-object',
        experimentId: 'geometric-lens',
        label: '光学导轨发光物体',
        hint: '调节物距 u，跨越焦距观察倒立实像与正立虚像翻转',
        paramKeys: ['objectDistance'],
      },
      [-4.0, 0.8, 0],
      [3.8, 3.6, 2.6],
    );
    addZone(
      {
        partId: 'geo-lens',
        experimentId: 'geometric-lens',
        label: '晶体凸透镜与可变光阑',
        hint: '调节透镜焦距 f 与光阑孔径 D',
        paramKeys: ['focalLength', 'aperture'],
      },
      [0, 0, 0],
      [2.2, 4.8, 4.8],
    );
  }

  public getActiveHitMeshes(): THREE.Mesh[] {
    if (!this.activeId || !this.root.visible) return [];
    return this.hitMeshesByExp.get(this.activeId) ?? [];
  }

  public setHoveredPart(partId: string | null) {
    this.hoveredPartId = partId;
    if (!partId) {
      this.hoverHaloMesh.visible = false;
      return;
    }
    const mesh = this.hitMeshByPartId.get(partId);
    if (!mesh) {
      this.hoverHaloMesh.visible = false;
      return;
    }
    const size = (mesh.userData.boxSize as [number, number, number]) || [2, 2, 2];
    this.hoverHaloMesh.position.copy(mesh.position);
    this.hoverHaloMesh.scale.set(size[0] * 1.04, size[1] * 1.04, size[2] * 1.04);
    this.hoverHaloMesh.visible = true;
  }

  private registerLab(id: LabExperimentId, group: THREE.Group) {
    group.visible = false;
    this.labGroups.set(id, group);
    this.root.add(group);
  }

  /** Aligns a unit-height (length=1 along +Y) cylinder mesh cleanly from point A to point B */
  private positionBeamBetween(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius: number) {
    _vDir.subVectors(b, a);
    const len = _vDir.length();
    if (len < 0.0001) {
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

  /** Restrained Zeiss darkroom beam cylinder (NormalBlending by default to prevent whiteout) */
  private makeBeamCylinder(
    color: THREE.ColorRepresentation,
    opacity: number,
    additive = false,
  ): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, false);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });
    return new THREE.Mesh(geo, mat);
  }

  /** Low-reflectance AR-coated optical glass material — strictly immune to studio specular whiteout */
  private makeOpticalGlassMaterial(
    tint: THREE.ColorRepresentation = '#8FB7E8',
    opacity = 0.14,
  ): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: tint,
      emissive: '#10243E',
      emissiveIntensity: 0.16,
      roughness: 0.42,
      metalness: 0.02,
      envMapIntensity: 0.06,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  /** Precision brushed Thorlabs-grade dark slate anodized aluminum mount material */
  private makeAnodizedBlackMaterial(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: '#283244',
      emissive: '#060911',
      emissiveIntensity: 0.15,
      roughness: 0.42,
      metalness: 0.66,
      envMapIntensity: 0.95,
    });
  }

  /** Satin machined champagne-brass instrument trim & micrometer material */
  private makeSatinBrassMaterial(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: '#D8B675',
      roughness: 0.32,
      metalness: 0.82,
      envMapIntensity: 1.0,
    });
  }

  /** Procedural brushed titanium-gray optical breadboard texture with precision M6 threaded holes */
  private createBreadboardTexture(): THREE.CanvasTexture {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Deep titanium-gray brushed metallic base gradient
    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#1D2533');
    baseGrad.addColorStop(0.5, '#253042');
    baseGrad.addColorStop(1, '#1A2230');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Fine brushed metal horizontal grain streaks
    for (let y = 0; y < h; y += 2) {
      const alpha = 0.02 + ((y * 17) % 7) * 0.004;
      ctx.fillStyle = y % 4 === 0 ? `rgba(215, 228, 248, ${alpha})` : `rgba(8, 12, 22, ${alpha})`;
      ctx.fillRect(0, y, w, 1);
    }

    // Precision engraved metric grid lines
    const cols = 16;
    const rows = 8;
    const stepX = w / cols;
    const stepY = h / rows;

    ctx.strokeStyle = 'rgba(182, 206, 238, 0.11)';
    ctx.lineWidth = 1;
    for (let c = 1; c < cols; c++) {
      const x = Math.round(c * stepX) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = Math.round(r * stepY) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Machined M6 countersunk threaded mounting hole array at every grid intersection
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const cx = (c + 0.5) * stepX;
        const cy = (r + 0.5) * stepY;
        if (cx > w - 10 || cy > h - 10) continue;

        // Subtle machined countersink chamfer highlight
        ctx.beginPath();
        ctx.arc(cx, cy, 7.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(180, 202, 232, 0.16)';
        ctx.fill();

        // Dark recessed threaded bore
        ctx.beginPath();
        ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = '#0B1019';
        ctx.fill();

        // Inner thread ring glint
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(148, 174, 210, 0.22)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Perimeter machined channel inset line
    ctx.strokeStyle = 'rgba(245, 211, 142, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private buildOpticalBench(): THREE.Group {
    const g = new THREE.Group();

    this.breadboardTex = this.createBreadboardTexture();

    const slabGeo = new THREE.BoxGeometry(20.8, 0.46, 11.4);
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#2A3446',
      roughness: 0.4,
      metalness: 0.72,
      envMapIntensity: 0.95,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: this.breadboardTex,
      color: '#CBD8EA',
      roughness: 0.48,
      metalness: 0.56,
      envMapIntensity: 0.82,
    });
    // BoxGeometry face order: +X, -X, +Y (top), -Y (bottom), +Z, -Z
    const slab = new THREE.Mesh(slabGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    slab.position.set(0, -4.35, 0);
    g.add(slab);

    // Crisp dual champagne-gold / cool-silver beveled edge highlights
    const trim = new THREE.LineSegments(
      new THREE.EdgesGeometry(slabGeo),
      new THREE.LineBasicMaterial({
        color: '#E8CC90',
        transparent: true,
        opacity: 0.44,
      }),
    );
    trim.position.copy(slab.position);
    g.add(trim);

    // Subtle lower vibration-isolation plinth rail beneath the breadboard
    const plinthGeo = new THREE.BoxGeometry(19.6, 0.22, 10.2);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#161D2A',
      roughness: 0.55,
      metalness: 0.58,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(0, -4.69, 0);
    g.add(plinth);

    return g;
  }

  // ============================================================================
  // LAB 1: NEWTON EQUILATERAL PRISM DISPERSION (Pure 7-Color NormalBlending + Frosted Screen)
  // ============================================================================
  private buildNewtonPrismLab() {
    const g = new THREE.Group();
    const prismCenterX = -1.7;
    const R = 3.55;

    const shape = new THREE.Shape();
    const topX = 0;
    const topY = R;
    const blX = -R * Math.sin(Math.PI / 3);
    const blY = -R * 0.5;
    const brX = R * Math.sin(Math.PI / 3);
    const brY = -R * 0.5;
    shape.moveTo(topX, topY);
    shape.lineTo(blX, blY);
    shape.lineTo(brX, brY);
    shape.closePath();

    const prismGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 2.7,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    prismGeo.translate(prismCenterX, 0, -1.35);

    // Crystal-clear cool flint optical glass (zero opaque white slab!)
    const prismMesh = new THREE.Mesh(prismGeo, this.makeOpticalGlassMaterial('#86B1E6', 0.14));
    prismMesh.renderOrder = 3;
    g.add(prismMesh);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(prismGeo, 18),
      new THREE.LineBasicMaterial({
        color: '#C8E0FA',
        transparent: true,
        opacity: 0.68,
      }),
    );
    g.add(edges);

    // Precision matte-black optical rotary pedestal + satin brass vernier ring
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    const stagePlate = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 0.24, 32), mountMat);
    stagePlate.position.set(prismCenterX, -1.94, 0);
    g.add(stagePlate);

    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.045, 12, 48), brassMat);
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.set(prismCenterX, -1.84, 0);
    g.add(brassRing);

    const basePost = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.58, 2.15, 24), mountMat);
    basePost.position.set(prismCenterX, -3.08, 0);
    g.add(basePost);

    // Subtle dashed surface normals at entry face AND exit face
    const dashedMat = new THREE.LineDashedMaterial({
      color: '#F5D38E',
      dashSize: 0.22,
      gapSize: 0.16,
      transparent: true,
      opacity: 0.38,
    });

    const entryNormGeo = new THREE.BufferGeometry();
    entryNormGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    this.prismEntryNormalLine = new THREE.Line(entryNormGeo, dashedMat);
    g.add(this.prismEntryNormalLine);

    const exitNormGeo = new THREE.BufferGeometry();
    exitNormGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    this.prismExitNormalLine = new THREE.Line(exitNormGeo, dashedMat.clone());
    g.add(this.prismExitNormalLine);

    // Pure neutral-white incident beam (NormalBlending, no yellow tint, no gaudy beads)
    this.prismIncidentCore = this.makeBeamCylinder('#F4F7FC', 0.88, false);
    this.prismIncidentSheath = this.makeBeamCylinder('#CFE0F5', 0.16, false);
    g.add(this.prismIncidentCore, this.prismIncidentSheath);

    // Subtle translucent NormalBlending spectral fan connecting the 7 rays
    const quadCount = PRISM_SEVEN_SPECTRUM.length - 1;
    this.prismFanGeo = new THREE.BufferGeometry();
    this.prismFanGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(quadCount * 6 * 3), 3),
    );
    this.prismFanGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(quadCount * 6 * 3), 3),
    );
    const fanMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.22,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.prismFanMesh = new THREE.Mesh(this.prismFanGeo, fanMat);
    this.prismFanMesh.renderOrder = 1;
    g.add(this.prismFanMesh);

    // 7 distinct, pure-hue spectral rays (650nm deep red -> 415nm deep violet)
    this.prismRays = PRISM_SEVEN_SPECTRUM.map((spec) => {
      const col = new THREE.Color(spec.hex);
      const innerMesh = this.makeBeamCylinder(col, 0.58, false);
      const outerMesh = this.makeBeamCylinder(col, 0.92, false);
      innerMesh.renderOrder = 2;
      outerMesh.renderOrder = 2;
      g.add(innerMesh, outerMesh);
      return {
        wavelength: spec.wavelength,
        color: col,
        innerMesh,
        outerMesh,
        p0: new THREE.Vector3(),
        p1: new THREE.Vector3(),
        p2: new THREE.Vector3(),
        isTir: false,
      };
    });

    // Dark Frosted Optical Spectrum Receiving Screen at x = +7.1 (comfortably inside left 65% viewport)
    const screenGroup = new THREE.Group();
    screenGroup.position.set(7.1, -0.5, 0);

    const screenBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.8, 3.8), mountMat);
    screenBack.position.set(0.14, 0, 0);
    screenGroup.add(screenBack);

    const screenTrim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.25, 6.82, 3.82)),
      new THREE.LineBasicMaterial({ color: '#8FA2BE', transparent: true, opacity: 0.34 }),
    );
    screenTrim.position.set(0.14, 0, 0);
    screenGroup.add(screenTrim);

    const screenPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.8, 16), mountMat);
    screenPost.position.set(0.14, -3.55, 0);
    screenGroup.add(screenPost);

    this.prismScreenMat = new THREE.ShaderMaterial({
      uniforms: {
        uYRed: { value: 0.6 },
        uYViolet: { value: -1.6 },
        uIntensity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uYRed;
        uniform float uYViolet;
        uniform float uIntensity;
        varying vec2 vUv;

        vec3 spectrumColor(float t) {
          // 7 museum-pure spectral hues: 0.0 = 650nm Deep Red -> 1.0 = 415nm Deep Violet
          vec3 c0 = vec3(0.86, 0.15, 0.15);
          vec3 c1 = vec3(0.95, 0.45, 0.09);
          vec3 c2 = vec3(0.91, 0.70, 0.05);
          vec3 c3 = vec3(0.06, 0.72, 0.50);
          vec3 c4 = vec3(0.03, 0.70, 0.83);
          vec3 c5 = vec3(0.15, 0.39, 0.92);
          vec3 c6 = vec3(0.49, 0.23, 0.92);
          float s = clamp(t, 0.0, 1.0) * 6.0;
          if (s < 1.0) return mix(c0, c1, s);
          if (s < 2.0) return mix(c1, c2, s - 1.0);
          if (s < 3.0) return mix(c2, c3, s - 2.0);
          if (s < 4.0) return mix(c3, c4, s - 3.0);
          if (s < 5.0) return mix(c4, c5, s - 4.0);
          return mix(c5, c6, s - 5.0);
        }

        void main() {
          // Screen local Y spans [-3.2, +3.2] around screen center y = -0.5 -> world Y in [-3.7, +2.7]
          float worldY = -0.5 + (vUv.y - 0.5) * 6.4;
          vec3 baseFrosted = vec3(0.032, 0.042, 0.065);

          float yTop = max(uYRed, uYViolet);
          float yBot = min(uYRed, uYViolet);
          float span = max(0.22, yTop - yBot);

          // Normalized 0 at red (top) -> 1 at violet (bottom)
          float tSpec = (yTop - worldY) / span;

          // Soft vertical edge feathering outside [0, 1]
          float vertMask = smoothstep(-0.14, 0.06, tSpec) * (1.0 - smoothstep(0.94, 1.14, tSpec));
          // Clean horizontal frosted light band (slightly wider in Z)
          float xDist = abs(vUv.x - 0.5) * 2.0;
          float horizMask = smoothstep(0.76, 0.14, xDist);

          vec3 rainbow = spectrumColor(tSpec);
          float strength = vertMask * horizMask * uIntensity * 0.84;

          // Subtle matte frosted grain lines
          float grain = 0.96 + 0.04 * sin(vUv.x * 160.0) * cos(vUv.y * 160.0);
          vec3 col = mix(baseFrosted, rainbow * grain, strength);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });

    const frostedFace = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 6.4), this.prismScreenMat);
    frostedFace.rotation.y = -Math.PI / 2;
    frostedFace.position.set(0.01, 0, 0);
    screenGroup.add(frostedFace);

    g.add(screenGroup);
    this.registerLab('newton-prism', g);
  }

  private updateNewtonPrismLab(params: LabParamValues) {
    const incidentDeg = params.incidentAngle ?? 48;
    const n0 = params.refractiveIndex ?? 1.56;
    const dispersion = params.dispersion ?? 0.075;

    const prismCenterX = -1.7;
    const R = 3.55;
    const topX = prismCenterX;
    const topY = R;
    const blX = prismCenterX - R * Math.sin(Math.PI / 3);
    const blY = -R * 0.5;
    const brX = prismCenterX + R * Math.sin(Math.PI / 3);
    const brY = -R * 0.5;

    const hitX = (topX + blX) * 0.5;
    const hitY = (topY + blY) * 0.5 + 0.2;
    this.prismIncHit.set(hitX, hitY, 0);

    const nLeftX = -Math.sqrt(3) / 2;
    const nLeftY = 0.5;
    const inNormAngle = -Math.PI / 6;

    const incDirAngle = inNormAngle + incidentDeg * DEG_TO_RAD;
    const incLen = 5.6;
    this.prismIncStart.set(
      hitX - Math.cos(incDirAngle) * incLen,
      hitY - Math.sin(incDirAngle) * incLen,
      0,
    );

    this.positionBeamBetween(this.prismIncidentCore, this.prismIncStart, this.prismIncHit, 0.075);
    this.positionBeamBetween(this.prismIncidentSheath, this.prismIncStart, this.prismIncHit, 0.17);

    // Update dashed left-face normal
    const entryAttr = this.prismEntryNormalLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    entryAttr.setXYZ(0, hitX + nLeftX * 2.1, hitY + nLeftY * 2.1, 0);
    entryAttr.setXYZ(1, hitX - nLeftX * 1.9, hitY - nLeftY * 1.9, 0);
    entryAttr.needsUpdate = true;
    this.prismEntryNormalLine.computeLineDistances();

    const rfDx = brX - topX;
    const rfDy = brY - topY;
    const outNormAngle = Math.PI / 6;
    const nRightX = Math.sqrt(3) / 2;
    const nRightY = 0.5;
    const screenX = 7.08;

    const fanPos = this.prismFanGeo.getAttribute('position') as THREE.BufferAttribute;
    const fanCol = this.prismFanGeo.getAttribute('color') as THREE.BufferAttribute;

    let yRedHit = 0.6;
    let yVioletHit = -1.6;
    let anyTransmitted = false;

    for (let i = 0; i < this.prismRays.length; i++) {
      const ray = this.prismRays[i];
      const nLam = computeCauchyIndex(ray.wavelength, n0, dispersion);
      const solved = solvePrismRay(incidentDeg, nLam, 60);

      const internalAngle = inNormAngle + solved.r1Rad;
      const dx = Math.cos(internalAngle);
      const dy = Math.sin(internalAngle);

      const denom = dx * rfDy - dy * rfDx;
      let tHit = 3.1;
      if (Math.abs(denom) > 1e-5) {
        tHit = ((topX - hitX) * rfDy - (topY - hitY) * rfDx) / denom;
      }
      tHit = THREE.MathUtils.clamp(tHit, 0.35, 6.2);

      ray.p0.set(hitX, hitY, 0);
      ray.p1.set(hitX + dx * tHit, hitY + dy * tHit, 0);
      ray.isTir = solved.totalInternalReflection;

      if (solved.totalInternalReflection) {
        const reflAngle = (-2 * Math.PI) / 3 - internalAngle;
        ray.p2.set(ray.p1.x + Math.cos(reflAngle) * 3.4, ray.p1.y + Math.sin(reflAngle) * 3.4, 0);
      } else {
        anyTransmitted = true;
        const exitAngle = outNormAngle - solved.exitRad;
        const cosE = Math.cos(exitAngle);
        const sinE = Math.sin(exitAngle);
        // Terminate cleanly on the frosted receiving screen at x = 7.08 when heading rightward
        if (cosE > 0.08) {
          const distToScreen = (screenX - ray.p1.x) / cosE;
          const clampedDist = THREE.MathUtils.clamp(distToScreen, 0.5, 11.5);
          ray.p2.set(ray.p1.x + cosE * clampedDist, ray.p1.y + sinE * clampedDist, 0);
        } else {
          ray.p2.set(ray.p1.x + cosE * 5.2, ray.p1.y + sinE * 5.2, 0);
        }
        if (i === 0) yRedHit = ray.p2.y;
        if (i === this.prismRays.length - 1) yVioletHit = ray.p2.y;
      }

      this.positionBeamBetween(ray.innerMesh, ray.p0, ray.p1, 0.036);
      this.positionBeamBetween(ray.outerMesh, ray.p1, ray.p2, 0.052);
    }

    // Update dashed right-face normal anchored at central green ray exit point
    const midRay = this.prismRays[3];
    const exitAttr = this.prismExitNormalLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    exitAttr.setXYZ(0, midRay.p1.x - nRightX * 1.6, midRay.p1.y - nRightY * 1.6, 0);
    exitAttr.setXYZ(1, midRay.p1.x + nRightX * 2.1, midRay.p1.y + nRightY * 2.1, 0);
    exitAttr.needsUpdate = true;
    this.prismExitNormalLine.computeLineDistances();

    // Update frosted screen projected 7-color rainbow band
    this.prismScreenMat.uniforms.uYRed.value = yRedHit;
    this.prismScreenMat.uniforms.uYViolet.value = yVioletHit;
    this.prismScreenMat.uniforms.uIntensity.value = anyTransmitted ? 1.0 : 0.0;

    // Update smooth NormalBlending spectral fan ribbon
    let ptr = 0;
    for (let i = 0; i < this.prismRays.length - 1; i++) {
      const a = this.prismRays[i];
      const b = this.prismRays[i + 1];
      if (a.isTir || b.isTir) {
        for (let k = 0; k < 6; k++) {
          fanPos.setXYZ(ptr, 0, 0, 0);
          fanCol.setXYZ(ptr, 0, 0, 0);
          ptr++;
        }
        continue;
      }
      const verts = [a.p1, b.p1, b.p2, a.p1, b.p2, a.p2];
      const cols = [a.color, b.color, b.color, a.color, b.color, a.color];
      for (let k = 0; k < 6; k++) {
        fanPos.setXYZ(ptr, verts[k].x, verts[k].y, verts[k].z);
        fanCol.setXYZ(ptr, cols[k].r, cols[k].g, cols[k].b);
        ptr++;
      }
    }
    fanPos.needsUpdate = true;
    fanCol.needsUpdate = true;
  }

  // ============================================================================
  // LAB 2: YOUNG'S DOUBLE SLIT (Exact cos² × sinc² Diffraction Envelope)
  // ============================================================================
  private buildDoubleSlitLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // Precision collimated laser housing (left, x = -8.2)
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 2.0, 24), mountMat);
    emitter.rotation.z = Math.PI / 2;
    emitter.position.set(-8.2, 0, 0);
    g.add(emitter);

    const emitterBezel = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.04, 10, 32), brassMat);
    emitterBezel.rotation.y = Math.PI / 2;
    emitterBezel.position.set(-7.2, 0, 0);
    g.add(emitterBezel);

    const emitterStand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 4.1, 16), mountMat);
    emitterStand.position.set(-8.2, -2.05, 0);
    g.add(emitterStand);

    // Smooth collimated monochromatic beam (no harsh vertical sticks!)
    this.dsIncidentCore = this.makeBeamCylinder('#10B981', 0.62, false);
    this.dsIncidentSheath = this.makeBeamCylinder('#10B981', 0.16, false);
    g.add(this.dsIncidentCore, this.dsIncidentSheath);

    // Precision double-slit aperture barrier at x = -3.4
    this.dsTopWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 3.8), mountMat);
    this.dsMidWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.0, 3.8), mountMat);
    this.dsBotWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 3.8), mountMat);
    this.dsTopWall.position.set(-3.4, 2.5, 0);
    this.dsMidWall.position.set(-3.4, 0, 0);
    this.dsBotWall.position.set(-3.4, -2.5, 0);
    g.add(this.dsTopWall, this.dsMidWall, this.dsBotWall);

    // Subtle glowing slit aperture lines (clean, restrained)
    const slitGeo = new THREE.BoxGeometry(0.06, 0.16, 3.2);
    const slitMatA = new THREE.MeshBasicMaterial({
      color: '#10B981',
      transparent: true,
      opacity: 0.72,
    });
    this.dsSlitEdgeA = new THREE.Mesh(slitGeo, slitMatA);
    this.dsSlitEdgeB = new THREE.Mesh(slitGeo, slitMatA.clone());
    g.add(this.dsSlitEdgeA, this.dsSlitEdgeB);

    // Restrained, translucent Huygens wavefront arcs (confined well within screen height!)
    const arcGeo = new THREE.RingGeometry(0.96, 1.0, 48, 1, -Math.PI * 0.32, Math.PI * 0.64);
    for (let i = 0; i < 6; i++) {
      const matA = new THREE.MeshBasicMaterial({
        color: '#10B981',
        transparent: true,
        opacity: 0.22,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mA = new THREE.Mesh(arcGeo, matA);
      mA.userData.phase = i / 6;
      g.add(mA);
      this.dsWavesA.push(mA);

      const mB = new THREE.Mesh(arcGeo, matA.clone());
      mB.userData.phase = i / 6;
      g.add(mB);
      this.dsWavesB.push(mB);
    }

    // Movable 3D Observation Screen with exact cos² × sinc² diffraction envelope shader
    this.dsScreenGroup = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.8, 4.6), mountMat);
    frame.position.set(0.16, 0, 0);
    this.dsScreenGroup.add(frame);

    const frameEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.25, 6.82, 4.62)),
      new THREE.LineBasicMaterial({ color: '#8FA2BE', transparent: true, opacity: 0.32 }),
    );
    frameEdge.position.set(0.16, 0, 0);
    this.dsScreenGroup.add(frameEdge);

    const screenStand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 0.85, 16), mountMat);
    screenStand.position.set(0.16, -3.72, 0);
    this.dsScreenGroup.add(screenStand);

    this.dsScreenMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#10B981') },
        uFringeSpacing: { value: 2.5 },
        uSlitRatio: { value: 0.22 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uFringeSpacing;
        uniform float uSlitRatio;
        varying vec2 vUv;

        void main() {
          // Physical vertical screen coordinate y in mm across 22 mm detector viewport
          float yMm = (vUv.y - 0.5) * 22.0;
          // Double-slit interference term: cos²(π d y / (λ L)) = cos²(π y / Δx)
          float alpha = 3.14159265 * yMm / max(0.35, uFringeSpacing);
          float c = cos(alpha);
          float interference = c * c;

          // Exact single-slit diffraction envelope: sinc²(π a y / (λ L)) where a = uSlitRatio * d
          float beta = alpha * uSlitRatio;
          float sinc = abs(beta) < 0.001 ? 1.0 : sin(beta) / beta;
          float envelope = sinc * sinc;

          // Smooth horizontal Gaussian beam spot distribution
          float xDist = (vUv.x - 0.5) * 2.0;
          float horiz = exp(-xDist * xDist * 2.8);

          float intensity = interference * envelope * horiz;
          // Calibrated pure monochromatic color (< 0.88 luminance so Bloom never blows out to white!)
          vec3 darkBase = vec3(0.014, 0.018, 0.028);
          vec3 col = mix(darkBase, uColor * 0.92, intensity);
          col += vec3(0.96, 0.98, 1.0) * pow(intensity, 4.0) * 0.16;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });

    const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.4), this.dsScreenMat);
    screenPlane.rotation.y = -Math.PI / 2;
    screenPlane.position.set(0.01, 0, 0);
    this.dsScreenGroup.add(screenPlane);

    // Slender, understated translucent white intensity curve I(y) beside the observation screen
    const curvePts = 140;
    this.dsIntensityPos = new Float32Array(curvePts * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(this.dsIntensityPos, 3));
    this.dsIntensityLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({
        color: '#E5ECF6',
        transparent: true,
        opacity: 0.52,
      }),
    );
    this.dsScreenGroup.add(this.dsIntensityLine);

    g.add(this.dsScreenGroup);
    this.registerLab('double-slit', g);
  }

  private updateDoubleSlitLab(params: LabParamValues, elapsed: number) {
    const metrics = computeLabMetrics('double-slit', params);
    const wavelength = params.wavelength ?? 532;
    const dMm = params.slitSeparation ?? 0.32;
    const lM = params.screenDistance ?? 1.5;
    const fringeMm = metrics.physics.fringeSpacingMm;
    const slitRatio = 0.22;

    _colTmp.set(wavelengthToHex(wavelength));

    const slitHalfY = THREE.MathUtils.mapLinear(dMm, 0.1, 0.8, 0.28, 1.25);
    const slitWidth = 0.2;
    const midHeight = Math.max(0.18, slitHalfY * 2 - slitWidth);
    this.dsMidWall.scale.set(1, midHeight, 1);
    this.dsMidWall.position.set(-3.4, 0, 0);
    this.dsTopWall.position.set(-3.4, slitHalfY + slitWidth * 0.5 + 1.35, 0);
    this.dsBotWall.position.set(-3.4, -(slitHalfY + slitWidth * 0.5 + 1.35), 0);

    this.dsSlitEdgeA.position.set(-3.36, slitHalfY, 0);
    this.dsSlitEdgeB.position.set(-3.36, -slitHalfY, 0);
    (this.dsSlitEdgeA.material as THREE.MeshBasicMaterial).color.copy(_colTmp);
    (this.dsSlitEdgeB.material as THREE.MeshBasicMaterial).color.copy(_colTmp);

    // Compact movable screen X (1.4 .. 7.4) so it stays fully inside left 65% viewport
    const screenX = THREE.MathUtils.mapLinear(lM, 0.5, 2.5, 1.4, 7.4);
    this.dsScreenGroup.position.set(screenX, 0, 0);

    // Smooth collimated incident laser beam
    _vA.set(-7.2, 0, 0);
    _vB.set(-3.5, 0, 0);
    this.positionBeamBetween(this.dsIncidentCore, _vA, _vB, 0.14);
    this.positionBeamBetween(this.dsIncidentSheath, _vA, _vB, 0.42);
    (this.dsIncidentCore.material as THREE.MeshBasicMaterial).color.copy(_colTmp);
    (this.dsIncidentSheath.material as THREE.MeshBasicMaterial).color.copy(_colTmp);

    // Subtle Huygens wavefront arcs naturally decaying before reaching the screen (never clipped at top!)
    const maxArcRad = Math.min(screenX - -3.4 - 0.3, 4.1);
    const waveSpeed = 0.44 * (550 / wavelength);
    for (let i = 0; i < this.dsWavesA.length; i++) {
      const wA = this.dsWavesA[i];
      const wB = this.dsWavesB[i];
      const p = ((wA.userData.phase as number) + elapsed * waveSpeed) % 1;
      const rad = 0.22 + p * maxArcRad;
      // Smooth bell envelope so waves fade out cleanly before the screen & edges
      const op = Math.sin(p * Math.PI) * (1 - p * 0.55) * 0.24;

      wA.position.set(-3.35, slitHalfY, 0);
      wA.scale.setScalar(rad);
      const mA = wA.material as THREE.MeshBasicMaterial;
      mA.color.copy(_colTmp);
      mA.opacity = op;

      wB.position.set(-3.35, -slitHalfY, 0);
      wB.scale.setScalar(rad);
      const mB = wB.material as THREE.MeshBasicMaterial;
      mB.color.copy(_colTmp);
      mB.opacity = op;
    }

    this.dsScreenMat.uniforms.uColor.value.copy(_colTmp);
    this.dsScreenMat.uniforms.uFringeSpacing.value = fringeMm;
    this.dsScreenMat.uniforms.uSlitRatio.value = slitRatio;

    // Exact cos² × sinc² 3D curve mounted neatly alongside the observation screen
    const count = this.dsIntensityPos.length / 3;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const y3d = (t - 0.5) * 6.3;
      const yMm = (t - 0.5) * 22.0;
      const alpha = (Math.PI * yMm) / Math.max(0.35, fringeMm);
      const beta = alpha * slitRatio;
      const sinc = Math.abs(beta) < 0.001 ? 1 : Math.sin(beta) / beta;
      const intensity = Math.pow(Math.cos(alpha), 2) * (sinc * sinc);
      this.dsIntensityPos[i * 3] = -0.14 - intensity * 1.15;
      this.dsIntensityPos[i * 3 + 1] = y3d;
      this.dsIntensityPos[i * 3 + 2] = 2.25;
    }
    (this.dsIntensityLine.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  // ============================================================================
  // LAB 3: EINSTEIN PHOTOELECTRIC EFFECT (Ultra-Clear Tube + Brushed Metal + Micro-Ammeter)
  // ============================================================================
  private buildPhotoelectricLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // Ultra-clear low-glare quartz vacuum chamber (compact x in [-5.8, +5.8])
    const tubeGeo = new THREE.CylinderGeometry(2.85, 2.85, 11.4, 40, 1, true);
    const tube = new THREE.Mesh(tubeGeo, this.makeOpticalGlassMaterial('#92BBE8', 0.11));
    tube.rotation.z = Math.PI / 2;
    tube.renderOrder = 4;
    g.add(tube);

    // Subtle optical silhouette rings around glass tube (clean contour without white patches)
    const rimMat = new THREE.MeshBasicMaterial({
      color: '#B6D6F8',
      transparent: true,
      opacity: 0.38,
    });
    for (const xRing of [-5.65, 0, 5.65]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.86, 0.025, 10, 48), rimMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(xRing, 0, 0);
      g.add(rim);
    }

    // Precision dark-metal vacuum flanges & bench cradles
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.94, 2.94, 0.34, 36), mountMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(side * 5.78, 0, 0);
      g.add(cap);

      const brassCollar = new THREE.Mesh(new THREE.TorusGeometry(2.94, 0.055, 12, 48), brassMat);
      brassCollar.rotation.y = Math.PI / 2;
      brassCollar.position.set(side * 5.62, 0, 0);
      g.add(brassCollar);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 1.45, 16), mountMat);
      post.position.set(side * 4.2, -3.45, 0);
      g.add(post);
    }

    // Compact decorative precision micro-ammeter mounted cleanly on front bench base
    const meterGroup = new THREE.Group();
    meterGroup.position.set(0, -3.55, 2.75);
    meterGroup.rotation.x = -0.35;
    const meterBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 0.42), mountMat);
    const meterBezel = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2.22, 1.17, 0.44)),
      new THREE.LineBasicMaterial({ color: '#C7A76A', transparent: true, opacity: 0.45 }),
    );
    const meterDial = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.85),
      new THREE.MeshBasicMaterial({ color: '#090E18' }),
    );
    meterDial.position.z = 0.22;
    const scaleArc = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.58, 32, 1, Math.PI * 0.2, Math.PI * 0.6),
      new THREE.MeshBasicMaterial({ color: '#C7A76A', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    scaleArc.position.set(0, -0.26, 0.23);
    const needleGeo = new THREE.BoxGeometry(0.03, 0.56, 0.02);
    needleGeo.translate(0, 0.28, 0);
    this.peMeterNeedle = new THREE.Mesh(
      needleGeo,
      new THREE.MeshBasicMaterial({ color: '#38BDF8' }),
    );
    this.peMeterNeedle.position.set(0, -0.26, 0.24);
    meterGroup.add(meterBox, meterBezel, meterDial, scaleArc, this.peMeterNeedle);
    g.add(meterGroup);

    // Authentic Brushed Metal Cathode Target Plate (left inside chamber, x = -3.95)
    this.peCathodeMat = new THREE.MeshStandardMaterial({
      color: '#8F99A8',
      roughness: 0.42,
      metalness: 0.72,
    });
    const cathode = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 2.9), this.peCathodeMat);
    cathode.position.set(-3.95, 0, 0);
    const cathodeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.7, 16), mountMat);
    cathodeStem.rotation.z = Math.PI / 2;
    cathodeStem.position.set(-4.9, 0, 0);
    g.add(cathode, cathodeStem);

    // Collector Anode Ring (right inside chamber, x = +4.05 — fully inside left 65% viewport)
    this.peAnodeRingMat = new THREE.MeshStandardMaterial({
      color: '#C7A76A',
      emissive: '#0B2A3E',
      emissiveIntensity: 0.0,
      roughness: 0.38,
      metalness: 0.76,
    });
    const anodeRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.11, 14, 40), this.peAnodeRingMat);
    anodeRing.rotation.y = Math.PI / 2;
    anodeRing.position.set(4.05, 0, 0);
    const anodeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.65, 16), mountMat);
    anodeStem.rotation.z = Math.PI / 2;
    anodeStem.position.set(4.92, 0, 0);
    g.add(anodeRing, anodeStem);

    // Translucent low-glare incident light beam
    this.peBeamCore = this.makeBeamCylinder('#818CF8', 0.24, false);
    g.add(this.peBeamCore);

    // Discrete soft photon particles streaming diagonally onto cathode
    const pGeo = new THREE.SphereGeometry(0.11, 12, 12);
    for (let i = 0; i < 16; i++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: '#A78BFA',
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(pGeo, pMat);
      g.add(mesh);
      this.pePhotons.push({
        mesh,
        phase: i / 16,
        laneY: ((i % 4) - 1.5) * 0.24,
        laneZ: (((i * 3) % 5) - 2) * 0.16,
      });
    }

    // 32 Crisp Cyan-Blue Photoelectrons (STRICTLY hidden when E <= W0!)
    const eGeo = new THREE.SphereGeometry(0.11, 12, 12);
    const eMat = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
    const streakGeo = new THREE.CylinderGeometry(0.025, 0.008, 0.56, 8);
    streakGeo.rotateZ(Math.PI / 2);
    const streakMat = new THREE.MeshBasicMaterial({
      color: '#0EA5E9',
      transparent: true,
      opacity: 0.58,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(eGeo, eMat);
      const streak = new THREE.Mesh(streakGeo, streakMat);
      mesh.visible = false;
      streak.visible = false;
      g.add(mesh, streak);

      const a = (i * 2.39996) % (Math.PI * 2);
      const r = Math.sqrt((i + 0.5) / 32) * 1.15;
      this.peElectrons.push({
        mesh,
        streak,
        startY: Math.sin(a) * r,
        startZ: Math.cos(a) * r * 0.85,
        spreadY: Math.sin(a + 0.35) * 0.26,
        spreadZ: Math.cos(a + 0.35) * 0.22,
        phase: (i * 0.37) % 1,
        speedJitter: 0.86 + (i % 5) * 0.07,
      });
    }

    this.registerLab('einstein-photoelectric', g);
  }

  private updatePhotoelectricLab(params: LabParamValues, elapsed: number) {
    const metrics = computeLabMetrics('einstein-photoelectric', params);
    const wavelength = params.wavelength ?? 320;
    const workFunction = params.workFunction ?? 2.28;
    const intensity = params.intensity ?? 70;
    const isEmitting = metrics.physics.isEmitting > 0.5;
    const vMaxNorm = metrics.physics.vMaxNorm;

    _colTmp.set(wavelengthToHex(wavelength));
    const intensityFrac = THREE.MathUtils.clamp(intensity / 100, 0.1, 1.0);

    // Authentic muted brushed metallic tints by target element
    if (workFunction <= 2.18) {
      this.peCathodeMat.color.set('#B89C56'); // Cesium brushed gold
    } else if (workFunction <= 2.5) {
      this.peCathodeMat.color.set('#8F99A8'); // Sodium satin silver
    } else if (workFunction <= 4.5) {
      this.peCathodeMat.color.set('#6D7F94'); // Zinc slate steel
    } else {
      this.peCathodeMat.color.set('#9DA4AE'); // Platinum dense silver
    }

    // Translucent diagonal incident light beam hitting cathode
    _vA.set(1.1, 4.4, 2.0);
    _vB.set(-3.78, 0.0, 0.0);
    this.positionBeamBetween(this.peBeamCore, _vA, _vB, 0.26 + intensityFrac * 0.14);
    const beamMat = this.peBeamCore.material as THREE.MeshBasicMaterial;
    beamMat.color.copy(_colTmp);
    beamMat.opacity = 0.12 + intensityFrac * 0.22;

    // Discrete streaming photon spheres
    const activePhotonCount = Math.max(3, Math.round(intensityFrac * this.pePhotons.length));
    for (let i = 0; i < this.pePhotons.length; i++) {
      const p = this.pePhotons[i];
      if (i >= activePhotonCount) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      const u = (elapsed * 0.88 + p.phase) % 1;
      p.mesh.position.lerpVectors(_vA, _vB, u);
      p.mesh.position.y += p.laneY * (1 - u * 0.3);
      p.mesh.position.z += p.laneZ * (1 - u * 0.3);
      const pm = p.mesh.material as THREE.MeshBasicMaterial;
      pm.color.copy(_colTmp);
      pm.opacity = 0.72 + intensityFrac * 0.24;
    }

    // STRICT PHOTOELECTRIC PHYSICS: Zero electrons & zero current when E <= W0!
    const activeElectronCount = isEmitting
      ? Math.max(3, Math.round(intensityFrac * this.peElectrons.length))
      : 0;
    const baseSpeed = 0.32 + vMaxNorm * 0.72;

    for (let i = 0; i < this.peElectrons.length; i++) {
      const e = this.peElectrons[i];
      if (i >= activeElectronCount) {
        e.mesh.visible = false;
        e.streak.visible = false;
        continue;
      }
      e.mesh.visible = true;
      e.streak.visible = true;
      const u = (elapsed * baseSpeed * e.speedJitter + e.phase) % 1;
      const x = THREE.MathUtils.lerp(-3.76, 4.02, u);
      const y = e.startY + e.spreadY * u;
      const z = e.startZ + e.spreadZ * u;
      e.mesh.position.set(x, y, z);
      e.streak.position.set(x - 0.28 * (0.55 + vMaxNorm * 0.45), y, z);
      e.streak.scale.set(0.6 + vMaxNorm * 0.75, 1, 1);
    }

    // Subtle anode response & micro-ammeter needle deflection
    this.peAnodeRingMat.emissiveIntensity = isEmitting ? 0.28 + intensityFrac * 0.45 : 0.0;
    const targetNeedleAngle = isEmitting
      ? THREE.MathUtils.lerp(0.62, -0.62, intensityFrac * 0.88)
      : 0.65;
    this.peMeterNeedle.rotation.z = THREE.MathUtils.lerp(
      this.peMeterNeedle.rotation.z,
      targetNeedleAngle,
      0.14,
    );
  }

  // ============================================================================
  // LAB 4: MICHELSON INTERFEROMETER (Crisp Unblown Haidinger Rings + Compensator Plate)
  // ============================================================================
  private buildMichelsonLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();
    const mirrorFaceMat = new THREE.MeshStandardMaterial({
      color: '#9EB2C8',
      roughness: 0.16,
      metalness: 0.84,
    });

    // Collimated Laser Source (left, x = -7.2)
    const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 2.0, 20), mountMat);
    laser.rotation.z = Math.PI / 2;
    laser.position.set(-7.2, 0, 0);
    g.add(laser);

    const laserPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 4.1, 16), mountMat);
    laserPost.position.set(-7.2, -2.05, 0);
    g.add(laserPost);

    // Central 45° Semi-Silvered Beam Splitter at (0, 0, 0)
    const splitterGeo = new THREE.BoxGeometry(0.14, 3.0, 3.0);
    const splitter = new THREE.Mesh(splitterGeo, this.makeOpticalGlassMaterial('#9BC4F0', 0.18));
    splitter.rotation.y = Math.PI / 4;
    splitter.renderOrder = 3;
    g.add(splitter);

    const splitterEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(splitterGeo),
      new THREE.LineBasicMaterial({ color: '#C7A76A', transparent: true, opacity: 0.55 }),
    );
    splitterEdge.rotation.y = Math.PI / 4;
    g.add(splitterEdge);

    const centerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 2.6, 16), mountMat);
    centerPost.position.set(0, -2.85, 0);
    g.add(centerPost);

    // Parallel Glass Compensator Plate (补偿板) in arm 2 at (1.55, 0, 0), 45° parallel to splitter!
    const compGeo = new THREE.BoxGeometry(0.12, 2.6, 2.6);
    const comp = new THREE.Mesh(compGeo, this.makeOpticalGlassMaterial('#9BC4F0', 0.14));
    comp.position.set(1.55, 0, 0);
    comp.rotation.y = Math.PI / 4;
    comp.renderOrder = 3;
    g.add(comp);

    const compEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(compGeo),
      new THREE.LineBasicMaterial({ color: '#9BC4F0', transparent: true, opacity: 0.42 }),
    );
    compEdge.position.set(1.55, 0, 0);
    compEdge.rotation.y = Math.PI / 4;
    g.add(compEdge);

    const compPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 2.8, 16), mountMat);
    compPost.position.set(1.55, -2.75, 0);
    g.add(compPost);

    // Fixed Mirror M1 (back arm, z = -4.6)
    const m1Group = new THREE.Group();
    m1Group.position.set(0, 0, -4.6);
    const m1Face = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.7, 0.18), mirrorFaceMat);
    const m1Back = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.9, 0.24), mountMat);
    m1Back.position.z = -0.18;
    const m1Post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 2.75, 16), mountMat);
    m1Post.position.set(0, -2.75, -0.18);
    m1Group.add(m1Face, m1Back, m1Post);
    g.add(m1Group);

    // Precision Micrometer Rail & Movable Mirror M2 (right arm, x = 4.6 .. 6.5)
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.32, 1.25), mountMat);
    rail.position.set(5.6, -3.95, 0);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.8, 12), brassMat);
    screw.rotation.z = Math.PI / 2;
    screw.position.set(5.6, -3.72, 0);
    g.add(rail, screw);

    this.miMovableMirrorGroup = new THREE.Group();
    const m2Face = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 2.7), mirrorFaceMat);
    const m2Back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.9, 2.9), mountMat);
    m2Back.position.x = 0.18;
    const m2Knob = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 16), brassMat);
    m2Knob.rotation.z = Math.PI / 2;
    m2Knob.position.set(0.5, 0, 0);
    const m2Post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 2.65, 16), mountMat);
    m2Post.position.set(0.18, -2.7, 0);
    this.miMovableMirrorGroup.add(m2Face, m2Back, m2Knob, m2Post);
    this.miMovableMirrorGroup.position.set(5.1, 0, 0);
    g.add(this.miMovableMirrorGroup);

    // Concentric Haidinger Equal-Inclination Ring Detector (front arm, z = +4.6)
    const detGroup = new THREE.Group();
    detGroup.position.set(0, 0, 4.6);
    const detHousing = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 0.28, 48), mountMat);
    detHousing.rotation.x = Math.PI / 2;
    detHousing.position.z = 0.16;
    const detRim = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.06, 12, 48), brassMat);
    const detPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 2.1, 16), mountMat);
    detPost.position.set(0, -3.08, 0.16);
    detGroup.add(detHousing, detRim, detPost);

    // Calibrated zero-overexposure Haidinger rings: jet-black dark fringes & pure monochromatic bright rings
    this.miScreenMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#F5B841') },
        uPhase: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uPhase;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 > 1.0) discard;

          // Exact Haidinger concentric rings: at center (r2=0), intensity = cos²(Δφ/2)
          float arg = r2 * 18.0 - uPhase * 0.5;
          float c = cos(arg);
          float ring = c * c;
          // Crisp dark troughs -> deep pure black; bright crests -> pure color strictly below Bloom threshold
          float vignette = 1.0 - r2 * 0.22;
          float intensity = ring * vignette;

          vec3 pureBlack = vec3(0.008, 0.010, 0.015);
          vec3 col = mix(pureBlack, uColor * 0.84, intensity);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });

    const detFaceBack = new THREE.Mesh(new THREE.CircleGeometry(1.98, 64), this.miScreenMat);
    detFaceBack.position.z = -0.01;
    const detFaceFront = new THREE.Mesh(new THREE.CircleGeometry(1.98, 64), this.miScreenMat);
    detFaceFront.position.z = 0.32;
    detGroup.add(detFaceBack, detFaceFront);
    g.add(detGroup);

    // Fine, crisp coherent arm beams (NormalBlending, zero bead clutter)
    this.miSourceBeam = this.makeBeamCylinder('#F5B841', 0.84, false);
    this.miArm1Beam = this.makeBeamCylinder('#F5B841', 0.68, false);
    this.miArm2Beam = this.makeBeamCylinder('#F5B841', 0.68, false);
    this.miDetectBeam = this.makeBeamCylinder('#F5B841', 0.82, false);
    g.add(this.miSourceBeam, this.miArm1Beam, this.miArm2Beam, this.miDetectBeam);

    this.registerLab('michelson-interferometer', g);
  }

  private updateMichelsonLab(params: LabParamValues) {
    const metrics = computeLabMetrics('michelson-interferometer', params);
    const mirrorShift = params.mirrorShift ?? 440;
    const wavelength = params.wavelength ?? 589;
    const phaseRad = metrics.physics.phaseRad;

    _colTmp.set(wavelengthToHex(wavelength));

    const m2X = THREE.MathUtils.mapLinear(mirrorShift, 0, 2000, 4.6, 6.5);
    this.miMovableMirrorGroup.position.set(m2X, 0, 0);

    const origin = _vA.set(0, 0, 0);
    this.positionBeamBetween(this.miSourceBeam, _vB.set(-6.2, 0, 0), origin, 0.058);
    this.positionBeamBetween(this.miArm1Beam, origin, _vB.set(0, 0, -4.52), 0.05);
    this.positionBeamBetween(this.miArm2Beam, origin, _vB.set(m2X - 0.1, 0, 0), 0.05);
    this.positionBeamBetween(this.miDetectBeam, origin, _vB.set(0, 0, 4.55), 0.06);

    for (const bm of [this.miSourceBeam, this.miArm1Beam, this.miArm2Beam, this.miDetectBeam]) {
      (bm.material as THREE.MeshBasicMaterial).color.copy(_colTmp);
    }

    this.miScreenMat.uniforms.uColor.value.copy(_colTmp);
    this.miScreenMat.uniforms.uPhase.value = phaseRad;
  }

  // ============================================================================
  // LAB 5: OPTICAL FIBER TIR (100% Exact Two-Interface Snell Raytracing)
  // ============================================================================
  private buildFiberOpticLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // Compact coaxial fiber spanning x in [-6.4, +6.4] (fits comfortably in left 65% viewport)
    const fiberLen = 12.8;
    const coreRadius = 1.35;
    const cladRadius = 2.15;

    // Inner high-index silica core (ultra-clean low-glare glass)
    this.fibCoreMat = this.makeOpticalGlassMaterial('#38BDF8', 0.1);
    const coreCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(coreRadius, coreRadius, fiberLen, 40, 1, true),
      this.fibCoreMat,
    );
    coreCyl.rotation.z = Math.PI / 2;
    coreCyl.renderOrder = 2;
    g.add(coreCyl);

    // Outer low-index cladding glass sleeve (zero white specular patch!)
    const cladCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(cladRadius, cladRadius, fiberLen, 40, 1, true),
      this.makeOpticalGlassMaterial('#94A3B8', 0.07),
    );
    cladCyl.rotation.z = Math.PI / 2;
    cladCyl.renderOrder = 3;
    g.add(cladCyl);

    // Subtle top/bottom coaxial boundary silhouette lines so core vs cladding is unmistakably legible
    const outlinePts: number[] = [];
    for (const sign of [-1, 1]) {
      outlinePts.push(-fiberLen * 0.5, sign * coreRadius, 0, fiberLen * 0.5, sign * coreRadius, 0);
    }
    const coreOutlineGeo = new THREE.BufferGeometry();
    coreOutlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(outlinePts, 3));
    g.add(
      new THREE.LineSegments(
        coreOutlineGeo,
        new THREE.LineBasicMaterial({ color: '#56CCF2', transparent: true, opacity: 0.56 }),
      ),
    );

    const cladOutlinePts: number[] = [];
    for (const sign of [-1, 1]) {
      cladOutlinePts.push(-fiberLen * 0.5, sign * cladRadius, 0, fiberLen * 0.5, sign * cladRadius, 0);
    }
    const cladOutlineGeo = new THREE.BufferGeometry();
    cladOutlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(cladOutlinePts, 3));
    g.add(
      new THREE.LineSegments(
        cladOutlineGeo,
        new THREE.LineBasicMaterial({ color: '#B4C6DC', transparent: true, opacity: 0.44 }),
      ),
    );

    // Subtle dashed horizontal optical axis at the air-to-core entry end-face
    const axisGeo = new THREE.BufferGeometry();
    axisGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-9.2, 0, 0, -4.4, 0, 0], 3),
    );
    const axisLine = new THREE.Line(
      axisGeo,
      new THREE.LineDashedMaterial({
        color: '#F5D38E',
        dashSize: 0.22,
        gapSize: 0.16,
        transparent: true,
        opacity: 0.36,
      }),
    );
    axisLine.computeLineDistances();
    g.add(axisLine);

    // End ferrules, core rings, and matte-black V-block supports
    for (const side of [-1, 1]) {
      const ferrule = new THREE.Mesh(new THREE.TorusGeometry(cladRadius, 0.065, 12, 48), brassMat);
      ferrule.rotation.y = Math.PI / 2;
      ferrule.position.set(side * (fiberLen * 0.5), 0, 0);
      g.add(ferrule);

      const coreRing = new THREE.Mesh(
        new THREE.TorusGeometry(coreRadius, 0.032, 10, 48),
        new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.55 }),
      );
      coreRing.rotation.y = Math.PI / 2;
      coreRing.position.set(side * (fiberLen * 0.5), 0, 0);
      g.add(coreRing);

      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 1.95, 16), mountMat);
      stand.position.set(side * 4.8, -3.15, 0);
      g.add(stand);
    }

    // Air entry & exit beams (NormalBlending, razor-sharp)
    this.fibEntryBeam = this.makeBeamCylinder('#22D3EE', 0.9, false);
    this.fibExitBeam = this.makeBeamCylinder('#22D3EE', 0.86, false);
    g.add(this.fibEntryBeam, this.fibExitBeam);

    // Up to 8 internal core bounce segments + crisp contact dots + Snell cladding leakage beams
    const dotGeo = new THREE.SphereGeometry(0.1, 12, 12);
    for (let i = 0; i < 8; i++) {
      const coreBeam = this.makeBeamCylinder('#22D3EE', 0.9, false);
      const bounceDot = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({ color: '#E0F2FE', transparent: true, opacity: 0.85 }),
      );
      const leakBeam = this.makeBeamCylinder('#F97316', 0.88, false);
      leakBeam.visible = false;
      g.add(coreBeam, bounceDot, leakBeam);
      this.fibSegments.push({ coreBeam, bounceDot, leakBeam });
    }

    // Subtle guided light pulses inside the core when TIR is active
    const pulseGeo = new THREE.SphereGeometry(0.085, 10, 10);
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(
        pulseGeo,
        new THREE.MeshBasicMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.85 }),
      );
      g.add(mesh);
      this.fibPhotons.push({ mesh, phase: i / 6 });
    }

    for (let i = 0; i < 10; i++) {
      this.fibPathPts.push(new THREE.Vector3());
    }

    this.registerLab('fiber-optic', g);
  }

  private updateFiberOpticLab(params: LabParamValues, elapsed: number) {
    const metrics = computeLabMetrics('fiber-optic', params);
    const entryAngleDeg = metrics.physics.entryAngle;
    const thetaTDeg = metrics.physics.thetaTDeg;
    const isTir = metrics.physics.isTir > 0.5;
    const cladRefractedDeg = metrics.physics.cladRefractedDeg;

    const fiberHalfLen = 6.4;
    const coreRadius = 1.35;

    const entryRad = entryAngleDeg * DEG_TO_RAD;
    const thetaTRad = thetaTDeg * DEG_TO_RAD;

    // 1. Air incident ray hitting the center of the left fiber end-face (-6.4, 0, 0) at exact angle θ_in
    const entryLen = 3.1;
    _vA.set(-fiberHalfLen - Math.cos(entryRad) * entryLen, -Math.sin(entryRad) * entryLen, 0);
    _vB.set(-fiberHalfLen, 0, 0);
    this.positionBeamBetween(this.fibEntryBeam, _vA, _vB, 0.062);
    (this.fibEntryBeam.material as THREE.MeshBasicMaterial).color.set('#22D3EE');

    // 2. Trace exact refracted ray inside the core at angle θ_t = arcsin(sin(θ_in) / n1)
    let x = -fiberHalfLen;
    let y = 0;
    let dirY = 1;
    let ptCount = 0;
    this.fibPathPts[ptCount++].set(x, y, 0);

    const maxSegs = this.fibSegments.length;
    let segIdx = 0;
    let exitPointY = 0;
    let exitDirY = 1;
    let reachedExitFace = false;

    const tanT = Math.tan(thetaTRad);

    if (tanT < 1e-4) {
      // Axial ray (θ_in = 0°): propagates straight down the fiber centerline with zero wall bounces!
      const seg = this.fibSegments[0];
      const pStart = this.fibPathPts[0];
      const pEnd = this.fibPathPts[1];
      pEnd.set(fiberHalfLen, 0, 0);
      this.positionBeamBetween(seg.coreBeam, pStart, pEnd, 0.065);
      const bm = seg.coreBeam.material as THREE.MeshBasicMaterial;
      bm.color.set('#22D3EE');
      bm.opacity = 0.92;
      seg.bounceDot.visible = false;
      seg.leakBeam.visible = false;
      segIdx = 1;
      ptCount = 2;
      exitPointY = 0;
      reachedExitFace = true;
    } else {
      while (segIdx < maxSegs && x < fiberHalfLen - 0.02) {
        const targetY = dirY > 0 ? coreRadius : -coreRadius;
        const distY = Math.abs(targetY - y);
        const stepX = distY / tanT;
        let nextX = x + stepX;
        let nextY = targetY;
        let hitWall = true;

        if (nextX >= fiberHalfLen) {
          const frac = (fiberHalfLen - x) / Math.max(0.0001, stepX);
          nextX = fiberHalfLen;
          nextY = y + (targetY - y) * frac;
          hitWall = false;
          reachedExitFace = true;
          exitPointY = nextY;
          exitDirY = dirY;
        }

        const seg = this.fibSegments[segIdx];
        const pStart = this.fibPathPts[ptCount - 1];
        const pEnd = this.fibPathPts[ptCount];
        pEnd.set(nextX, nextY, 0);

        // Under TIR: lossless pure cyan transmission. Under leakage: steep Fresnel reflection decay!
        const atten = isTir ? Math.max(0.82, 1 - segIdx * 0.02) : Math.pow(0.32, segIdx);

        this.positionBeamBetween(
          seg.coreBeam,
          pStart,
          pEnd,
          isTir ? 0.062 : 0.058 * Math.max(0.35, atten),
        );
        const bmMat = seg.coreBeam.material as THREE.MeshBasicMaterial;
        bmMat.color.set(isTir ? '#22D3EE' : segIdx === 0 ? '#22D3EE' : '#F59E0B');
        bmMat.opacity = isTir ? 0.92 * atten : segIdx === 0 ? 0.9 : 0.65 * atten;

        if (hitWall) {
          seg.bounceDot.visible = atten > 0.08;
          seg.bounceDot.position.copy(pEnd);
          const dm = seg.bounceDot.material as THREE.MeshBasicMaterial;
          dm.color.set(isTir ? '#E0F2FE' : '#FDBA74');
          dm.opacity = (isTir ? 0.85 : 0.78) * Math.max(0.25, atten);

          if (!isTir && segIdx < 3) {
            // Exact Snell refracted beam escaping through the cladding at angle (90° - θ_clad) from axis!
            const leakAxisAngle = Math.max(5, 90 - cladRefractedDeg) * DEG_TO_RAD;
            const leakLen = 2.85 * Math.max(0.5, atten);
            _vA.set(
              pEnd.x + Math.cos(leakAxisAngle) * leakLen,
              pEnd.y + dirY * Math.sin(leakAxisAngle) * leakLen,
              0,
            );
            this.positionBeamBetween(seg.leakBeam, pEnd, _vA, 0.06 * Math.max(0.5, atten));
            const lm = seg.leakBeam.material as THREE.MeshBasicMaterial;
            lm.color.set('#F97316');
            lm.opacity = 0.88 * Math.max(0.35, atten);
          } else {
            seg.leakBeam.visible = false;
          }
        } else {
          seg.bounceDot.visible = false;
          seg.leakBeam.visible = false;
        }

        ptCount++;
        x = nextX;
        y = nextY;
        dirY = -dirY;
        segIdx++;
      }
    }

    this.fibActiveSegCount = segIdx;
    for (let k = segIdx; k < maxSegs; k++) {
      this.fibSegments[k].coreBeam.visible = false;
      this.fibSegments[k].bounceDot.visible = false;
      this.fibSegments[k].leakBeam.visible = false;
    }

    // 3. Clean exit ray refracting back into air at right end-face when guided under TIR
    if (reachedExitFace && isTir) {
      _vA.set(fiberHalfLen, exitPointY, 0);
      _vB.set(
        fiberHalfLen + Math.cos(entryRad) * 2.4,
        exitPointY + exitDirY * Math.sin(entryRad) * 2.4,
        0,
      );
      this.positionBeamBetween(this.fibExitBeam, _vA, _vB, 0.06);
      (this.fibExitBeam.material as THREE.MeshBasicMaterial).opacity = 0.86;
    } else {
      this.fibExitBeam.visible = false;
    }

    this.fibCoreMat.color.set(isTir ? '#38BDF8' : '#7C624A');

    // Animate subtle light pulses along active guided path
    const totalSegs = Math.max(1, this.fibActiveSegCount);
    for (let i = 0; i < this.fibPhotons.length; i++) {
      const fp = this.fibPhotons[i];
      if (!isTir) {
        fp.mesh.visible = false;
        continue;
      }
      fp.mesh.visible = true;
      const u = (elapsed * 0.48 + fp.phase) % 1;
      const exact = u * totalSegs;
      const idx0 = Math.min(totalSegs - 1, Math.floor(exact));
      const frac = exact - idx0;
      fp.mesh.position.lerpVectors(this.fibPathPts[idx0], this.fibPathPts[idx0 + 1], frac);
    }
  }

  // ============================================================================
  // LAB 6: RUBY LASER RESONANT CAVITY (Restrained Coil + Deep Ruby Rod + Power Meter)
  // ============================================================================
  private buildRubyLaserLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // Crystal-clear deep ruby gain rod centered at x = -2.8, length 7.2
    this.rlRodMat = new THREE.MeshStandardMaterial({
      color: '#BE123C',
      emissive: '#881337',
      emissiveIntensity: 0.16,
      roughness: 0.28,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
    });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 7.2, 32), this.rlRodMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(-2.8, 0, 0);
    g.add(rod);

    // Subtle crystal rod end-ring highlights
    const rodRingMat = new THREE.MeshBasicMaterial({
      color: '#FDA4AF',
      transparent: true,
      opacity: 0.32,
    });
    for (const rx of [-6.4, 0.8]) {
      const rr = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.02, 8, 36), rodRingMat);
      rr.rotation.y = Math.PI / 2;
      rr.position.set(rx, 0, 0);
      g.add(rr);
    }

    // Refined slender helical xenon flashlamp coil (NEVER blows out to white!)
    const helixPts: THREE.Vector3[] = [];
    const turns = 7;
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2;
      const hx = -6.0 + t * 6.4;
      helixPts.push(new THREE.Vector3(hx, Math.cos(angle) * 1.26, Math.sin(angle) * 1.26));
    }
    const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 140, 0.065, 10, false);
    this.rlCoilMat = new THREE.MeshStandardMaterial({
      color: '#A3ACB9',
      emissive: '#E5D3B3',
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.12,
    });
    g.add(new THREE.Mesh(helixGeo, this.rlCoilMat));

    // Left 100% Total Reflector Mirror at x = -7.0
    const m1Mount = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.34, 32), mountMat);
    m1Mount.rotation.z = Math.PI / 2;
    m1Mount.position.set(-7.0, 0, 0);
    const m1Face = new THREE.Mesh(
      new THREE.CylinderGeometry(1.26, 1.26, 0.08, 32),
      new THREE.MeshStandardMaterial({ color: '#B4C4D8', roughness: 0.14, metalness: 0.88 }),
    );
    m1Face.rotation.z = Math.PI / 2;
    m1Face.position.set(-6.8, 0, 0);
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.7, 16), mountMat);
    post1.position.set(-7.0, -2.8, 0);
    g.add(m1Mount, m1Face, post1);

    // Right Semi-Transparent Output Coupler Mirror at x = +1.4
    const m2Frame = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.11, 14, 40), brassMat);
    m2Frame.rotation.y = Math.PI / 2;
    m2Frame.position.set(1.4, 0, 0);
    this.rlOutputMirrorMat = new THREE.MeshStandardMaterial({
      color: '#9FB6D4',
      emissive: '#9F1239',
      emissiveIntensity: 0.05,
      roughness: 0.22,
      metalness: 0.45,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const m2Glass = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.12, 32), this.rlOutputMirrorMat);
    m2Glass.rotation.z = Math.PI / 2;
    m2Glass.position.set(1.4, 0, 0);
    const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.7, 16), mountMat);
    post2.position.set(1.4, -2.8, 0);
    g.add(m2Frame, m2Glass, post2);

    // Precision Black Optical Laser Power Meter Target at x = +7.1 (completely inside left 65% viewport)
    const meterGroup = new THREE.Group();
    meterGroup.position.set(7.1, 0, 0);
    const meterBody = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.62, 0.56, 36), mountMat);
    meterBody.rotation.z = Math.PI / 2;
    meterBody.position.set(0.28, 0, 0);
    const meterRim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.055, 12, 40), brassMat);
    meterRim.rotation.y = Math.PI / 2;
    meterRim.position.set(0.01, 0, 0);
    const absorberDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.38, 40),
      new THREE.MeshStandardMaterial({ color: '#080B12', roughness: 0.9, metalness: 0.1 }),
    );
    absorberDisc.rotation.y = -Math.PI / 2;
    absorberDisc.position.set(-0.01, 0, 0);
    const reticleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.65, 36),
      new THREE.MeshBasicMaterial({ color: '#8FA2BE', transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
    );
    reticleRing.rotation.y = -Math.PI / 2;
    reticleRing.position.set(-0.02, 0, 0);

    this.rlMeterSpotMat = new THREE.MeshBasicMaterial({
      color: '#E11D48',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    this.rlMeterSpotMesh = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32), this.rlMeterSpotMat);
    this.rlMeterSpotMesh.rotation.y = -Math.PI / 2;
    this.rlMeterSpotMesh.position.set(-0.03, 0, 0);

    const meterPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.7, 16), mountMat);
    meterPost.position.set(0.28, -2.8, 0);
    meterGroup.add(meterBody, meterRim, absorberDisc, reticleRing, this.rlMeterSpotMesh, meterPost);
    g.add(meterGroup);

    // Intracavity stimulated emission beam + crisp monochromatic output beam (NormalBlending, pure hue!)
    this.rlCavityBeam = this.makeBeamCylinder('#E11D48', 0.68, false);
    this.rlOutputCore = this.makeBeamCylinder('#E11D48', 0.94, false);
    this.rlOutputSheath = this.makeBeamCylinder('#E11D48', 0.22, false);
    g.add(this.rlCavityBeam, this.rlOutputCore, this.rlOutputSheath);

    // Subtle coherent cavity photon pulses oscillating between mirrors
    const pulseGeo = new THREE.SphereGeometry(0.09, 10, 10);
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(
        pulseGeo,
        new THREE.MeshBasicMaterial({ color: '#FB7185', transparent: true, opacity: 0.0 }),
      );
      g.add(mesh);
      this.rlCavityPulses.push({ mesh, phase: i / 8 });
    }

    // Soft dark-red spontaneous fluorescence micro-particles inside the crystal rod
    const dotGeo = new THREE.SphereGeometry(0.065, 8, 8);
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({ color: '#E11D48', transparent: true, opacity: 0.35 }),
      );
      g.add(mesh);
      this.rlSpontaneousDots.push({
        mesh,
        phase: i * 0.71,
        x: -6.0 + (i / 15) * 6.4,
        y: Math.sin(i * 1.9) * 0.52,
        z: Math.cos(i * 2.3) * 0.52,
      });
    }

    this.registerLab('ruby-laser', g);
  }

  private updateRubyLaserLab(params: LabParamValues, elapsed: number) {
    const metrics = computeLabMetrics('ruby-laser', params);
    const pumpPower = params.pumpPower ?? 74;
    const reflectivity = params.reflectivity ?? 92;
    const wavelength = params.wavelength ?? 694;
    const isLasing = metrics.physics.isLasing > 0.5;
    const excess = metrics.physics.excess;
    const outputPowerMw = metrics.physics.outputPowerMw;

    _colTmp.set(wavelengthToHex(wavelength));
    const pumpFrac = pumpPower / 100;
    const reflFrac = (reflectivity - 50) / 49;

    // Deep crystalline gain rod: always vividly translucent, never overexposed!
    this.rlRodMat.color.copy(_colTmp).multiplyScalar(0.75);
    this.rlRodMat.emissive.copy(_colTmp);
    this.rlRodMat.emissiveIntensity = 0.08 + pumpFrac * 0.24 + (isLasing ? excess * 0.22 : 0);

    // Restrained warm-white helical flashlamp (strictly capped below Bloom threshold!)
    const subtlePulse = 0.93 + 0.07 * Math.sin(elapsed * 8.0);
    this.rlCoilMat.emissiveIntensity = (0.04 + pumpFrac * 0.54) * subtlePulse;

    this.rlOutputMirrorMat.opacity = 0.24 + reflFrac * 0.42;
    this.rlOutputMirrorMat.emissive.copy(_colTmp);
    this.rlOutputMirrorMat.emissiveIntensity = isLasing ? 0.18 + excess * 0.32 : 0.02;

    // Soft spontaneous fluorescence micro-particles inside the rod
    for (const dot of this.rlSpontaneousDots) {
      dot.mesh.visible = pumpPower > 3;
      const driftY = Math.sin(elapsed * 1.8 + dot.phase) * 0.24;
      const driftZ = Math.cos(elapsed * 1.6 + dot.phase) * 0.22;
      dot.mesh.position.set(dot.x, dot.y + driftY, dot.z + driftZ);
      const dm = dot.mesh.material as THREE.MeshBasicMaterial;
      dm.color.copy(_colTmp);
      dm.opacity = pumpFrac * (isLasing ? 0.22 : 0.58);
    }

    // STRICT LASING THRESHOLD (P >= 45%): zero output beam & zero power meter spot below threshold!
    if (!isLasing) {
      this.rlCavityBeam.visible = false;
      this.rlOutputCore.visible = false;
      this.rlOutputSheath.visible = false;
      this.rlMeterSpotMesh.visible = false;
      for (const cp of this.rlCavityPulses) cp.mesh.visible = false;
    } else {
      const powerNorm = THREE.MathUtils.clamp(outputPowerMw / 250, 0.14, 1.0);

      // Intracavity stimulated oscillation beam
      this.positionBeamBetween(
        this.rlCavityBeam,
        _vA.set(-6.75, 0, 0),
        _vB.set(1.36, 0, 0),
        0.055 + excess * 0.045,
      );
      const cavMat = this.rlCavityBeam.material as THREE.MeshBasicMaterial;
      cavMat.color.copy(_colTmp);
      cavMat.opacity = 0.42 + excess * 0.42;

      for (const cp of this.rlCavityPulses) {
        cp.mesh.visible = true;
        const u = (elapsed * (1.2 + excess * 0.7) + cp.phase) % 1;
        const pingPong = 1 - Math.abs(u * 2 - 1);
        cp.mesh.position.set(THREE.MathUtils.lerp(-6.6, 1.25, pingPong), 0, 0);
        const pm = cp.mesh.material as THREE.MeshBasicMaterial;
        pm.color.copy(_colTmp);
        pm.opacity = 0.45 + excess * 0.4;
      }

      // Razor-sharp pure-hue collimated output beam hitting the power meter target at x = +7.07
      _vA.set(1.44, 0, 0);
      _vB.set(7.06, 0, 0);
      this.positionBeamBetween(this.rlOutputCore, _vA, _vB, 0.055 + powerNorm * 0.042);
      this.positionBeamBetween(this.rlOutputSheath, _vA, _vB, 0.15 + powerNorm * 0.12);

      const coreMat = this.rlOutputCore.material as THREE.MeshBasicMaterial;
      const sheathMat = this.rlOutputSheath.material as THREE.MeshBasicMaterial;
      coreMat.color.copy(_colTmp);
      sheathMat.color.copy(_colTmp);
      coreMat.opacity = 0.86 + powerNorm * 0.12;
      sheathMat.opacity = 0.14 + powerNorm * 0.14;

      // Clean illuminated target spot on the black power meter absorber disc
      this.rlMeterSpotMesh.visible = true;
      this.rlMeterSpotMesh.scale.setScalar(0.55 + powerNorm * 0.65);
      this.rlMeterSpotMat.color.copy(_colTmp);
      this.rlMeterSpotMat.opacity = 0.55 + powerNorm * 0.35;
    }
  }

  public update(
    visible: boolean,
    experimentId: LabExperimentId,
    params: LabParamValues,
    elapsed: number,
  ) {
    this.root.visible = visible;
    if (!visible) return;

    if (this.activeId !== experimentId) {
      if (this.activeId) {
        const prev = this.labGroups.get(this.activeId);
        if (prev) prev.visible = false;
      }
      const next = this.labGroups.get(experimentId);
      if (next) next.visible = true;
      this.activeId = experimentId;
    }

    switch (experimentId) {
      case 'newton-prism':
        this.updateNewtonPrismLab(params);
        break;
      case 'double-slit':
        this.updateDoubleSlitLab(params, elapsed);
        if (this.dsScreenHitMesh) {
          this.dsScreenHitMesh.position.x = this.dsScreenGroup.position.x;
        }
        break;
      case 'einstein-photoelectric':
        this.updatePhotoelectricLab(params, elapsed);
        break;
      case 'michelson-interferometer':
        this.updateMichelsonLab(params);
        if (this.miMirrorHitMesh) {
          this.miMirrorHitMesh.position.x = this.miMovableMirrorGroup.position.x;
        }
        break;
      case 'fiber-optic':
        this.updateFiberOpticLab(params, elapsed);
        break;
      case 'ruby-laser':
        this.updateRubyLaserLab(params, elapsed);
        break;
      case 'malus-polarization':
      case 'bohr-quantum':
      case 'optical-tweezers':
      case 'geometric-lens':
        this.extraLabs.update(experimentId, params, elapsed);
        break;
    }

    if (this.hoveredPartId) {
      const target = this.hitMeshByPartId.get(this.hoveredPartId);
      if (target && target.parent?.visible) {
        this.hoverHaloMesh.position.copy(target.position);
        this.hoverHaloMat.opacity = 0.62 + 0.28 * Math.sin(elapsed * 5.2);
        this.hoverHaloMesh.visible = true;
      } else {
        this.hoverHaloMesh.visible = false;
      }
    }
  }

  public dispose() {
    this.breadboardTex?.dispose();
    this.breadboardTex = null;
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
  }
}

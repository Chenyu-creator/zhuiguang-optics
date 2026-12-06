import * as THREE from 'three';
import {
  computeCauchyIndex,
  computeLabMetrics,
  solvePrismRay,
  wavelengthToHex,
  type LabExperimentId,
  type LabParamValues,
} from '../data/opticsLabPresets';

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

export interface LabInteractiveTarget {
  targetId: string;
  expId: LabExperimentId;
  label: string;
  subtitle: string;
  paramKeys: string[];
  mesh: THREE.Object3D;
}

export interface LabPartData {
  partId: string;
  targetId: string;
  experimentId: LabExperimentId;
  expId: LabExperimentId;
  label: string;
  hint: string;
  subtitle: string;
  paramKeys: string[];
}

/**
 * Zeiss-Darkroom Precision 3D Interactive Optics Lab Engine.
 * Houses 6 physically rigorous, low-glare optical bench instruments with zero specular whiteout,
 * calibrated NormalBlending spectral rays, accurate two-interface Snell raytracing,
 * and compact footprints designed to sit cleanly inside the left 65% desktop viewport.
 */
export class OpticsLab3D {
  public readonly root = new THREE.Group();

  private benchGroup: THREE.Group;
  private breadboardTex: THREE.CanvasTexture | null = null;
  private labGroups = new Map<LabExperimentId, THREE.Group>();
  private activeId: LabExperimentId | null = null;

  // Interactive targets for direct Raycaster click-to-tune
  private interactiveTargets: LabInteractiveTarget[] = [];
  private hoverReticleBox!: THREE.LineSegments;

  // 3D CAD Mechanical Exploded View state & golden assembly guide lines
  private explodeTarget = 0;
  private explodeCurrent = 0;
  private lastExplodeElapsed = -1;
  private explodeOffsets = new WeakMap<THREE.Object3D, THREE.Vector3>();
  private explodeApplied = new WeakMap<THREE.Object3D, THREE.Vector3>();
  private opticalEphemera = new Set<THREE.Object3D>();
  private prevVisBeforeExplode = new Map<THREE.Object3D, boolean>();
  private explodeGuideLines!: THREE.LineSegments;
  private explodeGuidePos!: Float32Array;
  private explodeGuideMat!: THREE.LineBasicMaterial;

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
  private peCathodeSpotMesh!: THREE.Mesh;
  private peBeamCore!: THREE.Mesh;
  private pePhotons: { mesh: THREE.Mesh; phase: number; laneY: number; laneZ: number }[] = [];
  private peElectrons: PhotoElectron[] = [];
  private peAnodeRingMat!: THREE.MeshStandardMaterial;
  private peMeterNeedle!: THREE.Mesh;
  private peVoltageKnob!: THREE.Mesh;

  // --- Lab 4: Michelson Interferometer ---
  private miSourceBeam!: THREE.Mesh;
  private miArm1Beam!: THREE.Mesh;
  private miArm2Beam!: THREE.Mesh;
  private miDetectBeam!: THREE.Mesh;
  private miMovableMirrorGroup!: THREE.Group;
  private miMicrometerDrum!: THREE.Mesh;
  private miScreenMat!: THREE.ShaderMaterial;

  // --- Lab 5: Optical Fiber Total Internal Reflection ---
  private fibCoreMat!: THREE.MeshStandardMaterial;
  private fibLauncherGroup!: THREE.Group;
  private fibEntryBeam!: THREE.Mesh;
  private fibExitBeam!: THREE.Mesh;
  private fibSegments: FiberSegmentPair[] = [];
  private fibEvanescentGlows: THREE.Mesh[] = [];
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

  // --- Lab 7: Newton's Rings Interference ---
  private nrLensGroup!: THREE.Group;
  private nrSourceBeam!: THREE.Mesh;
  private nrDownBeam!: THREE.Mesh;
  private nrContactRingsMat!: THREE.ShaderMaterial;
  private nrScreenMat!: THREE.ShaderMaterial;

  // --- Lab 8: Soap Bubble Thin-Film Interference ---
  private sbBubbleMesh!: THREE.Mesh;
  private sbBubbleMat!: THREE.ShaderMaterial;

  // --- Lab 9: Compound Microscope Imaging & Abbe Limit ---
  private cmStageGroup!: THREE.Group;
  private cmSlideSpotMesh!: THREE.Mesh;
  private cmInterImageMesh!: THREE.Mesh;
  private cmScreenMesh!: THREE.Mesh;
  private cmScreenCanvas!: HTMLCanvasElement;
  private cmScreenCtx!: CanvasRenderingContext2D;
  private cmScreenTex!: THREE.CanvasTexture;
  private cmRayLines!: THREE.LineSegments;
  private cmRayGeo!: THREE.BufferGeometry;

  constructor(_sharedFlareTex?: THREE.CanvasTexture) {
    this.root.visible = false;

    this.benchGroup = this.buildOpticalBench();
    this.root.add(this.benchGroup);

    // Precise golden wireframe hover reticle framing the hovered optical component
    const reticleGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const reticleMat = new THREE.LineBasicMaterial({
      color: 0xF5D38E,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.hoverReticleBox = new THREE.LineSegments(reticleGeo, reticleMat);
    this.hoverReticleBox.visible = false;
    this.hoverReticleBox.renderOrder = 999;
    this.root.add(this.hoverReticleBox);

    // Subtle champagne-gold CAD assembly guide lines displayed during Exploded View
    const maxGuidePairs = 140;
    this.explodeGuidePos = new Float32Array(maxGuidePairs * 2 * 3);
    const guideGeo = new THREE.BufferGeometry();
    guideGeo.setAttribute('position', new THREE.BufferAttribute(this.explodeGuidePos, 3));
    guideGeo.setDrawRange(0, 0);
    this.explodeGuideMat = new THREE.LineBasicMaterial({
      color: 0xF5D38E,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.explodeGuideLines = new THREE.LineSegments(guideGeo, this.explodeGuideMat);
    this.explodeGuideLines.visible = false;
    this.explodeGuideLines.renderOrder = 950;
    this.root.add(this.explodeGuideLines);

    this.buildNewtonPrismLab();
    this.buildDoubleSlitLab();
    this.buildPhotoelectricLab();
    this.buildMichelsonLab();
    this.buildFiberOpticLab();
    this.buildRubyLaserLab();
    this.buildNewtonsRingsLab();
    this.buildSoapBubbleLab();
    this.buildMicroscopeLab();
    this.collectOpticalEphemera();
  }

  /**
   * 登记全部 9 套实验中的非实体光学元素（光线、激光束、波前、光子/电子粒子、法线虚线、倏逝波光斑等），
   * 在 3D 爆炸拆解图模式下自动隐藏这些悬浮非实体元素，仅保留精密实体仪器部件与金色 CAD 装配引导线。
   */
  private collectOpticalEphemera(): void {
    const add = (obj: THREE.Object3D | null | undefined) => {
      if (obj) this.opticalEphemera.add(obj);
    };

    // 01 牛顿三棱镜：入射束、色散光线、法线、色散扇面
    add(this.prismIncidentCore);
    add(this.prismIncidentSheath);
    add(this.prismEntryNormalLine);
    add(this.prismExitNormalLine);
    add(this.prismFanMesh);
    for (const r of this.prismRays) {
      add(r.innerMesh);
      add(r.outerMesh);
    }

    // 02 杨氏双缝：入射光束、柱面波前、光强分布曲线
    add(this.dsIncidentCore);
    add(this.dsIncidentSheath);
    add(this.dsIntensityLine);
    for (const w of this.dsWavesA) add(w);
    for (const w of this.dsWavesB) add(w);

    // 03 光电效应：入射光柱、阴极光斑、光子与光电子束流
    add(this.peBeamCore);
    add(this.peCathodeSpotMesh);
    for (const p of this.pePhotons) add(p.mesh);
    for (const e of this.peElectrons) {
      add(e.mesh);
      add(e.streak);
    }

    // 04 迈克尔逊干涉仪：四段干涉光束
    add(this.miSourceBeam);
    add(this.miArm1Beam);
    add(this.miArm2Beam);
    add(this.miDetectBeam);

    // 05 光纤全内反射：入射/出射光束、纤芯折线光束、漏光、界面光斑、倏逝波光晕、光子
    add(this.fibEntryBeam);
    add(this.fibExitBeam);
    for (const seg of this.fibSegments) {
      add(seg.coreBeam);
      add(seg.bounceDot);
      add(seg.leakBeam);
    }
    for (const g of this.fibEvanescentGlows) add(g);
    for (const p of this.fibPhotons) add(p.mesh);

    // 06 红宝石激光器：谐振腔光束、输出激光柱、功率计光斑、光子脉冲与自发辐射粒子
    add(this.rlCavityBeam);
    add(this.rlOutputCore);
    add(this.rlOutputSheath);
    add(this.rlMeterSpotMesh);
    for (const p of this.rlCavityPulses) add(p.mesh);
    for (const d of this.rlSpontaneousDots) add(d.mesh);

    // 07 牛顿环：水平照明光束与向下反射光束
    add(this.nrSourceBeam);
    add(this.nrDownBeam);

    // 09 复式显微镜：光路折线、玻片光斑、悬浮中间实像光面
    add(this.cmRayLines);
    add(this.cmSlideSpotMesh);
    add(this.cmInterImageMesh);
  }

  private restoreEphemeraVisibility(): void {
    if (this.prevVisBeforeExplode.size === 0) return;
    for (const [obj, wasVisible] of this.prevVisBeforeExplode.entries()) {
      obj.visible = wasVisible;
    }
    this.prevVisBeforeExplode.clear();
  }

  public registerInteractiveTarget(
    targetId: string,
    expId: LabExperimentId,
    label: string,
    subtitle: string,
    paramKeys: string[],
    mesh: THREE.Object3D,
    group: THREE.Group,
  ) {
    const labPart: LabPartData = {
      partId: targetId,
      targetId,
      experimentId: expId,
      expId,
      label,
      hint: subtitle,
      subtitle,
      paramKeys,
    };
    mesh.userData = {
      ...mesh.userData,
      isLabTarget: true,
      targetId,
      expId,
      label,
      subtitle,
      paramKeys,
      labPart,
    };
    group.add(mesh);
    this.interactiveTargets.push({
      targetId,
      expId,
      label,
      subtitle,
      paramKeys,
      mesh,
    });
  }

  private createHitProxy(
    group: THREE.Group,
    targetId: string,
    expId: LabExperimentId,
    label: string,
    subtitle: string,
    paramKeys: string[],
    size: [number, number, number],
    pos: [number, number, number],
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(...size);
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.userData = {
      size,
      pos,
    };
    this.registerInteractiveTarget(targetId, expId, label, subtitle, paramKeys, mesh, group);
    return mesh;
  }

  public getInteractiveTargetsFor(expId: LabExperimentId): LabInteractiveTarget[] {
    return this.interactiveTargets.filter((t) => t.expId === expId);
  }

  /** Returns all interactive component hit proxies for the currently active lab */
  public getActiveHitMeshes(): THREE.Mesh[] {
    if (!this.activeId) return [];
    return this.interactiveTargets
      .filter((t) => t.expId === this.activeId)
      .map((t) => t.mesh as THREE.Mesh);
  }

  /** Backward-compatible alias */
  public getInteractiveHitMeshes(): THREE.Object3D[] {
    return this.getActiveHitMeshes();
  }

  /**
   * Snaps the champagne-gold wireframe reticle cleanly around the hovered optical component
   */
  public setHoveredPart(partId: string | null): void {
    if (!partId || !this.activeId) {
      this.hoverReticleBox.visible = false;
      return;
    }
    const target = this.interactiveTargets.find(
      (t) => t.expId === this.activeId && t.targetId === partId,
    );
    if (!target || !target.mesh.visible) {
      this.hoverReticleBox.visible = false;
      return;
    }

    const mesh = target.mesh;
    mesh.updateWorldMatrix(true, false);
    const worldPos = new THREE.Vector3();
    mesh.getWorldPosition(worldPos);

    const size = (mesh.userData.size as [number, number, number]) || [1.5, 1.5, 1.5];
    this.hoverReticleBox.position.copy(worldPos);
    this.hoverReticleBox.scale.set(
      size[0] * 1.05 + 0.1,
      size[1] * 1.05 + 0.1,
      size[2] * 1.05 + 0.1,
    );
    this.hoverReticleBox.visible = true;
  }

  public setExploded(exploded: boolean): void {
    this.explodeTarget = exploded ? 1 : 0;
  }

  public snapExplodeProgress(amount: number): void {
    const clamped = Math.max(0, Math.min(1, amount));
    this.explodeCurrent = clamped;
    this.explodeTarget = clamped;
  }

  private restoreGroupExplode(group: THREE.Group | undefined): void {
    if (!group) return;
    for (let i = 0; i < group.children.length; i++) {
      const child = group.children[i];
      const applied = this.explodeApplied.get(child);
      if (applied && (applied.x !== 0 || applied.y !== 0 || applied.z !== 0)) {
        child.position.sub(applied);
        applied.set(0, 0, 0);
      }
    }
  }

  private registerLab(id: LabExperimentId, group: THREE.Group) {
    group.visible = false;
    this.labGroups.set(id, group);
    this.root.add(group);

    // Precompute clean CAD mechanical exploded-view vector for each direct child
    group.updateMatrixWorld(true);
    const isVerticalStack = id === 'newtons-rings' || id === 'soap-bubble';
    const box = new THREE.Box3();
    const center = new THREE.Vector3();

    for (let i = 0; i < group.children.length; i++) {
      const child = group.children[i];
      box.setFromObject(child);
      if (box.isEmpty()) {
        center.copy(child.position);
      } else {
        box.getCenter(center);
      }

      const cx = center.x;
      const cy = center.y;
      const cz = center.z;
      const offset = new THREE.Vector3();

      if (isVerticalStack) {
        if (cy > 0.3) {
          offset.set(cx * 0.34, 1.05 + Math.min(1.9, cy * 0.55), cz * 0.34);
        } else if (cy >= -0.85) {
          offset.set(cx * 0.28, 0.52 + (cy + 0.85) * 0.42, cz * 0.28);
        } else {
          offset.set(cx * 0.16, -0.32, cz * 0.16);
        }
      } else {
        const radialLen = Math.hypot(cx, cz);
        const centralLift = radialLen < 1.1 ? 0.72 : 0;
        offset.set(
          cx * 0.44,
          0.38 + Math.max(0, cy + 1.4) * 0.34 + centralLift,
          cz * 0.52,
        );
      }

      // Clamp displacement so every exploded component stays gracefully framed in viewport
      if (offset.length() > 3.6) {
        offset.setLength(3.6);
      }
      this.explodeOffsets.set(child, offset);
      this.explodeApplied.set(child, new THREE.Vector3());
    }
  }

  /** Aligns a unit-height (length=1 along +Y) cylinder mesh cleanly from point A to point B */
  private positionBeamBetween(
    mesh: THREE.Mesh | undefined | null,
    a: THREE.Vector3,
    b: THREE.Vector3,
    radius: number,
  ) {
    if (!mesh) return;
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
    g.add(screenGroup);

    // Hit proxies for direct-tune raycasting
    this.createHitProxy(g, 'prism', 'newton-prism', '等边色散三棱镜', '折射率与高阶色散', ['refractiveIndex', 'dispersion'], [4.2, 4.5, 4.2], [-1.7, 0, 0]);
    this.createHitProxy(g, 'light-source', 'newton-prism', '白光准直光束源', '入射角调节', ['incidentAngle'], [3.2, 3.2, 3.2], [-7.5, 1.5, 0]);
    this.createHitProxy(g, 'spectral-screen', 'newton-prism', '光谱接收标尺屏', '色散张角与偏向观察', ['incidentAngle', 'dispersion'], [2.6, 6.8, 4.0], [7.1, -0.5, 0]);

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
    g.add(this.dsScreenGroup);

    // Hit proxies for direct-tune raycasting
    this.createHitProxy(g, 'laser-source', 'double-slit', '单色相干激光器', '波长与光谱颜色', ['wavelength'], [3.2, 3.2, 3.2], [-7.5, 0, 0]);
    this.createHitProxy(g, 'double-slit-plate', 'double-slit', '微米双缝光阑', '双缝间距与缝宽', ['slitSeparation', 'slitWidth'], [2.5, 5.0, 4.0], [-2.5, 0, 0]);
    this.createHitProxy(g, 'interf-screen', 'double-slit', '干涉条纹接收屏', '屏幕距离与条纹间距', ['screenDistance'], [2.6, 6.5, 4.0], [7.1, -0.5, 0]);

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
  // LAB 3: EINSTEIN PHOTOELECTRIC EFFECT (Precision Quartz Phototube + Circuit Rig)
  // ============================================================================
  private buildPhotoelectricLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // High-purity ceramic insulator material
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#E8ECF0',
      roughness: 0.65,
      metalness: 0.08,
      envMapIntensity: 0.5,
    });

    // 1. Borosilicate / Quartz bulbous vacuum phototube
    // Main cylindrical body (x in [-4.6, +4.0], radius 2.45)
    const tubeGeo = new THREE.CylinderGeometry(2.45, 2.45, 8.8, 40, 1, true);
    const tube = new THREE.Mesh(tubeGeo, this.makeOpticalGlassMaterial('#98C0EC', 0.12));
    tube.rotation.z = Math.PI / 2;
    tube.position.set(-0.3, 0, 0);
    tube.renderOrder = 4;
    g.add(tube);

    // Evacuation pinch / sealed flame tip at right end (+4.15, 0.5, 0)
    const pinchGeo = new THREE.ConeGeometry(0.32, 1.1, 16);
    const pinch = new THREE.Mesh(pinchGeo, this.makeOpticalGlassMaterial('#98C0EC', 0.18));
    pinch.rotation.z = -Math.PI / 2;
    pinch.position.set(4.6, 0.45, 0);
    pinch.renderOrder = 4;
    g.add(pinch);

    // Lateral Quartz UV entrance window ring on front-top (x = -2.2, y = 2.1, z = 1.1)
    const winGeo = new THREE.TorusGeometry(0.92, 0.08, 12, 36);
    const winFrame = new THREE.Mesh(winGeo, brassMat);
    winFrame.position.set(-2.2, 2.1, 1.1);
    winFrame.rotation.x = 0.55;
    winFrame.rotation.y = -0.35;
    g.add(winFrame);

    // Chrome vacuum sealing flanges on both ends of phototube
    for (const side of [-1, 1]) {
      const flangeX = side === -1 ? -4.75 : 4.15;
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.32, 36), mountMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.set(flangeX, 0, 0);
      g.add(flange);

      const brassRing = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.05, 12, 48), brassMat);
      brassRing.rotation.y = Math.PI / 2;
      brassRing.position.set(flangeX - side * 0.12, 0, 0);
      g.add(brassRing);

      // Sturdy Thorlabs mounting post to breadboard
      const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 1.7, 16), mountMat);
      standPost.position.set(side === -1 ? -3.8 : 3.2, -3.3, 0);
      g.add(standPost);
    }

    // 2. Concave / curved alkali photocathode target plate
    this.peCathodeMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      roughness: 0.28,
      metalness: 0.82,
      side: THREE.DoubleSide,
    });
    // Curved parabolic/cylindrical concave sheet (radius 2.0, arc 120°)
    const cathodeGeo = new THREE.CylinderGeometry(2.0, 2.0, 2.5, 32, 1, true, Math.PI * 0.65, Math.PI * 0.7);
    const cathodeMesh = new THREE.Mesh(cathodeGeo, this.peCathodeMat);
    cathodeMesh.rotation.z = Math.PI / 2;
    cathodeMesh.rotation.y = -Math.PI / 2;
    cathodeMesh.position.set(-3.1, 0, 0);
    g.add(cathodeMesh);

    // Glazed ceramic insulator bushing and lower electrode feedthrough post
    const ceramicCathode = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.9, 16), ceramicMat);
    ceramicCathode.position.set(-3.1, -1.8, 0);
    const feedthroughCathode = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 16), brassMat);
    feedthroughCathode.position.set(-3.1, -2.6, 0);
    g.add(ceramicCathode, feedthroughCathode);

    // Soft beam spot on the cathode surface
    const spotGeo = new THREE.CircleGeometry(0.48, 24);
    const spotMat = new THREE.MeshBasicMaterial({
      color: '#818CF8',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.peCathodeSpotMesh = new THREE.Mesh(spotGeo, spotMat);
    this.peCathodeSpotMesh.rotation.y = Math.PI / 2;
    this.peCathodeSpotMesh.position.set(-3.05, 0.1, 0.05);
    g.add(this.peCathodeSpotMesh);

    // 3. Fine collecting anode ring & lower ceramic insulator
    this.peAnodeRingMat = new THREE.MeshStandardMaterial({
      color: '#D8B675',
      roughness: 0.32,
      metalness: 0.82,
      emissive: '#0E3A52',
      emissiveIntensity: 0.0,
    });
    const anodeRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.075, 12, 40), this.peAnodeRingMat);
    anodeRing.rotation.y = Math.PI / 2;
    anodeRing.position.set(2.4, 0, 0);
    const ceramicAnode = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.85, 16), ceramicMat);
    ceramicAnode.position.set(2.4, -1.8, 0);
    const feedthroughAnode = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 16), brassMat);
    feedthroughAnode.position.set(2.4, -2.6, 0);
    g.add(anodeRing, ceramicAnode, feedthroughAnode);

    // 4. Precision 3D DC Voltage Source & Micro-Ammeter Instrument Box on bench
    const instGroup = new THREE.Group();
    instGroup.position.set(0, -3.45, 2.9);
    instGroup.rotation.x = -0.32;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.45, 1.25), mountMat);
    const chassisBezel = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(4.42, 1.47, 1.27)),
      new THREE.LineBasicMaterial({ color: '#D8B675', transparent: true, opacity: 0.45 }),
    );
    instGroup.add(chassis, chassisBezel);

    // Voltage Source Section (Left side: x = -1.25)
    const knobGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.32, 24);
    knobGeo.rotateX(Math.PI / 2);
    this.peVoltageKnob = new THREE.Mesh(knobGeo, brassMat);
    this.peVoltageKnob.position.set(-1.25, -0.05, 0.65);
    const knobIndex = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.22, 0.05),
      new THREE.MeshBasicMaterial({ color: '#F59E0B' }),
    );
    knobIndex.position.set(0, 0.2, 0.16);
    this.peVoltageKnob.add(knobIndex);
    instGroup.add(this.peVoltageKnob);

    // Micro-Ammeter Section (Right side: x = +1.2)
    const dialBack = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.95),
      new THREE.MeshBasicMaterial({ color: '#0A0F1A' }),
    );
    dialBack.position.set(1.2, 0.02, 0.64);
    const arcMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.56, 32, 1, Math.PI * 0.22, Math.PI * 0.56),
      new THREE.MeshBasicMaterial({ color: '#D8B675', transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
    );
    arcMesh.position.set(1.2, -0.22, 0.65);

    const needleGeo = new THREE.BoxGeometry(0.03, 0.54, 0.02);
    needleGeo.translate(0, 0.27, 0);
    this.peMeterNeedle = new THREE.Mesh(
      needleGeo,
      new THREE.MeshBasicMaterial({ color: '#38BDF8' }),
    );
    this.peMeterNeedle.position.set(1.2, -0.22, 0.66);
    this.peMeterNeedle.rotation.z = 0.68; // Zero current at rest
    instGroup.add(dialBack, arcMesh, this.peMeterNeedle);

    // Red (+) and Black (-) binding terminals on top of the instrument box
    const redTerminal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.35, metalness: 0.5 }),
    );
    redTerminal.position.set(0.65, 0.74, 0.2);
    const blackTerminal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.35, metalness: 0.5 }),
    );
    blackTerminal.position.set(-0.65, 0.74, 0.2);
    instGroup.add(redTerminal, blackTerminal);
    g.add(instGroup);

    // 3D curved insulated connecting wires linking instrument to phototube electrodes
    // Red wire (Anode terminal to anode post)
    const redCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.65, -2.65, 3.1),
      new THREE.Vector3(1.6, -2.8, 2.4),
      new THREE.Vector3(2.35, -2.9, 1.2),
      new THREE.Vector3(2.4, -2.6, 0),
    ]);
    const redWire = new THREE.Mesh(
      new THREE.TubeGeometry(redCurve, 24, 0.045, 8, false),
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.45, metalness: 0.2 }),
    );
    // Black wire (Cathode terminal to cathode post)
    const blackCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.65, -2.65, 3.1),
      new THREE.Vector3(-1.8, -2.8, 2.4),
      new THREE.Vector3(-3.0, -2.9, 1.2),
      new THREE.Vector3(-3.1, -2.6, 0),
    ]);
    const blackWire = new THREE.Mesh(
      new THREE.TubeGeometry(blackCurve, 24, 0.045, 8, false),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.2 }),
    );
    g.add(redWire, blackWire);

    // 5. Precision UV/Visible collimated light source head (angled downwards)
    const sourceGroup = new THREE.Group();
    sourceGroup.position.set(-6.6, 2.8, 1.6);
    sourceGroup.lookAt(-3.05, 0.1, 0.05);

    const sourceBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 2.6, 24), mountMat);
    sourceBarrel.rotation.x = Math.PI / 2;
    // Cooling heatsink fins
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 10, 32), brassMat);
      fin.position.z = -0.7 + f * 0.45;
      sourceBarrel.add(fin);
    }
    const sourceStand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 4.2, 16), mountMat);
    sourceStand.position.set(0, -2.1, 0);
    sourceStand.rotation.x = -Math.PI / 2;
    sourceBarrel.add(sourceStand);
    sourceGroup.add(sourceBarrel);
    g.add(sourceGroup);

    // Collimated light beam from source nozzle directly to cathode target
    this.peBeamCore = this.makeBeamCylinder('#818CF8', 0.26, false);
    g.add(this.peBeamCore);

    // Discrete streaming photon spheres
    const pGeo = new THREE.SphereGeometry(0.1, 12, 12);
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
        laneY: ((i % 4) - 1.5) * 0.18,
        laneZ: (((i * 3) % 5) - 2) * 0.14,
      });
    }

    // 32 Crisp Photoelectrons with velocity vectors (hidden when below cutoff frequency!)
    const eGeo = new THREE.SphereGeometry(0.095, 12, 12);
    const eMat = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
    const streakGeo = new THREE.CylinderGeometry(0.022, 0.008, 0.52, 8);
    streakGeo.rotateZ(Math.PI / 2);
    const streakMat = new THREE.MeshBasicMaterial({
      color: '#0EA5E9',
      transparent: true,
      opacity: 0.6,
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
      const r = Math.sqrt((i + 0.5) / 32) * 1.05;
      this.peElectrons.push({
        mesh,
        streak,
        startY: Math.sin(a) * r,
        startZ: Math.cos(a) * r * 0.8,
        spreadY: Math.sin(a + 0.3) * 0.22,
        spreadZ: Math.cos(a + 0.3) * 0.18,
        phase: (i * 0.37) % 1,
        speedJitter: 0.88 + (i % 5) * 0.06,
      });
    }

    // Hit proxies for direct-tune raycasting
    this.createHitProxy(g, 'uv-source', 'einstein-photoelectric', '紫外单色入射光源', '波长与光强', ['wavelength', 'intensity'], [3.2, 3.2, 3.2], [-6.6, 2.8, 1.6]);
    this.createHitProxy(g, 'phototube', 'einstein-photoelectric', '石英真空光电管', '碱金属靶极逸出功', ['workFunction'], [6.5, 4.5, 4.5], [-0.5, 0, 0]);
    this.createHitProxy(g, 'bias-circuit', 'einstein-photoelectric', '反向偏压直流源与微安表', '遏止电压与实时光电流', ['stoppingVoltage'], [4.6, 2.2, 2.0], [0, -3.2, 2.9]);

    this.registerLab('einstein-photoelectric', g);
  }

  private updatePhotoelectricLab(params: LabParamValues, elapsed: number) {
    const metrics = computeLabMetrics('einstein-photoelectric', params);
    const wavelength = params.wavelength ?? 310;
    const workFunction = params.workFunction ?? 2.28;
    const intensity = params.intensity ?? 70;
    const stoppingVoltage = params.stoppingVoltage ?? 0;

    const isEmitting = metrics.physics.isEmitting > 0.5;
    const isCutoffByVoltage = metrics.physics.isCutoffByVoltage > 0.5;
    const isReachingAnode = metrics.physics.isReachingAnode > 0.5;
    const vMaxNorm = metrics.physics.vMaxNorm;
    const currentUa = metrics.physics.currentUa ?? 0;
    const stoppingPotential = Math.max(0.001, metrics.physics.stoppingPotential ?? 0.001);

    _colTmp.set(wavelengthToHex(wavelength));
    const intensityFrac = THREE.MathUtils.clamp(intensity / 100, 0.1, 1.0);

    // Authentic alkali metallic tints by target material
    if (workFunction <= 2.18) {
      this.peCathodeMat.color.set('#C5A059'); // Cesium warm amber gold
      this.peCathodeMat.roughness = 0.32;
    } else if (workFunction <= 2.5) {
      this.peCathodeMat.color.set('#E2E8F0'); // Sodium bright satin silver
      this.peCathodeMat.roughness = 0.24;
    } else if (workFunction <= 4.5) {
      this.peCathodeMat.color.set('#75869B'); // Zinc cool slate steel
      this.peCathodeMat.roughness = 0.34;
    } else {
      this.peCathodeMat.color.set('#94A3B8'); // Platinum deep dense silver
      this.peCathodeMat.roughness = 0.20;
    }

    // Rotate voltage adjustment knob proportionally to stopping voltage (0 - 4.5 V)
    this.peVoltageKnob.rotation.z = (stoppingVoltage / 4.5) * Math.PI * 1.5;

    // Collimated light beam hitting cathode target
    _vA.set(-6.6, 2.8, 1.6);
    _vB.set(-3.05, 0.1, 0.05);
    this.positionBeamBetween(this.peBeamCore, _vA, _vB, 0.22 + intensityFrac * 0.12);
    const beamMat = this.peBeamCore.material as THREE.MeshBasicMaterial;
    beamMat.color.copy(_colTmp);
    beamMat.opacity = 0.15 + intensityFrac * 0.25;

    // Beam illumination spot on cathode
    const spotMat = this.peCathodeSpotMesh.material as THREE.MeshBasicMaterial;
    spotMat.color.copy(_colTmp);
    spotMat.opacity = 0.35 + intensityFrac * 0.45;

    // Discrete streaming photon spheres from source to cathode
    const activePhotonCount = Math.max(3, Math.round(intensityFrac * this.pePhotons.length));
    for (let i = 0; i < this.pePhotons.length; i++) {
      const p = this.pePhotons[i];
      if (i >= activePhotonCount) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.visible = true;
      const u = (elapsed * 0.95 + p.phase) % 1;
      p.mesh.position.lerpVectors(_vA, _vB, u);
      p.mesh.position.y += p.laneY * (1 - u * 0.3);
      p.mesh.position.z += p.laneZ * (1 - u * 0.3);
      const pm = p.mesh.material as THREE.MeshBasicMaterial;
      pm.color.copy(_colTmp);
      pm.opacity = 0.72 + intensityFrac * 0.24;
    }

    // STRICT PHOTOELECTRIC PHYSICS:
    // 1. Below threshold frequency (hν <= W0): STRICTLY 0 photoelectrons emitted!
    // 2. Above threshold (hν > W0) with U >= Vs: Electrons decelerate to zero and TURN BACK to cathode!
    // 3. Above threshold with U < Vs: Electrons decelerate but reach anode, producing photocurrent I!
    const activeElectronCount = isEmitting
      ? Math.max(3, Math.round(intensityFrac * this.peElectrons.length))
      : 0;
    const baseSpeed = 0.35 + vMaxNorm * 0.7;

    const x0 = -3.05;
    const xAnode = 2.4;

    for (let i = 0; i < this.peElectrons.length; i++) {
      const e = this.peElectrons[i];
      if (i >= activeElectronCount) {
        e.mesh.visible = false;
        e.streak.visible = false;
        continue;
      }
      e.mesh.visible = true;
      e.streak.visible = true;

      const cycle = (elapsed * baseSpeed * e.speedJitter + e.phase) % 1;

      if (isCutoffByVoltage) {
        // Uniform deceleration in reverse electric field: turning point before anode
        const turnRatio = Math.min(0.85, Math.max(0.12, (stoppingPotential / Math.max(0.01, stoppingVoltage)) * 0.82));
        const xTurn = x0 + (xAnode - x0) * turnRatio;

        // Electron moves out to xTurn in first half of cycle (cycle <= 0.5), decelerating to 0;
        // then accelerates back towards cathode x0 in second half (cycle > 0.5)
        let x: number;
        let movingForward: boolean;
        if (cycle <= 0.5) {
          const t = cycle * 2; // 0 to 1
          // Decelerating trajectory: 1 - (1-t)^2
          const frac = 1 - Math.pow(1 - t, 2);
          x = x0 + (xTurn - x0) * frac;
          movingForward = true;
        } else {
          const t = (cycle - 0.5) * 2; // 0 to 1
          // Accelerating back towards x0: t^2
          const frac = Math.pow(t, 2);
          x = xTurn - (xTurn - x0) * frac;
          movingForward = false;
        }

        const y = e.startY + e.spreadY * (x - x0) / (xAnode - x0);
        const z = e.startZ + e.spreadZ * (x - x0) / (xAnode - x0);
        e.mesh.position.set(x, y, z);

        // Orient streak tail along velocity direction
        const streakOffset = movingForward ? -0.22 : 0.22;
        e.streak.position.set(x + streakOffset, y, z);
        e.streak.scale.set(0.6 + vMaxNorm * 0.5, 1, 1);
      } else {
        // Reaching anode under partial deceleration
        const decelRatio = THREE.MathUtils.clamp(stoppingVoltage / stoppingPotential, 0, 0.95);
        // t -> fraction with deceleration
        const t = cycle;
        const frac = t * (2 - t * decelRatio) / (2 - decelRatio);
        const x = THREE.MathUtils.lerp(x0, xAnode, frac);
        const y = e.startY + e.spreadY * frac;
        const z = e.startZ + e.spreadZ * frac;

        e.mesh.position.set(x, y, z);
        e.streak.position.set(x - 0.24 * (0.6 + vMaxNorm * 0.4), y, z);
        e.streak.scale.set(0.65 + vMaxNorm * 0.65, 1, 1);
      }
    }

    // Dynamic Micro-Ammeter needle deflection matching real photocurrent currentUa (0 - 45 μA)
    // Zero current: needle at 0.68 rad (left). Saturation current (45 μA): needle at -0.68 rad (right).
    const currentFraction = THREE.MathUtils.clamp(currentUa / 45, 0, 1);
    const targetNeedleAngle = isReachingAnode
      ? THREE.MathUtils.lerp(0.68, -0.68, currentFraction)
      : 0.68; // Strictly 0 when cutoff or below threshold
    this.peMeterNeedle.rotation.z = THREE.MathUtils.lerp(
      this.peMeterNeedle.rotation.z,
      targetNeedleAngle,
      0.15,
    );

    // Subtle anode glow when electrons are successfully collected
    this.peAnodeRingMat.emissiveIntensity = isReachingAnode ? 0.25 + currentFraction * 0.55 : 0.0;
  }

  // ============================================================================
  // LAB 4: MICHELSON INTERFEROMETER (Kinematic Mounts + Dovetail Micrometer + Haidinger Rings)
  // ============================================================================
  private buildMichelsonLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();
    const mirrorFaceMat = new THREE.MeshStandardMaterial({
      color: '#CBD5E1',
      roughness: 0.12,
      metalness: 0.92,
      envMapIntensity: 1.2,
    });

    // 1. Frequency-stabilized Monochromatic Laser Source (left, x = -7.2)
    const laserGroup = new THREE.Group();
    laserGroup.position.set(-7.2, 0, 0);

    const laserBody = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 2.2, 24), mountMat);
    laserBody.rotation.z = Math.PI / 2;
    // Heatsink cooling rings
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.035, 10, 32), brassMat);
      ring.position.y = -0.6 + i * 0.4;
      laserBody.add(ring);
    }
    // Front aperture snout & green power indicator LED
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.35, 20), brassMat);
    snout.position.y = 1.22;
    const powerLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#10B981' }),
    );
    powerLed.position.set(0.39, -0.7, 0.2);
    laserBody.add(snout, powerLed);

    const laserPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.8, 16), mountMat);
    laserPost.position.set(0, -2.0, 0);
    laserGroup.add(laserBody, laserPost);
    g.add(laserGroup);

    // 2. Central 45° Semi-Silvered Beam Splitter (BS) at (0, 0, 0)
    const splitterGroup = new THREE.Group();
    const splitterPlateGeo = new THREE.BoxGeometry(0.12, 3.0, 3.0);
    const splitterPlate = new THREE.Mesh(
      splitterPlateGeo,
      this.makeOpticalGlassMaterial('#A0C8F5', 0.22),
    );
    splitterPlate.renderOrder = 3;

    // Kinematic 3-screw frame for beam splitter
    const splitterBezel = new THREE.LineSegments(
      new THREE.EdgesGeometry(splitterPlateGeo),
      new THREE.LineBasicMaterial({ color: '#D8B675', transparent: true, opacity: 0.65 }),
    );
    // Backing plate with 3 brass thumb adjustment screws
    const bsBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.1, 3.1), mountMat);
    bsBackPlate.position.x = -0.12;
    for (const [sy, sz] of [[1.1, 1.1], [1.1, -1.1], [-1.1, 0]]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.35, 12), brassMat);
      screw.rotation.z = Math.PI / 2;
      screw.position.set(-0.24, sy, sz);
      splitterGroup.add(screw);
    }
    splitterGroup.add(splitterPlate, splitterBezel, bsBackPlate);
    splitterGroup.rotation.y = Math.PI / 4;

    const bsPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 2.7, 16), mountMat);
    bsPost.position.set(0, -2.85, 0);
    g.add(splitterGroup, bsPost);

    // 3. Parallel Glass Compensator Plate (CP, 补偿板) in reference arm (1.45, 0, 0)
    // Tilted at exact 45° parallel to the beam splitter, equalizing glass optical path length
    const compGroup = new THREE.Group();
    compGroup.position.set(1.45, 0, 0);
    const compGeo = new THREE.BoxGeometry(0.12, 2.6, 2.6);
    const compPlate = new THREE.Mesh(compGeo, this.makeOpticalGlassMaterial('#A0C8F5', 0.16));
    compPlate.renderOrder = 3;
    const compBezel = new THREE.LineSegments(
      new THREE.EdgesGeometry(compGeo),
      new THREE.LineBasicMaterial({ color: '#93C5FD', transparent: true, opacity: 0.5 }),
    );
    compGroup.add(compPlate, compBezel);
    compGroup.rotation.y = Math.PI / 4;

    const compPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 2.8, 16), mountMat);
    compPost.position.set(1.45, -2.75, 0);
    g.add(compGroup, compPost);

    // 4. Fixed Reference Mirror M2 (back arm, z = -4.55)
    const m2Group = new THREE.Group();
    m2Group.position.set(0, 0, -4.55);
    const m2Face = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.7, 0.16), mirrorFaceMat);
    const m2Back = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.9, 0.22), mountMat);
    m2Back.position.z = -0.16;
    // 3 brass adjustment screws on kinematic mount
    for (const [sx, sy] of [[1.0, 1.0], [-1.0, 1.0], [0, -1.0]]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 12), brassMat);
      screw.rotation.x = Math.PI / 2;
      screw.position.set(sx, sy, -0.38);
      m2Group.add(screw);
    }
    const m2Post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 2.7, 16), mountMat);
    m2Post.position.set(0, -2.75, -0.16);
    m2Group.add(m2Face, m2Back, m2Post);
    g.add(m2Group);

    // 5. Precision Dovetail Linear Slide Rail & Movable Mirror M1 with Rotating Micrometer Drum
    // Dovetail bed rail fixed on breadboard (x from 4.0 to 6.8)
    const railGroup = new THREE.Group();
    const railBed = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.38, 1.4), mountMat);
    railBed.position.set(5.3, -3.85, 0);
    // Precision brass leadscrew
    const leadScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.4, 16), brassMat);
    leadScrew.rotation.z = Math.PI / 2;
    leadScrew.position.set(5.3, -3.6, 0);
    railGroup.add(railBed, leadScrew);
    g.add(railGroup);

    // Movable carriage group translating with mirrorShift (x in [4.3, 6.1])
    this.miMovableMirrorGroup = new THREE.Group();
    this.miMovableMirrorGroup.position.set(4.3, 0, 0);

    const m1Face = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 2.7), mirrorFaceMat);
    const m1Back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 2.9), mountMat);
    m1Back.position.x = 0.16;
    // 3 brass kinematic thumb screws on M1 back plate
    for (const [sy, sz] of [[1.0, 1.0], [1.0, -1.0], [-1.0, 0]]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.35, 12), brassMat);
      screw.rotation.z = Math.PI / 2;
      screw.position.set(0.38, sy, sz);
      this.miMovableMirrorGroup.add(screw);
    }
    // Carriage slide block & support post
    const carriagePost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 2.65, 16), mountMat);
    carriagePost.position.set(0.16, -2.7, 0);
    const slideFoot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 1.25), mountMat);
    slideFoot.position.set(0.16, -3.75, 0);

    // Micrometer Thimble Drum (graduated cylinder that rotates as M1 translates)
    const drumGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.95, 24);
    drumGeo.rotateZ(Math.PI / 2);
    this.miMicrometerDrum = new THREE.Mesh(drumGeo, brassMat);
    this.miMicrometerDrum.position.set(0.85, -3.6, 0);
    const drumLines = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.325, 0.325, 0.96, 12)),
      new THREE.LineBasicMaterial({ color: '#1E293B', transparent: true, opacity: 0.75 }),
    );
    drumLines.rotation.z = Math.PI / 2;
    this.miMicrometerDrum.add(drumLines);

    this.miMovableMirrorGroup.add(m1Face, m1Back, carriagePost, slideFoot, this.miMicrometerDrum);
    g.add(this.miMovableMirrorGroup);

    // 6. Observation Screen with Precision Concentric Haidinger Ring Interference Shader (z = +4.55)
    const detGroup = new THREE.Group();
    detGroup.position.set(0, 0, 4.55);

    const detHousing = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.28, 48), mountMat);
    detHousing.rotation.x = Math.PI / 2;
    detHousing.position.z = 0.16;
    const detRim = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.065, 12, 48), brassMat);
    const detPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 2.15, 16), mountMat);
    detPost.position.set(0, -3.05, 0.16);
    detGroup.add(detHousing, detRim, detPost);

    // Real Haidinger equal-inclination ring interference GLSL shader:
    // I(r) = I0 * cos²( (2π * Δd / λ) - (π * Δd * r² / (λ * L²)) )
    // Exact center phase: 2π * Δd / λ -> changing Δd by λ/2 shifts center by exactly 1 full fringe!
    // As Δd increases, fringe density increases proportionally to Δd / λ!
    this.miScreenMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#F5B841') },
        uDeltaD: { value: 440.0 },
        uWavelength: { value: 589.0 },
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
        uniform float uDeltaD;
        uniform float uWavelength;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 > 1.0) discard;

          float lambda = max(380.0, uWavelength);
          // Center phase (r=0): Δφ_0 = 4π * Δd / λ
          // In cos²(arg), arg_0 = 2π * Δd / λ
          float arg0 = 2.0 * 3.1415926535 * (uDeltaD / lambda);

          // Equal-inclination concentric ring curvature: Δd causes spatial fringe density
          // As Δd increases from 0 to 2000 nm, ring density increases gracefully
          float spatialDensity = 8.0 + (uDeltaD / 120.0);
          float arg = arg0 - spatialDensity * r2;

          float c = cos(arg);
          float ring = c * c;

          // Soft Gaussian aperture edge falloff
          float vignette = smoothstep(1.0, 0.15, r2);
          float intensity = ring * vignette;

          // Pure zero-intensity deep black troughs & calibrated monochromatic bright crests
          vec3 darkTrough = vec3(0.006, 0.008, 0.012);
          vec3 col = mix(darkTrough, uColor * 0.86, intensity);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });

    const detFaceBack = new THREE.Mesh(new THREE.CircleGeometry(2.0, 64), this.miScreenMat);
    detFaceBack.position.z = -0.01;
    const detFaceFront = new THREE.Mesh(new THREE.CircleGeometry(2.0, 64), this.miScreenMat);
    detFaceFront.position.z = 0.32;
    detGroup.add(detFaceBack, detFaceFront);
    g.add(detGroup);

    // 7. Precision Coherent Beam Hierarchy (NormalBlending, zero whiteout)
    this.miSourceBeam = this.makeBeamCylinder('#F5B841', 0.85, false); // Full primary beam
    this.miArm1Beam = this.makeBeamCylinder('#F5B841', 0.58, false);   // 50% split reference arm
    this.miArm2Beam = this.makeBeamCylinder('#F5B841', 0.58, false);   // 50% split movable arm
    this.miDetectBeam = this.makeBeamCylinder('#F5B841', 0.78, false); // Recombined interference beam
    g.add(this.miSourceBeam, this.miArm1Beam, this.miArm2Beam, this.miDetectBeam);

    // Hit proxies for direct-tune raycasting
    this.createHitProxy(g, 'laser-source', 'michelson-interferometer', '稳频 He-Ne 单色激光器', '相干激光波长', ['wavelength'], [3.2, 3.2, 3.2], [-7.2, 0, 0]);
    this.createHitProxy(g, 'beam-splitter', 'michelson-interferometer', '45° 介质分束镜与补偿板', '分束比与等光程补偿', ['wavelength'], [3.6, 4.2, 3.6], [0.5, 0, 0]);
    this.createHitProxy(g, 'movable-mirror', 'michelson-interferometer', '精密测微动臂反射镜 M1', '纳米位移与条纹吞吐', ['mirrorShift'], [3.6, 4.2, 3.2], [5.3, 0, 0]);

    this.registerLab('michelson-interferometer', g);
  }

  private updateMichelsonLab(params: LabParamValues) {
    const mirrorShift = params.mirrorShift ?? 440;
    const wavelength = params.wavelength ?? 589;

    _colTmp.set(wavelengthToHex(wavelength));

    // Smooth physical translation of M1 movable carriage along dovetail rail (x from 4.3 to 6.1)
    const m1X = 4.3 + (mirrorShift / 2000) * 1.8;
    this.miMovableMirrorGroup.position.set(m1X, 0, 0);

    // Physical rotation of micrometer thimble drum as leadscrew advances
    this.miMicrometerDrum.rotation.x = (mirrorShift / 100) * Math.PI * 2;

    const origin = _vA.set(0, 0, 0);
    this.positionBeamBetween(this.miSourceBeam, _vB.set(-6.2, 0, 0), origin, 0.058);
    this.positionBeamBetween(this.miArm1Beam, origin, _vB.set(0, 0, -4.48), 0.048);
    this.positionBeamBetween(this.miArm2Beam, origin, _vB.set(m1X - 0.08, 0, 0), 0.048);
    this.positionBeamBetween(this.miDetectBeam, origin, _vB.set(0, 0, 4.5), 0.058);

    for (const bm of [this.miSourceBeam, this.miArm1Beam, this.miArm2Beam, this.miDetectBeam]) {
      (bm.material as THREE.MeshBasicMaterial).color.copy(_colTmp);
    }

    // Dynamic update of Haidinger ring shader uniforms
    this.miScreenMat.uniforms.uColor.value.copy(_colTmp);
    this.miScreenMat.uniforms.uDeltaD.value = mirrorShift;
    this.miScreenMat.uniforms.uWavelength.value = wavelength;
  }

  // ============================================================================
  // LAB 5: OPTICAL FIBER TIR (Rotary Stage + Snell Leakage + Evanescent Wave)
  // ============================================================================
  private buildFiberOpticLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    const fiberLen = 12.8;
    const coreRadius = 1.30;
    const cladRadius = 2.10;

    // 1. Dual-layer Coaxial Fiber Waveguide (centered at x = 0, spanning x in [-6.4, +6.4])
    // Inner high-index silica core (clear optical glass with subtle cyan tint)
    this.fibCoreMat = this.makeOpticalGlassMaterial('#38BDF8', 0.12);
    const coreCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(coreRadius, coreRadius, fiberLen, 40, 1, true),
      this.fibCoreMat,
    );
    coreCyl.rotation.z = Math.PI / 2;
    coreCyl.renderOrder = 2;
    g.add(coreCyl);

    // Outer low-index fluorosilicate cladding sleeve (ultra-low glare glass)
    const cladCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(cladRadius, cladRadius, fiberLen, 40, 1, true),
      this.makeOpticalGlassMaterial('#94A3B8', 0.08),
    );
    cladCyl.rotation.z = Math.PI / 2;
    cladCyl.renderOrder = 3;
    g.add(cladCyl);

    // Fine coaxial boundary silhouette lines so core vs cladding interface is crystal clear
    const coreOutlinePts: number[] = [];
    for (const sign of [-1, 1]) {
      coreOutlinePts.push(-fiberLen * 0.5, sign * coreRadius, 0, fiberLen * 0.5, sign * coreRadius, 0);
    }
    const coreOutlineGeo = new THREE.BufferGeometry();
    coreOutlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(coreOutlinePts, 3));
    g.add(
      new THREE.LineSegments(
        coreOutlineGeo,
        new THREE.LineBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.6 }),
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
        new THREE.LineBasicMaterial({ color: '#94A3B8', transparent: true, opacity: 0.45 }),
      ),
    );

    // Optical fiber SMA-905 connector ferrules and mounting V-blocks on both ends
    for (const side of [-1, 1]) {
      const ferrule = new THREE.Mesh(new THREE.TorusGeometry(cladRadius, 0.07, 12, 48), brassMat);
      ferrule.rotation.y = Math.PI / 2;
      ferrule.position.set(side * (fiberLen * 0.5), 0, 0);
      g.add(ferrule);

      const coreEndRing = new THREE.Mesh(
        new THREE.TorusGeometry(coreRadius, 0.035, 10, 48),
        new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.65 }),
      );
      coreEndRing.rotation.y = Math.PI / 2;
      coreEndRing.position.set(side * (fiberLen * 0.5), 0, 0);
      g.add(coreEndRing);

      const vBlock = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 1.6), mountMat);
      vBlock.position.set(side * 4.6, -2.5, 0);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 1.8, 16), mountMat);
      post.position.set(side * 4.6, -3.3, 0);
      g.add(vBlock, post);
    }

    // 2. Precision Rotary Goniometer Stage & Swiveling Diode Laser Launcher
    // Arc track with graduated degree tick marks on breadboard beneath entrance
    const gonioGroup = new THREE.Group();
    gonioGroup.position.set(-fiberLen * 0.5, -3.85, 0);
    const arcBed = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.2, 48, 1, Math.PI * 0.85, Math.PI * 0.45),
      mountMat,
    );
    arcBed.rotation.x = -Math.PI / 2;
    gonioGroup.add(arcBed);
    g.add(gonioGroup);

    // Swiveling launcher arm pivoted at fiber entrance center (-6.4, 0, 0)
    this.fibLauncherGroup = new THREE.Group();
    this.fibLauncherGroup.position.set(-fiberLen * 0.5, 0, 0);

    // Arm extending outwards along (-cos, -sin, 0)
    const armLen = 3.6;
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.16, 0.32), mountMat);
    armMesh.position.set(-armLen * 0.5, 0, 0);
    // Collimated Diode Laser Head mounted at outer end of arm
    const laserHead = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.6, 20), mountMat);
    laserHead.rotation.z = Math.PI / 2;
    laserHead.position.set(-armLen, 0, 0);
    // Brass aperture snout aimed towards pivot origin
    const laserSnout = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.35, 16), brassMat);
    laserSnout.rotation.z = Math.PI / 2;
    laserSnout.position.set(-armLen + 0.95, 0, 0);
    const laserSupport = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 3.4, 12), mountMat);
    laserSupport.position.set(-armLen, -1.8, 0);

    this.fibLauncherGroup.add(armMesh, laserHead, laserSnout, laserSupport);
    g.add(this.fibLauncherGroup);

    // 3. Air Entry & Exit Beams
    this.fibEntryBeam = this.makeBeamCylinder('#22D3EE', 0.9, false);
    this.fibExitBeam = this.makeBeamCylinder('#22D3EE', 0.86, false);
    g.add(this.fibEntryBeam, this.fibExitBeam);

    // 4. Internal Core Bounce Segments, Contact Dots, Leakage Beams, and Evanescent Wave Glows
    const dotGeo = new THREE.SphereGeometry(0.09, 12, 12);
    // Evanescent wave glow geometry: thin curved disc matching core boundary
    const glowGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16);
    glowGeo.rotateZ(Math.PI / 2);

    for (let i = 0; i < 8; i++) {
      const coreBeam = this.makeBeamCylinder('#22D3EE', 0.9, false);
      const bounceDot = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({ color: '#E0F2FE', transparent: true, opacity: 0.85 }),
      );
      const leakBeam = this.makeBeamCylinder('#F97316', 0.88, false);
      leakBeam.visible = false;

      // Evanescent wave glow at boundary (visible only under TIR!)
      const glowMat = new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const evanescentGlow = new THREE.Mesh(glowGeo, glowMat);
      evanescentGlow.visible = false;

      g.add(coreBeam, bounceDot, leakBeam, evanescentGlow);
      this.fibSegments.push({ coreBeam, bounceDot, leakBeam });
      this.fibEvanescentGlows.push(evanescentGlow);
    }

    // 5. Guided light pulses inside core under TIR
    const pulseGeo = new THREE.SphereGeometry(0.08, 10, 10);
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

    // Hit proxies for direct-tune raycasting
    this.createHitProxy(g, 'launch-laser', 'fiber-optic', '测角仪旋转耦合激光器', '空气端面入射角 θ_in', ['incidentAngle'], [3.6, 3.6, 3.6], [-8.2, 0, 0]);
    this.createHitProxy(g, 'fiber-core', 'fiber-optic', '熔融石英纤芯', '纤芯折射率 n₁', ['coreIndex'], [8.0, 3.5, 3.5], [-0.5, 0, 0]);
    this.createHitProxy(g, 'bend-fixture', 'fiber-optic', '氟硅酸盐包层套管', '包层折射率与全反射界面', ['claddingIndex'], [8.0, 4.2, 4.2], [1.5, 0, 0]);

    this.registerLab('fiber-optic', g);
  }

  private updateFiberOpticLab(params: LabParamValues, elapsed: number) {
    const metrics = computeLabMetrics('fiber-optic', params);
    const entryAngleDeg = metrics.physics.entryAngle;
    const thetaTDeg = metrics.physics.thetaTDeg;
    const isTir = metrics.physics.isTir > 0.5;
    const cladRefractedDeg = metrics.physics.cladRefractedDeg;

    // Use exact polarization-averaged Fresnel reflectance R from metrics
    const fresnelR = THREE.MathUtils.clamp(metrics.physics.fresnelR ?? 0.25, 0.05, 0.95);

    const fiberHalfLen = 6.4;
    const coreRadius = 1.30;

    const entryRad = entryAngleDeg * DEG_TO_RAD;
    const thetaTRad = thetaTDeg * DEG_TO_RAD;

    // 1. Precision Rotary Launcher swivels physically with incidentAngle
    this.fibLauncherGroup.rotation.z = -entryRad;

    // Entry beam from laser nozzle to fiber entrance center (-fiberHalfLen, 0, 0)
    const armLen = 3.6;
    const nozzleDist = armLen - 0.95;
    _vA.set(
      -fiberHalfLen - Math.cos(entryRad) * nozzleDist,
      -Math.sin(entryRad) * nozzleDist,
      0,
    );
    _vB.set(-fiberHalfLen, 0, 0);
    this.positionBeamBetween(this.fibEntryBeam, _vA, _vB, 0.058);
    (this.fibEntryBeam.material as THREE.MeshBasicMaterial).color.set('#22D3EE');

    // 2. Exact Snell raytracing inside the core at angle θ_t = arcsin(sin(θ_in) / n1)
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
      // Axial ray (θ_in = 0°): straight down centerline with zero wall bounces
      const seg = this.fibSegments[0];
      const pStart = this.fibPathPts[0];
      const pEnd = this.fibPathPts[1];
      pEnd.set(fiberHalfLen, 0, 0);
      this.positionBeamBetween(seg.coreBeam, pStart, pEnd, 0.062);
      const bm = seg.coreBeam.material as THREE.MeshBasicMaterial;
      bm.color.set('#22D3EE');
      bm.opacity = 0.92;
      seg.bounceDot.visible = false;
      seg.leakBeam.visible = false;
      this.fibEvanescentGlows[0].visible = false;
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
        const glow = this.fibEvanescentGlows[segIdx];
        const pStart = this.fibPathPts[ptCount - 1];
        const pEnd = this.fibPathPts[ptCount];
        pEnd.set(nextX, nextY, 0);

        // Strict Physics: Under TIR, 100% reflectance (lossless).
        // Under refraction leakage, core beam reflects with Fresnel reflectance R < 1, attenuating exponentially R^k!
        const atten = isTir ? Math.max(0.85, 1 - segIdx * 0.015) : Math.pow(fresnelR, segIdx);

        this.positionBeamBetween(
          seg.coreBeam,
          pStart,
          pEnd,
          isTir ? 0.058 : 0.055 * Math.max(0.25, Math.sqrt(atten)),
        );
        const bmMat = seg.coreBeam.material as THREE.MeshBasicMaterial;
        bmMat.color.set(isTir ? '#22D3EE' : segIdx === 0 ? '#22D3EE' : '#F59E0B');
        bmMat.opacity = isTir ? 0.92 * atten : segIdx === 0 ? 0.88 : 0.65 * atten;

        if (hitWall) {
          seg.bounceDot.visible = atten > 0.05;
          seg.bounceDot.position.copy(pEnd);
          const dm = seg.bounceDot.material as THREE.MeshBasicMaterial;
          dm.color.set(isTir ? '#E0F2FE' : '#FDBA74');
          dm.opacity = (isTir ? 0.85 : 0.75) * Math.max(0.2, atten);

          if (isTir) {
            // TOTAL INTERNAL REFLECTION:
            // 1. Refracted leakage beam completely vanishes!
            seg.leakBeam.visible = false;
            // 2. Evanescent wave (倏逝波) thin boundary glow appears outside core in cladding
            glow.visible = true;
            glow.position.set(pEnd.x, pEnd.y + dirY * 0.08, 0);
            const gm = glow.material as THREE.MeshBasicMaterial;
            gm.opacity = (0.42 + Math.sin(elapsed * 4.0 + segIdx) * 0.1) * atten;
          } else {
            // BELOW CRITICAL ANGLE (LEAKAGE):
            // 1. Evanescent wave disappears (wave is a true propagating refracted wave)
            glow.visible = false;
            // 2. Refracted leakage beam escaping into cladding at exact Snell angle β = (90° - θ_clad)
            if (segIdx < 3 && atten > 0.08) {
              const leakAxisAngle = Math.max(5, 90 - cladRefractedDeg) * DEG_TO_RAD;
              const leakLen = 2.75 * Math.max(0.5, atten);
              _vA.set(
                pEnd.x + Math.cos(leakAxisAngle) * leakLen,
                pEnd.y + dirY * Math.sin(leakAxisAngle) * leakLen,
                0,
              );
              this.positionBeamBetween(seg.leakBeam, pEnd, _vA, 0.055 * Math.max(0.4, 1 - fresnelR));
              const lm = seg.leakBeam.material as THREE.MeshBasicMaterial;
              lm.color.set('#F97316');
              lm.opacity = 0.88 * Math.max(0.3, 1 - fresnelR);
            } else {
              seg.leakBeam.visible = false;
            }
          }
        } else {
          seg.bounceDot.visible = false;
          seg.leakBeam.visible = false;
          glow.visible = false;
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
      this.fibEvanescentGlows[k].visible = false;
    }

    // 3. Exit ray refracting into air at right end-face (only when light is guided under TIR)
    if (reachedExitFace && isTir) {
      _vA.set(fiberHalfLen, exitPointY, 0);
      _vB.set(
        fiberHalfLen + Math.cos(entryRad) * 2.4,
        exitPointY + exitDirY * Math.sin(entryRad) * 2.4,
        0,
      );
      this.positionBeamBetween(this.fibExitBeam, _vA, _vB, 0.058);
      (this.fibExitBeam.material as THREE.MeshBasicMaterial).opacity = 0.88;
    } else {
      this.fibExitBeam.visible = false;
    }

    this.fibCoreMat.color.set(isTir ? '#38BDF8' : '#7C624A');

    // 4. Subtle guided light pulses inside the core when TIR is active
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
      if (this.fibPathPts[idx0] && this.fibPathPts[idx0 + 1]) {
        fp.mesh.position.lerpVectors(this.fibPathPts[idx0], this.fibPathPts[idx0 + 1], frac);
      }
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

    // Hit proxies for direct-tune raycasting
    this.createHitProxy(g, 'ruby-rod', 'ruby-laser', 'Cr3+:Al2O3 红宝石晶体棒', '光泵浦功率与粒子数反转', ['pumpPower'], [6.8, 3.5, 3.5], [-2.5, 0, 0]);
    this.createHitProxy(g, 'resonant-cavity', 'ruby-laser', '光学谐振输出镜', '输出反射率与增益阈值', ['reflectivity'], [3.0, 3.5, 3.5], [1.35, 0, 0]);
    this.createHitProxy(g, 'power-meter', 'ruby-laser', '激光功率探测靶屏', '激光输出功率读数', ['wavelength'], [3.2, 4.5, 4.5], [7.1, 0, 0]);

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

  // ============================================================================
  // LAB 7: NEWTON'S RINGS INTERFERENCE (Plano-Convex Lens + 45° Beam Splitter)
  // ============================================================================
  private buildNewtonsRingsLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // 1. Black velvet anti-reflective pad and optical flat glass baseplate
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.12, 7.6),
      new THREE.MeshStandardMaterial({ color: '#090D15', roughness: 0.95, metalness: 0.05 }),
    );
    pad.position.set(0, -3.98, 0);
    g.add(pad);

    const plateGeo = new THREE.BoxGeometry(7.2, 0.42, 7.2);
    const flatPlate = new THREE.Mesh(plateGeo, this.makeOpticalGlassMaterial('#8EB8E8', 0.16));
    flatPlate.position.set(0, -3.71, 0);
    flatPlate.renderOrder = 3;
    g.add(flatPlate);

    const plateEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(plateGeo),
      new THREE.LineBasicMaterial({ color: '#BED8F6', transparent: true, opacity: 0.45 }),
    );
    plateEdges.position.copy(flatPlate.position);
    g.add(plateEdges);

    // 2. Plano-convex quartz lens assembly (curved bottom facing down, flat top facing up)
    this.nrLensGroup = new THREE.Group();
    this.nrLensGroup.position.set(0, -3.49, 0);

    const lensPts: THREE.Vector2[] = [];
    const lensR = 3.1;
    const lensSteps = 24;
    for (let i = 0; i <= lensSteps; i++) {
      const r = (i / lensSteps) * lensR;
      const sag = (r * r) / (2 * 8.5);
      lensPts.push(new THREE.Vector2(r, sag));
    }
    lensPts.push(new THREE.Vector2(lensR, 0.62));
    lensPts.push(new THREE.Vector2(0, 0.62));
    const lensGeo = new THREE.LatheGeometry(lensPts, 48);
    const lensMesh = new THREE.Mesh(lensGeo, this.makeOpticalGlassMaterial('#9DC2ED', 0.22));
    lensMesh.renderOrder = 4;
    this.nrLensGroup.add(lensMesh);

    // Precision brass retaining ring with knurled bevels
    const retainRing = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.14, 14, 48), brassMat);
    retainRing.rotation.x = Math.PI / 2;
    retainRing.position.set(0, 0.58, 0);
    this.nrLensGroup.add(retainRing);

    // 3 precision satin-brass leveling/pressure micrometer thumb-screws spaced 120° apart
    for (let k = 0; k < 3; k++) {
      const ang = (k * Math.PI * 2) / 3;
      const screwGroup = new THREE.Group();
      screwGroup.position.set(Math.cos(ang) * 3.35, 0.65, Math.sin(ang) * 3.35);

      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.38, 20), brassMat);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.72, 12), mountMat);
      shaft.position.y = -0.32;
      screwGroup.add(knob, shaft);
      this.nrLensGroup.add(screwGroup);
    }
    g.add(this.nrLensGroup);

    // 3. Newton's rings shader for contact area and overhead observation screen
    const newtonShaderDef = {
      uniforms: {
        uWavelength: { value: 589.0 },
        uIsWhiteLight: { value: 0.0 },
        uCurvatureRadius: { value: 2.0 },
        uFilmIndex: { value: 1.0 },
        uCentralGap: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uWavelength;
        uniform float uIsWhiteLight;
        uniform float uCurvatureRadius;
        uniform float uFilmIndex;
        uniform float uCentralGap;
        varying vec2 vUv;

        vec3 spectralColor(float lam) {
          if (lam >= 620.0) return vec3(0.88, 0.14, 0.14);
          if (lam >= 590.0) return vec3(0.95, 0.48, 0.08);
          if (lam >= 560.0) return vec3(0.92, 0.76, 0.04);
          if (lam >= 510.0) return vec3(0.08, 0.76, 0.44);
          if (lam >= 480.0) return vec3(0.05, 0.72, 0.88);
          if (lam >= 440.0) return vec3(0.18, 0.42, 0.94);
          return vec3(0.52, 0.22, 0.92);
        }

        void main() {
          vec2 center = vec2(0.5, 0.5);
          float rNorm = length(vUv - center) * 2.0;
          if (rNorm > 1.0) {
            discard;
          }
          float rMm = rNorm * 6.2;
          float rM = rMm * 1e-3;

          float eM = uCentralGap * 1e-9 + (rM * rM) / (2.0 * max(0.5, uCurvatureRadius));

          vec3 finalColor = vec3(0.0);

          if (uIsWhiteLight > 0.5) {
            float lams[7];
            lams[0] = 650.0;
            lams[1] = 605.0;
            lams[2] = 575.0;
            lams[3] = 535.0;
            lams[4] = 495.0;
            lams[5] = 455.0;
            lams[6] = 415.0;

            vec3 accum = vec3(0.0);
            for (int i = 0; i < 7; i++) {
              float lamM = lams[i] * 1e-9;
              float phase = (2.0 * 3.14159265 * uFilmIndex * eM) / lamM;
              float I = sin(phase) * sin(phase);
              accum += spectralColor(lams[i]) * I;
            }
            accum /= 7.0;

            float coherence = exp(-rM * rM * 2.8 / (0.65 * max(0.5, uCurvatureRadius) * 1e-6));
            finalColor = mix(vec3(0.72, 0.74, 0.78), accum * 1.5, coherence);
            float centerDark = smoothstep(0.0, 0.04, rNorm + uCentralGap * 0.002);
            if (uCentralGap < 5.0) {
              finalColor *= centerDark;
            }
          } else {
            float lamM = uWavelength * 1e-9;
            float phase = (2.0 * 3.14159265 * uFilmIndex * eM) / lamM;
            float I = sin(phase) * sin(phase);

            vec3 baseHue = spectralColor(uWavelength);
            vec3 darkBase = vec3(0.012, 0.016, 0.024);
            finalColor = mix(darkBase, baseHue * 0.95, I);
            finalColor += vec3(0.95, 0.98, 1.0) * pow(I, 5.0) * 0.22;
          }

          float edgeAlpha = 1.0 - smoothstep(0.96, 1.0, rNorm);
          gl_FragColor = vec4(finalColor, edgeAlpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    };

    // 4. Contact rings disc at the lens-plate interface (y = -3.48)
    this.nrContactRingsMat = new THREE.ShaderMaterial({
      ...newtonShaderDef,
      uniforms: THREE.UniformsUtils.clone(newtonShaderDef.uniforms),
    });
    const contactDisc = new THREE.Mesh(new THREE.CircleGeometry(3.08, 48), this.nrContactRingsMat);
    contactDisc.rotation.x = -Math.PI / 2;
    contactDisc.position.set(0, -3.48, 0);
    g.add(contactDisc);

    // 5. Overhead 45° Semi-Transparent Beam Splitter Plate at y = -0.5
    const splitterGroup = new THREE.Group();
    splitterGroup.position.set(0, -0.5, 0);

    const bsFrame = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 4.8), mountMat);
    bsFrame.rotation.z = Math.PI / 4;
    splitterGroup.add(bsFrame);

    const bsGlass = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.08, 4.4),
      new THREE.MeshStandardMaterial({
        color: '#98C2F0',
        emissive: '#183254',
        emissiveIntensity: 0.15,
        roughness: 0.18,
        metalness: 0.45,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    bsGlass.rotation.z = Math.PI / 4;
    splitterGroup.add(bsGlass);

    const bsPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.2, 16), mountMat);
    bsPost.position.set(0, -1.6, -2.4);
    splitterGroup.add(bsPost);
    g.add(splitterGroup);

    // 6. Collimated horizontal incident beam from left (x = -7.4) heading to the 45° splitter
    this.nrSourceBeam = this.makeBeamCylinder('#F59E0B', 0.72, false);
    g.add(this.nrSourceBeam);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 2.2, 24), mountMat);
    lamp.rotation.z = Math.PI / 2;
    lamp.position.set(-7.2, -0.5, 0);
    const lampRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 12, 32), brassMat);
    lampRim.rotation.y = Math.PI / 2;
    lampRim.position.set(-6.1, -0.5, 0);
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 3.6, 16), mountMat);
    lampPost.position.set(-7.2, -2.3, 0);
    g.add(lamp, lampRim, lampPost);

    this.nrDownBeam = this.makeBeamCylinder('#F59E0B', 0.64, false);
    g.add(this.nrDownBeam);

    // 7. Upper / angled high-contrast Observation Screen at y = 3.6, x = 0, z = 0
    const screenGroup = new THREE.Group();
    screenGroup.position.set(0, 3.6, 0);
    screenGroup.rotation.x = 0.42;

    const screenBox = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.8, 0.32, 40), mountMat);
    screenBox.rotation.x = Math.PI / 2;
    screenGroup.add(screenBox);

    const screenRim = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.065, 12, 48), brassMat);
    screenGroup.add(screenRim);

    this.nrScreenMat = new THREE.ShaderMaterial({
      ...newtonShaderDef,
      uniforms: THREE.UniformsUtils.clone(newtonShaderDef.uniforms),
    });
    const screenDisc = new THREE.Mesh(new THREE.CircleGeometry(2.58, 48), this.nrScreenMat);
    screenDisc.position.set(0, 0, 0.17);
    screenGroup.add(screenDisc);

    const ocularTube = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.88, 2.2, 24), mountMat);
    ocularTube.position.set(0, 1.4, 0);
    g.add(ocularTube);
    g.add(screenGroup);

    // 8. Interactive raycast hit proxies
    this.createHitProxy(
      g,
      'lens-stage',
      'newtons-rings',
      '平凸透镜与微调压圈',
      '调节曲率半径 R 与微隙抬升 e₀',
      ['curvatureRadius', 'centralGap'],
      [6.4, 2.2, 6.4],
      [0, -3.2, 0],
    );
    this.createHitProxy(
      g,
      'light-source',
      'newtons-rings',
      '准直照明光源',
      '单色光波长与白光模式切换',
      ['wavelength', 'isWhiteLight'],
      [3.2, 3.2, 3.2],
      [-7.2, -0.5, 0],
    );
    this.createHitProxy(
      g,
      'film-medium',
      'newtons-rings',
      '接触薄膜介质层',
      '注入空气、水或浸油改变介质折射率',
      ['filmIndex'],
      [6.8, 1.8, 6.8],
      [0, -3.8, 0],
    );
    this.createHitProxy(
      g,
      'view-screen',
      'newtons-rings',
      '等厚干涉观察显微屏',
      '放大观察内疏外密暗环与中心状态',
      ['centralGap', 'curvatureRadius'],
      [5.5, 3.0, 5.5],
      [0, 3.6, 0],
    );

    this.registerLab('newtons-rings', g);
  }

  private updateNewtonsRingsLab(params: LabParamValues) {
    const wavelength = params.wavelength ?? 589;
    const isWhite = (params.isWhiteLight ?? 0) > 0.5 ? 1.0 : 0.0;
    const curvatureRadius = params.curvatureRadius ?? 2.0;
    const filmIndex = params.filmIndex ?? 1.0;
    const centralGap = params.centralGap ?? 0;

    _colTmp.set(isWhite > 0.5 ? '#F8FAFC' : wavelengthToHex(wavelength));

    const liftY = (centralGap / 600) * 0.35;
    this.nrLensGroup.position.set(0, -3.49 + liftY, 0);

    for (const mat of [this.nrContactRingsMat, this.nrScreenMat]) {
      mat.uniforms.uWavelength.value = wavelength;
      mat.uniforms.uIsWhiteLight.value = isWhite;
      mat.uniforms.uCurvatureRadius.value = curvatureRadius;
      mat.uniforms.uFilmIndex.value = filmIndex;
      mat.uniforms.uCentralGap.value = centralGap;
    }

    _vA.set(-6.1, -0.5, 0);
    _vB.set(0, -0.5, 0);
    this.positionBeamBetween(this.nrSourceBeam, _vA, _vB, isWhite > 0.5 ? 0.12 : 0.08);
    const srcMat = this.nrSourceBeam.material as THREE.MeshBasicMaterial;
    srcMat.color.copy(_colTmp);
    srcMat.opacity = isWhite > 0.5 ? 0.65 : 0.88;

    _vA.set(0, -0.5, 0);
    _vB.set(0, -3.48 + liftY, 0);
    this.positionBeamBetween(this.nrDownBeam, _vA, _vB, isWhite > 0.5 ? 0.14 : 0.09);
    const downMat = this.nrDownBeam.material as THREE.MeshBasicMaterial;
    downMat.color.copy(_colTmp);
    downMat.opacity = isWhite > 0.5 ? 0.55 : 0.78;
  }

  // ============================================================================
  // LAB 8: SOAP BUBBLE THIN-FILM INTERFERENCE (Iridescence + Newton's Black Film)
  // ============================================================================
  private buildSoapBubbleLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // 1. Heavy vibration-isolation pedestal & solution collection tray
    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.8, 0.44, 36), mountMat);
    basePlate.position.set(0, -4.18, 0);
    g.add(basePlate);

    const petriTray = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.3, 0.28, 36),
      new THREE.MeshStandardMaterial({
        color: '#131B2A',
        roughness: 0.35,
        metalness: 0.6,
      }),
    );
    petriTray.position.set(0, -3.85, 0);
    g.add(petriTray);

    const trayRim = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.06, 12, 48), brassMat);
    trayRim.rotation.x = Math.PI / 2;
    trayRim.position.set(0, -3.71, 0);
    g.add(trayRim);

    const liquidMesh = new THREE.Mesh(
      new THREE.CircleGeometry(3.15, 36),
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        roughness: 0.12,
        metalness: 0.3,
        transparent: true,
        opacity: 0.65,
      }),
    );
    liquidMesh.rotation.x = -Math.PI / 2;
    liquidMesh.position.set(0, -3.7, 0);
    g.add(liquidMesh);

    const verticalPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 2.2, 16), mountMat);
    verticalPost.position.set(0, -2.7, 0);
    g.add(verticalPost);

    const bubbleRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.08, 14, 48), brassMat);
    bubbleRing.rotation.x = Math.PI / 2;
    bubbleRing.position.set(0, -1.6, 0);
    g.add(bubbleRing);

    // 2. Soap Bubble 3D Sphere with custom GLSL thin-film iridescence shader
    this.sbBubbleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uBaseThickness: { value: 340.0 },
        uGravityDrain: { value: 0.55 },
        uSoapIndex: { value: 1.34 },
        uMarangoniSpeed: { value: 0.4 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPosition;
        varying vec3 vNormal;
        varying vec2 vUv;

        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uBaseThickness;
        uniform float uGravityDrain;
        uniform float uSoapIndex;
        uniform float uMarangoniSpeed;

        varying vec3 vWorldPosition;
        varying vec3 vNormal;
        varying vec2 vUv;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPosition);
          vec3 n = normalize(vNormal);
          if (dot(viewDir, n) < 0.0) {
            n = -n;
          }

          float cosThetaI = max(0.01, dot(n, viewDir));
          float sin2I = 1.0 - cosThetaI * cosThetaI;
          float sin2T = sin2I / (uSoapIndex * uSoapIndex);
          float cosThetaT = sqrt(max(0.0, 1.0 - sin2T));

          float normY = clamp((vWorldPosition.y - 0.5) / 2.65, -1.0, 1.0);
          float tY = (normY + 1.0) * 0.5;

          float topD = max(10.0, uBaseThickness * max(0.02, 1.0 - uGravityDrain * 0.92));
          float botD = uBaseThickness * (1.0 + uGravityDrain * 0.85);
          float dGrad = mix(botD, topD, pow(tY, 1.35));

          float phi = atan(vWorldPosition.z, vWorldPosition.x);
          float speed = uMarangoniSpeed * 1.5;
          float swirl = sin(3.0 * phi + 2.4 * normY + uTime * speed)
                      + 0.55 * cos(5.0 * phi - 1.8 * normY + uTime * speed * 1.4);
          float dEff = max(5.0, dGrad + swirl * 36.0 * (uMarangoniSpeed / 0.5));

          float phaseR = (2.0 * 3.14159265 * uSoapIndex * dEff * cosThetaT) / 645.0;
          float phaseG = (2.0 * 3.14159265 * uSoapIndex * dEff * cosThetaT) / 530.0;
          float phaseB = (2.0 * 3.14159265 * uSoapIndex * dEff * cosThetaT) / 460.0;

          float iridR = sin(phaseR) * sin(phaseR);
          float iridG = sin(phaseG) * sin(phaseG);
          float iridB = sin(phaseB) * sin(phaseB);

          vec3 iridColor = vec3(iridR, iridG, iridB);

          if (dEff > 800.0) {
            float thickWash = clamp((dEff - 800.0) / 400.0, 0.0, 1.0);
            iridColor = mix(iridColor, vec3(0.82, 0.84, 0.88), thickWash * 0.65);
          }

          float blackFilmFactor = smoothstep(12.0, 35.0, dEff);
          iridColor *= blackFilmFactor;

          float fresnel = 0.04 + 0.96 * pow(1.0 - cosThetaI, 4.0);
          vec3 glintColor = vec3(1.0, 0.98, 0.94) * pow(1.0 - cosThetaI, 6.0) * 0.65;

          vec3 finalColor = iridColor * 0.88 + glintColor;

          float alpha = mix(0.18, 0.72, fresnel);
          alpha = mix(0.08, alpha, blackFilmFactor * 0.75 + 0.25);

          gl_FragColor = vec4(finalColor, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const bubbleGeo = new THREE.SphereGeometry(2.65, 64, 48);
    this.sbBubbleMesh = new THREE.Mesh(bubbleGeo, this.sbBubbleMat);
    this.sbBubbleMesh.position.set(0, 0.5, 0);
    this.sbBubbleMesh.renderOrder = 4;
    g.add(this.sbBubbleMesh);

    const glowRim = new THREE.Mesh(
      new THREE.TorusGeometry(2.66, 0.015, 12, 64),
      new THREE.MeshBasicMaterial({
        color: '#E0F2FE',
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    glowRim.position.copy(this.sbBubbleMesh.position);
    g.add(glowRim);

    this.createHitProxy(
      g,
      'bubble-film',
      'soap-bubble',
      '肥皂泡纳米薄膜',
      '调节基准膜厚 d₀ 与重力排液梯度',
      ['baseThickness', 'gravityDrain'],
      [5.6, 5.6, 5.6],
      [0, 0.5, 0],
    );
    this.createHitProxy(
      g,
      'liquid-solution',
      'soap-bubble',
      '皂液配方与流变',
      '调节皂液折射率与马兰戈尼涡流速度',
      ['soapIndex', 'marangoniSpeed'],
      [6.8, 1.8, 6.8],
      [0, -3.8, 0],
    );

    this.registerLab('soap-bubble', g);
  }

  private updateSoapBubbleLab(params: LabParamValues, elapsed: number) {
    const baseThickness = params.baseThickness ?? 340;
    const gravityDrain = (params.gravityDrain ?? 55) / 100;
    const soapIndex = params.soapIndex ?? 1.34;
    const marangoniSpeed = (params.marangoniSpeed ?? 40) / 100;

    this.sbBubbleMat.uniforms.uTime.value = elapsed;
    this.sbBubbleMat.uniforms.uBaseThickness.value = baseThickness;
    this.sbBubbleMat.uniforms.uGravityDrain.value = gravityDrain;
    this.sbBubbleMat.uniforms.uSoapIndex.value = soapIndex;
    this.sbBubbleMat.uniforms.uMarangoniSpeed.value = marangoniSpeed;
  }

  // ============================================================================
  // LAB 9: COMPOUND MICROSCOPE IMAGING & ABBE LIMIT (Precision Bench + Realtime Eyepiece FOV)
  // ============================================================================
  private buildMicroscopeLab() {
    const g = new THREE.Group();
    const mountMat = this.makeAnodizedBlackMaterial();
    const brassMat = this.makeSatinBrassMaterial();

    // 1. Dovetail optical bench rail running horizontally along X (-7.6 to +7.6)
    const rail = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.32, 1.6), mountMat);
    rail.position.set(0, -3.95, 0);
    g.add(rail);

    const railTrim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(15.22, 0.33, 1.62)),
      new THREE.LineBasicMaterial({ color: '#8FA2BE', transparent: true, opacity: 0.35 }),
    );
    railTrim.position.copy(rail.position);
    g.add(railTrim);

    // 2. Köhler Lamp housing & Collector lens on left (x = -7.0 to -5.6)
    const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.82, 1.8, 24), mountMat);
    lampBody.rotation.z = Math.PI / 2;
    lampBody.position.set(-6.6, 0, 0);
    const lampRim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.05, 12, 32), brassMat);
    lampRim.rotation.y = Math.PI / 2;
    lampRim.position.set(-5.7, 0, 0);
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 3.8, 16), mountMat);
    lampPost.position.set(-6.6, -2.0, 0);
    g.add(lampBody, lampRim, lampPost);

    // 3. Substage Condenser assembly with iris diaphragm (x = -4.8)
    const condenser = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 1.1, 24), mountMat);
    condenser.rotation.z = Math.PI / 2;
    condenser.position.set(-4.8, 0, 0);
    const irisRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 12, 32), brassMat);
    irisRing.rotation.y = Math.PI / 2;
    irisRing.position.set(-4.25, 0, 0);
    const condPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 3.8, 16), mountMat);
    condPost.position.set(-4.8, -2.0, 0);
    g.add(condenser, irisRing, condPost);

    // 4. Precision Mechanical Specimen Stage & Slide (x = -3.2)
    this.cmStageGroup = new THREE.Group();
    this.cmStageGroup.position.set(-3.2, 0, 0);

    const stagePlates = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 3.2), mountMat);
    this.cmStageGroup.add(stagePlates);

    const stageAperture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 0.26, 24),
      new THREE.MeshBasicMaterial({ color: '#0A0F1D' }),
    );
    stageAperture.rotation.z = Math.PI / 2;
    this.cmStageGroup.add(stageAperture);

    // Glass specimen slide with diatom specimen
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 1.4), this.makeOpticalGlassMaterial('#93C5FD', 0.28));
    slide.position.set(0.14, 0, 0);
    this.cmStageGroup.add(slide);

    // Illuminated specimen spot on slide
    this.cmSlideSpotMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 24),
      new THREE.MeshBasicMaterial({ color: '#22D3EE', transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    this.cmSlideSpotMesh.rotation.y = -Math.PI / 2;
    this.cmSlideSpotMesh.position.set(0.18, 0, 0);
    this.cmStageGroup.add(this.cmSlideSpotMesh);

    // Stage micrometer dual vernier fine-focus knobs at bottom
    const knobL = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.32, 24), brassMat);
    knobL.rotation.x = Math.PI / 2;
    knobL.position.set(0, -1.7, 1.7);
    const knobR = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.32, 24), brassMat);
    knobR.rotation.x = Math.PI / 2;
    knobR.position.set(0, -1.7, -1.7);
    const stagePost = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 2.2, 16), mountMat);
    stagePost.position.set(0, -2.8, 0);
    this.cmStageGroup.add(knobL, knobR, stagePost);
    g.add(this.cmStageGroup);

    // 5. Objective Lens Rotating Nosepiece Turret (x = -1.4)
    const turretGroup = new THREE.Group();
    turretGroup.position.set(-1.4, 0, 0);
    const turretHub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.35, 0.44, 32), mountMat);
    turretHub.rotation.z = Math.PI / 2;
    turretGroup.add(turretHub);

    // 3 objective lens barrels with DIN color bands (10x yellow, 40x blue, 100x white)
    const objSpecs = [
      { mag: 10, color: '#EAB308', ang: 0 },
      { mag: 40, color: '#3B82F6', ang: (Math.PI * 2) / 3 },
      { mag: 100, color: '#F8FAFC', ang: (Math.PI * 4) / 3 },
    ];
    for (const spec of objSpecs) {
      const objBarrel = new THREE.Group();
      objBarrel.position.set(-0.55, Math.sin(spec.ang) * 0.72, Math.cos(spec.ang) * 0.72);
      const bMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 1.1, 20), mountMat);
      bMesh.rotation.z = Math.PI / 2;
      const bBand = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 10, 24), new THREE.MeshBasicMaterial({ color: spec.color }));
      bBand.rotation.y = Math.PI / 2;
      bBand.position.set(0.15, 0, 0);
      objBarrel.add(bMesh, bBand);
      turretGroup.add(objBarrel);
    }
    const turretPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.8, 16), mountMat);
    turretPost.position.set(0, -2.0, 0);
    turretGroup.add(turretPost);
    g.add(turretGroup);

    // 6. Suspended Intermediate Real Image Plane (x = 1.6)
    const interFrame = new THREE.Mesh(
      new THREE.RingGeometry(1.28, 1.38, 36),
      new THREE.MeshBasicMaterial({ color: '#D8B675', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    interFrame.rotation.y = -Math.PI / 2;
    interFrame.position.set(1.6, 0, 0);
    g.add(interFrame);

    this.cmInterImageMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.26, 36),
      new THREE.MeshBasicMaterial({
        color: '#22D3EE',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.cmInterImageMesh.rotation.y = -Math.PI / 2;
    this.cmInterImageMesh.position.set(1.605, 0, 0);
    g.add(this.cmInterImageMesh);

    // 7. Eyepiece / Ocular tube (x = 3.6)
    const ocular = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 2.4, 24), mountMat);
    ocular.rotation.z = Math.PI / 2;
    ocular.position.set(3.6, 0, 0);
    const ocularRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 12, 32), brassMat);
    ocularRim.rotation.y = Math.PI / 2;
    ocularRim.position.set(4.8, 0, 0);
    const ocularPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 3.8, 16), mountMat);
    ocularPost.position.set(3.6, -2.0, 0);
    g.add(ocular, ocularRim, ocularPost);

    // 8. Round Eyepiece FOV High-Resolution Observation Display at x = 7.0 (facing slightly towards camera)
    const screenGroup = new THREE.Group();
    screenGroup.position.set(7.0, 0, 0);

    const screenHousing = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.45, 0.42, 48), mountMat);
    screenHousing.rotation.z = Math.PI / 2;
    screenGroup.add(screenHousing);

    const screenBezel = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.08, 14, 48), brassMat);
    screenBezel.rotation.y = Math.PI / 2;
    screenGroup.add(screenBezel);

    const screenPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 3.8, 16), mountMat);
    screenPost.position.set(0, -2.0, 0);
    screenGroup.add(screenPost);

    // Dynamic 512x512 Canvas Texture for microscopic specimen view
    this.cmScreenCanvas = document.createElement('canvas');
    this.cmScreenCanvas.width = 512;
    this.cmScreenCanvas.height = 512;
    this.cmScreenCtx = this.cmScreenCanvas.getContext('2d')!;

    this.cmScreenTex = new THREE.CanvasTexture(this.cmScreenCanvas);
    this.cmScreenTex.colorSpace = THREE.SRGBColorSpace;
    this.cmScreenTex.anisotropy = 4;

    const screenGeo = new THREE.CircleGeometry(2.28, 48);
    const screenMat = new THREE.MeshBasicMaterial({
      map: this.cmScreenTex,
      side: THREE.DoubleSide,
    });
    this.cmScreenMesh = new THREE.Mesh(screenGeo, screenMat);
    this.cmScreenMesh.rotation.y = -Math.PI / 2;
    this.cmScreenMesh.position.set(-0.21, 0, 0);
    screenGroup.add(this.cmScreenMesh);
    g.add(screenGroup);

    // 9. Precision ray tracing lines connecting the entire optical train
    const rayLineCount = 18;
    this.cmRayGeo = new THREE.BufferGeometry();
    this.cmRayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rayLineCount * 2 * 3), 3));
    this.cmRayLines = new THREE.LineSegments(
      this.cmRayGeo,
      new THREE.LineBasicMaterial({
        color: '#38BDF8',
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    );
    g.add(this.cmRayLines);

    // 10. Interactive raycast hit proxies
    this.createHitProxy(
      g,
      'micro-stage',
      'compound-microscope',
      '载物台微调焦机构',
      '微调物距合焦与离焦状态',
      ['stageFocus'],
      [3.0, 4.2, 3.5],
      [-3.2, 0, 0],
    );
    this.createHitProxy(
      g,
      'objective-lens',
      'compound-microscope',
      '显微物镜转换器',
      '切换标称倍率与数值孔径 NA',
      ['numericalAperture', 'objectiveMag'],
      [3.2, 3.8, 3.8],
      [-1.4, 0, 0],
    );
    this.createHitProxy(
      g,
      'light-source',
      'compound-microscope',
      '柯勒照明聚光光源',
      '调节照明波长 λ 验证阿贝极限',
      ['wavelength'],
      [3.4, 3.4, 3.4],
      [-6.6, 0, 0],
    );
    this.createHitProxy(
      g,
      'eyepiece-screen',
      'compound-microscope',
      '目镜视野高清监视屏',
      '观察标本像、阿贝分辨双线与失焦弥散',
      ['stageFocus', 'numericalAperture'],
      [3.2, 5.0, 5.0],
      [7.0, 0, 0],
    );

    this.registerLab('compound-microscope', g);
  }

  private renderMicroscopeScreen(
    focus: number,
    na: number,
    mag: number,
    wavelength: number,
  ) {
    const ctx = this.cmScreenCtx;
    if (!ctx) return;
    const w = 512;
    const h = 512;
    const cx = w / 2;
    const cy = h / 2;
    const rAperture = 236;

    ctx.clearRect(0, 0, w, h);

    // Outer dark bezel background
    ctx.fillStyle = '#060A14';
    ctx.fillRect(0, 0, w, h);

    // Circular microscopic aperture clipping path
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rAperture, 0, Math.PI * 2);
    ctx.clip();

    // Microscopic brightfield illuminated background tint based on wavelength
    const waveHex = wavelengthToHex(wavelength);
    const bgGrad = ctx.createRadialGradient(cx, cy, 30, cx, cy, rAperture);
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(0.35, waveHex);
    bgGrad.addColorStop(0.85, '#0E1726');
    bgGrad.addColorStop(1, '#050811');
    ctx.fillStyle = bgGrad;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1.0;

    // Defocus blur application
    const blurPx = Math.abs(focus) * 14.0;
    ctx.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(1)}px)` : 'none';

    // 1. Draw Inverted Test Specimen "F" (real inverted intermediate image scaled by magnification)
    ctx.save();
    ctx.translate(cx - 36, cy);
    ctx.rotate(Math.PI); // Inverted by microscope optics!
    const scale = (mag / 40) * 1.15;
    ctx.scale(scale, scale);

    ctx.fillStyle = '#0B132B';
    ctx.strokeStyle = '#F5D38E';
    ctx.lineWidth = 1.5;

    // Letter "F" geometry
    ctx.beginPath();
    ctx.rect(-10, -32, 10, 64); // vertical stem
    ctx.rect(0, -32, 28, 10);   // top arm
    ctx.rect(0, -8, 18, 9);     // middle arm
    ctx.fill();
    ctx.stroke();

    // Cellular nucleus micro-organelles around the specimen
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    for (let i = 0; i < 6; i++) {
      const ox = Math.sin(i * 1.2) * 45;
      const oy = Math.cos(i * 1.4) * 45;
      ctx.beginPath();
      ctx.arc(ox, oy, 7 + (i % 3) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Abbe Diffraction Resolution Test: Twin Diatom Micro-Lines (spacing = 0.55 μm)
    // d_min = 0.61 * lambda / NA (in micrometers)
    const dMinUm = (0.61 * (wavelength * 1e-3)) / Math.max(0.1, na);
    const isResolved = dMinUm <= 0.58;
    const isMarginal = !isResolved && dMinUm <= 0.72;

    ctx.save();
    ctx.translate(cx + 64, cy);
    const lineSpacingPx = 18 * (mag / 40);

    if (isResolved) {
      // TWO CLEARLY RESOLVED TWIN PARALLEL MICRO-LINES WITH SHARP DARK DIP BETWEEN THEM
      ctx.fillStyle = '#020617';
      ctx.fillRect(-lineSpacingPx * 0.5 - 2.5, -48, 5, 96);
      ctx.fillRect(lineSpacingPx * 0.5 - 2.5, -48, 5, 96);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-lineSpacingPx * 0.5 - 2.5, -48, 5, 96);
      ctx.strokeRect(lineSpacingPx * 0.5 - 2.5, -48, 5, 96);
    } else if (isMarginal) {
      // MARGINALLY RESOLVED (RAYLEIGH LIMIT): LOW CONTRAST MERGING
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(-lineSpacingPx * 0.5 - 4, -48, lineSpacingPx + 8, 96);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(-1.5, -46, 3, 92);
    } else {
      // COMPLETELY UNRESOLVED: DIFFRACTION DISCS BLUR INTO SINGLE DIFFUSE SMEAR
      ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
      ctx.beginPath();
      ctx.roundRect(-lineSpacingPx * 0.7, -48, lineSpacingPx * 1.4, 96, 14);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore(); // restore clipping

    // 3. Precision Eyepiece Reticle & Metric Micrometer Scale (drawn with NO blur!)
    ctx.filter = 'none';

    // Circular field rim
    ctx.strokeStyle = 'rgba(245, 211, 142, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rAperture, 0, Math.PI * 2);
    ctx.stroke();

    // Concentric reticle rings
    ctx.strokeStyle = 'rgba(186, 214, 248, 0.22)';
    ctx.lineWidth = 1;
    for (const r of [80, 160]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs with micrometer division ticks
    ctx.beginPath();
    ctx.moveTo(cx - rAperture + 12, cy);
    ctx.lineTo(cx + rAperture - 12, cy);
    ctx.moveTo(cx, cy - rAperture + 12);
    ctx.lineTo(cx, cy + rAperture - 12);
    ctx.stroke();

    // 100-division micrometer tick marks along horizontal axis
    for (let x = cx - 180; x <= cx + 180; x += 18) {
      const isMajor = Math.round((x - cx) / 18) % 5 === 0;
      const tickH = isMajor ? 8 : 4;
      ctx.beginPath();
      ctx.moveTo(x, cy - tickH);
      ctx.lineTo(x, cy + tickH);
      ctx.stroke();
    }

    // 4. Live Optical Spec HUD Badges on screen
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = '#F5D38E';
    ctx.fillText(`${mag * 10}×`, 32, 44);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#C8E0FA';
    ctx.fillText(`NA ${na.toFixed(2)} · λ ${wavelength}nm`, 32, 62);
    ctx.fillText(`阿贝极限 d_min = ${dMinUm.toFixed(2)} μm`, 32, 80);

    const resLabel = isResolved ? '双纹已分辨 (0.55μm)' : isMarginal ? '临界分辨' : '衍射重叠 (未分辨)';
    ctx.fillStyle = isResolved ? '#34D399' : isMarginal ? '#FBBF24' : '#F87171';
    ctx.fillText(`[ ${resLabel} ]`, 32, 98);

    if (Math.abs(focus) > 0.05) {
      ctx.fillStyle = '#FB923C';
      ctx.fillText(`离焦 ${focus >= 0 ? '+' : ''}${focus.toFixed(2)} mm`, 32, 116);
    } else {
      ctx.fillStyle = '#38BDF8';
      ctx.fillText('最佳焦平面 (合焦)', 32, 116);
    }

    this.cmScreenTex.needsUpdate = true;
  }

  private updateMicroscopeLab(params: LabParamValues, elapsed: number) {
    const focus = params.stageFocus ?? 0.0;
    const mag = params.objectiveMag ?? 40;
    const na = params.numericalAperture ?? 0.65;
    const wavelength = params.wavelength ?? 535;

    _colTmp.set(wavelengthToHex(wavelength));

    // Move specimen stage slightly along X based on focus offset (-1.0..+1.0 mm -> -0.42..+0.42 3D units)
    const stageShiftX = (focus / 1.0) * 0.42;
    this.cmStageGroup.position.set(-3.2 + stageShiftX, 0, 0);

    const spotMat = this.cmSlideSpotMesh.material as THREE.MeshBasicMaterial;
    spotMat.color.copy(_colTmp);
    spotMat.opacity = 0.75 + Math.sin(elapsed * 4.0) * 0.12;

    const interMat = this.cmInterImageMesh.material as THREE.MeshBasicMaterial;
    interMat.color.copy(_colTmp);
    interMat.opacity = 0.28 + Math.cos(elapsed * 3.5) * 0.08;

    // Render 512x512 microscopic observation screen
    this.renderMicroscopeScreen(focus, na, mag, wavelength);

    // Update ray tracing path lines
    const pos = this.cmRayGeo.getAttribute('position') as THREE.BufferAttribute;
    const stageX = -3.2 + stageShiftX;
    const rays = [
      // Lamp to Condenser
      [-5.7, 0.35, 0, -4.8, 0.45, 0],
      [-5.7, -0.35, 0, -4.8, -0.45, 0],
      // Condenser to Slide
      [-4.2, 0.45, 0, stageX + 0.14, 0.25, 0],
      [-4.2, -0.45, 0, stageX + 0.14, -0.25, 0],
      // Slide to Objective
      [stageX + 0.18, 0.25, 0, -1.4, 0.62, 0],
      [stageX + 0.18, -0.25, 0, -1.4, -0.62, 0],
      // Objective to Intermediate Real Image
      [-1.4, 0.62, 0, 1.6, -0.85, 0],
      [-1.4, -0.62, 0, 1.6, 0.85, 0],
      // Intermediate Image to Eyepiece
      [1.6, -0.85, 0, 3.6, -0.35, 0],
      [1.6, 0.85, 0, 3.6, 0.35, 0],
      // Eyepiece to Monitor Screen
      [4.8, -0.35, 0, 6.8, -1.8, 0],
      [4.8, 0.35, 0, 6.8, 1.8, 0],
    ];

    let ptr = 0;
    for (let r = 0; r < rays.length; r++) {
      pos.setXYZ(ptr++, rays[r][0], rays[r][1], rays[r][2]);
      pos.setXYZ(ptr++, rays[r][3], rays[r][4], rays[r][5]);
    }
    pos.needsUpdate = true;
    (this.cmRayLines.material as THREE.LineBasicMaterial).color.copy(_colTmp);
  }

  public update(
    visible: boolean,
    experimentId: LabExperimentId,
    params: LabParamValues,
    elapsed: number,
  ) {
    // 1. Restore any previously hidden optical ephemera & explosion offsets BEFORE physics updates run
    this.restoreEphemeraVisibility();
    if (this.activeId) {
      this.restoreGroupExplode(this.labGroups.get(this.activeId));
    }
    this.benchGroup.position.y = 0;

    this.root.visible = visible;
    if (!visible) {
      this.hoverReticleBox.visible = false;
      this.explodeGuideLines.visible = false;
      for (const grp of this.labGroups.values()) {
        if (grp) {
          this.restoreGroupExplode(grp);
          grp.visible = false;
        }
      }
      this.activeId = null;
      this.lastExplodeElapsed = elapsed;
      return;
    }

    if (this.activeId !== experimentId) {
      for (const [id, grp] of this.labGroups.entries()) {
        if (grp) {
          this.restoreGroupExplode(grp);
          grp.visible = id === experimentId;
        }
      }
      this.activeId = experimentId;
      this.setHoveredPart(null);
    }

    // 2. Run pure physical simulation & raytracing at exact assembled coordinates
    switch (experimentId) {
      case 'newton-prism':
        this.updateNewtonPrismLab(params);
        break;
      case 'double-slit':
        this.updateDoubleSlitLab(params, elapsed);
        break;
      case 'einstein-photoelectric':
        this.updatePhotoelectricLab(params, elapsed);
        break;
      case 'michelson-interferometer':
        this.updateMichelsonLab(params);
        break;
      case 'fiber-optic':
        this.updateFiberOpticLab(params, elapsed);
        break;
      case 'ruby-laser':
        this.updateRubyLaserLab(params, elapsed);
        break;
      case 'newtons-rings':
        this.updateNewtonsRingsLab(params);
        break;
      case 'soap-bubble':
        this.updateSoapBubbleLab(params, elapsed);
        break;
      case 'compound-microscope':
        this.updateMicroscopeLab(params, elapsed);
        break;
    }

    // 3. Smoothly advance Exploded View progress and apply CAD displacement + golden guide lines
    const dt =
      this.lastExplodeElapsed < 0
        ? 0.016
        : Math.min(0.08, Math.max(0.001, elapsed - this.lastExplodeElapsed));
    this.lastExplodeElapsed = elapsed;
    const speed = this.explodeTarget > this.explodeCurrent ? 7.2 : 5.8;
    this.explodeCurrent += (this.explodeTarget - this.explodeCurrent) * Math.min(1, dt * speed);
    if (Math.abs(this.explodeTarget - this.explodeCurrent) < 0.002) {
      this.explodeCurrent = this.explodeTarget;
    }

    const eased = 1 - Math.pow(1 - this.explodeCurrent, 3);
    const activeGroup = this.labGroups.get(experimentId);
    if (eased > 0.002 && activeGroup) {
      this.benchGroup.position.y = -0.78 * eased;
      const hideEphemera = eased > 0.035;
      let segCount = 0;
      const maxSegs = this.explodeGuidePos.length / 6;

      // 在爆炸拆解图模式下隐藏所有非实体光线/粒子/波前（包括子级嵌套对象）
      if (hideEphemera) {
        activeGroup.traverse((obj) => {
          if (this.opticalEphemera.has(obj) && obj.visible) {
            this.prevVisBeforeExplode.set(obj, true);
            obj.visible = false;
          }
        });
      }

      for (let i = 0; i < activeGroup.children.length; i++) {
        const child = activeGroup.children[i];
        if (this.opticalEphemera.has(child)) continue;
        const baseOffset = this.explodeOffsets.get(child);
        const applied = this.explodeApplied.get(child);
        if (!baseOffset || !applied) continue;

        const ox = baseOffset.x * eased;
        const oy = baseOffset.y * eased;
        const oz = baseOffset.z * eased;

        // Draw subtle golden CAD assembly guide line for real visible hardware components only
        if (
          segCount < maxSegs &&
          child.visible &&
          !child.userData.isLabTarget &&
          baseOffset.lengthSq() > 0.25
        ) {
          const rx = child.position.x;
          const ry = child.position.y;
          const rz = child.position.z;
          const p = segCount * 6;
          this.explodeGuidePos[p] = rx;
          this.explodeGuidePos[p + 1] = ry;
          this.explodeGuidePos[p + 2] = rz;
          this.explodeGuidePos[p + 3] = rx + ox;
          this.explodeGuidePos[p + 4] = ry + oy;
          this.explodeGuidePos[p + 5] = rz + oz;
          segCount++;
        }

        child.position.x += ox;
        child.position.y += oy;
        child.position.z += oz;
        applied.set(ox, oy, oz);
      }

      const gAttr = this.explodeGuideLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      gAttr.needsUpdate = true;
      this.explodeGuideLines.geometry.setDrawRange(0, segCount * 2);
      this.explodeGuideMat.opacity = eased * 0.34;
      this.explodeGuideLines.visible = segCount > 0 && eased > 0.03;
    } else {
      this.explodeGuideLines.visible = false;
    }
  }

  public dispose() {
    this.breadboardTex?.dispose();
    this.breadboardTex = null;
    this.cmScreenTex?.dispose();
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


import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eye } from 'lucide-react';
import {
  wavelengthToHex,
  type LabExperimentId,
  type LabParamValues,
} from '../data/opticsLabPresets';

interface LabPhenomenonScopeProps {
  experimentId: LabExperimentId;
  params: LabParamValues;
}

/** 将可见光波长 (380-700nm) 转换为物理近似线性 RGB (0-1) */
function spectralRgb(nm: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm >= 380 && nm < 440) {
    r = -(nm - 440) / 60;
    b = 1;
  } else if (nm >= 440 && nm < 490) {
    g = (nm - 440) / 50;
    b = 1;
  } else if (nm >= 490 && nm < 510) {
    g = 1;
    b = -(nm - 510) / 20;
  } else if (nm >= 510 && nm < 580) {
    r = (nm - 510) / 70;
    g = 1;
  } else if (nm >= 580 && nm < 645) {
    r = 1;
    g = -(nm - 645) / 65;
  } else if (nm >= 645 && nm <= 700) {
    r = 1;
  }
  let factor = 1;
  if (nm >= 380 && nm < 420) factor = 0.3 + 0.7 * ((nm - 380) / 40);
  else if (nm > 660 && nm <= 700) factor = 0.3 + 0.7 * ((700 - nm) / 40);
  return [
    Math.pow(Math.max(0, r * factor), 0.8),
    Math.pow(Math.max(0, g * factor), 0.8),
    Math.pow(Math.max(0, b * factor), 0.8),
  ];
}

// 预计算白光多波长采样表，用于牛顿环白光模式与肥皂泡光谱积分
const WHITE_SPECTRUM_SAMPLES = Array.from({ length: 15 }, (_, idx) => {
  const nm = 400 + idx * 20; // 400..680nm
  const [r, g, b] = spectralRgb(nm);
  return { nm, r, g, b };
});

const WHITE_NORM: [number, number, number] = WHITE_SPECTRUM_SAMPLES.reduce<[number, number, number]>(
  (acc, s) => [acc[0] + s.r, acc[1] + s.g, acc[2] + s.b],
  [0, 0, 0],
);

/**
 * 07 牛顿环 / 08 肥皂泡 / 09 复式显微镜 专属高清直视光学现象观察窗
 * 固定于画布左上空白安全区，与 3D 镜头交互完全隔离，实时反映严格客观物理规律。
 */
export function LabPhenomenonScope({ experimentId, params }: LabPhenomenonScopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const isSupported =
    experimentId === 'newtons-rings' ||
    experimentId === 'soap-bubble' ||
    experimentId === 'compound-microscope';

  useEffect(() => {
    if (!isSupported || collapsed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 216;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    // 07 牛顿环：高精度俯视等厚干涉读数显微镜实像
    if (experimentId === 'newtons-rings') {
      const w = canvas.width;
      const h = canvas.height;
      const img = ctx.createImageData(w, h);
      const data = img.data;

      const lambdaNm = params.wavelength ?? 589;
      const isWhite = (params.isWhiteLight ?? 0) >= 0.5;
      const R = params.curvatureRadius ?? 2.0; // m
      const n = params.filmIndex ?? 1.0;
      const e0Nm = params.centralGap ?? 0; // nm
      const monoRgb = spectralRgb(lambdaNm);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxRpx = w * 0.48;
      // 视场半径对应物理 3.6 mm
      const maxPhysicalMm = 3.6;

      for (let py = 0; py < h; py++) {
        const dy = py - cy;
        for (let px = 0; px < w; px++) {
          const dx = px - cx;
          const distPx = Math.hypot(dx, dy);
          const idx = (py * w + px) * 4;
          if (distPx > maxRpx) {
            data[idx] = 4;
            data[idx + 1] = 8;
            data[idx + 2] = 18;
            data[idx + 3] = 255;
            continue;
          }

          const rMm = (distPx / maxRpx) * maxPhysicalMm;
          const rMeters = rMm * 1e-3;
          // 球冠空气膜厚度 (nm)：e(r) = r² / (2R) + e0
          const thicknessNm = ((rMeters * rMeters) / (2 * R)) * 1e9 + e0Nm;
          const edgeVignette = 1 - Math.pow(distPx / maxRpx, 6) * 0.45;

          let cr = 0;
          let cg = 0;
          let cb = 0;

          if (isWhite) {
            for (let s = 0; s < WHITE_SPECTRUM_SAMPLES.length; s++) {
              const smp = WHITE_SPECTRUM_SAMPLES[s];
              // 光程差含 λ/2 半波损失 => 反射光强 I ∝ sin²(2π n e / λ)
              const phase = (2 * Math.PI * n * thicknessNm) / smp.nm;
              const refl = Math.pow(Math.sin(phase), 2);
              cr += refl * smp.r;
              cg += refl * smp.g;
              cb += refl * smp.b;
            }
            cr = Math.min(1, (cr / WHITE_NORM[0]) * 1.45) * edgeVignette;
            cg = Math.min(1, (cg / WHITE_NORM[1]) * 1.45) * edgeVignette;
            cb = Math.min(1, (cb / WHITE_NORM[2]) * 1.45) * edgeVignette;
          } else {
            const phase = (2 * Math.PI * n * thicknessNm) / lambdaNm;
            const refl = Math.pow(Math.sin(phase), 2) * edgeVignette;
            cr = monoRgb[0] * refl;
            cg = monoRgb[1] * refl;
            cb = monoRgb[2] * refl;
          }

          data[idx] = Math.round(cr * 255);
          data[idx + 1] = Math.round(cg * 255);
          data[idx + 2] = Math.round(cb * 255);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      // 叠加蔡司读数显微镜毫米十字分划板
      ctx.save();
      ctx.scale(dpr, dpr);
      const mid = size * 0.5;
      const rad = size * 0.48;
      ctx.strokeStyle = 'rgba(245, 211, 142, 0.32)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(mid - rad, mid);
      ctx.lineTo(mid + rad, mid);
      ctx.moveTo(mid, mid - rad);
      ctx.lineTo(mid, mid + rad);
      ctx.stroke();

      // 毫米刻度线 (1mm, 2mm, 3mm)
      ctx.fillStyle = 'rgba(245, 211, 142, 0.75)';
      ctx.font = '9px "JetBrains Mono", monospace';
      for (let mm = 1; mm <= 3; mm++) {
        const offset = (mm / maxPhysicalMm) * rad;
        ctx.beginPath();
        ctx.moveTo(mid + offset, mid - 3.5);
        ctx.lineTo(mid + offset, mid + 3.5);
        ctx.moveTo(mid - offset, mid - 3.5);
        ctx.lineTo(mid - offset, mid + 3.5);
        ctx.stroke();
        ctx.fillText(`${mm}mm`, mid + offset - 8, mid + 12);
      }

      // 圆形镜筒金属边框
      ctx.strokeStyle = 'rgba(245, 211, 142, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mid, mid, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 08 肥皂泡：实时 60fps 薄膜光谱积分 + 重力排液上薄下厚 + 马兰戈尼涡流 + 牛顿黑膜直视窗
    if (experimentId === 'soap-bubble') {
      let rafId = 0;
      const baseD = params.baseThickness ?? 340;
      const gravity = (params.gravityDrain ?? 55) / 100;
      const nSoap = params.soapIndex ?? 1.34;
      const flowSpeed = (params.marangoniSpeed ?? 40) / 100;

      // 用适中网格分辨率做高帧率平滑光谱渲染
      const grid = 140;
      const off = document.createElement('canvas');
      off.width = grid;
      off.height = grid;
      const octx = off.getContext('2d');
      if (!octx) return;
      const img = octx.createImageData(grid, grid);
      const data = img.data;

      const renderFrame = (ts: number) => {
        const t = ts * 0.001 * (0.25 + flowSpeed * 1.35);
        const half = grid * 0.5;
        const rad = grid * 0.46;

        for (let py = 0; py < grid; py++) {
          const ny = (py - half) / rad; // -1 顶部 .. +1 底部
          for (let px = 0; px < grid; px++) {
            const nx = (px - half) / rad;
            const r2 = nx * nx + ny * ny;
            const idx = (py * grid + px) * 4;
            if (r2 > 1.0) {
              data[idx] = 4;
              data[idx + 1] = 8;
              data[idx + 2] = 18;
              data[idx + 3] = 255;
              continue;
            }

            const nz = Math.sqrt(Math.max(0.0001, 1 - r2));
            const sinTi = Math.sqrt(r2);
            const sinTt = Math.min(0.999, sinTi / nSoap);
            const cosTt = Math.sqrt(Math.max(0.001, 1 - sinTt * sinTt));

            // 重力排液：顶部最薄 (ny = -1)，底部最厚 (ny = +1)
            const drainFactor = 1 + gravity * 0.88 * ny;
            // 马兰戈尼热对流涡旋扰动
            const swirl =
              (Math.sin(nx * 5.2 + t * 1.4 + Math.cos(ny * 4.5 - t)) * 0.55 +
                Math.cos((nx * 3.8 - ny * 4.2) + t * 0.9) * 0.45) *
              (0.14 + flowSpeed * 0.14);
            const localD = Math.max(6, baseD * Math.max(0.08, drainFactor) * (1 + swirl * 0.55));

            // 菲涅尔边缘反射增强
            const fresnel = 0.22 + 0.78 * Math.pow(1 - nz, 2.2);

            let cr = 0;
            let cg = 0;
            let cb = 0;
            for (let s = 0; s < WHITE_SPECTRUM_SAMPLES.length; s++) {
              const smp = WHITE_SPECTRUM_SAMPLES[s];
              // 含半波损失 => 反射率 R ∝ sin²(2π n d cosθ_t / λ)
              const phase = (2 * Math.PI * nSoap * localD * cosTt) / smp.nm;
              const refl = Math.pow(Math.sin(phase), 2);
              cr += refl * smp.r;
              cg += refl * smp.g;
              cb += refl * smp.b;
            }

            // 暗室双柔光箱高光
            const spec1 = Math.pow(
              Math.max(0, nx * -0.45 + ny * -0.55 + nz * 0.7),
              28,
            );
            const spec2 = Math.pow(
              Math.max(0, nx * 0.55 + ny * 0.35 + nz * 0.75),
              18,
            );

            // 牛顿黑膜区（d < 35 nm）自然呈现出几乎不反射的深黑透明区
            const boost = 1.65 * (0.45 + fresnel * 0.85);
            const outR = Math.min(1, (cr / WHITE_NORM[0]) * boost + spec1 * 0.75 + spec2 * 0.25);
            const outG = Math.min(1, (cg / WHITE_NORM[1]) * boost + spec1 * 0.82 + spec2 * 0.3);
            const outB = Math.min(1, (cb / WHITE_NORM[2]) * boost + spec1 * 0.95 + spec2 * 0.38);

            data[idx] = Math.round(outR * 255);
            data[idx + 1] = Math.round(outG * 255);
            data[idx + 2] = Math.round(outB * 255);
            data[idx + 3] = 255;
          }
        }
        octx.putImageData(img, 0, 0);

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

        // 标注牛顿黑膜区或重力方向
        ctx.scale(dpr, dpr);
        const topD = Math.max(8, Math.round(baseD * (1 - gravity * 0.88)));
        const botD = Math.round(baseD * (1 + gravity * 0.88));
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = topD < 35 ? '#F5D38E' : 'rgba(229,236,246,0.75)';
        ctx.textAlign = 'center';
        ctx.fillText(
          topD < 35 ? `顶区 ${topD}nm · 牛顿黑膜消光` : `顶区 ${topD} nm（最薄）`,
          size * 0.5,
          14,
        );
        ctx.fillStyle = 'rgba(168,196,232,0.78)';
        ctx.fillText(`底区 ${botD} nm（重力汇集）`, size * 0.5, size - 6);
        ctx.restore();

        rafId = window.requestAnimationFrame(renderFrame);
      };

      rafId = window.requestAnimationFrame(renderFrame);
      return () => window.cancelAnimationFrame(rafId);
    }

    // 09 复式显微镜：高清圆形目镜视野（真实倒立放大 + 离焦弥散 + 阿贝衍射极限双线分辨靶）
    if (experimentId === 'compound-microscope') {
      const stageFocus = params.stageFocus ?? 0; // mm (-1..+1)
      const mag = params.objectiveMag ?? 40; // 10..100
      const na = params.numericalAperture ?? 0.65;
      const lambdaNm = params.wavelength ?? 535;
      const dMinUm = (0.61 * (lambdaNm / 1000)) / na; // μm

      const tintHex = wavelengthToHex(lambdaNm);
      const off = document.createElement('canvas');
      off.width = canvas.width;
      off.height = canvas.height;
      const octx = off.getContext('2d');
      if (!octx) return;

      // 在离屏画布绘制锐利的微观标本（倒立非对称 F + 硅藻细胞 + 1.0/0.5/0.25 μm USAF 精密分辨双线）
      octx.save();
      octx.scale(dpr, dpr);
      const mid = size * 0.5;
      const rad = size * 0.47;

      // 柯勒照明明亮背光底色
      const bgGrad = octx.createRadialGradient(mid, mid, 6, mid, mid, rad);
      bgGrad.addColorStop(0, '#0E1C28');
      bgGrad.addColorStop(0.65, '#07101A');
      bgGrad.addColorStop(1, '#02050B');
      octx.fillStyle = bgGrad;
      octx.fillRect(0, 0, size, size);

      // 照明波长柔光场
      octx.save();
      octx.globalAlpha = 0.24;
      const lightGrad = octx.createRadialGradient(mid, mid, 4, mid, mid, rad);
      lightGrad.addColorStop(0, tintHex);
      lightGrad.addColorStop(1, 'transparent');
      octx.fillStyle = lightGrad;
      octx.fillRect(0, 0, size, size);
      octx.restore();

      // 缩放因子随物镜倍率真实变化（10x -> 0.58, 40x -> 1.0, 100x -> 1.48）
      const zoom = 0.48 + Math.log10(Math.max(10, mag) / 10 + 1) * 0.95;
      octx.translate(mid, mid);
      octx.scale(zoom, zoom);

      // 1) 生物细胞/硅藻椭球轮廓（含细胞核与纹理）
      octx.strokeStyle = tintHex;
      octx.lineWidth = 2.2;
      octx.fillStyle = 'rgba(255,255,255,0.06)';
      octx.beginPath();
      octx.ellipse(-22, 2, 26, 40, -0.18, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();

      // 细胞核与精细颗粒
      octx.fillStyle = 'rgba(245, 211, 142, 0.72)';
      octx.beginPath();
      octx.arc(-24, -6, 7.5, 0, Math.PI * 2);
      octx.fill();

      // 2) 经典倒立非对称字母 "F"（严格体现复式显微镜上下左右完全倒立虚像）
      octx.save();
      octx.translate(-22, 16);
      octx.scale(-1, -1); // 上下左右完全倒立
      octx.fillStyle = '#FFFDF7';
      octx.font = 'bold 26px "JetBrains Mono", monospace';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillText('F', 0, 0);
      octx.restore();

      // 3) 三组标准阿贝分辨测试条纹（1.0 μm / 0.50 μm / 0.25 μm）
      // 根据 d_min 真实调制每组条纹的瑞利对比度（MTF 调制传递函数）
      const drawResolutionBars = (
        yCenter: number,
        pitchUm: number,
        barW: number,
        label: string,
      ) => {
        // 真实光学 MTF：当 pitchUm < dMinUm 时对比度迅速坍塌为模糊灰块
        const ratio = pitchUm / Math.max(0.08, dMinUm);
        const contrast = Math.max(0, Math.min(1, (ratio - 0.78) / 0.65));
        const x0 = 16;

        // 衍射基底糊斑
        octx.fillStyle = `rgba(235, 245, 255, ${(0.28 * (1 - contrast * 0.75)).toFixed(3)})`;
        octx.fillRect(x0, yCenter - 9, 44, 18);

        // 可分辨锐利亮暗双线
        if (contrast > 0.03) {
          octx.fillStyle = `rgba(255, 253, 247, ${(0.95 * contrast).toFixed(3)})`;
          for (let k = 0; k < 5; k++) {
            const bx = x0 + 2 + k * barW * 2;
            if (bx + barW <= x0 + 44) {
              octx.fillRect(bx, yCenter - 8, barW, 16);
            }
          }
        }

        octx.fillStyle = contrast > 0.35 ? '#F5D38E' : 'rgba(200,193,180,0.48)';
        octx.font = '8px "JetBrains Mono", monospace';
        octx.textAlign = 'left';
        octx.fillText(label, x0, yCenter + 18);
      };

      drawResolutionBars(-34, 1.0, 4.2, '1.0 μm');
      drawResolutionBars(0, 0.5, 2.8, '0.5 μm');
      drawResolutionBars(34, 0.25, 1.8, '0.25 μm');

      octx.restore();

      // 将离屏清晰像经真实「离焦弥散 + 阿贝衍射 PSF 模糊」投影到目镜圆形视野
      const defocusBlurPx = Math.abs(stageFocus) * 11.5 * dpr;
      const abbeBlurPx = Math.max(0, (dMinUm - 0.22) * 3.4) * dpr;
      const totalBlur = Math.min(16 * dpr, defocusBlurPx + abbeBlurPx);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // 圆形目镜光阑裁剪
      ctx.beginPath();
      ctx.arc(canvas.width * 0.5, canvas.height * 0.5, canvas.width * 0.47, 0, Math.PI * 2);
      ctx.clip();

      ctx.filter = totalBlur > 0.3 ? `blur(${totalBlur.toFixed(1)}px)` : 'none';
      ctx.drawImage(off, 0, 0);
      ctx.filter = 'none';
      ctx.restore();

      // 叠加清晰不模糊的目镜分划十字线与金属目镜框
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.strokeStyle = 'rgba(245, 211, 142, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(mid - rad, mid);
      ctx.lineTo(mid + rad, mid);
      ctx.moveTo(mid, mid - rad);
      ctx.lineTo(mid, mid + rad);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 211, 142, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(mid, mid, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }, [isSupported, collapsed, experimentId, params]);

  if (!isSupported) return null;

  // 计算实时关键现象状态提示文案
  let title = '';
  let badge = '';
  let hint = '';

  if (experimentId === 'newtons-rings') {
    const isWhite = (params.isWhiteLight ?? 0) >= 0.5;
    const n = params.filmIndex ?? 1.0;
    const e0 = params.centralGap ?? 0;
    const R = params.curvatureRadius ?? 2.0;
    const lam = params.wavelength ?? 589;
    const r1 = Math.sqrt((1 * R * lam * 1e-9) / n) * 1000;
    title = '牛顿环 · 读数显微镜俯视实像';
    badge = isWhite ? '白光虹彩' : `${lam} nm`;
    hint =
      e0 > 0
        ? `间隙抬升 ${e0} nm · 圆环向心吞没 · n=${n.toFixed(2)}`
        : `r₁ = ${r1.toFixed(3)} mm · 中心零级暗斑 · n=${n.toFixed(2)}`;
  } else if (experimentId === 'soap-bubble') {
    const baseD = params.baseThickness ?? 340;
    const grav = (params.gravityDrain ?? 55) / 100;
    const topD = Math.max(8, Math.round(baseD * (1 - grav * 0.88)));
    title = '肥皂泡 · 微距薄膜光谱直视窗';
    badge = topD < 35 ? '牛顿黑膜' : `d₀=${baseD}nm`;
    hint =
      topD < 35
        ? '顶区 d < 35 nm 全波段相消变黑（即将破裂）'
        : '上薄下厚重力排液 + 马兰戈尼涡流实时干涉';
  } else if (experimentId === 'compound-microscope') {
    const sf = params.stageFocus ?? 0;
    const na = params.numericalAperture ?? 0.65;
    const lam = params.wavelength ?? 535;
    const dMin = (0.61 * (lam / 1000)) / na;
    title = '显微镜 · 目镜实时高清视野';
    badge = Math.abs(sf) < 0.05 ? '精准合焦' : `离焦 ${sf > 0 ? '+' : ''}${sf.toFixed(2)}mm`;
    hint = `倒立虚像 · 阿贝极限 d_min = ${dMin.toFixed(2)} μm（右侧为分辨双线）`;
  }

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed top-16 left-3 sm:left-4 z-30 w-[248px] sm:w-[260px] rounded-2xl border border-[#F5D38E]/32 bg-[#060B16]/90 backdrop-blur-xl shadow-[0_16px_44px_rgba(0,0,0,0.85)] overflow-hidden text-[#F5F2EB] transition-all"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-white/[0.03]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Eye className="w-3.5 h-3.5 text-[#F5D38E] shrink-0" />
          <span className="text-[11px] font-semibold text-[#FFFDF7] truncate">{title}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="rounded-full border border-[#F5D38E]/35 bg-[#F5D38E]/12 px-1.5 py-0.5 font-mono text-[9px] text-[#F5D38E]">
            {badge}
          </span>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="text-white/45 hover:text-white transition-colors cursor-pointer p-0.5"
            title={collapsed ? '展开现象高清观察窗' : '收起现象高清观察窗'}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* High-DPI Optical Viewport */}
      {!collapsed && (
        <div className="p-3 flex flex-col items-center gap-2">
          <canvas
            ref={canvasRef}
            className="w-[216px] h-[216px] rounded-xl bg-[#040812] shadow-[inset_0_0_24px_rgba(0,0,0,0.9)]"
          />
          <p className="w-full text-[10px] text-[#C8C1B4] leading-snug text-center">{hint}</p>
        </div>
      )}
    </div>
  );
}

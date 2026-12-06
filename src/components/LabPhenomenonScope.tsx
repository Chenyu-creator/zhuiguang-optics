import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eye } from 'lucide-react';
import {
  computeCauchyIndex,
  solvePrismRay,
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
 * 全 9 大 3D 光学实验专属「高清实时光学现象观察窗」
 * 固定于画布左上空白安全区，与 3D 镜头交互完全隔离，实时反映严格客观物理规律。
 */
export function LabPhenomenonScope({ experimentId, params }: LabPhenomenonScopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 216;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    // =========================================================================
    // 01 牛顿三棱镜色散：高清光谱接收屏 + 柯西偏向角 δ(λ) 曲线
    // =========================================================================
    if (experimentId === 'newton-prism') {
      const theta1 = params.incidentAngle ?? 48;
      const n0 = params.refractiveIndex ?? 1.56;
      const disp = params.dispersion ?? 0.075;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, size, size);

      // 上半区：暗室白光光谱接收屏（y: 12..100）
      const sx = 12;
      const sy = 14;
      const sw = size - 24;
      const sh = 76;
      ctx.fillStyle = '#070C18';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeRect(sx, sy, sw, sh);

      // 逐波长严格求解偏向角 δ(λ) 并投影到光谱屏（偏向角范围 28°..78°）
      const minDeg = 26;
      const maxDeg = 76;
      const samples: { nm: number; dev: number; tir: boolean }[] = [];
      let tirCount = 0;

      for (let nm = 400; nm <= 690; nm += 2) {
        const nLam = computeCauchyIndex(nm, n0, disp);
        const solved = solvePrismRay(theta1, nLam);
        const tir = solved.totalInternalReflection;
        if (tir) tirCount++;
        samples.push({ nm, dev: solved.deviationDeg, tir });

        if (!tir) {
          const u = (solved.deviationDeg - minDeg) / (maxDeg - minDeg);
          if (u >= 0 && u <= 1) {
            const x = sx + 6 + u * (sw - 12);
            const [r, g, b] = spectralRgb(nm);
            const grad = ctx.createLinearGradient(0, sy + 6, 0, sy + sh - 6);
            grad.addColorStop(0, `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},0.15)`);
            grad.addColorStop(0.5, `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},0.95)`);
            grad.addColorStop(1, `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},0.15)`);
            ctx.fillStyle = grad;
            ctx.fillRect(x - 1.6, sy + 8, 3.2, sh - 16);
          }
        }
      }

      // 标注屏上红端/紫端与全反射警示
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(200,193,180,0.75)';
      ctx.textAlign = 'left';
      ctx.fillText('小偏向角 (红)', sx + 4, sy + sh - 3);
      ctx.textAlign = 'right';
      ctx.fillText('大偏向角 (紫)', sx + sw - 4, sy + sh - 3);
      if (tirCount > 0) {
        ctx.fillStyle = '#F87171';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ 短波段在出射面全反射截止', size * 0.5, sy + 13);
      }

      // 下半区：δ(λ) 色散曲线图（y: 112..200）
      const gx = 24;
      const gy = 112;
      const gw = size - 36;
      const gh = 84;
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.stroke();

      // 网格
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      for (let k = 1; k <= 3; k++) {
        const y = gy + (gh * k) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
      }

      // 绘制 δ(λ) 彩色曲线
      for (let i = 1; i < samples.length; i++) {
        const a = samples[i - 1];
        const b = samples[i];
        if (a.tir || b.tir) continue;
        const x1 = gx + ((a.nm - 400) / 290) * gw;
        const x2 = gx + ((b.nm - 400) / 290) * gw;
        const y1 = gy + gh - Math.max(0, Math.min(1, (a.dev - minDeg) / (maxDeg - minDeg))) * gh;
        const y2 = gy + gh - Math.max(0, Math.min(1, (b.dev - minDeg) / (maxDeg - minDeg))) * gh;
        ctx.strokeStyle = wavelengthToHex(b.nm);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(245,211,142,0.85)';
      ctx.textAlign = 'left';
      ctx.fillText('偏向角 δ(λ)', gx + 4, gy + 9);
      ctx.fillStyle = 'rgba(168,196,232,0.75)';
      ctx.fillText('400nm', gx, gy + gh + 11);
      ctx.textAlign = 'right';
      ctx.fillText('700nm', gx + gw, gy + gh + 11);
      ctx.restore();
      return;
    }

    // =========================================================================
    // 02 杨氏双缝干涉：高清直视明暗条纹屏 + I(y) = I₀ cos²(πdy/λL) 光强曲线
    // =========================================================================
    if (experimentId === 'double-slit') {
      const lamNm = params.wavelength ?? 532;
      const dMm = params.slitSeparation ?? 0.32;
      const Lm = params.screenDistance ?? 1.5;
      const fringeMm = ((lamNm * 1e-9 * Lm) / (dMm * 1e-3)) * 1000;
      const [cr, cg, cb] = spectralRgb(lamNm);
      const hex = wavelengthToHex(lamNm);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, size, size);

      // 左侧高清垂直明暗条纹接收屏（x: 12..116, y: 12..196）
      const fx = 12;
      const fy = 12;
      const fw = 100;
      const fh = 186;
      const halfSpanMm = 12.0; // 视场 ±12 mm

      for (let py = 0; py < fh; py++) {
        const yMm = ((py / (fh - 1)) * 2 - 1) * halfSpanMm;
        const beta = (Math.PI * yMm) / Math.max(0.08, fringeMm);
        // 双缝干涉 cos² + 单缝衍射包络 sinc²
        const alpha = beta * 0.16;
        const env = Math.abs(alpha) < 1e-4 ? 1 : Math.pow(Math.sin(alpha) / alpha, 2);
        const intensity = Math.pow(Math.cos(beta), 2) * env;
        const r = Math.round(cr * intensity * 255);
        const g = Math.round(cg * intensity * 255);
        const b = Math.round(cb * intensity * 255);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(fx, fy + py, fw, 1.2);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.strokeRect(fx, fy, fw, fh);

      // 标出中央零级明纹中心线
      ctx.strokeStyle = 'rgba(245,211,142,0.45)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(fx, fy + fh * 0.5);
      ctx.lineTo(size - 12, fy + fh * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // 右侧解析光强分布曲线 I(y)（x: 120..204）
      const gx = 122;
      const gw = size - gx - 12;
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.moveTo(gx, fy);
      ctx.lineTo(gx, fy + fh);
      ctx.stroke();

      ctx.strokeStyle = hex;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let py = 0; py < fh; py++) {
        const yMm = ((py / (fh - 1)) * 2 - 1) * halfSpanMm;
        const beta = (Math.PI * yMm) / Math.max(0.08, fringeMm);
        const alpha = beta * 0.16;
        const env = Math.abs(alpha) < 1e-4 ? 1 : Math.pow(Math.sin(alpha) / alpha, 2);
        const intensity = Math.pow(Math.cos(beta), 2) * env;
        const x = gx + intensity * gw;
        if (py === 0) ctx.moveTo(x, fy + py);
        else ctx.lineTo(x, fy + py);
      }
      ctx.stroke();

      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F5D38E';
      ctx.textAlign = 'left';
      ctx.fillText('I(y) 光强', gx + 4, fy + 10);
      ctx.fillStyle = 'rgba(200,193,180,0.75)';
      ctx.fillText('y=0 零级', gx + 4, fy + fh * 0.5 - 4);
      ctx.fillText(`视场 ±${halfSpanMm}mm`, fx, size - 4);
      ctx.restore();
      return;
    }

    // =========================================================================
    // 03 爱因斯坦光电效应：精密 I-U 伏安特性曲线示波器 + 阈值截止实时监测
    // =========================================================================
    if (experimentId === 'einstein-photoelectric') {
      const lamNm = params.wavelength ?? 310;
      const w0 = params.workFunction ?? 2.28;
      const stopV = params.stoppingVoltage ?? 0; // 反向遏止电压 (V >= 0)
      const intensity = params.intensity ?? 70; // 0..100

      const ePhoton = 1239.84 / lamNm;
      const ekMax = Math.max(0, ePhoton - w0);
      const vs = ekMax; // 截止电压幅值 (V)
      const iSat = ekMax > 0 ? intensity * 0.45 : 0; // μA

      // 在横轴 U ∈ [-4.5V, +2.0V] 计算真实光电管 I(U) 曲线（当前电压 U_cur = -stopV）
      const minV = -4.5;
      const maxV = 2.0;
      const maxI = 50; // μA

      const evalCurrent = (u: number) => {
        if (ekMax <= 0 || u <= -vs) return 0;
        if (u >= 0.6) return iSat;
        // 在 -Vs 到 +0.6V 之间平滑上升至饱和光电流
        const t = (u + vs) / (vs + 0.6);
        return iSat * Math.pow(Math.max(0, Math.min(1, t)), 0.72);
      };

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, size, size);

      // 顶部光子能量 vs 逸出功对比条（y: 12..44）
      const bx = 14;
      const bw = size - 28;
      const maxEv = 6.2;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(bx, 22, bw, 12);
      ctx.fillStyle = ekMax > 0 ? wavelengthToHex(lamNm) : '#EF4444';
      ctx.fillRect(bx, 22, Math.min(1, ePhoton / maxEv) * bw, 12);
      // 逸出功门槛竖线
      const w0X = bx + Math.min(1, w0 / maxEv) * bw;
      ctx.strokeStyle = '#F5D38E';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(w0X, 18);
      ctx.lineTo(w0X, 38);
      ctx.stroke();

      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#E5ECF6';
      ctx.textAlign = 'left';
      ctx.fillText(`hν=${ePhoton.toFixed(2)}eV`, bx, 16);
      ctx.fillStyle = '#F5D38E';
      ctx.textAlign = 'right';
      ctx.fillText(`逸出功 W₀=${w0.toFixed(2)}eV`, bx + bw, 16);

      // 下半区 I-U 伏安曲线示波器（y: 56..190）
      const gx = 26;
      const gy = 58;
      const gw = size - 38;
      const gh = 128;
      const toX = (u: number) => gx + ((u - minV) / (maxV - minV)) * gw;
      const toY = (i: number) => gy + gh - Math.min(1, i / maxI) * gh;

      // 坐标网格与 U=0 纵轴
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let k = 0; k <= 4; k++) {
        const y = gy + (gh * k) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
      }
      const zeroX = toX(0);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(zeroX, gy);
      ctx.lineTo(zeroX, gy + gh);
      ctx.moveTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.stroke();

      // 绘制 I(U) 曲线
      ctx.strokeStyle = ekMax > 0 ? '#38BDF8' : '#EF4444';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let s = 0; s <= 120; s++) {
        const u = minV + ((maxV - minV) * s) / 120;
        const x = toX(u);
        const y = toY(evalCurrent(u));
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 标出截止电压 -Vs
      if (ekMax > 0) {
        const vsX = toX(-vs);
        ctx.strokeStyle = 'rgba(245,211,142,0.75)';
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(vsX, gy + 12);
        ctx.lineTo(vsX, gy + gh);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#F5D38E';
        ctx.textAlign = 'center';
        ctx.fillText(`-Vs=-${vs.toFixed(2)}V`, Math.max(gx + 26, Math.min(gx + gw - 26, vsX)), gy + 10);
      } else {
        ctx.fillStyle = '#F87171';
        ctx.textAlign = 'center';
        ctx.fillText('hν ≤ W₀ · 零光电子截止', gx + gw * 0.5, gy + gh * 0.45);
      }

      // 标出当前反向电压工作点
      const curU = -stopV;
      const curI = evalCurrent(curU);
      const px = toX(Math.max(minV, Math.min(maxV, curU)));
      const py = toY(curI);
      ctx.fillStyle = curI > 0.1 ? '#F5D38E' : '#EF4444';
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFDF7';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(168,196,232,0.8)';
      ctx.textAlign = 'left';
      ctx.fillText('I(μA)', gx - 16, gy - 4);
      ctx.fillText('-4.5V', gx, gy + gh + 12);
      ctx.textAlign = 'center';
      ctx.fillText('0V', zeroX, gy + gh + 12);
      ctx.textAlign = 'right';
      ctx.fillText('+2V', gx + gw, gy + gh + 12);
      ctx.restore();
      return;
    }

    // =========================================================================
    // 04 迈克尔逊干涉仪：高清海丁格等倾干涉同心圆屏 + 中心条纹吞吐相位
    // =========================================================================
    if (experimentId === 'michelson-interferometer') {
      const shiftNm = params.mirrorShift ?? 440;
      const lamNm = params.wavelength ?? 589;
      const monoRgb = spectralRgb(lamNm);

      const w = canvas.width;
      const h = canvas.height;
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxRpx = w * 0.48;
      // 基准空气膜等效厚度 + 动镜微移 Δd
      const dEffNm = 3200 + shiftNm;

      for (let py = 0; py < h; py++) {
        const dy = py - cy;
        for (let px = 0; px < w; px++) {
          const dx = px - cx;
          const dist = Math.hypot(dx, dy);
          const idx = (py * w + px) * 4;
          if (dist > maxRpx) {
            data[idx] = 4;
            data[idx + 1] = 8;
            data[idx + 2] = 18;
            data[idx + 3] = 255;
            continue;
          }
          const rNorm = dist / maxRpx;
          // 视场倾角 θ 最大约 28° => cosθ ≈ sqrt(1 - (0.47 * rNorm)^2)
          const sinT = 0.47 * rNorm;
          const cosT = Math.sqrt(Math.max(0.01, 1 - sinT * sinT));
          const phase = (2 * Math.PI * dEffNm * cosT) / lamNm;
          const vig = 1 - Math.pow(rNorm, 5) * 0.4;
          const refl = Math.pow(Math.cos(phase), 2) * vig;

          data[idx] = Math.round(monoRgb[0] * refl * 255);
          data[idx + 1] = Math.round(monoRgb[1] * refl * 255);
          data[idx + 2] = Math.round(monoRgb[2] * refl * 255);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      ctx.save();
      ctx.scale(dpr, dpr);
      const mid = size * 0.5;
      const rad = size * 0.48;
      ctx.strokeStyle = 'rgba(245,211,142,0.34)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(mid - rad, mid);
      ctx.lineTo(mid + rad, mid);
      ctx.moveTo(mid, mid - rad);
      ctx.lineTo(mid, mid + rad);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245,211,142,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mid, mid, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // =========================================================================
    // 05 光纤全内反射：接收锥剖面图 + 菲涅尔反射率 R(θ_i) 临界角跳变曲线
    // =========================================================================
    if (experimentId === 'fiber-optic') {
      const thetaIn = params.incidentAngle ?? 18;
      const n1 = params.coreIndex ?? 1.52;
      const n2 = Math.min(n1 - 0.02, params.claddingIndex ?? 1.44);
      const na = Math.sqrt(Math.max(0.001, n1 * n1 - n2 * n2));
      const thetaMaxDeg = (Math.asin(Math.min(1, na)) * 180) / Math.PI;
      const thetaCritDeg = (Math.asin(Math.min(1, n2 / n1)) * 180) / Math.PI;
      const sinInside = Math.sin((thetaIn * Math.PI) / 180) / n1;
      const thetaInsideDeg = (Math.asin(Math.min(0.999, sinInside)) * 180) / Math.PI;
      const thetaInterfaceDeg = 90 - thetaInsideDeg;
      const isTir = thetaInterfaceDeg >= thetaCritDeg;

      // 精确菲涅尔平均反射率 R(θ_i)（从 n1 射向 n2）
      const fresnelR = (deg: number) => {
        const rad = (deg * Math.PI) / 180;
        const sinT = (n1 / n2) * Math.sin(rad);
        if (sinT >= 1) return 1;
        const cosI = Math.cos(rad);
        const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
        const rs = (n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT);
        const rp = (n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI);
        return 0.5 * (rs * rs + rp * rp);
      };

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, size, size);

      // 上半区：端面接收锥与芯-包全反射剖面（y: 10..98）
      const cx0 = 74;
      const cy0 = 54;
      // 包层与纤芯
      ctx.fillStyle = 'rgba(56,189,248,0.12)';
      ctx.fillRect(cx0, 18, size - cx0 - 12, 72);
      ctx.fillStyle = 'rgba(56,189,248,0.24)';
      ctx.fillRect(cx0, 34, size - cx0 - 12, 40);
      ctx.strokeStyle = 'rgba(125,211,252,0.45)';
      ctx.strokeRect(cx0, 34, size - cx0 - 12, 40);

      // 接收锥虚线边界 (±θ_max)
      const coneRad = (Math.min(72, thetaMaxDeg) * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(245,211,142,0.5)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0 - Math.cos(coneRad) * 58, cy0 - Math.sin(coneRad) * 58);
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0 - Math.cos(coneRad) * 58, cy0 + Math.sin(coneRad) * 58);
      ctx.stroke();
      ctx.setLineDash([]);

      // 入射光线与纤芯内折射/全反射/漏光折线
      const inRad = (thetaIn * Math.PI) / 180;
      ctx.strokeStyle = isTir ? '#38BDF8' : '#FB7185';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx0 - Math.cos(inRad) * 54, cy0 + Math.sin(inRad) * 54);
      ctx.lineTo(cx0, cy0);
      const hitDx = Math.min(70, 20 / Math.max(0.12, Math.tan((thetaInsideDeg * Math.PI) / 180)));
      ctx.lineTo(cx0 + hitDx, 34);
      if (isTir) {
        ctx.lineTo(Math.min(size - 14, cx0 + hitDx * 2), 74);
      } else {
        // 漏光穿出包层
        ctx.lineTo(Math.min(size - 14, cx0 + hitDx + 28), 14);
      }
      ctx.stroke();

      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = isTir ? '#38BDF8' : '#FB7185';
      ctx.textAlign = 'left';
      ctx.fillText(isTir ? '✓ 100% 全内反射锁光' : '⚠ 超接收角 · 包层漏光', 12, 16);

      // 下半区：菲涅尔反射率 R(θ_i) 曲线（y: 114..196）
      const gx = 26;
      const gy = 114;
      const gw = size - 38;
      const gh = 80;
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.stroke();

      // 绘制 R(θ_i) 曲线 (30°..90°)
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let d = 30; d <= 90; d += 0.5) {
        const x = gx + ((d - 30) / 60) * gw;
        const y = gy + gh - fresnelR(d) * gh;
        if (d === 30) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 临界角竖线 θ_c
      const xc = gx + Math.max(0, Math.min(1, (thetaCritDeg - 30) / 60)) * gw;
      ctx.strokeStyle = '#F5D38E';
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(xc, gy);
      ctx.lineTo(xc, gy + gh);
      ctx.stroke();
      ctx.setLineDash([]);

      // 当前界面入射角点
      const curX = gx + Math.max(0, Math.min(1, (thetaInterfaceDeg - 30) / 60)) * gw;
      const curY = gy + gh - fresnelR(thetaInterfaceDeg) * gh;
      ctx.fillStyle = isTir ? '#38BDF8' : '#FB7185';
      ctx.beginPath();
      ctx.arc(curX, curY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFDF7';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#F5D38E';
      ctx.textAlign = 'center';
      ctx.fillText(`θc=${thetaCritDeg.toFixed(1)}°`, Math.max(gx + 24, Math.min(gx + gw - 24, xc)), gy + 10);
      ctx.fillStyle = 'rgba(168,196,232,0.75)';
      ctx.textAlign = 'left';
      ctx.fillText('R=100%', gx + 3, gy + 9);
      ctx.fillText('30°', gx, gy + gh + 11);
      ctx.textAlign = 'right';
      ctx.fillText('90°', gx + gw, gy + gh + 11);
      ctx.restore();
      return;
    }

    // =========================================================================
    // 06 红宝石激光谐振腔：三能级粒子数反转柱图 + P_out(P_pump) 激光阈值曲线
    // =========================================================================
    if (experimentId === 'ruby-laser') {
      const pump = params.pumpPower ?? 74;
      const refl = params.reflectivity ?? 92;
      const lam = params.wavelength ?? 694;
      // 阈值功率随腔镜反射率升高而降低（高反镜更易起振）
      const pTh = Math.max(18, Math.min(82, 22 + (100 - refl) * 1.45));
      const calcOut = (p: number) =>
        p <= pTh ? 0 : Math.min(100, (p - pTh) * ((100 - refl) * 0.19 + 0.35));
      const pOut = calcOut(pump);
      const isLasing = pOut > 0.5;
      const n2Frac = Math.min(0.86, 0.12 + (pump / 100) * 0.72);
      const n1Frac = 1 - n2Frac;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#040812';
      ctx.fillRect(0, 0, size, size);

      // 上半区：Cr³⁺ 三能级粒子数反转实时分布（y: 12..82）
      const bx = 14;
      const bw = size - 28;
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F5D38E';
      ctx.textAlign = 'left';
      ctx.fillText(
        n2Frac > n1Frac ? '✓ 粒子数反转 ΔN = N₂ - N₁ > 0' : '未达反转阈值（自发荧光）',
        bx,
        16,
      );

      // E2 亚稳态条
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(bx, 24, bw, 15);
      ctx.fillStyle = isLasing ? '#F43F5E' : '#FB923C';
      ctx.fillRect(bx, 24, bw * n2Frac, 15);
      ctx.fillStyle = '#FFFDF7';
      ctx.fillText(`E₂ 亚稳态 ${(n2Frac * 100).toFixed(0)}%`, bx + 5, 35);

      // E1 基态条
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(bx, 45, bw, 15);
      ctx.fillStyle = '#3B82F6';
      ctx.fillRect(bx, 45, bw * n1Frac, 15);
      ctx.fillStyle = '#FFFDF7';
      ctx.fillText(`E₁ 基态 ${(n1Frac * 100).toFixed(0)}%`, bx + 5, 56);

      // 激光远场光斑亮度指示条
      ctx.fillStyle = isLasing ? wavelengthToHex(lam) : 'rgba(255,255,255,0.12)';
      ctx.fillRect(bx, 68, bw * Math.min(1, pOut / 60), 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.strokeRect(bx, 68, bw, 6);

      // 下半区：激光输出功率 P_out - P_pump 阈值折线（y: 92..194）
      const gx = 26;
      const gy = 94;
      const gw = size - 38;
      const gh = 98;
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.stroke();

      // 绘制 P_out(P_pump)
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let p = 0; p <= 100; p += 1) {
        const x = gx + (p / 100) * gw;
        const y = gy + gh - Math.min(1, calcOut(p) / 70) * gh;
        if (p === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 阈值竖线 P_th
      const thX = gx + (pTh / 100) * gw;
      ctx.strokeStyle = '#F5D38E';
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(thX, gy);
      ctx.lineTo(thX, gy + gh);
      ctx.stroke();
      ctx.setLineDash([]);

      // 当前工作点
      const curX = gx + (pump / 100) * gw;
      const curY = gy + gh - Math.min(1, pOut / 70) * gh;
      ctx.fillStyle = isLasing ? '#F5D38E' : '#94A3B8';
      ctx.beginPath();
      ctx.arc(curX, curY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFDF7';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#F5D38E';
      ctx.textAlign = 'center';
      ctx.fillText(`阈值 ${pTh.toFixed(0)}%`, Math.max(gx + 22, Math.min(gx + gw - 22, thX)), gy + 10);
      ctx.fillStyle = 'rgba(168,196,232,0.75)';
      ctx.textAlign = 'left';
      ctx.fillText('P_out', gx + 4, gy + 22);
      ctx.fillText('0%', gx, gy + gh + 12);
      ctx.textAlign = 'right';
      ctx.fillText('泵浦 100%', gx + gw, gy + gh + 12);
      ctx.restore();
      return;
    }

    // =========================================================================
    // 07 牛顿环：高精度俯视等厚干涉读数显微镜实像
    // =========================================================================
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
          const thicknessNm = ((rMeters * rMeters) / (2 * R)) * 1e9 + e0Nm;
          const edgeVignette = 1 - Math.pow(distPx / maxRpx, 6) * 0.45;

          let cr = 0;
          let cg = 0;
          let cb = 0;

          if (isWhite) {
            for (let s = 0; s < WHITE_SPECTRUM_SAMPLES.length; s++) {
              const smp = WHITE_SPECTRUM_SAMPLES[s];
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

      ctx.strokeStyle = 'rgba(245, 211, 142, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mid, mid, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // =========================================================================
    // 08 肥皂泡：实时 60fps 薄膜光谱积分 + 重力排液上薄下厚 + 马兰戈尼涡流 + 牛顿黑膜
    // =========================================================================
    if (experimentId === 'soap-bubble') {
      let rafId = 0;
      const baseD = params.baseThickness ?? 340;
      const gravity = (params.gravityDrain ?? 55) / 100;
      const nSoap = params.soapIndex ?? 1.34;
      const flowSpeed = (params.marangoniSpeed ?? 40) / 100;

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
          const ny = (py - half) / rad;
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

            const drainFactor = 1 + gravity * 0.88 * ny;
            const swirl =
              (Math.sin(nx * 5.2 + t * 1.4 + Math.cos(ny * 4.5 - t)) * 0.55 +
                Math.cos((nx * 3.8 - ny * 4.2) + t * 0.9) * 0.45) *
              (0.14 + flowSpeed * 0.14);
            const localD = Math.max(6, baseD * Math.max(0.08, drainFactor) * (1 + swirl * 0.55));
            const fresnel = 0.22 + 0.78 * Math.pow(1 - nz, 2.2);

            let cr = 0;
            let cg = 0;
            let cb = 0;
            for (let s = 0; s < WHITE_SPECTRUM_SAMPLES.length; s++) {
              const smp = WHITE_SPECTRUM_SAMPLES[s];
              const phase = (2 * Math.PI * nSoap * localD * cosTt) / smp.nm;
              const refl = Math.pow(Math.sin(phase), 2);
              cr += refl * smp.r;
              cg += refl * smp.g;
              cb += refl * smp.b;
            }

            const spec1 = Math.pow(Math.max(0, nx * -0.45 + ny * -0.55 + nz * 0.7), 28);
            const spec2 = Math.pow(Math.max(0, nx * 0.55 + ny * 0.35 + nz * 0.75), 18);
            const boost = 1.65 * (0.45 + fresnel * 0.85);

            data[idx] = Math.round(Math.min(1, (cr / WHITE_NORM[0]) * boost + spec1 * 0.75 + spec2 * 0.25) * 255);
            data[idx + 1] = Math.round(Math.min(1, (cg / WHITE_NORM[1]) * boost + spec1 * 0.82 + spec2 * 0.3) * 255);
            data[idx + 2] = Math.round(Math.min(1, (cb / WHITE_NORM[2]) * boost + spec1 * 0.95 + spec2 * 0.38) * 255);
            data[idx + 3] = 255;
          }
        }
        octx.putImageData(img, 0, 0);

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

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

    // =========================================================================
    // 09 复式显微镜：高清圆形目镜视野（真实倒立放大 + 离焦弥散 + 阿贝双线分辨靶）
    // =========================================================================
    if (experimentId === 'compound-microscope') {
      const stageFocus = params.stageFocus ?? 0;
      const mag = params.objectiveMag ?? 40;
      const na = params.numericalAperture ?? 0.65;
      const lambdaNm = params.wavelength ?? 535;
      const dMinUm = (0.61 * (lambdaNm / 1000)) / na;

      const tintHex = wavelengthToHex(lambdaNm);
      const off = document.createElement('canvas');
      off.width = canvas.width;
      off.height = canvas.height;
      const octx = off.getContext('2d');
      if (!octx) return;

      octx.save();
      octx.scale(dpr, dpr);
      const mid = size * 0.5;
      const rad = size * 0.47;

      const bgGrad = octx.createRadialGradient(mid, mid, 6, mid, mid, rad);
      bgGrad.addColorStop(0, '#0E1C28');
      bgGrad.addColorStop(0.65, '#07101A');
      bgGrad.addColorStop(1, '#02050B');
      octx.fillStyle = bgGrad;
      octx.fillRect(0, 0, size, size);

      octx.save();
      octx.globalAlpha = 0.24;
      const lightGrad = octx.createRadialGradient(mid, mid, 4, mid, mid, rad);
      lightGrad.addColorStop(0, tintHex);
      lightGrad.addColorStop(1, 'transparent');
      octx.fillStyle = lightGrad;
      octx.fillRect(0, 0, size, size);
      octx.restore();

      const zoom = 0.48 + Math.log10(Math.max(10, mag) / 10 + 1) * 0.95;
      octx.translate(mid, mid);
      octx.scale(zoom, zoom);

      octx.strokeStyle = tintHex;
      octx.lineWidth = 2.2;
      octx.fillStyle = 'rgba(255,255,255,0.06)';
      octx.beginPath();
      octx.ellipse(-22, 2, 26, 40, -0.18, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();

      octx.fillStyle = 'rgba(245, 211, 142, 0.72)';
      octx.beginPath();
      octx.arc(-24, -6, 7.5, 0, Math.PI * 2);
      octx.fill();

      octx.save();
      octx.translate(-22, 16);
      octx.scale(-1, -1);
      octx.fillStyle = '#FFFDF7';
      octx.font = 'bold 26px "JetBrains Mono", monospace';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillText('F', 0, 0);
      octx.restore();

      const drawResolutionBars = (
        yCenter: number,
        pitchUm: number,
        barW: number,
        label: string,
      ) => {
        const ratio = pitchUm / Math.max(0.08, dMinUm);
        const contrast = Math.max(0, Math.min(1, (ratio - 0.78) / 0.65));
        const x0 = 16;

        octx.fillStyle = `rgba(235, 245, 255, ${(0.28 * (1 - contrast * 0.75)).toFixed(3)})`;
        octx.fillRect(x0, yCenter - 9, 44, 18);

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

      const defocusBlurPx = Math.abs(stageFocus) * 11.5 * dpr;
      const abbeBlurPx = Math.max(0, (dMinUm - 0.22) * 3.4) * dpr;
      const totalBlur = Math.min(16 * dpr, defocusBlurPx + abbeBlurPx);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.beginPath();
      ctx.arc(canvas.width * 0.5, canvas.height * 0.5, canvas.width * 0.47, 0, Math.PI * 2);
      ctx.clip();

      ctx.filter = totalBlur > 0.3 ? `blur(${totalBlur.toFixed(1)}px)` : 'none';
      ctx.drawImage(off, 0, 0);
      ctx.filter = 'none';
      ctx.restore();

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
  }, [collapsed, experimentId, params]);

  // 全部 9 套实验的实时标题、徽章与现象读数摘要
  let title = '';
  let badge = '';
  let hint = '';

  switch (experimentId) {
    case 'newton-prism': {
      const th1 = params.incidentAngle ?? 48;
      const n0 = params.refractiveIndex ?? 1.56;
      const disp = params.dispersion ?? 0.075;
      const red = solvePrismRay(th1, computeCauchyIndex(650, n0, disp));
      const vio = solvePrismRay(th1, computeCauchyIndex(415, n0, disp));
      const spread = vio.totalInternalReflection ? null : Math.abs(vio.deviationDeg - red.deviationDeg);
      title = '三棱镜 · 光谱接收屏与色散曲线';
      badge = spread !== null ? `展宽 ${spread.toFixed(1)}°` : '短波全反射';
      hint =
        spread !== null
          ? `红偏折 ${red.deviationDeg.toFixed(1)}° · 紫偏折 ${vio.deviationDeg.toFixed(1)}°`
          : `入射角 ${th1}° 过小，紫端在出射面触发全反射`;
      break;
    }
    case 'double-slit': {
      const lam = params.wavelength ?? 532;
      const d = params.slitSeparation ?? 0.32;
      const L = params.screenDistance ?? 1.5;
      const dx = ((lam * 1e-9 * L) / (d * 1e-3)) * 1000;
      title = '双缝干涉 · 实时条纹与 I(y) 曲线';
      badge = `Δx=${dx.toFixed(2)}mm`;
      hint = `λ=${lam}nm · d=${d.toFixed(2)}mm · L=${L.toFixed(1)}m 精确条纹间距`;
      break;
    }
    case 'einstein-photoelectric': {
      const lam = params.wavelength ?? 310;
      const w0 = params.workFunction ?? 2.28;
      const stopV = params.stoppingVoltage ?? 0;
      const ek = Math.max(0, 1239.84 / lam - w0);
      title = '光电效应 · I-U 伏安特性示波器';
      badge = ek <= 0 ? '低于红限' : stopV >= ek ? '已被遏止' : `Vs=${ek.toFixed(2)}V`;
      hint =
        ek <= 0
          ? `光子能量低于逸出功 ${w0.toFixed(2)} eV · 光电流恒为 0`
          : `反向电压 ${stopV.toFixed(2)}V vs 截止电压 ${ek.toFixed(2)}V`;
      break;
    }
    case 'michelson-interferometer': {
      const shift = params.mirrorShift ?? 440;
      const lam = params.wavelength ?? 589;
      const nFringe = (2 * shift) / lam;
      title = '迈克尔逊 · 海丁格等倾干涉圆屏';
      badge = `N=${nFringe.toFixed(2)}`;
      hint = `光程差 2Δd = ${Math.round(2 * shift)} nm · 每移 λ/2 吞吐 1 环`;
      break;
    }
    case 'fiber-optic': {
      const thIn = params.incidentAngle ?? 18;
      const n1 = params.coreIndex ?? 1.52;
      const n2 = Math.min(n1 - 0.02, params.claddingIndex ?? 1.44);
      const na = Math.sqrt(Math.max(0.001, n1 * n1 - n2 * n2));
      const thMax = (Math.asin(Math.min(1, na)) * 180) / Math.PI;
      title = '光纤导光 · 接收锥与菲涅尔反射率';
      badge = thIn <= thMax ? `NA=${na.toFixed(2)}` : '包层漏光';
      hint = `最大接收角 θ_max = ${thMax.toFixed(1)}° · 当前入射 ${thIn.toFixed(1)}°`;
      break;
    }
    case 'ruby-laser': {
      const pump = params.pumpPower ?? 74;
      const refl = params.reflectivity ?? 92;
      const pTh = Math.max(18, Math.min(82, 22 + (100 - refl) * 1.45));
      title = '红宝石激光 · 三能级反转与阈值曲线';
      badge = pump > pTh ? '受激激射' : '阈值以下';
      hint = `泵浦 ${pump}% vs 起振阈值 ${pTh.toFixed(0)}% · 腔镜 R=${refl}%`;
      break;
    }
    case 'newtons-rings': {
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
      break;
    }
    case 'soap-bubble': {
      const baseD = params.baseThickness ?? 340;
      const grav = (params.gravityDrain ?? 55) / 100;
      const topD = Math.max(8, Math.round(baseD * (1 - grav * 0.88)));
      title = '肥皂泡 · 微距薄膜光谱直视窗';
      badge = topD < 35 ? '牛顿黑膜' : `d₀=${baseD}nm`;
      hint =
        topD < 35
          ? '顶区 d < 35 nm 全波段相消变黑（即将破裂）'
          : '上薄下厚重力排液 + 马兰戈尼涡流实时干涉';
      break;
    }
    case 'compound-microscope': {
      const sf = params.stageFocus ?? 0;
      const na = params.numericalAperture ?? 0.65;
      const lam = params.wavelength ?? 535;
      const dMin = (0.61 * (lam / 1000)) / na;
      title = '显微镜 · 目镜实时高清视野';
      badge = Math.abs(sf) < 0.05 ? '精准合焦' : `离焦 ${sf > 0 ? '+' : ''}${sf.toFixed(2)}mm`;
      hint = `倒立虚像 · 阿贝极限 d_min = ${dMin.toFixed(2)} μm（右侧分辨双线）`;
      break;
    }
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
          <span className="rounded-full border border-[#F5D38E]/35 bg-[#F5D38E]/12 px-1.5 py-0.5 font-mono text-[9px] text-[#F5D38E] whitespace-nowrap">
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

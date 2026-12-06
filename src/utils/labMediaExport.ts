import type { LabComputedResult, LabExperimentPreset } from '../data/opticsLabPresets';

export interface PosterExportOptions {
  glCanvas: HTMLCanvasElement;
  preset: LabExperimentPreset;
  computed: LabComputedResult;
  signature: string;
  hasEntitlement: boolean;
}

/** Human-readable publication typography for each experiment's core law rendered on the 2D poster */
const POSTER_EQUATION_TEXT: Record<string, string> = {
  'newton-prism': 'n₁ sin θ₁ = n(λ) sin r₁   ·   δ(λ) = θ₁ + θ₂ − A',
  'double-slit': 'I(y) = I₀ cos²(πdy / λL) · sinc²(πay / λL)   ·   Δx = λL / d',
  'einstein-photoelectric': 'Eₖ,ₘₐₓ = hν − W₀ = hc/λ − W₀   (λ < λ₀)',
  'michelson-interferometer': 'ΔL = 2Δd   ·   Δφ = 4πΔd / λ   ·   N = 2Δd / λ',
  'fiber-optic': 'sin θₘₐₓ = NA = √(n₁² − n₂²)   ·   θc = arcsin(n₂ / n₁)',
  'ruby-laser': 'ΔN = N₂ − N₁ > 0   ·   Pₒᵤₜ ∝ (P − Pₜₕ)(1 − R)',
  'newtons-rings': 'rₖ = √(k R λ / n)   ·   Δ = 2ne(r) + λ/2',
  'soap-bubble': 'Δ = 2nd cos θₜ + λ/2   ·   d < 35 nm (Newton Black Film)',
  'compound-microscope': 'M = |βₒ| · (250 / fₑ)   ·   dₘᵢₙ = 0.61 λ / NA',
};

function formatPosterDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

/**
 * Composites a 1920×1080 museum-grade collector poster PNG directly from the live 3D WebGL canvas.
 * Pure client-side Canvas2D compositing with zero external APIs.
 */
export function exportOpticsPosterPng({
  glCanvas,
  preset,
  computed,
  signature,
  hasEntitlement,
}: PosterExportOptions): void {
  const W = 1920;
  const H = 1080;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  // 1. Deep Zeiss indigo-obsidian backdrop
  const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.44, 80, W * 0.5, H * 0.5, W * 0.72);
  bgGrad.addColorStop(0, '#0E192E');
  bgGrad.addColorStop(0.55, '#070D1B');
  bgGrad.addColorStop(1, '#020409');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Cover-fit the captured 3D WebGL canvas cleanly into the 16:9 poster frame
  const srcW = glCanvas.width || 1280;
  const srcH = glCanvas.height || 800;
  const srcAspect = srcW / Math.max(1, srcH);
  const dstAspect = W / H;

  let drawW = W;
  let drawH = H;
  let drawX = 0;
  let drawY = -28; // Subtle upward optical lift so bottom editorial band never overlaps bench

  if (srcAspect > dstAspect) {
    drawH = H;
    drawW = H * srcAspect;
    drawX = (W - drawW) * 0.5;
  } else {
    drawW = W;
    drawH = W / srcAspect;
    drawY = (H - drawH) * 0.5 - 24;
  }

  ctx.drawImage(glCanvas, drawX, drawY, drawW, drawH);

  // 3. Subtle museum top & bottom vignette gradients for crisp typography legibility
  const topVig = ctx.createLinearGradient(0, 0, 0, 170);
  topVig.addColorStop(0, 'rgba(2, 4, 9, 0.82)');
  topVig.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = topVig;
  ctx.fillRect(0, 0, W, 170);

  const botVig = ctx.createLinearGradient(0, H - 340, 0, H);
  botVig.addColorStop(0, 'rgba(2, 4, 9, 0)');
  botVig.addColorStop(0.45, 'rgba(3, 6, 14, 0.72)');
  botVig.addColorStop(1, 'rgba(2, 4, 9, 0.94)');
  ctx.fillStyle = botVig;
  ctx.fillRect(0, H - 340, W, 340);

  // 4. Museum champagne-gold outer hairline frame + precision corner L-brackets
  const pad = 42;
  ctx.strokeStyle = 'rgba(245, 211, 142, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

  const bracket = 24;
  ctx.strokeStyle = '#F5D38E';
  ctx.lineWidth = 2.5;
  const corners: [number, number, number, number][] = [
    [pad, pad, 1, 1],
    [W - pad, pad, -1, 1],
    [pad, H - pad, 1, -1],
    [W - pad, H - pad, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * bracket, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * bracket);
    ctx.stroke();
  }

  const serifFont = '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif';
  const sansFont = '"Plus Jakarta Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, Menlo, monospace';

  // 5. Top masthead bar
  ctx.fillStyle = '#F5D38E';
  ctx.font = `500 20px ${sansFont}`;
  ctx.textAlign = 'left';
  ctx.fillText('追光 · Chasing Light  ·  3D 交互光学实验台', pad + 34, pad + 48);

  ctx.fillStyle = 'rgba(245, 211, 142, 0.45)';
  ctx.fillRect(pad + 34, pad + 62, 136, 1.5);

  ctx.fillStyle = 'rgba(220, 214, 202, 0.72)';
  ctx.font = `400 18px ${monoFont}`;
  ctx.textAlign = 'right';
  ctx.fillText(`COLLECTOR PLATE  ·  ${formatPosterDate(new Date())}`, W - pad - 34, pad + 48);

  // 6. Bottom-left experiment title, scientist metadata & core physics equation
  const leftX = pad + 36;
  const botBaseY = H - pad - 38;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#F5D38E';
  ctx.font = `500 21px ${monoFont}`;
  ctx.fillText(`${preset.yearLabel}  ·  ${preset.scientistName}`, leftX, botBaseY - 148);

  ctx.fillStyle = '#FFFDF7';
  ctx.font = `600 52px ${serifFont}`;
  ctx.fillText(preset.title, leftX, botBaseY - 88);

  const equation = POSTER_EQUATION_TEXT[preset.id] || preset.formulaCaption;
  ctx.fillStyle = '#FCE3AE';
  ctx.font = `500 22px ${monoFont}`;
  ctx.fillText(equation, leftX, botBaseY - 40);

  ctx.fillStyle = '#B8B1A5';
  ctx.font = `400 18px ${sansFont}`;
  ctx.fillText(preset.formulaCaption, leftX, botBaseY - 8);

  // 7. Bottom-right real-time quantitative readout cells + custom signature
  const metrics = computed.metrics;
  const cellW = 192;
  const cellH = 74;
  const cellGap = 14;
  const totalMetricsW = metrics.length * cellW + (metrics.length - 1) * cellGap;
  const metricsStartX = W - pad - 36 - totalMetricsW;
  const metricsY = botBaseY - 134;

  metrics.forEach((m, idx) => {
    const mx = metricsStartX + idx * (cellW + cellGap);
    ctx.fillStyle = m.highlight ? 'rgba(18, 26, 44, 0.9)' : 'rgba(6, 10, 20, 0.86)';
    ctx.strokeStyle = m.highlight ? 'rgba(245, 211, 142, 0.55)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(mx, metricsY, cellW, cellH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#A8A196';
    ctx.font = `400 14px ${sansFont}`;
    ctx.fillText(m.label, mx + 14, metricsY + 25);

    ctx.fillStyle = m.highlight ? '#FCE3AE' : '#FFFDF7';
    ctx.font = `600 24px ${monoFont}`;
    const valStr = m.unit ? `${m.value} ${m.unit}` : m.value;
    ctx.fillText(valStr, mx + 14, metricsY + 56);
  });

  // Live physical status & optional custom signature
  ctx.textAlign = 'right';
  const trimmedSig = signature.trim();
  if (trimmedSig) {
    ctx.fillStyle = '#EFE8DB';
    ctx.font = `500 20px ${serifFont}`;
    ctx.fillText(`—— ${trimmedSig}`, W - pad - 36, botBaseY - 12);
  } else {
    ctx.fillStyle = 'rgba(184, 177, 165, 0.85)';
    ctx.font = `400 16px ${sansFont}`;
    ctx.fillText(computed.statusText.slice(0, 44), W - pad - 36, botBaseY - 12);
  }

  // 8. Trial-edition subtle museum watermark when !hasEntitlement
  if (!hasEntitlement) {
    ctx.save();
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(245, 211, 142, 0.36)';
    ctx.font = `500 18px ${sansFont}`;
    ctx.fillText('追光 · Chasing Light', W - pad - 36, pad + 82);
    ctx.restore();
  }

  // 9. Trigger instant PNG download
  const fileName = `追光-${preset.shortTitle}-1920x1080.png`;
  out.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  }, 'image/png');
}

/** Picks the best supported WebM MIME type for MediaRecorder */
export function pickBestVideoMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

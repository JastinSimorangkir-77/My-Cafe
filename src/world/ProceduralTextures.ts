import * as THREE from 'three';
import { PALETTE } from '../config/balance';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Tekstur papan kayu hangat prosedural untuk lantai cafe */
export function createWoodFloorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#9C6D46';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  const tones = ['#9B6B44', '#A6754D', '#8F603B', '#A17048', '#895B37'];

  for (let row = 0; row < 512 / plankH; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 128;

    for (let i = -1; i < 3; i++) {
      const x = i * 256 + offset;
      ctx.fillStyle = tones[(row * 3 + i + 4) % tones.length];
      ctx.fillRect(x, y, 256, plankH);

      // Serat kayu halus
      ctx.strokeStyle = 'rgba(43, 29, 22, 0.08)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        const gy = y + 8 + g * 9;
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + 80, gy + ((g % 2) * 4 - 2), x + 170, gy - ((g % 2) * 3 - 1), x + 256, gy);
        ctx.stroke();
      }

      // Garis sambungan papan
      ctx.strokeStyle = 'rgba(43, 29, 22, 0.32)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, 256, plankH);
    }
  }

  return finalizeTexture(canvas, 4, 3.5);
}

/** Tekstur dinding plester krem hangat */
export function createPlasterWallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = PALETTE.cream;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 6 + Math.random() * 18;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(196, 102, 63, 0.025)' : 'rgba(43, 29, 22, 0.025)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, 2, 1);
}

/** Tekstur terrazzo halus untuk permukaan meja bar */
export function createTerrazzoTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#EFE5D6';
  ctx.fillRect(0, 0, 256, 256);

  const specks = [PALETTE.terracotta, PALETTE.sage, '#C7B299', PALETTE.coffeeDark];
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 3 + Math.random() * 7;
    const h = 3 + Math.random() * 6;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = specks[i % specks.length];
    ctx.globalAlpha = i % 4 === 3 ? 0.35 : 0.65;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  return finalizeTexture(canvas, 3, 1);
}

/** Tekstur papan tulis menu (diegetic UI) */
export function createMenuBoardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 320);

  ctx.fillStyle = '#241E1A';
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 284);

  ctx.fillStyle = PALETTE.terracotta;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MENU HARI INI', 256, 68);

  ctx.strokeStyle = 'rgba(243, 233, 220, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(70, 86);
  ctx.lineTo(442, 86);
  ctx.stroke();

  const items: Array<[string, string, boolean]> = [
    ['Espresso', '$4', true],
    ['Americano', '$5', true],
    ['Latte (Lv 2)', '$7', false],
    ['Cappuccino (Lv 3)', '$7', false],
    ['Es Kopi Susu (Lv 4)', '$6', false],
    ['Croissant (Lv 5)', '$5', false],
  ];

  ctx.textAlign = 'left';
  items.forEach(([name, price, unlocked], idx) => {
    const y = 128 + idx * 30;
    ctx.fillStyle = unlocked ? PALETTE.cream : 'rgba(243, 233, 220, 0.42)';
    ctx.font = unlocked ? 'bold 21px "Segoe UI", sans-serif' : '18px "Segoe UI", sans-serif';
    ctx.fillText(name, 58, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = unlocked ? '#FFD7A3' : 'rgba(243, 233, 220, 0.35)';
    ctx.fillText(price, 454, y);
    ctx.textAlign = 'left';
  });

  return finalizeTexture(canvas, 1, 1);
}

/** Tekstur papan nama luar "My Cafe" */
export function createCafeSignTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = PALETTE.coffeeDark;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = PALETTE.warmBulb;
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 488, 136);

  ctx.fillStyle = '#FFE4BE';
  ctx.font = 'bold 76px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('My Cafe', 256, 76);

  ctx.fillStyle = PALETTE.terracotta;
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.fillText('KOPI HANGAT • BUKA', 256, 122);

  return finalizeTexture(canvas, 1, 1);
}

/** Fake Ambient Occlusion soft dark gradient texture */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(43, 29, 22, 0.42)');
  grad.addColorStop(0.55, 'rgba(43, 29, 22, 0.16)');
  grad.addColorStop(1, 'rgba(43, 29, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(canvas, 1, 1, true);
}

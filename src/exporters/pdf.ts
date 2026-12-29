import { CABLE_TYPES, DEVICE_STATUSES } from '../data/assets';
import { isITAsset } from '../engine/MapModel';
import type { OfficeCanvas } from '../engine/OfficeCanvas';
import { boundsOf } from '../engine/geometry';
import { elementStatus, typeName } from '../lib/elements';
import { downloadBlob, fileName } from './files';
import { buildPdf, type JpegPage } from './pdfFile';

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Generuje wielostronicowy raport PDF A4 Poziomo:
 * - Strona 1: Arkusz architektoniczny z rzutem piętra, legendą i tabliczką rysunkową
 * - Strona 2+: Tabela ewidencji urządzeń IT na tym piętrze
 */
export function exportPDF(engine: OfficeCanvas, floorName: string) {
  const bounds = boundsOf(engine.elements);
  if (!bounds) throw new Error('Plan jest pusty, nie ma czego eksportować.');

  const W = 2339; // A4 Landscape @ 200 DPI (wysoka ostrość druku)
  const H = 1654;
  const itAssets = engine.elements.filter((el) => isITAsset(el.type));
  const rowsPerPage = 20;
  const tablePagesCount = itAssets.length > 0 ? Math.ceil(itAssets.length / rowsPerPage) : 0;
  const totalPages = 1 + tablePagesCount;
  const dateStr = new Date().toLocaleString('pl-PL');

  const renderedPages: JpegPage[] = [];

  // --- STRONA 1: ARKUSZ ARCHITEKTONICZNY RZUTU ---
  {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;

    // Jasne tło papieru technicznego (czytelny wydruk)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Ramka arkusza CAD
    const margin = 44;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.strokeRect(margin, margin, W - margin * 2, H - margin * 2);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(margin + 8, margin + 8, W - margin * 2 - 16, H - margin * 2 - 16);

    // Obszar rysunku mapy (nad dolnym paskiem legendy/tabliczki)
    const footerH = 190;
    const mapBox = {
      x: margin + 20,
      y: margin + 20,
      w: W - margin * 2 - 40,
      h: H - margin * 2 - footerH - 30
    };

    ctx.fillStyle = '#f6f7f5';
    ctx.fillRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h);
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h);

    // Wylicz granice obiektów i dopasuj skalę do mapBox
    const pad = 55;
    const minX = bounds.minX - pad;
    const minY = bounds.minY - pad;
    const maxX = bounds.maxX + pad;
    const maxY = bounds.maxY + pad;
    const contentW = Math.max(200, maxX - minX);
    const contentH = Math.max(150, maxY - minY);
    const fitScale = Math.min(mapBox.w / contentW, mapBox.h / contentH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(mapBox.x, mapBox.y, mapBox.w, mapBox.h);
    ctx.clip();

    const offsetX = mapBox.x + (mapBox.w - contentW * fitScale) / 2 - minX * fitScale;
    const offsetY = mapBox.y + (mapBox.h - contentH * fitScale) / 2 - minY * fitScale;
    ctx.translate(offsetX, offsetY);
    ctx.scale(fitScale, fitScale);

    // Delikatna siatka techniczna na wydruku
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.05)';
    ctx.lineWidth = 1 / fitScale;
    for (let gx = Math.floor(minX / 100) * 100; gx <= maxX; gx += 100) {
      ctx.beginPath();
      ctx.moveTo(gx, minY);
      ctx.lineTo(gx, maxY);
      ctx.stroke();
    }
    for (let gy = Math.floor(minY / 100) * 100; gy <= maxY; gy += 100) {
      ctx.beginPath();
      ctx.moveTo(minX, gy);
      ctx.lineTo(maxX, gy);
      ctx.stroke();
    }

    // 200 DPI: piksel wydruku jest mniejszy niż na ekranie, więc podpisy muszą być większe.
    engine.renderForExport(ctx, true, Math.min(1, fitScale / 1.6));
    ctx.restore();

    // --- DOLNY PASEK: LEGENDA + TABLICZKA RYSUNKOWA ---
    const footY = H - margin - footerH;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(margin + 8, footY);
    ctx.lineTo(W - margin - 8, footY);
    ctx.stroke();

    // Legenda kabli i statusów (lewa część stopki)
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('LEGENDA', margin + 28, footY + 38);

    ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
    Object.values(CABLE_TYPES).forEach((ct, idx) => {
      const lx = margin + 28 + (idx % 2) * 310;
      const ly = footY + 74 + Math.floor(idx / 2) * 38;
      ctx.strokeStyle = ct.color;
      ctx.lineWidth = 5;
      if (ct.dash.length) ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 38, ly);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#334155';
      ctx.fillText(ct.name, lx + 50, ly + 6);
    });

    Object.values(DEVICE_STATUSES).forEach((st, idx) => {
      const lx = margin + 680 + (idx % 2) * 260;
      const ly = footY + 74 + Math.floor(idx / 2) * 38;
      ctx.fillStyle = st.color;
      ctx.beginPath();
      ctx.arc(lx + 8, ly, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillText(st.name, lx + 26, ly + 6);
    });

    // Tabliczka rysunkowa (prawa część stopki)
    const tbX = W - margin - 720;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tbX, footY);
    ctx.lineTo(tbX, H - margin - 8);
    ctx.stroke();

    ctx.fillStyle = '#2f6ea5';
    ctx.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('floorAtlas - plan piętra', tbX + 24, footY + 38);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(floorName.slice(0, 38), tbX + 24, footY + 80);

    ctx.fillStyle = '#475569';
    ctx.font = '500 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `Urządzenia IT: ${itAssets.length} szt.   |   Połączenia kablowe: ${engine.cables.length}   |   Kratka: 2,5 m`,
      tbX + 24,
      footY + 118
    );
    ctx.fillText(`Data: ${dateStr}   |   Arkusz 1 / ${totalPages}`, tbX + 24, footY + 150);

    renderedPages.push({
      bytes: dataUrlToBytes(c.toDataURL('image/jpeg', 0.94)),
      width: W,
      height: H
    });
  }

  // --- STRONY 2+: TABELA EWIDENCJI SPRZĘTU IT ---
  for (let pIdx = 0; pIdx < tablePagesCount; pIdx++) {
    const slice = itAssets.slice(pIdx * rowsPerPage, (pIdx + 1) * rowsPerPage);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const margin = 48;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(margin, margin, W - margin * 2, H - margin * 2);

    // Nagłówek strony tabeli
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`Ewidencja sprzętu IT - ${floorName}`, margin + 28, margin + 52);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `Data: ${dateStr}   |   Łącznie urządzeń na piętrze: ${itAssets.length}   |   Arkusz ${pIdx + 2} / ${totalPages}`,
      margin + 28,
      margin + 82
    );

    // Kolumny tabeli
    const cols = [
      { title: 'Lp.', x: margin + 28, w: 60 },
      { title: 'Typ urządzenia', x: margin + 95, w: 280 },
      { title: 'Pracownik', x: margin + 385, w: 300 },
      { title: 'Dział', x: margin + 695, w: 230 },
      { title: 'Model i specyfikacja', x: margin + 935, w: 500 },
      { title: 'Nr seryjny', x: margin + 1445, w: 210 },
      { title: 'Adres IP', x: margin + 1665, w: 210 },
      { title: 'Port', x: margin + 1885, w: 170 },
      { title: 'Status', x: margin + 2065, w: 180 }
    ];

    const tableTop = margin + 112;
    const rowH = 66;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(margin + 16, tableTop, W - margin * 2 - 32, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
    cols.forEach((col) => ctx.fillText(col.title, col.x, tableTop + 30));

    slice.forEach((el, idx) => {
      const ry = tableTop + 48 + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(margin + 16, ry, W - margin * 2 - 32, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin + 16, ry + rowH);
      ctx.lineTo(W - margin - 16, ry + rowH);
      ctx.stroke();

      const p = el.props || {};
      const st = elementStatus(el);
      const num = pIdx * rowsPerPage + idx + 1;

      const cells = [
        String(num),
        typeName(el),
        String(p.employee || '-'),
        String(p.department || '-'),
        `${p.model || '-'}${p.cpuRam ? ` (${p.cpuRam})` : ''}`,
        String(p.serialNumber || '-'),
        String(p.ipAddress || '-'),
        String(p.switchPort || '-')
      ];

      ctx.fillStyle = '#1e293b';
      ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
      cells.forEach((text, cIdx) => {
        const col = cols[cIdx];
        ctx.save();
        ctx.beginPath();
        ctx.rect(col.x, ry, col.w - 8, rowH);
        ctx.clip();
        if (cIdx === 5 || cIdx === 6 || cIdx === 7) {
          ctx.font = '500 14px "Segoe UI", system-ui, sans-serif';
        } else {
          ctx.font =
            cIdx === 2
              ? '600 15px "Segoe UI", system-ui, sans-serif'
              : '500 15px "Segoe UI", system-ui, sans-serif';
        }
        ctx.fillText(text, col.x, ry + 40);
        ctx.restore();
      });

      // Status pill
      const stCol = cols[8];
      ctx.fillStyle = st.color;
      ctx.beginPath();
      ctx.arc(stCol.x + 8, ry + 35, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(st.name, stCol.x + 22, ry + 40);
    });

    renderedPages.push({
      bytes: dataUrlToBytes(c.toDataURL('image/jpeg', 0.94)),
      width: W,
      height: H
    });
  }

  downloadBlob(buildPdf(renderedPages), fileName(`raport-${floorName}`, 'pdf'));
}

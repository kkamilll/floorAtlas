import type { PDFDocumentProxy } from 'pdfjs-dist';
// Wersja „legacy” działa także w starszych przeglądarkach.
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

/** Limity rozmiaru: Safari na telefonie nie utworzy canvasa większego niż 16,7 Mpx. */
const MAX_SIDE = 6000;
const MAX_PIXELS = 16_000_000;
const MAX_BYTES = 15_000_000;

export interface UnderlayImage {
  blob: Blob;
  /** Stosunek szerokości do wysokości. */
  aspect: number;
}

export interface UnderlayFile {
  pages: number;
  render: (page: number) => Promise<UnderlayImage>;
  close: () => void;
}

const fitFactor = (w: number, h: number) => Math.min(MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));

function createPage(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

async function encode(canvas: HTMLCanvasElement): Promise<UnderlayImage> {
  const toBlob = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  // Safari zamiast WebP zwraca PNG, który dla zdjęć bywa za duży. Wtedy zostaje JPG.
  let blob = await toBlob('image/webp', 0.9);
  if (!blob || blob.size > MAX_BYTES) blob = await toBlob('image/jpeg', 0.8);
  if (!blob || blob.size > MAX_BYTES) throw new Error('Rzut jest za duży. Zapisz go w mniejszej rozdzielczości.');
  return { blob, aspect: canvas.width / canvas.height };
}

async function openPdf(file: File): Promise<UnderlayFile> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const resources = new URL(`${import.meta.env.BASE_URL}pdfjs/`, location.href).href;
  let pdf: PDFDocumentProxy;
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: `${resources}cmaps/`,
    standardFontDataUrl: `${resources}standard_fonts/`,
    wasmUrl: `${resources}wasm/`,
    // Zasady bezpieczeństwa strony (CSP) nie pozwalają na WebAssembly.
    useWasm: false
  });
  try {
    pdf = await task.promise;
  } catch (err) {
    void task.destroy();
    throw new Error(
      (err as Error).name === 'PasswordException'
        ? 'Ten PDF jest chroniony hasłem. Zapisz kopię bez hasła.'
        : 'Nie udało się otworzyć pliku PDF.'
    );
  }
  return {
    pages: pdf.numPages,
    close: () => void task.destroy(),
    render: async (number) => {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: fitFactor(base.width, base.height) });
      const { canvas } = createPage(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      return encode(canvas);
    }
  };
}

/** Otwiera PDF lub obraz, z którego powstanie podkład. */
export async function openUnderlayFile(file: File): Promise<UnderlayFile> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return openPdf(file);
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('Tego pliku nie da się wczytać. Wybierz PDF, PNG, JPG lub WebP.');
  }
  return {
    pages: 1,
    close: () => image.close(),
    render: async () => {
      const factor = Math.min(1, fitFactor(image.width, image.height));
      const { canvas, ctx } = createPage(image.width * factor, image.height * factor);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return encode(canvas);
    }
  };
}

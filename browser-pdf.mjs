import { parsePdf, PdfError, validatePdfHeader } from './pdf-core.mjs?v=e0132ebf547b';

const asset = path => new URL('./vendor/' + path, import.meta.url).href;

async function recognizeScans(document, pageNumbers) {
  let worker;
  try {
    await import('./vendor/ocr/tesseract.min.js');
    worker = await globalThis.Tesseract.createWorker(['kor', 'eng'], 1, {
      workerPath: asset('ocr/worker.min.js'),
      corePath: asset('ocr/core/tesseract-core-lstm.wasm.js'),
      langPath: asset('ocr/lang/'),
      cacheMethod: 'none',
      workerBlobURL: false,
    });
    const result = [];
    const canvas = window.document.createElement('canvas');
    try {
      for (const number of pageNumbers) {
        const page = await document.getPage(number);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2.8, 2800 / Math.max(base.width, base.height)) });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport }).promise;
        const { data } = await worker.recognize(canvas);
        result.push({ number, text: data.text });
        page.cleanup();
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
    return result;
  } catch {
    throw new PdfError('스캔 페이지를 읽지 못했습니다. 브라우저를 새로고침하거나 글자를 선택할 수 있는 PDF를 사용해 주세요.');
  } finally {
    await worker?.terminate();
  }
}

export async function extractBrowserPdf(bytes) {
  validatePdfHeader(bytes);
  const pdfjs = await import('./vendor/pdf/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = asset('pdf/pdf.worker.min.mjs');
  return parsePdf(pdfjs, bytes, {
    cMapUrl: asset('pdf/cmaps/'),
    standardFontDataUrl: asset('pdf/standard_fonts/'),
    wasmUrl: asset('pdf/wasm/'),
    useWorkerFetch: true,
  }, recognizeScans);
}

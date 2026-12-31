import { readPdfRoster, readRecordTable } from './pdf-record-tables.mjs?v=0717585f20d8';

export class PdfError extends Error {}

const isSpaceItem = item => /^[ \u00a0]+$/u.test(item.str ?? '');

export function pdfLines(items, spaceItems = items.filter(isSpaceItem)) {
  const positioned = items.filter(item => item.str?.trim()).map(item => ({
    text: item.str.trim(),
    leadingSpace: /^\s/u.test(item.str),
    trailingSpace: /\s$/u.test(item.str),
    x: item.transform[4],
    y: item.transform[5],
    width: item.width,
    size: Math.max(4, Math.hypot(item.transform[2], item.transform[3])),
    font: item.fontName,
  })).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const item of positioned) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - item.y) <= Math.min(row.items[0].size, item.size) * 0.35) {
      row.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }
  return rows.map(row => {
    const pieces = row.items.sort((a, b) => a.x - b.x);
    let line = pieces[0].text;
    for (let index = 1; index < pieces.length; index += 1) {
      const previous = pieces[index - 1];
      const current = pieces[index];
      const gap = (current.x - previous.x - previous.width) / Math.min(previous.size, current.size);
      // PDF.js can collapse multiple spaces into one unusually wide space item.
      const wideWordSpace = gap >= 0.62 && gap <= 1.2 && previous.font && previous.font === current.font &&
        Math.abs(previous.size - current.size) < 0.5 && /[가-힣0-9.,!?]$/u.test(previous.text) &&
        /^[가-힣0-9]/u.test(current.text) && spaceItems.some(space => space.fontName === previous.font &&
          Math.abs(space.transform[5] - previous.y) <= previous.size * 0.12 &&
          Math.abs(space.transform[4] - previous.x - previous.width) <= previous.size * 0.12 &&
          space.width >= previous.size * 0.75);
      const separator = gap > 1.6 ? ' | ' : wideWordSpace ? '  '
        : gap > 0.12 || previous.trailingSpace || current.leadingSpace ? ' ' : '';
      line += separator + current.text;
    }
    return line;
  }).join('\n');
}

export function validatePdfHeader(bytes) {
  if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) {
    throw new PdfError('파일 내용이 PDF 확장자와 일치하지 않습니다.');
  }
}

export async function parsePdf(pdfjs, bytes, options, recognizeScans) {
  validatePdfHeader(bytes);
  const pages = [];
  const scans = [];
  const unlinkedRoster = [];
  let previous;
  let length = 0;
  let task;
  try {
    task = pdfjs.getDocument({
      ...options, data: Uint8Array.from(bytes), cMapPacked: true,
      isEvalSupported: false, verbosity: pdfjs.VerbosityLevel.ERRORS,
    });
    const document = await task.promise;
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const viewport = page.getViewport({ scale: 1 });
      const positioned = content.items.filter(item => item.str !== undefined).map(item => {
        const transform = pdfjs.Util.transform(viewport.transform, item.transform);
        transform[5] *= -1;
        return { ...item, transform };
      });
      const spaceItems = positioned.filter(isSpaceItem);
      const readLines = items => pdfLines(items, spaceItems);
      const table = readRecordTable(positioned, viewport, readLines, previous);
      const text = table?.text || readLines(positioned);
      if (!table?.text) {
        const roster = readPdfRoster(positioned, viewport, readLines);
        if (roster.length) unlinkedRoster.push({ page: number, roster });
      }
      previous = table?.last;
      page.cleanup();
      length += text.length;
      if (length > 300_000) throw new PdfError('본문이 너무 깁니다. 30만 자 이하로 나누어 검토해 주세요.');
      pages.push(text);
      if (!/[\p{L}\p{N}]/u.test(text)) scans.push(number);
    }
    if (scans.length) {
      const recognized = await recognizeScans(document, scans);
      for (const { number, text } of recognized) pages[number - 1] = text;
    }
  } catch (error) {
    if (error instanceof PdfError) throw error;
    if (error.name === 'PasswordException') {
      throw new PdfError('암호가 설정된 PDF입니다. 열기 암호가 없는 사본을 선택해 주세요.');
    }
    throw new PdfError('PDF의 본문을 읽을 수 없습니다. PDF가 정상적으로 열리는지 확인해 주세요.');
  } finally {
    await task?.destroy();
  }
  const text = pages.join('\n\f\n');
  if (!/[\p{L}\p{N}]/u.test(text)) {
    throw new PdfError('PDF에서 검토할 글자를 찾지 못했습니다. 스캔이 선명한 파일을 선택해 주세요.');
  }
  return { text, scanPages: scans.length, unlinkedRoster };
}

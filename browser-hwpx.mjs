import { decodeText, ReviewInputError } from './review-session.mjs?v=a804f89db5ce';

export async function extractBrowserHwpx(bytes) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) {
    throw new ReviewInputError('파일 내용이 HWPX 확장자와 일치하지 않습니다.');
  }
  await import('./vendor/fflate.js');
  const section = /^Contents\/section(\d+)\.xml$/u;
  let size = 0;
  try {
    const entries = globalThis.fflate.unzipSync(bytes, { filter: file => {
      if (file.name !== 'mimetype' && !section.test(file.name)) return false;
      size += file.originalSize;
      if (size > 32 * 1024 * 1024) throw new ReviewInputError('HWPX 본문이 너무 큽니다. 문서를 나누어 검토해 주세요.');
      return true;
    } });
    if (!entries.mimetype || decodeText(entries.mimetype).trim() !== 'application/hwp+zip') throw new Error();
    const sections = Object.keys(entries).filter(name => section.test(name))
      .sort((a, b) => Number(section.exec(a)[1]) - Number(section.exec(b)[1]));
    if (!sections.length) throw new Error();
    const result = [];
    for (const name of sections) {
      const xml = decodeText(entries[name]);
      if (/<!DOCTYPE|<!ENTITY/iu.test(xml)) throw new Error();
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) throw new Error();
      for (const paragraph of doc.getElementsByTagNameNS('*', 'p')) {
        const text = [...paragraph.children].filter(child => child.localName === 'run')
          .flatMap(run => [...run.children].filter(child => child.localName === 't'))
          .flatMap(node => [...node.childNodes]).map(node => {
            if (node.localName === 'lineBreak') return '\n';
            if (node.localName === 'tab') return '\t';
            return node.nodeType === 3 || node.nodeType === 4 ? node.nodeValue : '';
          }).join('');
        if (text) result.push(text);
      }
    }
    return result.join('\n');
  } catch (error) {
    if (error instanceof ReviewInputError) throw error;
    throw new ReviewInputError('HWPX의 본문을 읽을 수 없습니다. 한글에서 열어 다시 저장해 주세요.');
  }
}

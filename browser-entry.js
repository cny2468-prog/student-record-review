import { decodeText, finishReview, maxDocumentBytes, reviewLifetime, sampleRecord, stageReview } from './review-session.mjs?v=e0132ebf547b';

let pending;
let expiration;

function forget() {
  clearTimeout(expiration);
  pending = undefined;
}

function stage(text, options) {
  const { record, summary } = stageReview(text, options);
  forget();
  const token = crypto.randomUUID();
  pending = { token, record };
  expiration = setTimeout(forget, reviewLifetime);
  return { token, ...summary };
}

globalThis.studentReviewTransport = async (path, body, headers, options) => {
  if (path === 'sample') return stage(sampleRecord);
  if (path === 'file') {
    if (!body?.size) throw new Error('빈 파일입니다.');
    if (body.size > maxDocumentBytes) throw new Error('15MB 이하의 파일을 선택해 주세요.');
    const type = headers['X-Document-Type'];
    if (type === 'hwp') throw new Error('웹에서는 HWPX 형식으로 저장한 파일을 열 수 있습니다. HWP는 Windows 앱에서 열어 주세요.');
    if (!['pdf', 'hwpx', 'txt'].includes(type)) throw new Error('PDF, HWPX 또는 TXT 파일을 선택해 주세요.');
    const bytes = new Uint8Array(await body.arrayBuffer());
    if (type === 'txt') return stage(decodeText(bytes));
    if (type === 'hwpx') {
      const { extractBrowserHwpx } = await import('./browser-hwpx.mjs?v=e0132ebf547b');
      return stage(await extractBrowserHwpx(bytes));
    }
    const { extractBrowserPdf } = await import('./browser-pdf.mjs?v=e0132ebf547b');
    const { text, ...options } = await extractBrowserPdf(bytes);
    return stage(text, { ...options, pdf: true });
  }
  const input = JSON.parse(body);
  if (path === 'discard') {
    if (pending?.token === input.token) forget();
    return {};
  }
  if (!pending || pending.token !== input.token) throw new Error('검토 시간이 만료되었습니다. 파일을 다시 열어 주세요.');
  const record = pending.record;
  const result = finishReview(record, input);
  forget();
  const spellingUpdate = import('./browser-spell.mjs?v=e0132ebf547b')
    .then(({ checkBrowserSpelling }) => checkBrowserSpelling(result.text, record.pdf, options))
    .then(spelling => ({ ...finishReview(record, input, spelling), spellingDictionary: 'checked' }))
    .catch(() => options?.signal?.aborted ? undefined : { ...result, spellingDictionary: 'unavailable' });
  return { ...result, spellingDictionary: 'pending', spellingUpdate };
};

await import('./app.js?v=e0132ebf547b');

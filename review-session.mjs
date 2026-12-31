import { maskSource, reviewSource } from './review.mjs?v=0717585f20d8';
import { buildStudentIndex, detectStudentRecords, studentNumber } from './student-records.mjs?v=0717585f20d8';

export const maxDocumentBytes = 15 * 1024 * 1024;
export const reviewLifetime = 15 * 60 * 1000;
export const sampleRecord = '학교생활기록부\n\n2학년 3반 12번 | 성명: 예시학생\n\n교과 세부능력 및 특기사항\n예시학생은 모둠 활동에서 주도적인 역활을 맡음. AI 관련 자료를 조사하고 Presentation 자료로 발표를 실시함.\n모둠원들과 어려운 난관을 극복하며 공동 과제를 완성함. 자료를 바탕으로 결과를 정리할수 있었음.\n미리캔버스에서 모둠 발표 자료를 만들고 토의에서 근거를 제시함.';

export class ReviewInputError extends Error {}

export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('euc-kr', { fatal: true }).decode(bytes);
    } catch {
      throw new ReviewInputError('텍스트 인코딩을 읽을 수 없습니다. UTF-8로 다시 저장해 주세요.');
    }
  }
}

export function stageReview(content, { scanPages = 0, pdf = false, unlinkedRoster = [] } = {}) {
  const source = content.normalize('NFC').replace(/[\uFEFF\u00ad\u200b]/gu, '')
    .replace(/\r\n?/gu, '\n').replace(/^[ \t\n]+|[ \t\n]+$/gu, '');
  if (!source || source.includes('\0')) throw new ReviewInputError('검토할 텍스트가 없습니다.');
  if (source.length > 300_000) throw new ReviewInputError('본문이 너무 깁니다. 30만 자 이하로 나누어 검토해 주세요.');
  const unlinkedPages = new Set(unlinkedRoster.map(entry => entry.page));
  const pagesByRow = [];
  let page = 1;
  for (const line of source.split('\n')) {
    pagesByRow.push(page);
    if (line === '\f') page += 1;
  }
  const records = detectStudentRecords(source).filter(record => !unlinkedPages.has(pagesByRow[record.row]));
  const detachedNames = unlinkedRoster.flatMap(entry => entry.roster.map(student => student.name));
  const names = [...new Set([...records.map(record => record.name), ...detachedNames].filter(Boolean))];
  const masked = maskSource(source, names);
  const { students, conflicts } = buildStudentIndex(masked.text, records);
  return {
    record: { ...masked, records, pdf, detachedNames, unlinkedPages },
    summary: {
      detected: names.length, masked: masked.count, scanPages, conflicts,
      numbered: students.filter(student => studentNumber(student)).length,
      unnamed: students.filter(student => !student.name).length,
      unlinkedPages: unlinkedPages.size,
      nameFieldFound: /성[ \t]*명|학생[ \t]*명|(?:학생[ \t]*)?이[ \t]*름/u.test(source),
    },
  };
}

export function finishReview(record, input, spelling) {
  if (typeof input.names !== 'string' || input.names.length > 500) {
    throw new ReviewInputError('가릴 이름은 500자 이내로 입력해 주세요.');
  }
  const names = [...new Set(input.names.normalize('NFC').split(/[,\n]/u).map(name => name.trim()).filter(Boolean))];
  if (names.length > 25 || names.some(name => name.length > 60 || !/\p{L}/u.test(name))) {
    throw new ReviewInputError('이름은 쉼표나 줄바꿈으로 구분해 최대 25개까지 입력해 주세요.');
  }
  const normalizeName = name => name.replace(/\s+/gu, '').toLowerCase();
  const detached = new Set(record.detachedNames.map(normalizeName));
  const additionalNames = names.filter(name => !detached.has(normalizeName(name)));
  const { students, locations, missingManual } = buildStudentIndex(record.text, record.records, additionalNames, record.pdf);
  if (missingManual) {
    throw new ReviewInputError('추가한 이름 중 ' + missingManual + '개를 본문에서 찾지 못했습니다. 문서에 적힌 표기를 확인해 주세요.');
  }
  const added = maskSource(record.text, names);
  const masked = record.count + added.count;
  if (!masked && input.noName !== true) throw new ReviewInputError('가릴 이름을 입력하거나 문서에 학생 이름이 없음을 확인해 주세요.');
  const grade = ['', 'lower', 'senior'].includes(input.grade) ? input.grade : '';
  const text = spelling?.text ?? added.text.replaceAll('\f', '');
  const issues = reviewSource(text, grade, locations, spelling?.candidates).map(issue => {
    const location = locations[issue.line - 1];
    return { ...issue, ...location, student: record.unlinkedPages.has(location?.page) ? undefined : location?.student };
  });
  return { text, masked, issues, students: students.map(student => ({
    id: student.id, number: studentNumber(student), name: input.showNames === true ? student.name : undefined,
  })) };
}

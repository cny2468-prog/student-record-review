const terms = '기타 유의사항 · 기재 불가 용어';
const allowedTerms = '기타 유의사항 · 기재 가능 용어';
const officerDates = '담당자별 유의사항 · 담임 교사 · 임원 재임 기간';
const clubTerms = '담당자별 유의사항 · 동아리 담당 교사';
const allowedAbbreviations = new Set(['AI', 'CEO', 'PD', 'IT', 'TV', 'PAPS', 'SNS', 'PPT', 'DNA', 'ESG', 'cm', 'mm']);
const specialCourses = /수과탐|사문탐|과과연|수학\s*과제\s*탐구|사회\s*문제\s*탐구|과학\s*과제\s*연구/u;
const allowedCourseHeading = new RegExp('^\\s*(?:교과(?:명)?\\s*[:：]\\s*)?(?:' + specialCourses.source + ')\\s*[:：|]?\\s*$', 'u');
const officerRole = /전교\s*학생자치회\s*(?:부?회장)|학급\s*자치회\s*(?:부?회장)|(?:전교|학급)\s*부?회장/u;
const periodPattern = /(?<!\d)(2026)\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})\s*\.?\s*[-~–—∼～]\s*(20\d{2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})\.?/gu;

const banned = [
  [/(?<![가-힣])(?:퀴즈\s*대회|(?:교내|교외)\s*대회|대회(?!의실)|소?논문|수상(?!쩍|스키|레저)|자격증|인증\s*시험|모의고사\s*성적(?:이|을|의)?\s*(?:향상|상승)|해외\s*활동|장학생|장학금)/gu,
    '연수자료에서 서술형 기록의 기재 불가 용어로 안내한 표현입니다. 해당 내용이 기재 가능한 항목인지 확인하세요.'],
  [/\b(?:UN|OECD|WHO|WTO)\b/gu,
    '연수자료에서 예로 든 기관명입니다. 기관명이 드러나는지 확인하세요.'],
  [/발곡\s*카페|도담뜰|늘봄제/gu,
    '연수자료에 나온 학교 별칭입니다. 학교가 특정되는 명칭인지 확인하세요.'],
  [/유[튜투]브|유[튜투]버|구글|삼성\s*전자|네이버|멜론|미리\s*캔버스|커리어넷|\bMBTI\b/gu,
    '연수자료에서 기재 불가 예로 든 고유 명칭입니다. 실제 활동이 드러나는 일반적인 표현을 검토하세요.'],
  [/(?<![가-힣])(?:내가|나는)(?=[\s,.!?”’]|$)/gu,
    '학생이 직접 서술하는 1인칭 표현인지 확인하세요. 관찰한 사실과 행동을 교사의 관점에서 기록합니다.'],
  [/[『』「」“”"~∼～]/gu,
    '연수자료가 기재 불가 예로 든 괄호·인용 부호 또는 물결표입니다. 문장부호를 확인하세요.'],
  [/(?:부모(?:님)?|친인척|부친|모친|아버지|어머니)(?:의|가|께서|는)?\s*(?:경제적\s*지위|직업|직장|회사|소득|재산|연봉)/gu,
    '부모·친인척의 경제적 지위가 드러나는 내용인지 확인하세요.'],
  [/(?<![가-힣])(?:[가-힣]{2,}대학교|외국\s*학교명|대학명|강사명|[가-힣]{2,4}\s+강사)(?![가-힣])/gu,
    '대학명, 강사명 또는 외국 학교명 등 고유명사가 드러나는지 확인하세요.'],
];

export function allowedGuideEnglish(word, following) {
  return allowedAbbreviations.has(word) || (word === 'MZ' && /^\s*세대/u.test(following));
}

function compatiblePeriods(line, role, grade) {
  const yearEnd = '2027.02.28.';
  const classRole = role.includes('학급');
  const ends = !classRole || grade === 'lower' ? [yearEnd]
    : grade === 'senior' ? ['2026.11.30.'] : [yearEnd, '2026.11.30.'];
  const first = [['2026.03.01.', '2026.08.17.']];
  const second = ends.map(end => ['2026.08.18.', end]);
  const annual = ends.map(end => ['2026.03.01.', end]);
  if (/1\s*학기/u.test(line)) return first;
  if (/2\s*학기/u.test(line)) return second;
  if (/1\s*년/u.test(line)) return annual;
  return [...first, ...second, ...annual];
}

export function checkRecordGuide(line, previous, grade, add) {
  const tableHeading = /^\s*[\d.)]*\s*(?:수상경력|자격증\s*및\s*인증\s*취득상황)(?:\s*\|.*|\s*)$/u.test(line);
  if (!tableHeading) {
    for (const [pattern, reason] of banned) {
      for (const match of line.matchAll(pattern)) {
        if (match[0] === '나는' && line.slice(0, match.index).trim() &&
            !/[.!?『「“"'‘]\s*$/u.test(line.slice(0, match.index))) continue;
        add(match, reason, terms);
      }
    }
  }
  if (!specialCourses.test(line) && !allowedCourseHeading.test(previous)) {
    for (const match of line.matchAll(/연구\s*보고서/gu)) {
      add(match, '‘연구보고서’는 수과탐·사문탐·과과연 과목에서만 사용할 수 있습니다. 해당 과목인지 확인하세요.', allowedTerms);
    }
  }
  if (/동아리/u.test(line) || /^\s*(?:\d+[.)]\s*)?동아리\s*활동(?:\s*\||\s*$)/u.test(previous)) {
    for (const match of line.matchAll(/(?<![가-힣])(?:부장|차장)(?!교사|관)/gu)) {
      add(match, '동아리 임원 명칭에는 ‘부장·차장’ 대신 연수자료의 명칭을 사용합니다.', clubTerms,
        match[0] === '부장' ? '동아리 회장' : '동아리 부회장');
    }
  }
  for (const match of line.matchAll(/(?:전교|학급)\s*부?회장/gu)) {
    const council = match[0].startsWith('전교') ? '전교 학생자치회' : '학급자치회';
    add(match, '임원 명칭을 연수자료에 안내된 정식 명칭으로 확인하세요.', officerDates,
      council + ' ' + (match[0].includes('부회장') ? '부회장' : '회장'));
  }
  for (const match of line.matchAll(periodPattern)) {
    const prefix = line.slice(0, match.index);
    const role = officerRole.exec(prefix)?.[0] ?? (!prefix.trim() ? officerRole.exec(previous)?.[0] : undefined);
    if (!role) continue;
    const date = parts => parts[0] + '.' + parts[1].padStart(2, '0') + '.' + parts[2].padStart(2, '0') + '.';
    const start = date(match.slice(1, 4));
    const end = date(match.slice(4, 7));
    const relevant = compatiblePeriods(prefix.trim() ? prefix : previous, role, grade);
    if (relevant.some(([from, to]) => start === from && end === to)) continue;
    const matchingStart = relevant.filter(([from]) => from === start);
    const alternatives = matchingStart.length ? matchingStart : relevant;
    add(match, '2026학년도 임원 재임 기간이 연수자료와 일치하는지 확인하세요.', officerDates,
      alternatives.map(([from, to]) => from + '-' + to).join(' / '));
  }
}

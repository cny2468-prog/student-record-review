const terms = '기타 유의사항 · 기재 불가 용어';
const allowedTerms = '기타 유의사항 · 기재 가능 용어';
const officerDates = '담당자별 유의사항 · 담임 교사 · 임원 재임 기간';
const clubTerms = '담당자별 유의사항 · 동아리 담당 교사';
const allowedAbbreviations = new Set(['AI', 'CEO', 'PD', 'IT', 'TV', 'PAPS', 'SNS', 'PPT', 'DNA', 'ESG', 'cm', 'mm']);
const specialCourses = /수과탐|사문탐|과과연|수학\s*과제\s*탐구|사회\s*문제\s*탐구|과학\s*과제\s*연구/u;
const allowedCourseHeading = new RegExp('^\\s*(?:교과(?:명)?\\s*[:：]\\s*)?(?:' + specialCourses.source + ')\\s*[:：|]?\\s*$', 'u');
const officerRole = /전교\s*학생자치회\s*(?:부?회장)|학급\s*자치회\s*(?:부?회장)|(?:전교|학급)\s*부?회장/u;
const periodPattern = /(?<!\d)(2026)\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})\s*\.?\s*[-~–—∼～]\s*(20\d{2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})\.?/gu;
const officerDateLabel = /(?:임\s*기|재임\s*기간|임원\s*활동\s*기간|(?:부?회장|부?반장|부장|차장)(?:직|으로서|으로|의\s*임기)?)[\s:：,([【|]*$/u;
const officerDateNotation = /(?<![\d.])(?:\d{4}[ \t]*[./-][ \t]*)?(?<month>0?[1-9]|1[0-2])[ \t]*[./-][ \t]*(?<day>0?[1-9]|[12]\d|3[01])\.?(?!\d)/dgu;
const periodRangeConnector = /^\s*[-~–—∼～]\s*$/u;
const nameStart = '(?<![\\p{L}\\p{N}])';
const nameEnd = '(?=(?:으로부터|에서부터|이었다|이다|이며|이고|이라는|에서의|에서는|에서도|으로|에서|에게|까지|부터|보다|와의|과의|에는|에도|와|과|은|는|이|가|을|를|의|에|로|도|만)?(?![\\p{L}\\p{N}]))';
const knownNames = [
  'UN', 'OECD', 'WHO', 'WTO', 'UNESCO', 'UNICEF', 'NASA', '유엔', '유네스코', '유니세프', '세계보건기구', '세계무역기구',
  '교육부', '환경부', '과학기술정보통신부', '질병관리청', '기상청', '국세청', '특허청', '국립중앙박물관', '국립중앙도서관',
  '한국은행', '한국전력공사', '한국수자원공사', '한국도로공사', '한국철도공사', '대한적십자사',
  '구글', 'Google', '삼성전자', '삼성 전자', '삼성SDI', '네이버', 'NAVER', '현대자동차', '현대 자동차', '기아자동차', '카카오톡', '카카오뱅크',
  '삼성', 'SK', 'LG', 'KT', 'SK하이닉스', 'SK텔레콤', 'LG전자', 'LG화학', 'LG에너지솔루션', '포스코', '쿠팡', '마이크로소프트', 'Microsoft',
  '테슬라', 'Tesla', '오픈AI', 'OpenAI', '넷플릭스', '아마존닷컴', '토스뱅크',
];
const listedName = new RegExp(nameStart + '(?:' + knownNames.sort((a, b) => b.length - a.length).join('|') + ')' + nameEnd, 'gu');
const researchBody = '(?:과학|기술|정책|문화|환경|교육)(?:연구개발원|연구센터|연구원|연구소)';
const namedOrganization = new RegExp(nameStart + '([가-힣A-Za-z0-9]{2,24}?)(?:' +
  '([ \\t]+)' + researchBody + '|교육지원청|과학기술원|초등학교|중학교|고등학교|대학교|연구개발원|연구센터|연구원|연구소|' +
  '진흥원|도서관|박물관|미술관|과학관|문화원|교육청|복지관|보건소|병원|재단|협회|주식회사)' + nameEnd, 'gu');
const genericOrganization = /^(?:국립|공립|사립|시립|도립|구립|민간|공공|지역|인근|해당|관할|관련|외부|전문|일반|국내|해외|외국|학교|대학|부속|정부|기업|종합|대형|소형|협력|시내|중앙|과학|기술|의료|문화|역사|자연사|교육|청소년|복지|소방|소규모|상급|지방|특수|실업계|인문계|일반계|초등|중등|평생|재단법인|사단법인)+(?:의)?$/u;
const proseModifier = /(?:한|된|하는|되는|있는|없는|했던|하던|느낀|생긴|에서|에게|으로|고|며|면서|지만|거나|도록|다가)$/u;
const namedField = /(?:기관명|회사명|기업명|업체명|법인명|대학명|학교명)\s*[:：]\s*([\p{L}\p{N}㈜][\p{L}\p{N}㈜ &.·()\-]{0,49}?)(?=\s*(?:[|,;.!?]|$))/dgu;
const legalCompany = new RegExp(nameStart + '(?:㈜|\\(주\\)|주식회사|유한회사)[ \\t]*([가-힣A-Za-z0-9]{2,24}?)' + nameEnd, 'gu');
const ambiguousCompany = new RegExp(nameStart + '(?:현대|기아|카카오|애플|아마존|토스)(?=(?:의|에서|에는|와|과)?\\s+' +
  '(?:기업|회사|그룹|계열사|직원|본사|채용|제품|서비스|매출|주가|주식|사업|경영|인턴|공장|견학|협업))', 'gu');
const organizationReason = '특정 기관명이나 회사명으로 보입니다. 활동 내용이 드러나도록 기관이나 기업의 종류를 나타내는 표현을 검토하세요.';

const banned = [
  [/(?<![가-힣])(?:퀴즈\s*대회|(?:교내|교외)\s*대회|대회(?!의실)|소?논문|수상(?!쩍|스키|레저)|자격증|인증\s*시험|모의고사\s*성적(?:이|을|의)?\s*(?:향상|상승)|해외\s*활동|장학생|장학금)/gu,
    '연수자료에서 서술형 기록의 기재 불가 용어로 안내한 표현입니다. 해당 내용이 기재 가능한 항목인지 확인하세요.'],
  [/발곡\s*카페|도담뜰|늘봄제/gu,
    '연수자료에 나온 학교 별칭입니다. 학교가 특정되는 명칭인지 확인하세요.'],
  [/유[튜투]브|유[튜투]버|멜론|미리\s*캔버스|커리어넷|\bMBTI\b/gu,
    '연수자료에서 기재 불가 예로 든 고유 명칭입니다. 실제 활동이 드러나는 일반적인 표현을 검토하세요.'],
  [/(?<![가-힣])(?:내가|나는)(?=[\s,.!?”’]|$)/gu,
    '학생이 직접 서술하는 1인칭 표현인지 확인하세요. 관찰한 사실과 행동을 교사의 관점에서 기록합니다.'],
  [/[『』「」“”"~∼～]/gu,
    '연수자료가 기재 불가 예로 든 괄호·인용 부호 또는 물결표입니다. 문장부호를 확인하세요.'],
  [/(?:부모(?:님)?|친인척|부친|모친|아버지|어머니)(?:의|가|께서|는)?\s*(?:경제적\s*지위|직업|직장|회사|소득|재산|연봉)/gu,
    '부모·친인척의 경제적 지위가 드러나는 내용인지 확인하세요.'],
  [/(?<![가-힣])[가-힣]{2,4}\s+강사(?![가-힣])/gu,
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

function checkOfficerDateFormatting(line, previous, add) {
  const source = previous + '\n' + line;
  const lineStart = previous.length + 1;
  let lastDateEnd;
  for (const match of source.matchAll(officerDateNotation)) {
    const followsLabel = officerDateLabel.test(source.slice(0, match.index));
    const continuesPeriod = lastDateEnd !== undefined && periodRangeConnector.test(source.slice(lastDateEnd, match.index));
    lastDateEnd = followsLabel || continuesPeriod ? match.index + match[0].length : undefined;
    if (lastDateEnd === undefined || match.index < lineStart) continue;

    let suggestion = match[0];
    for (const part of ['day', 'month']) {
      if (match.groups[part].length === 2) continue;
      const offset = match.indices.groups[part][0] - match.index;
      suggestion = suggestion.slice(0, offset) + '0' + suggestion.slice(offset);
    }
    if (suggestion !== match[0]) {
      add({ 0: match[0], index: match.index - lineStart },
        '임원 임기 날짜의 월과 일은 두 자리로 씁니다. 한 자리 숫자 앞에 0을 붙여 주세요.', officerDates, suggestion);
    }
  }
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
    const names = [];
    const addName = match => {
      const start = match.index;
      const end = start + match[0].length;
      if (names.some(([from, to]) => from < end && start < to)) return;
      names.push([start, end]);
      add(match, organizationReason, terms);
    };
    for (const match of line.matchAll(namedField)) {
      if (!/^(?:없음|미상|미확인|해당 없음|미기재)$/u.test(match[1])) {
        addName({ 0: match[1], index: match.indices[1][0] });
      }
    }
    for (const pattern of [legalCompany, listedName, ambiguousCompany, namedOrganization]) {
      for (const match of line.matchAll(pattern)) {
        if (pattern === legalCompany && /^(?:형태|제도|설립|운영|주식|정의|방식|사례|의미)$/u.test(match[1])) continue;
        if (pattern === namedOrganization && (genericOrganization.test(match[1]) || (match[2] && proseModifier.test(match[1])))) continue;
        addName(match);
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
  checkOfficerDateFormatting(line, previous, add);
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

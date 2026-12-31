import { allowedGuideEnglish, checkRecordGuide } from './record-guide.mjs?v=0717585f20d8';
import { detectStudentRecords, recordHeadingPrefixEnd } from './student-records.mjs?v=0717585f20d8';

export function detectNames(source) {
  return [...new Set(detectStudentRecords(source).map(record => record.name).filter(Boolean))];
}

export function maskSource(source, names) {
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const candidates = names.map(name => /^[가-힣\s]+$/u.test(name)
    ? [...name.replace(/\s/g, '')].map(escape).join('[ \\t\\u200b]*(?:\\n[ \\t\\u200b]*)?')
    : name.trim().split(/\s+/u).map(escape).join('[ \\t]+'));
  let count = 0;
  const masked = candidates.length
    ? source.replace(new RegExp(candidates.sort((a, b) => b.length - a.length).join('|'), 'giu'), match => {
        count += 1;
        return '[이름 가림]' + '\n'.repeat((match.match(/\n/g) ?? []).length);
      })
    : source;
  return { text: masked, count };
}

const standardSpellings = {
  역활: '역할', 몇일: '며칠', 어의없: '어이없', '어의가 없': '어이가 없', 왠만: '웬만',
  오랫동안동안: '오랫동안', 금새: '금세', 설겆이: '설거지', 할려고: '하려고',
  굉장희: '굉장히', 꼼꼼히히: '꼼꼼히', 뵈요: '봬요', 어떻해: '어떡해',
  궂이: '굳이', 일일히: '일일이', 틈틈히: '틈틈이', 곰곰히: '곰곰이', 깨끗히: '깨끗이',
  어쨋든: '어쨌든', 어쨌던간에: '어쨌든 간에', 오랫만: '오랜만',
  느즈막: '느지막', 희안: '희한', 댓가: '대가', 단촐: '단출',
  깨달엇: '깨달았', 맞추었슴: '맞추었음', 이뤄졋: '이뤄졌',
  되요: '돼요', 돼면: '되면', 돼는: '되는', 됀: '된', 될께: '될게', 할께: '할게',
  확율: '확률', 출석율: '출석률', 합격율: '합격률', 참여률: '참여율', 실천률: '실천율',
};
const spellingPattern = new RegExp(Object.keys(standardSpellings).sort((a, b) => b.length - a.length).join('|'), 'gu');
const wordPhrase = pattern => new RegExp('(?<![\\p{L}\\p{N}])(?:' + pattern + ')(?![\\p{L}\\p{N}])', 'gu');
const startsInWord = /[가-힣]$/u;
const endsInWord = /^[가-힣]/u;

function completeWord(line, match, suggestion) {
  const original = match[0];
  const end = match.index + original.length;
  const left = endsInWord.test(original) ? line.slice(0, match.index).match(/[가-힣]+$/u)?.[0] ?? '' : '';
  const right = startsInWord.test(original) ? line.slice(end).match(/^[가-힣]+/u)?.[0] ?? '' : '';
  return { match: { 0: left + original + right, index: match.index - left.length }, suggestion: left + suggestion + right };
}
const stateEnding = '(?:는|은|을|고|으며|으나|어서|어|었다|었음|음|이|다|습니다|게|다면|도록|지만|기는|지)';
const objectParticle = '(?:이|이므로|이라|이라고|은|을|의|과|에|에서|도|만|까지|으로)?';
const intentionStem = /[가-힣]*하려|(?:가|되|보|살|알|막으|읽으|먹으|적으|찾으)려/u;
const intentionEnding = /하는|하며|하고|하니|하였음|했음|한다|함/u;
const intentionalAuxiliary = '(' + intentionStem.source + ')(' + intentionEnding.source + ')';
const joinedIntention = new RegExp('^' + intentionalAuxiliary + '$', 'u');
export const isJoinedIntention = word => joinedIntention.test(word);
const spacingRules = [
  [wordPhrase('([가-힣]+)([ \\t]*)수([ \\t]*)([있없]' + stateEnding + ')'), match => {
    const [, modifier, before, after, predicate] = match;
    const endsInRieul = (modifier.charCodeAt(modifier.length - 1) - 0xac00) % 28 === 8;
    if (endsInRieul && (!before || !after)) return modifier + (before || ' ') + '수' + (after || ' ') + predicate;
  }],
  [wordPhrase('([가-힣]*(?:하는|한|할))(것' + objectParticle + ')'), match => match[1] + ' ' + match[2]],
  [wordPhrase('([가-힣]*(?:할|했을|있을|없을))(때' + objectParticle + ')'), match => match[1] + ' ' + match[2]],
  [wordPhrase('(있는|예상한)(대로(?:는|도|만)?)'), match => match[1] + ' ' + match[2]],
  [wordPhrase('(알고)(있' + stateEnding + ')'), match => match[1] + ' ' + match[2]],
  [wordPhrase('([가-힣]+지)(않(?:는|은|을|고|으며|아|아서|았음|았다|음|다|습니다|지만|도록))'), match => match[1] + ' ' + match[2]],
  [wordPhrase('(관심|필요)([있없]' + stateEnding + ')'), match => match[1] + ' ' + match[2]],
  [wordPhrase('(한)(번(?:의|에))'), match => match[1] + ' ' + match[2]],
  [wordPhrase('(맡은)(바(?:를|에|도)?)'), match => match[1] + ' ' + match[2]],
  [wordPhrase(intentionalAuxiliary), match => match[1] + ' ' + match[2]],
  [wordPhrase('([가-힣]+로)(인해|인한|인하여)|([가-힣]+에)(의해|의한|의하여|따라|따른|대한|대해|대하여)'),
    match => (match[1] ?? match[3]) + ' ' + (match[2] ?? match[4])],
];
const awkwardPhrases = {
  '반복적으로 반복': '반복', '스스로 자발적으로': '자발적으로', '자발적으로 스스로': '스스로',
  '직접 몸소': '직접', '몸소 직접': '몸소',
  '함께 공동으로': '공동으로', '모두 전부': '모두', '다시 재확인': '재확인',
  '미리 사전에': '미리', '기존의 종래': '기존의', '각자 개별적으로': '각자',
  '검토를 검토함': '검토함', '조사를 조사함': '조사함', '발표에 수행함': '발표를 수행함',
  '의견에 제시함': '의견을 제시함', '자료에 분석함': '자료를 분석함', '내용에 이해함': '내용을 이해함',
  '동료에게 협력함': '동료와 협력함',
};
const awkwardPattern = new RegExp(Object.keys(awkwardPhrases).sort((a, b) => b.length - a.length).join('|'), 'gu');
const studentVoiceReason = '학생이 직접 쓴 소감이나 다짐처럼 읽힙니다. 교사가 관찰한 행동, 발언 또는 산출물이 드러나는지 확인하세요.';
const studentVoiceEnding = /(?:(?:느꼈|생각했|깨달았|다짐했|아쉬웠|신기했|뿌듯했)(?:다|습니다|음)|느낍니다|생각한다|(?:알게|이해하게)\s*(?:되었|됐)(?:다|습니다|음)|(?:해\s*보고|[가-힣]+고)\s*싶(?:다|습니다|었(?:다|습니다|음)|음)|(?:해\s*보|노력하)겠다)(?=[\s.!?。！？…”’"']*$)/u;

const rules = [
  ['typo', /되었읍니다|하였읍니다|했읍니다/gu, value => value.replace('읍니다', '습니다'), '어미를 표준어 표기로 고칩니다.'],
  ['typo', /돼어|됬|됍니다|됄/gu, value => ({ 돼어: '되어', 됬: '됐', 됍니다: '됩니다', 됄: '될' })[value], '‘되다’의 활용 표기를 확인하세요.'],
  ['typo', /안됌|않됌|됌/gu, value => value === '됌' ? '됨' : '안 됨', '‘되다’의 명사형은 ‘됨’입니다.'],
  ['typo', spellingPattern, value => standardSpellings[value], '문장에 맞는 표준 표기를 확인하세요.'],
  ['typo', /마이트[ \t]*콘드리아/gu, () => '마이토콘드리아', '과학 교과서에서 쓰는 표기를 확인하세요.'],
  ['typo', /(?:학생|회장|부회장|부원|모둠장|대표|팀원)으로써(?=\s|[,.;]|$)/gu,
    value => value.replace(/써$/u, '서'), '자격이나 지위를 나타낼 때는 ‘으로서’를 씁니다.'],
  ['typo', /[!?]{2,}|。\.|\.(?=\.)\.+/gu, value => value.replace('。', '.').slice(0, 1), '반복된 문장부호가 의도된 표기인지 확인하세요.'],
  ['context', /어려운 난관|향후 앞으로|현재 지금|가장 최선|사전에 미리|결과를 도출해 냄|서로 상호|다양한 여러|각각 개별적으로|과반수 이상/gu, value => ({ '어려운 난관': '난관', '향후 앞으로': '앞으로', '현재 지금': '현재', '가장 최선': '최선', '사전에 미리': '미리', '결과를 도출해 냄': '결과를 도출함', '서로 상호': '서로', '다양한 여러': '다양한', '각각 개별적으로': '각각', '과반수 이상': '과반수' })[value], '앞뒤 표현의 의미가 겹치는지 확인하세요.'],
  ['context', /참여를 진행함|발표를 실시함|조사를 진행함|급우들에게 공유함|이해도를 높이는 계기가 됨|관심을 가지게 됨/gu, value => ({ '참여를 진행함': '참여함', '발표를 실시함': '발표함', '조사를 진행함': '조사함', '급우들에게 공유함': '급우들과 공유함', '이해도를 높이는 계기가 됨': '이해를 넓힘', '관심을 가지게 됨': '관심을 보임' })[value], '학생이 한 행동이나 변화가 문장에서 분명하게 드러나는지 확인하세요.'],
  ['context', awkwardPattern, value => awkwardPhrases[value], '뜻이 겹치거나 조사와 서술어의 연결이 어색할 수 있습니다. 문맥을 확인하세요.'],
  ['context', /(?<![가-힣])(?:나는|내가|나의|나를|나에게|저는|제가|저의|저를|저에게|우리는|우리가|우리\s+(?:모둠|조))(?=[\s,.!?;:'"’”)\]]|$)/gu,
    null, studentVoiceReason],
  ['context', /보여지|쓰여지|잊혀지|읽혀지|되어지|이루어져지/gu,
    value => ({ 보여지: '보이', 쓰여지: '쓰이', 잊혀지: '잊히', 읽혀지: '읽히', 되어지: '되', 이루어져지: '이루어지' })[value],
    '피동 표현이 겹칩니다. 문장에 맞춰 한 번만 쓰는 표현을 검토하세요.', true],
  ['context', /(?<=[가-힣])([을를은는])\1(?=[ \t,.;!?]|$)/gu, value => value[0],
    '같은 조사가 연달아 쓰였습니다. 문장에 필요한 조사를 확인하세요.', true],
  ['typo', /(?<=[가-힣])(?:을를|를을)(?=[ \t,.;!?]|$)/gu,
    (_, match, line) => (line.charCodeAt(match.index - 1) - 0xac00) % 28 ? '을' : '를',
    '목적격 조사가 연달아 쓰였습니다. 앞말에 맞는 조사 하나를 씁니다.'],
  ['context', /생각함을|느꼈음을 보임|매우 우수함을 보임|모습을 보이는 모습을 보임/gu, null, '어미가 거듭되거나 평가가 추상적인 표현입니다. 관찰한 행동이 드러나는지 확인하세요.'],
  ['context', /(?<![가-힣])([가-힣]{2,})[ \t]+\1(?![가-힣])/gu, value => value.split(/\s+/u)[0], '같은 단어가 연이어 나옵니다.'],
];

const englishSuggestions = new Map([
  ['presentation', '발표'], ['project', '프로젝트'],
  ['data', '데이터'], ['feedback', '피드백'], ['teamwork', '협업'], ['research', '탐구 또는 연구'],
  ['assignment', '과제'], ['brainstorming', '아이디어 모으기'], ['discussion', '토의'],
]);

function repeatedConnectives(lines, locations) {
  const findings = new Map();
  let paragraph = [];
  let length = 0;
  let lastLocation;
  const metadata = /^(?:(?:\d+\s*학년\s*)?(?:\d+\s*반\s*)?\d+\s*번\s*\||(?:성명|이름|과목)\s*[:：]|(?:교과|개인별)\s*세부능력 및 특기사항\s*$)/u;

  function checkParagraph() {
    const text = paragraph.map(row => row.text).join(' ');
    const sentenceStops = [...text.matchAll(/[!?。！？]+|(?<!\d)\.+|\.+(?!\d)/gu)].map(stop => stop.index + stop[0].length);
    const emit = (match, reason) => {
      const row = paragraph.findLast(item => item.start <= match.index);
      const found = findings.get(row.index) ?? [];
      const column = match.index - row.start;
      found.push({ match: { 0: row.text.slice(column, column + match[0].length), index: column }, reason });
      findings.set(row.index, found);
    };

    let start = 0;
    for (const end of [...sentenceStops, text.length]) {
      const sentence = text.slice(start, end);
      const voice = studentVoiceEnding.exec(sentence);
      if (voice) emit({ 0: voice[0], index: start + voice.index }, studentVoiceReason);
      const tokens = [...sentence.matchAll(/(?<![가-힣])[가-힣]*(?:하였고|했고|하고|며)(?=[\s,.!?。！？;:'"’”)\]]|$)/gu)];
      const wordCount = sentence.trim().split(/\s+/u).length;
      for (const ending of ['하고', '며']) {
        const group = tokens.filter(match => (match[0].endsWith('며') ? '며' : '하고') === ending);
        if (group.length < 3 && (group.length !== 2 || wordCount < 15)) continue;
        const match = group[1];
        emit({ 0: match[0], index: start + match.index }, '한 문장에 ‘-' + ending + '’ 계열 연결 어미가 ' +
          group.length + '번 반복됩니다. 문장을 나누거나 일부 연결 표현을 바꿔 보세요.');
      }
      const links = [...sentence.matchAll(/[가-힣]+(?:하면서|되면서|하였으며|하면서도|하면서는|하며|되고|되어|했으나|하였으나|하기에|하도록|했지만|하여|하므로|하고|하였다가)(?=[\s,;.!?]|$)/gu)];
      if (sentence.length >= 145 && links.length >= 5 && new Set(links.map(match => match[0].slice(-2))).size >= 3) {
        const middle = links[Math.floor(links.length / 2)];
        emit({ 0: middle[0], index: start + middle.index }, '한 문장에 여러 행동이 연결되어 읽는 흐름이 길어집니다. 활동 과정과 결과를 나누어 검토하세요.');
      }
      start = end;
    }

  }

  for (const [index, text] of lines.entries()) {
    const location = locations[index];
    const newRecord = lastLocation && location && (location.student !== lastLocation.student ||
      location.section !== lastLocation.section || location.course !== lastLocation.course);
    const isMeta = metadata.test(text.trim());
    if (!text.trim() || isMeta || newRecord) {
      checkParagraph();
      paragraph = [];
      length = 0;
    }
    if (text.trim() && !isMeta) {
      paragraph.push({ index, text, start: length });
      length += text.length + 1;
    }
    lastLocation = location;
  }
  checkParagraph();
  return findings;
}

export function reviewSource(source, grade = '', locations = [], dictionaryCandidates = []) {
  const issues = [];
  const lines = source.split('\n');
  const repetitions = repeatedConnectives(lines, locations);
  const dictionaryRows = new Map();
  for (const candidate of dictionaryCandidates) {
    const row = dictionaryRows.get(candidate.line - 1) ?? [];
    row.push(candidate);
    dictionaryRows.set(candidate.line - 1, row);
  }
  for (const [index, line] of lines.entries()) {
    const lineIssues = [];
    const headingEnd = recordHeadingPrefixEnd(line);
    const add = (type, match, suggestion, reason, reference) => {
      if (type === 'typo' && match.index < headingEnd) return;
      const start = Math.max(0, match.index - 48);
      const end = match.index + match[0].length;
      lineIssues.push({
        type, line: index + 1, column: match.index, original: match[0], suggestion, reason, reference,
        before: (start ? '…' : '') + line.slice(start, match.index),
        after: line.slice(end, end + 52) + (line.length > end + 52 ? '…' : ''),
      });
    };
    checkRecordGuide(line, lines[index - 1] ?? '', grade, (match, reason, reference, suggestion = null) => {
      add('guide', match, suggestion, reason, reference);
    });
    for (const [type, pattern, suggest, reason, suggestWholeWord] of rules) {
      for (const match of line.matchAll(pattern)) {
        const suggestion = suggest?.(match[0], match, line) ?? null;
        if (suggestion && (type === 'typo' || suggestWholeWord)) {
          const complete = completeWord(line, match, suggestion);
          add(type, complete.match, complete.suggestion, reason);
        } else {
          add(type, match, suggestion, reason);
        }
      }
    }
    for (const [pattern, suggest] of spacingRules) {
      for (const match of line.matchAll(pattern)) {
        const suggestion = suggest(match);
        if (suggestion) add('typo', match, suggestion, '앞뒤 어절을 함께 확인해 띄어쓰기를 제안합니다.');
      }
    }
    for (const { column, original, suggestion, kind } of dictionaryRows.get(index) ?? []) {
      const spacing = kind === 'spacing' && /^[가-힣]+(?: [가-힣]+)+$/u.test(suggestion) &&
        suggestion.replaceAll(' ', '') === original;
      if ((!spacing && !/^[가-힣]+$/u.test(suggestion)) || line.slice(column, column + original.length) !== original ||
          startsInWord.test(line.slice(0, column)) || endsInWord.test(line.slice(column + original.length))) continue;
      if (lineIssues.some(issue => issue.type === 'typo' && issue.column < column + original.length &&
        column < issue.column + issue.original.length)) continue;
      const reason = spacing ? '조사와 서술어 또는 연결 어미를 확인해 어절 사이에 띄어쓰기를 제안합니다.'
        : '한국어 철자 사전에서 찾은 가까운 후보입니다. 전문용어나 고유명사는 원래 표기를 확인하세요.';
      add('typo', { 0: original, index: column }, suggestion, reason);
    }
    for (const match of line.matchAll(/(?<=[\p{L}\p{N}.,!?。！？])[ \u00a0]{2,}(?=[\p{L}\p{N}])/gu)) {
      const left = line.slice(0, match.index).match(/[^\s|]+$/u)[0];
      const right = line.slice(match.index + match[0].length).match(/^[^\s|]+/u)[0];
      add('typo', { 0: left + match[0] + right, index: match.index - left.length }, left + ' ' + right,
        '어절 사이의 공백을 한 칸으로 줄이세요.');
    }
    for (const { match, reason } of repetitions.get(index) ?? []) add('context', match, null, reason);
    for (const match of line.matchAll(/\b[A-Za-z][A-Za-z0-9]*(?:[-.'’][A-Za-z0-9]+)*\b/g)) {
      if (allowedGuideEnglish(match[0], line.slice(match.index + match[0].length))) continue;
      if (lineIssues.some(issue => issue.type === 'guide' && issue.column <= match.index &&
          issue.column + issue.original.length >= match.index + match[0].length)) continue;
      add('english', match, englishSuggestions.get(match[0].toLowerCase()) ?? null,
        '영어 표기입니다. 문맥에서 필요한 약어·고유명사인지, 우리말로 풀어 쓸 수 있는지 확인하세요.');
    }
    issues.push(...lineIssues.sort((a, b) => a.column - b.column));
  }
  return issues;
}

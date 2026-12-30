import { allowedGuideEnglish, checkRecordGuide } from './record-guide.mjs';
import { detectStudentRecords } from './student-records.mjs';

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
const spacingWords = {
  하는것: '하는 것', 한번의: '한 번의', 한번에: '한 번에',
  있는대로: '있는 대로', 예상한대로: '예상한 대로', 알고있는: '알고 있는',
  관심있는: '관심 있는', 관심없: '관심 없', '그 중': '그중',
  관심있: '관심 있', 필요없: '필요 없',
  했을때: '했을 때', 있을때: '있을 때', 맡은바: '맡은 바',
  로인해: '로 인해', 에의해: '에 의해', 에따라: '에 따라', 에대한: '에 대한', 에대해: '에 대해',
};
const spacingPattern = new RegExp(Object.keys(spacingWords).sort((a, b) => b.length - a.length).join('|'), 'gu');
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
  ['typo', /(?:할|볼|될|있을|없을)수(?:있|없)/gu, value => value.replace('수', ' 수 '), '의존 명사 ‘수’는 앞말 및 뒷말과 띄어 씁니다.'],
  ['typo', /(?:할|볼|될|있을|없을)수(?![록있없])|(?:한|할)것|할때/gu, value => value.slice(0, -1) + ' ' + value.slice(-1), '의존 명사와 앞말 사이의 띄어쓰기를 확인하세요.'],
  ['typo', /(?<=\s)수[있없]/gu, value => '수 ' + value[1], '의존 명사 ‘수’ 뒤를 띄어 씁니다.'],
  ['typo', spacingPattern, value => spacingWords[value], '단어 사이의 띄어쓰기를 확인하세요.'],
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
    '피동 표현이 겹칩니다. 문장에 맞춰 한 번만 쓰는 표현을 검토하세요.'],
  ['context', /([을를은는이가])\1(?=[ \t,.;!?]|$)/gu, value => value[0],
    '같은 조사가 연달아 쓰였습니다. 문장에 필요한 조사를 확인하세요.'],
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
    const matches = [...text.matchAll(/(?<![가-힣])[가-힣]*(?:하였고|했고|하고|며)(?=[\s,.!?。！？;:'"’”)\]]|$)/gu)];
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
      const links = [...sentence.matchAll(/[가-힣]+(?:하면서|되면서|하였으며|하면서도|하면서는|하며|되고|되어|했으나|하였으나|하기에|하도록|했지만|하여|하므로|하고|하였다가)(?=[\s,;.!?]|$)/gu)];
      if (sentence.length >= 145 && links.length >= 5 && new Set(links.map(match => match[0].slice(-2))).size >= 3) {
        const middle = links[Math.floor(links.length / 2)];
        emit({ 0: middle[0], index: start + middle.index }, '한 문장에 여러 행동이 연결되어 읽는 흐름이 길어집니다. 활동 과정과 결과를 나누어 검토하세요.');
      }
      start = end;
    }

    if (matches.length < 2) return;
    let sentenceIndex = 0;
    const tagged = matches.map(match => {
      while (sentenceIndex < sentenceStops.length && sentenceStops[sentenceIndex] <= match.index) sentenceIndex += 1;
      return { match, sentence: sentenceIndex, ending: match[0].endsWith('며') ? '며' : '하고' };
    });
    for (const ending of ['하고', '며']) {
      const same = tagged.filter(item => item.ending === ending);
      if (same.length < 2) continue;
      const perSentence = new Map();
      for (const item of same) {
        const group = perSentence.get(item.sentence) ?? [];
        group.push(item.match);
        perSentence.set(item.sentence, group);
      }
      const sentence = [...perSentence].find(([index, tokens]) => tokens.length >= 3 ||
        (tokens.length === 2 && text.slice(sentenceStops[index - 1] ?? 0, sentenceStops[index] ?? text.length)
          .trim().split(/\s+/u).length >= 15));
      const group = sentence?.[1] ?? (same.length >= 3 ? same.map(item => item.match) : null);
      if (!group) continue;
      emit(group[1], (sentence ? '한 문장' : '한 문단') + '에 ‘-' + ending + '’ 계열 연결 어미가 ' + group.length +
        '번 반복됩니다. 문장을 나누거나 일부 연결 표현을 바꿔 보세요.');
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
    const add = (type, match, suggestion, reason, reference) => {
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
    for (const [type, pattern, suggest, reason] of rules) {
      for (const match of line.matchAll(pattern)) add(type, match, suggest?.(match[0]) ?? null, reason);
    }
    for (const { column, original, suggestion } of dictionaryRows.get(index) ?? []) {
      if (lineIssues.some(issue => issue.type === 'typo' && issue.column < column + original.length &&
        column < issue.column + issue.original.length)) continue;
      add('typo', { 0: original, index: column }, suggestion, '한국어 철자 사전에서 찾은 가까운 후보입니다. 전문용어나 고유명사는 원래 표기를 확인하세요.');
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

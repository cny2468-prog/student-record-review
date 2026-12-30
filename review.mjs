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

const rules = [
  ['typo', /되었읍니다|하였읍니다|했읍니다/gu, value => value.replace('읍니다', '습니다'), '어미를 표준어 표기로 고칩니다.'],
  ['typo', /돼어|됬|됍니다|됄/gu, value => ({ 돼어: '되어', 됬: '됐', 됍니다: '됩니다', 됄: '될' })[value], '‘되다’의 활용 표기를 확인하세요.'],
  ['typo', /안됌|않됌|됌/gu, value => value === '됌' ? '됨' : '안 됨', '‘되다’의 명사형은 ‘됨’입니다.'],
  ['typo', spellingPattern, value => standardSpellings[value], '문장에 맞는 표준 표기를 확인하세요.'],
  ['typo', /(?:할|볼|될|있을|없을)수(?:있|없)/gu, value => value.replace('수', ' 수 '), '의존 명사 ‘수’는 앞말 및 뒷말과 띄어 씁니다.'],
  ['typo', /(?:할|볼|될|있을|없을)수(?![록있없])|(?:한|할)것|할때/gu, value => value.slice(0, -1) + ' ' + value.slice(-1), '의존 명사와 앞말 사이의 띄어쓰기를 확인하세요.'],
  ['typo', /(?<=\s)수[있없]/gu, value => '수 ' + value[1], '의존 명사 ‘수’ 뒤를 띄어 씁니다.'],
  ['typo', spacingPattern, value => spacingWords[value], '단어 사이의 띄어쓰기를 확인하세요.'],
  ['typo', /(?:학생|회장|부회장|부원|모둠장|대표|팀원)으로써(?=\s|[,.;]|$)/gu,
    value => value.replace(/써$/u, '서'), '자격이나 지위를 나타낼 때는 ‘으로서’를 씁니다.'],
  ['typo', /[!?]{2,}|。\.|\.(?=\.)\.+/gu, value => value.replace('。', '.').slice(0, 1), '반복된 문장부호가 의도된 표기인지 확인하세요.'],
  ['context', /어려운 난관|향후 앞으로|현재 지금|가장 최선|사전에 미리|결과를 도출해 냄|서로 상호|다양한 여러|각각 개별적으로|과반수 이상/gu, value => ({ '어려운 난관': '난관', '향후 앞으로': '앞으로', '현재 지금': '현재', '가장 최선': '최선', '사전에 미리': '미리', '결과를 도출해 냄': '결과를 도출함', '서로 상호': '서로', '다양한 여러': '다양한', '각각 개별적으로': '각각', '과반수 이상': '과반수' })[value], '앞뒤 표현의 의미가 겹치는지 확인하세요.'],
  ['context', /참여를 진행함|발표를 실시함|조사를 진행함|급우들에게 공유함|이해도를 높이는 계기가 됨|관심을 가지게 됨/gu, value => ({ '참여를 진행함': '참여함', '발표를 실시함': '발표함', '조사를 진행함': '조사함', '급우들에게 공유함': '급우들과 공유함', '이해도를 높이는 계기가 됨': '이해를 넓힘', '관심을 가지게 됨': '관심을 보임' })[value], '학생이 한 행동이나 변화가 문장에서 분명하게 드러나는지 확인하세요.'],
  ['context', /생각함을|느꼈음을 보임|매우 우수함을 보임|모습을 보이는 모습을 보임/gu, null, '어미가 거듭되거나 평가가 추상적인 표현입니다. 관찰한 행동이 드러나는지 확인하세요.'],
  ['context', /(?<![가-힣])([가-힣]{2,})[ \t]+\1(?![가-힣])/gu, value => value.split(/\s+/u)[0], '같은 단어가 연이어 나옵니다.'],
];

const englishSuggestions = new Map([
  ['presentation', '발표'], ['project', '프로젝트'],
  ['data', '데이터'], ['feedback', '피드백'], ['teamwork', '협업'], ['research', '탐구 또는 연구'],
  ['assignment', '과제'], ['brainstorming', '아이디어 모으기'], ['discussion', '토의'],
]);

export function reviewSource(source, grade = '') {
  const issues = [];
  const lines = source.split('\n');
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

const label = /학생\s*(?:성\s*명|이\s*름|명)|성\s*명|이\s*름/u;
const otherFields = /주민\s*등록\s*번호|생년월일|성별|주소|학\s*년|반\s*번호|출석\s*번호|학번|번\s*호/u;
const excluded = new Set(['남자', '여자', '남성', '여성', '성별', '성명', '이름', '학생', '인적사항', '학적사항',
  '기재사항', '학교생활기록부', '학교', '이하', '비고', '학년', '번호', '학번', '영역', '시간', '과목', '교과', '특기사항', '종합의견']);
const studentKey = value => value?.replace(/\s+/gu, '').toLowerCase();
const numberFields = ['code', 'grade', 'room', 'roll'];

function readName(value) {
  const cell = value.trim().replace(/\s+\d+\s*\/\s*\d+\s*$/u, '').replace(/^[\s:：=|]+/u, '').split(/[|;/()]/u, 1)[0]
    .split(/\s+\d{1,3}\s*(?:학년|반|번)(?![가-힣])/u, 1)[0].split(otherFields, 1)[0]
    .replace(/\s+(?:남|여|남자|여자)\s*$/u, '').trim()
    .replace(/^[\[“"‘']|[\]”"’']$/gu, '');
  const pieces = cell.split(/\s+/u);
  const korean = /^[가-힣\s]+$/u.test(cell) && (
    pieces.length === 1 ||
    (pieces.length <= 4 && pieces.every(piece => piece.length <= 2) && studentKey(cell).length <= 4) ||
    pieces.every(piece => piece.length === 1)
  );
  const latin = /^[A-Za-z][A-Za-z'’-]+(?:\s+[A-Za-z][A-Za-z'’-]+){0,5}$/u.test(cell);
  if ((!korean && !latin) || cell.length > 60 || excluded.has(studentKey(cell))) return;
  if (korean && !/^[가-힣]{2,8}$/u.test(studentKey(cell))) return;
  return cell;
}

function readNumbers(line) {
  const match = (first, second) => first.exec(line)?.[1] ?? second?.exec(line)?.[1];
  return {
    code: match(/학\s*번\s*[:：|]?\s*(\d{4,12})(?!\d)/u),
    grade: match(/(?<!\d)([1-6])\s*학년/u, /학년\s*[:：|]?\s*([1-6])(?!\d)/u),
    room: match(/(?<!\d)(\d{1,3})\s*반(?![가-힣])/u, /(?:^|[\s|])반\s*[:：|]?\s*(\d{1,3})(?!\d)/u),
    roll: match(/(?:번\s*호|출석\s*번호)\s*[:：|]?\s*(\d{1,3})(?!\d)/u, /(?<!\d)(\d{1,3})\s*번(?!\s*호)/u),
  };
}

function studentTable(lines, index) {
  const header = lines[index].trim().replace(/\s*\|\s*/gu, '|');
  const nameHeader = /(?:학생)?(?:성명|이름|학생명)/u;
  const headers = header.includes('|') ? header.split('|').map(value => value.replace(/\s/g, ''))
    : header.match(/학년|출석\s*번호|학번|번호|반|학생\s*(?:성\s*명|이\s*름|명)|성\s*명|이\s*름/gu)
      ?.map(value => value.replace(/\s/g, ''));
  if (!headers || headers.length < 2 || !headers.some(value => nameHeader.test(value)) ||
      !headers.some(value => /^(?:학년|반|학번|번호|출석번호)$/u.test(value))) return [];
  if (!header.includes('|') && header.replace(/학년|출석\s*번호|학번|번호|반|학생\s*(?:성\s*명|이\s*름|명)|성\s*명|이\s*름|[\s:：]/gu, '')) return [];
  const candidates = [];
  for (let row = index + 1; row < lines.length && lines[row] !== '\f'; row += 1) {
    if (!lines[row].trim() && row <= index + 2) continue;
    const hasColumns = lines[row].includes('|');
    const values = hasColumns ? lines[row].split('|').map(value => value.trim()) : lines[row].trim().split(/\s+/u);
    if (values.length < headers.length) break;
    const candidate = { row };
    for (const [column, field] of headers.entries()) {
      const value = values[column];
      if (nameHeader.test(field)) candidate.name = readName(!hasColumns && column === headers.length - 1 ? values.slice(column).join(' ') : value);
      const numberField = { 학년: 'grade', 반: 'room', 번호: 'roll', 출석번호: 'roll', 학번: 'code' }[field];
      if (numberField && /^\d{1,12}$/u.test(value)) candidate[numberField] = value;
    }
    if (!candidate.name || (!candidate.code && !candidate.roll)) break;
    candidates.push(candidate);
  }
  return candidates;
}

export function detectStudentRecords(source) {
  const lines = source.split('\n');
  const records = [];
  for (const [row, line] of lines.entries()) {
    records.push(...studentTable(lines, row));
    const fields = readNumbers(line);
    const match = label.exec(line);
    if (!match) {
      if (fields.code || (fields.grade && fields.room && fields.roll) ||
          (fields.roll && /^\s*(?:출석\s*)?번호\s*[:：|]?\s*\d+\s*$/u.test(line))) {
        const tail = /(?:학\s*번\s*[:：|]?\s*\d{4,12}|(?:출석\s*)?번호\s*[:：|]?\s*\d{1,3}|\d{1,3}\s*번)\s+[|:\s]*([가-힣A-Za-z].*)$/u.exec(line)?.[1];
        records.push({ row, name: tail && readName(tail), ...fields });
      }
      continue;
    }
    const before = line.slice(0, match.index);
    const after = line.slice(match.index + match[0].length);
    if (/(?:부모|보호자|부친|모친|담임|교사|학교장)\s*$/u.test(before)) continue;
    if (!/^\s/u.test(after) && /^(?:은|는|이|가|을|를|의|과|와|도|란|에서|으로)(?=\s|$)/u.test(after)) continue;
    if (before.trim() && !/^[\s\d()[\].【】<>-]+$/u.test(before) && !before.trimEnd().endsWith('|') &&
        !fields.code && !fields.roll && !/(?:성별|학생정보)/u.test(before) && !/^\s*[:：]/u.test(after)) continue;
    const value = after.replace(/^[\s:：|=]+/u, '').replace(/^[\[(](?:한글|국문|한자|영문)[\])][\s:：|=]*/u, '');
    const next = lines.slice(row + 1, row + 4).find(value => value === '\f' || value.trim());
    const name = readName(value || next || '') ??
      (/^[가-힣]$/u.test(value) && next !== '\f' ? readName(value + ' ' + (next ?? '')) : undefined);
    if (name || fields.code || (fields.grade && fields.room && fields.roll)) {
      records.push({ row, name, ...fields });
    }
  }
  const paired = new Set();
  for (const record of records.filter(record => !record.name)) {
    const neighbors = records.filter(other => other.name && Math.abs(record.row - other.row) <= 2 &&
      compatible(record, other) && lines.slice(Math.min(record.row, other.row), Math.max(record.row, other.row))
        .every(value => value.trim()));
    neighbors.sort((a, b) => Math.abs(record.row - a.row) - Math.abs(record.row - b.row));
    const [closest, second] = neighbors;
    if (!closest || (second && Math.abs(record.row - closest.row) === Math.abs(record.row - second.row))) continue;
    for (const field of numberFields) closest[field] ??= record[field];
    paired.add(record);
  }
  return records.filter(record => !paired.has(record)).sort((a, b) => a.row - b.row);
}

const headings = [
  [/인적\s*[·ㆍ및 ]*학적\s*사항|인적\s*사항/u, '인적·학적사항'],
  [/출결\s*상황/u, '출결상황'],
  [/수상\s*경력/u, '수상경력'],
  [/자격증\s*및\s*인증\s*취득\s*상황/u, '자격증 및 인증 취득상황'],
  [/봉사\s*활동\s*실적/u, '봉사활동실적'],
  [/자율\s*[·ㆍ]?\s*자치\s*활동/u, '자율·자치활동'],
  [/자율\s*활동/u, '자율활동'],
  [/봉사\s*활동/u, '봉사활동'],
  [/동아리\s*활동/u, '동아리활동'],
  [/진로\s*활동/u, '진로활동'],
  [/창의적\s*체험\s*활동\s*상황/u, '창의적 체험활동상황'],
  [/개인별\s*세부\s*능력\s*및\s*특기\s*사항/u, '개인별 세부능력 및 특기사항'],
  [/(?:(?:교과|과목별)\s*)?세부\s*능력\s*및\s*특기\s*사항|과목별\s*세특/u, '교과 세부능력 및 특기사항'],
  [/교과\s*학습\s*발달\s*상황/u, '교과학습발달상황'],
  [/행동\s*특성\s*및\s*종합\s*의견|행동\s*특성\s*및\s*종합\s*의겸/u, '행동특성 및 종합의견'],
  [/독서\s*활동\s*상황/u, '독서활동상황'],
  [/학교\s*폭력\s*조치\s*상황/u, '학교폭력 조치상황'],
];
const headingPatterns = [/학교\s*생활\s*기록\s*부/u, ...headings.map(([pattern]) => pattern)];
const subject = /^(?:\s*(?:\d\s*학년|\d\s*학기|\d)\s*\|\s*)*(?:과목(?:명)?\s*[:：|]\s*([^:：|\n]{1,80})(?=[:：|]|$)|((?:국어|문학|독서|수학|영어|한국사|통합사회|통합과학|사회문제탐구|수학과제탐구|과학과제연구|생명과학|물리학|화학|지구과학|정보|체육|음악|미술)[ⅠⅡ12]?)\s*[:：|])/u;

export function recordHeadingPrefixEnd(line) {
  const prefix = /^[\s【[(]*(?:\d+\s*[.)-]\s*)?[\s【[(]*/u.exec(line)[0].length;
  const text = line.slice(prefix);
  for (const pattern of headingPatterns) {
    const match = pattern.exec(text);
    if (match?.index !== 0) continue;
    const end = prefix + match[0].length;
    const remainder = line.slice(end);
    if (/^\s*(?:$|[:：|】)\]]|\d\s*학년)/u.test(remainder)) return end;
  }
  return 0;
}

function headingAt(line) {
  const cells = line.split('|').slice(0, 4).map(cell => cell.trim().replace(/^[\d\s.)【】[\]-]+/u, ''));
  for (const [pattern, title] of headings) {
    for (const start of cells) {
      const match = pattern.exec(start);
      if (match?.index === 0 && /^(?:$|[:：(\[]|\d\s*학년)/u.test(start.slice(match[0].length).trim())) return title;
    }
  }
}

function compatible(a, b) {
  return numberFields.every(key => !a[key] || !b[key] || Number(a[key]) === Number(b[key]));
}

export function buildStudentIndex(source, records, manualNames = [], pdf = false) {
  const lines = source.split('\n');
  const anchors = records.map(record => ({ ...record }));
  const manualKeys = new Set(manualNames.map(studentKey));
  const unrecognized = manualNames.filter(name => !anchors.some(anchor => studentKey(anchor.name) === studentKey(name)));
  for (const name of unrecognized) {
    const match = lines.findIndex(line => studentKey(line).includes(studentKey(name)));
    if (match < 0) continue;
    const sameRow = anchors.find(anchor => anchor.row === match && !anchor.name);
    const onPage = anchors.filter(anchor => !lines.slice(Math.min(match, anchor.row), Math.max(match, anchor.row)).includes('\f'));
    if (sameRow) sameRow.name = name;
    else if (unrecognized.length === 1 && onPage.length === 1 && !onPage[0].name) onPage[0].name = name;
    else anchors.push({ row: match, name });
  }
  anchors.sort((a, b) => a.row - b.row);
  const students = [];
  for (const anchor of anchors) {
    const key = studentKey(anchor.name);
    const matching = students.filter(student => compatible(student, anchor) && (
      (key && studentKey(student.name) === key) ||
      (!key || !student.name) && ((anchor.code && student.code === anchor.code) ||
        (anchor.grade && anchor.room && anchor.roll && student.grade && student.room && student.roll))
    ));
    const student = matching.length === 1 ? matching[0] : { id: students.length + 1 };
    if (matching.length !== 1) students.push(student);
    for (const field of ['name', ...numberFields]) student[field] ??= anchor[field];
    anchor.student = student.id;
  }
  const locations = [];
  let cursor = 0;
  let student;
  let section;
  let course;
  let page = pdf ? 1 : undefined;
  while (cursor < lines.length) {
    let end = lines.indexOf('\f', cursor);
    if (end < 0) end = lines.length;
    const pageAnchors = anchors.filter(anchor => anchor.row >= cursor && anchor.row < end);
    const people = new Set(pageAnchors.map(anchor => anchor.student));
    if (people.size === 1) {
      const [identified] = people;
      if (student !== identified) { section = undefined; course = undefined; }
      student = identified;
    } else if (people.size > 1) {
      student = undefined;
      section = undefined;
      course = undefined;
    }
    let next = 0;
    for (let row = cursor; row < end; row += 1) {
      while (pageAnchors[next]?.row === row) {
        const identified = pageAnchors[next++].student;
        if (student !== identified) { section = undefined; course = undefined; }
        student = identified;
      }
      const heading = headingAt(lines[row]);
      if (heading && heading !== section) { section = heading; course = undefined; }
      if (section === '교과 세부능력 및 특기사항' || section === '교과학습발달상황') {
        const match = subject.exec(lines[row]);
        if (match) course = (match[1] ?? match[2]).trim();
      }
      locations[row] = { student, section, course, page };
    }
    cursor = end + 1;
    if (page !== undefined) page += 1;
  }
  const foundManual = students.filter(student => manualKeys.has(studentKey(student.name))).map(student => studentKey(student.name));
  const byNumber = new Map();
  for (const person of students) {
    const key = person.code ? 'code:' + Number(person.code) : (person.grade && person.room && person.roll
      ? [person.grade, person.room, person.roll].map(Number).join('/') : undefined);
    if (!key || !person.name) continue;
    const group = byNumber.get(key) ?? [];
    group.push(person);
    byNumber.set(key, group);
  }
  const conflicts = [...byNumber.values()].filter(group => new Set(group.map(person => studentKey(person.name))).size > 1);
  if (conflicts.length) {
    const uncertain = new Set(conflicts.flat().map(person => person.id));
    for (const location of locations) {
      if (location && uncertain.has(location.student)) location.student = undefined;
    }
  }
  return { students, locations, conflicts: conflicts.length,
    missingManual: [...manualKeys].filter(key => !foundManual.includes(key)).length };
}

export function studentNumber(student) {
  const classNumber = student.roll && [student.grade && student.grade + '학년', student.room && student.room + '반',
    student.roll + '번'].filter(Boolean).join(' ');
  return [student.code && '학번 ' + student.code, classNumber].filter(Boolean).join(' · ');
}

const compact = value => value.replace(/\s+/gu, '');
const center = item => item.transform[4] + item.width / 2;
const y = item => -item.transform[5];
const group = /^([1-6])\s*학년\s*(\d{1,3})\s*반/u;
const namePattern = /^(?:[가-힣][가-힣\s]{1,17}|[A-Za-z][A-Za-z .’'-]{1,55})$/u;
const numberPattern = /^\d{1,3}$/u;
const combinedHeader = /^반[/／]번호$/u;
const numberHeader = /^(?:(?:출석|학생)?번호|학번|반[/／]번호)$/u;
const nameHeader = /^(?:성명|학생성명|학생명|이름|학생이름)$/u;
const fieldWords = /^(?:성명|학생명|이름|학년|학번|번호|출석번호|반|과목|교과|영역|시간|특기사항|종합의견|내용|비고)$/u;

function span(cell) {
  const word = cell.map(item => compact(item.str)).join('');
  const start = cell[0].transform[4];
  const end = cell.at(-1).transform[4] + cell.at(-1).width;
  return { word, x: (start + end) / 2 };
}

function numberParts(value, label) {
  if (combinedHeader.test(label)) {
    const match = /^(\d{1,3})\s*[/／]\s*(\d{1,3})$/u.exec(value);
    return match ? { room: match[1], roll: match[2] } : undefined;
  }
  if (label === '학번') return /^\d{4,12}$/u.test(value) ? { code: value } : undefined;
  return numberPattern.test(value) ? { roll: value } : undefined;
}

export function readPdfRoster(items, viewport, pdfLines) {
  const cells = items.filter(item => item.str?.trim());
  for (const first of cells.filter(item => /^(?:번|학|출석|출석번|학생|학생번|반)$/u.test(compact(item.str)) || numberHeader.test(compact(item.str)))) {
    const header = cells.filter(item => Math.abs(y(item) - y(first)) <= 3).sort((a, b) => center(a) - center(b));
    const spans = header.flatMap((_, index) => [1, 2, 3].flatMap(length => {
      const group = header.slice(index, index + length);
      if (group.length < length || group.some((item, i) => i > 0 &&
          item.transform[4] - group[i - 1].transform[4] - group[i - 1].width > 24)) return [];
      return [span(group)];
    }));
    const number = spans.find(candidate => numberHeader.test(candidate.word));
    const name = spans.find(candidate => nameHeader.test(candidate.word));
    if (!number || !name || Math.abs(number.x - name.x) < 12) continue;
    const gap = Math.abs(number.x - name.x);
    const numbers = cells.filter(item => y(item) > y(first) + 5 && y(item) < viewport.height - 28 &&
      Math.abs(center(item) - number.x) < Math.min(23, gap * 0.35) &&
      numberParts(item.str.trim(), number.word));
    const roster = [];
    for (const item of numbers) {
      const pieces = cells.filter(piece => piece !== item && Math.abs(y(piece) - y(item)) <= 4 &&
        Math.abs(center(piece) - name.x) < Math.min(45, gap * 0.47));
      const candidate = pdfLines(pieces).trim();
      const key = compact(candidate);
      if (!namePattern.test(candidate) || fieldWords.test(key) || (/[가-힣]/u.test(key) && key.length > 8)) continue;
      roster.push({ name: candidate, ...numberParts(item.str.trim(), number.word) });
    }
    if (roster.length) return roster;
  }
  return [];
}

function tableColumns(items) {
  for (const number of items.filter(item => numberHeader.test(compact(item.str)) && compact(item.str) !== '학번')) {
    const label = compact(number.str);
    const combined = combinedHeader.test(label);
    const header = items.filter(item => Math.abs(y(item) - y(number)) <= 3).sort((a, b) => center(a) - center(b));
    const lowerHeader = items.filter(item => y(item) >= y(number) - 3 && y(item) <= y(number) + 20);
    const grade = header.find(item => compact(item.str) === '학년');
    const gradeAfterName = grade && center(grade) > center(number);
    const behaviorHeading = gradeAfterName ? header.filter(item => center(item) > center(grade)) : [];
    const behavior = behaviorHeading.map(item => compact(item.str)).join('').startsWith('행동특성및종합의견');
    const notes = behavior ? behaviorHeading[0]
      : lowerHeader.find(item => /^(?:(?:세부능력및|활동)?특기사항|활동내용)$/u.test(compact(item.str)));
    const area = lowerHeader.find(item => compact(item.str) === '영역');
    const time = lowerHeader.find(item => compact(item.str) === '시간');
    if (!notes || center(notes) <= center(number)) continue;
    const activity = !!(grade && area && time && center(grade) > center(number) &&
      center(area) > center(grade) && center(time) > center(area));
    const auxiliary = combined && items.find(item => Math.abs(y(item) - y(number)) <= 18 &&
      center(item) > center(number) && center(item) < center(notes) && /^(?:이수|성취|평가)?구분$/u.test(compact(item.str)));
    const inside = header.filter(item => center(item) > center(number) &&
      center(item) < center(activity || behavior ? grade : auxiliary || notes));
    if (!/^(?:성명|학생성명|학생명|이름|학생이름)$/u.test(inside.map(item => compact(item.str)).join(''))) continue;
    const course = header.find(item => compact(item.str) === '과목');
    const semester = header.find(item => compact(item.str) === '학기');
    const nameCenter = (center(inside[0]) + center(inside.at(-1))) / 2;
    const numberCenter = center(number);
    const nameRight = behavior || activity ? (nameCenter + center(grade)) / 2
      : auxiliary ? (nameCenter + center(auxiliary)) / 2 : undefined;
    const notesLeft = activity ? time.transform[4] + time.width + 2
      : behavior ? center(grade) + (center(grade) - nameCenter) * 0.3
      : auxiliary ? auxiliary.transform[4] + auxiliary.width + 2
      : nameCenter + (nameCenter - numberCenter) * 0.55;
    return {
      label,
      combined,
      top: Math.max(y(number), y(notes), area ? y(area) : 0, time ? y(time) : 0),
      courseEdge: course && grade ? (center(course) + center(grade)) / 2 : undefined,
      numberLeft: semester ? (center(semester) + numberCenter) / 2 : numberCenter - (nameCenter - numberCenter) * 0.55,
      numberRight: (numberCenter + nameCenter) / 2,
      nameRight: nameRight ?? notesLeft,
      notesLeft,
      section: behavior ? '행동특성 및 종합의견' : combined ? '교과 세부능력 및 특기사항' : undefined,
      activity: activity ? {
        nameRight: (nameCenter + center(grade)) / 2,
        areaLeft: (center(grade) + center(area)) / 2,
        areaRight: (center(area) + center(time)) / 2,
      } : undefined,
    };
  }
}

function recordText(record, section, body) {
  const { grade, room, roll, name, course } = record;
  const number = [grade && grade + '학년', room && room + '반', roll && roll + '번'].filter(Boolean).join(' ');
  const identity = roll
    ? [number, name && '성명: ' + name].filter(Boolean).join(' | ')
    : '';
  return [identity, section, course && '과목: ' + course, body].filter(Boolean).join('\n');
}

function readActivities(cells, columns, grade, room, pdfLines, previous) {
  const records = [];
  const { nameRight, areaLeft, areaRight } = columns.activity;
  let student = previous?.activity && previous.grade === grade && previous.room === room
    ? { ...previous, names: [] }
    : undefined;
  let current;
  for (const cell of cells) {
    const value = cell.str.trim();
    const x = center(cell);
    if (x >= columns.numberLeft && x < columns.numberRight && numberPattern.test(value)) {
      student = { grade, room, roll: value, names: [], baseline: y(cell), activity: true };
      current = undefined;
    } else if (student && x >= columns.numberRight && x < nameRight &&
        Math.abs(y(cell) - student.baseline) < 18 && namePattern.test(value)) {
      student.names.push(cell);
    } else if (x >= areaLeft && x < areaRight && /^(?:자율(?:[·ㆍ]?자치)?|동아리|진로|봉사)활동$/u.test(compact(value))) {
      current = { student, section: compact(value), body: [] };
      records.push(current);
    } else if (cell.transform[4] >= columns.notesLeft - 2) {
      if (!current) {
        current = { student, section: student?.section ?? '창의적 체험활동상황', body: [] };
        records.push(current);
      }
      current.body.push(cell);
    }
  }
  const sections = [];
  let last;
  for (const record of records) {
    const body = pdfLines(record.body);
    if (!body) continue;
    const person = record.student;
    const name = person?.name ?? (person && pdfLines(person.names).replace(/\n/g, ' ').trim());
    const identity = { grade, room, roll: person?.roll, name };
    sections.push(recordText(identity, record.section, body));
    if (person?.roll) last = { ...identity, section: record.section, activity: true };
  }
  return sections.length ? { text: sections.join('\n\n'), last: last ?? { grade, room } } : undefined;
}

export function readRecordTable(items, viewport, pdfLines, previous) {
  const cells = items.filter(item => item.str?.trim());
  const columns = tableColumns(cells);
  if (!columns) return;
  const captions = cells.filter(item => y(item) < columns.top - 4);
  const classMatch = captions.find(item => group.test(item.str.trim()))?.str.trim().match(group);
  const gradeCaption = columns.combined && captions.find(item => /^[1-6]\s*학년$/u.test(item.str.trim()));
  const grade = classMatch?.[1] || (gradeCaption ? gradeCaption.str.trim()[0] : undefined) || previous?.grade;
  const room = classMatch?.[2] ?? previous?.room;
  const footer = cells.find(item => item.str.trim() === '/' && y(item) > viewport.height * 0.8 &&
    Math.abs(center(item) - viewport.width / 2) < viewport.width * 0.12);
  const bottom = footer ? y(footer) - 7 : viewport.height - 30;
  const table = cells.filter(cell => y(cell) > columns.top + 4 && y(cell) < bottom);
  if (columns.activity) return readActivities(table, columns, grade, room, pdfLines, previous);
  const section = columns.section ?? (columns.courseEdge !== undefined ? '교과 세부능력 및 특기사항' : '개인별 세부능력 및 특기사항');
  const records = [];
  const leading = [];
  let current;
  const courseCaption = columns.combined
    ? /(?:^|\|)\s*교\s*과\s*(?:목|명)\s*[:：]\s*(?:\|\s*)?([^|\n]+)/mu.exec(pdfLines(captions))?.[1].trim()
    : '';
  let course = courseCaption || (columns.courseEdge !== undefined || (columns.combined && previous?.combined) ? previous?.course ?? '' : '');
  let coursePieces = [];
  for (const cell of table) {
    const value = cell.str.trim();
    const x = center(cell);
    const identity = x >= columns.numberLeft && x < columns.numberRight ? numberParts(value, columns.label) : undefined;
    if (columns.courseEdge !== undefined && x < columns.courseEdge && !numberPattern.test(value)) {
      coursePieces.push(cell);
    } else if (identity) {
      if (coursePieces.length) {
        course = pdfLines(coursePieces).replace(/\n/g, ' ').trim();
        coursePieces = [];
      }
      current = { grade, room, ...identity, course, names: [], body: [], baseline: y(cell) };
      records.push(current);
    } else if (current && x >= columns.numberRight && x < columns.nameRight &&
        Math.abs(y(cell) - current.baseline) < 18 && namePattern.test(value)) {
      current.names.push(cell);
    } else if (cell.transform[4] >= columns.notesLeft - 2) {
      (current?.body ?? leading).push(cell);
    }
  }
  if (!records.length && !leading.length) return;
  // A continuation can begin before the first numbered row on the next page.
  if (leading.length && previous?.roll && previous.section === section &&
      previous.grade === grade && (columns.combined ? previous.combined && previous.course : previous.room === room) &&
      records[0]?.course === previous.course) {
    records.unshift({ ...previous, body: leading });
  } else if (leading.length) {
    records.unshift({ grade, room, course, names: [], body: leading });
  }

  const sections = [];
  let last;
  for (const record of records) {
    const name = record.name ?? pdfLines(record.names).replace(/\n/g, ' ').trim();
    const body = pdfLines(record.body);
    if (record.roll || body) sections.push(recordText(
      { ...record, name },
      section,
      body,
    ));
    if (record.roll) last = { grade: record.grade, room: record.room, roll: record.roll,
      course: record.course, name, section, combined: columns.combined };
  }
  return { text: sections.join('\n\n'), last: last ?? { grade, room, course, combined: columns.combined } };
}

const byId = id => document.getElementById(id);
const panels = ['upload', 'mask', 'results'];
const labels = { all: '전체', typo: '맞춤법·띄어쓰기', english: '영어 표기', context: '어색한 표현', guide: '기재 기준' };
const fileInput = byId('file');
const drop = byId('drop');
const names = byId('names');
const noName = byId('no-name');
const studentFilter = byId('student-filter');
const studentsById = new Map();
const issues = byId('issues');
const filterBar = byId('filters');
const more = byId('more');
const pageSize = 40;
let staged;
let result;
let activeFilter = 'all';
let shown = 0;
let busy = false;
let spellingController;

async function api(path, body, headers = {}, options = {}) {
  if (globalThis.studentReviewTransport) return globalThis.studentReviewTransport(path, body, headers, options);
  const response = await fetch('/api/' + path, {
    method: 'POST', headers: { 'X-Review-Request': '1', ...headers }, body, signal: options.signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function showError(message = '') {
  const error = byId('error');
  error.textContent = message;
  error.hidden = !message;
}

function stage(index) {
  panels.forEach((name, step) => {
    byId(name + '-panel').hidden = step !== index;
    const item = document.querySelectorAll('.steps li')[step];
    item.toggleAttribute('aria-current', step === index);
    if (step === index) item.setAttribute('aria-current', 'step');
    item.classList.toggle('done', step < index);
  });
  byId(panels[index] + '-title').focus();
}

function setBusy(active, message = '') {
  busy = active;
  for (const id of ['choose', 'sample', 'run', 'replace-file', 'names', 'no-name', 'grade', 'show-names']) {
    byId(id).disabled = active;
  }
  const status = byId('loading');
  status.textContent = message;
  status.hidden = !active;
}

async function openFile(file) {
  if (busy) return;
  showError();
  const type = file?.name.split('.').at(-1).toLowerCase();
  if (file && (!file.name.includes('.') || !['pdf', 'hwp', 'hwpx', 'txt'].includes(type))) {
    showError('PDF, HWPX, HWP 또는 TXT 파일을 선택해 주세요.');
    return;
  }
  if (file?.size > 15 * 1024 * 1024) {
    showError('15MB 이하의 파일을 선택해 주세요.');
    return;
  }
  setBusy(true, type === 'pdf' ? 'PDF를 읽고 이름을 가리는 중입니다. 스캔 문서는 더 오래 걸릴 수 있습니다…'
    : '파일을 읽고 이름을 가리는 중입니다…');
  try {
    staged = file ? await api('file', file, { 'X-Document-Type': type }) : await api('sample');
    byId('mask-status').textContent = staged.masked
      ? '이름 ' + staged.detected + '개를 찾아 본문 ' + staged.masked + '곳에서 가렸습니다.'
      : staged.nameFieldFound
        ? '성명 항목은 찾았지만 학생 이름을 읽지 못했습니다. 문서에 적힌 이름을 직접 입력해 주세요.'
        : '자동으로 찾은 이름이 없습니다. 가릴 이름을 입력하거나 문서에 이름이 없음을 확인해 주세요.';
    if (staged.numbered) byId('mask-status').textContent += ' 학생 번호는 ' + staged.numbered + '명분을 찾았습니다.';
    if (staged.masked && staged.unnamed) {
      byId('mask-status').textContent += ' 이름을 찾지 못한 학생 ' + staged.unnamed + '명은 번호로 표시합니다.';
    }
    if (staged.unlinkedPages) {
      byId('mask-status').textContent += ' ' + staged.unlinkedPages + '쪽은 이름을 가렸지만 본문을 학생별로 연결할 수 없어 결과에 미확인으로 표시합니다.';
    }
    if (staged.conflicts) {
      byId('mask-status').textContent += ' 서로 다른 이름이 같은 번호로 확인된 ' + staged.conflicts + '건은 학생 연결을 보류합니다.';
    }
    const scanNote = byId('scan-note');
    scanNote.hidden = !staged.scanPages;
    scanNote.textContent = staged.scanPages
      ? '스캔 ' + staged.scanPages + '쪽에 문자 인식(OCR)을 사용했습니다. 이름 표기가 누락될 수 있으므로 가릴 이름을 확인해 주세요.'
      : '';
    byId('no-name-label').hidden = Boolean(staged.masked);
    stage(1);
  } catch (error) {
    showError(error.message || '파일을 열 수 없습니다.');
  } finally {
    setBusy(false);
  }
}

function item(tag, value, classes) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (classes) element.className = classes;
  return element;
}

function studentLabel(student) {
  return student.name || '학생 ' + student.id;
}

function renderIssues(reset, limit = pageSize) {
  const selected = studentFilter.value;
  const studentIssues = selected ? result.issues.filter(issue => String(issue.student ?? 'unknown') === selected) : result.issues;
  const filtered = activeFilter === 'all' ? studentIssues : studentIssues.filter(issue => issue.type === activeFilter);
  const counts = { all: studentIssues.length, typo: 0, english: 0, context: 0, guide: 0 };
  for (const issue of studentIssues) counts[issue.type] += 1;
  if (reset) {
    issues.replaceChildren();
    shown = 0;
  }
  if (!filtered.length) issues.replaceChildren(item('p', '이 항목에서 발견한 검토 후보가 없습니다.', 'hint'));
  const fragment = document.createDocumentFragment();
  let firstNewCard;
  for (const issue of filtered.slice(shown, shown + limit)) {
    const card = item('article', '', 'issue');
    firstNewCard ??= card;
    const snippet = item('p', '', 'snippet');
    snippet.append(issue.before, item('mark', issue.original), issue.after);
    const student = studentsById.get(issue.student);
    const studentContext = student
      ? [studentLabel(student), student.number || '학생 번호 미확인']
      : ['학생 미확인', '학생 번호 미확인'];
    const subjectRecord = issue.section === '교과 세부능력 및 특기사항';
    const place = [...studentContext, issue.section || '기록 영역 미확인',
      issue.course ? '과목 ' + issue.course : (subjectRecord ? '과목 미확인' : ''),
      !subjectRecord && issue.page && 'PDF ' + issue.page + '쪽'].filter(Boolean).join(' · ');
    card.append(item('span', labels[issue.type], 'chip ' + issue.type),
      item('span', '본문 ' + issue.line + '행', 'issue-line'), item('p', place, 'issue-location'),
      snippet, item('p', issue.reason, 'hint'));
    if (issue.suggestion) card.append(item('p', '수정 제안 · ' + issue.suggestion, 'suggestion'));
    if (issue.reference) card.append(item('p', '근거 · 11.25. 연수자료 · ' + issue.reference, 'hint reference'));
    fragment.append(card);
  }
  issues.append(fragment);
  shown = Math.min(shown + limit, filtered.length);
  more.hidden = shown >= filtered.length;
  byId('filter-status').textContent = labels[activeFilter] + ' ' + filtered.length + '건 중 ' + shown + '건 표시';
  for (const button of filterBar.children) {
    button.setAttribute('aria-pressed', String(button.dataset.type === activeFilter));
    button.textContent = labels[button.dataset.type] + ' ' + counts[button.dataset.type];
  }
  if (!reset && firstNewCard) {
    firstNewCard.tabIndex = -1;
    firstNewCard.focus();
  }
}

function showResult(update = false) {
  const selectedStudent = studentFilter.value;
  const previousCount = shown;
  studentsById.clear();
  studentFilter.replaceChildren(item('option', '전체 학생'));
  studentFilter.firstChild.value = '';
  for (const student of result.students) {
    studentsById.set(student.id, student);
    const option = item('option', [studentLabel(student), student.number].filter(Boolean).join(' · '));
    option.value = student.id;
    studentFilter.append(option);
  }
  if (result.students.length && result.issues.some(issue => !issue.student)) {
    const unknown = item('option', '학생 미확인');
    unknown.value = 'unknown';
    studentFilter.append(unknown);
  }
  if (update && [...studentFilter.options].some(option => option.value === selectedStudent)) {
    studentFilter.value = selectedStudent;
  }
  byId('student-filter-wrap').hidden = studentFilter.children.length < 3;
  const identified = byId('single-student');
  identified.hidden = result.students.length !== 1;
  if (result.students.length === 1) {
    const [student] = result.students;
    identified.textContent = studentLabel(student) + ' · ' + (student.number || '학생 번호 미확인');
  } else {
    identified.textContent = '';
  }
  if (!update) {
    filterBar.replaceChildren();
    for (const [type, label] of Object.entries(labels)) {
      const button = item('button', label, 'filter');
      button.dataset.type = type;
      button.addEventListener('click', () => {
        activeFilter = type;
        renderIssues(true);
      });
      filterBar.append(button);
    }
    activeFilter = 'all';
  }
  byId('summary').textContent = '검토 후보 ' + result.issues.length + '건 · 이름을 가린 위치 ' + result.masked + '곳';
  const dictionaryStatus = byId('spelling-dictionary-status');
  dictionaryStatus.hidden = !result.spellingDictionary;
  const statusText = {
    checked: '한국어 철자 사전으로 본문을 확인했습니다.',
    pending: '기본 검토 결과입니다. 한국어 철자 사전 검사 결과는 완료되면 여기 표시됩니다.',
    unavailable: '한국어 철자 사전을 사용할 수 없어 기본 맞춤법 규칙으로 확인했습니다.',
  };
  dictionaryStatus.textContent = statusText[result.spellingDictionary] ?? '';
  byId('document-text').textContent = result.text;
  renderIssues(true, Math.max(pageSize, update ? previousCount : 0));
  if (!update) stage(2);
}

function reset() {
  spellingController?.abort();
  spellingController = undefined;
  if (staged) void api('discard', JSON.stringify({ token: staged.token })).catch(() => {});
  staged = undefined;
  result = undefined;
  names.value = '';
  noName.checked = false;
  byId('show-names').checked = false;
  studentFilter.replaceChildren();
  studentsById.clear();
  byId('single-student').textContent = '';
  byId('grade').value = '';
  byId('document-text').textContent = '';
  byId('document-text').parentElement.open = false;
  document.querySelector('.guide-checklist').open = false;
  issues.replaceChildren();
  filterBar.replaceChildren();
  showError();
  stage(0);
}

byId('choose').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const [file] = fileInput.files;
  fileInput.value = '';
  if (file) void openFile(file);
});
byId('sample').addEventListener('click', () => void openFile());
for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) {
  drop.addEventListener(type, event => {
    event.preventDefault();
    drop.classList.toggle('dragging', !busy && ['dragenter', 'dragover'].includes(type));
    if (type !== 'drop' || busy) return;
    const files = event.dataTransfer.files;
    if (files.length === 1) void openFile(files[0]);
    else showError('한 번에 파일 하나를 선택해 주세요.');
  });
}
for (const type of ['dragover', 'drop']) {
  document.addEventListener(type, event => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
  });
}
byId('mask-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !staged) return;
  showError();
  if (!staged.masked && !names.value.trim() && !noName.checked) {
    showError('가릴 이름을 입력하거나 문서에 학생 이름이 없음을 확인해 주세요.');
    names.focus();
    return;
  }
  setBusy(true, '가려진 본문을 검토하는 중입니다…');
  const controller = new AbortController();
  spellingController = controller;
  let lastProgress = 0;
  try {
    const { spellingUpdate, ...initialResult } = await api('review', JSON.stringify({
      token: staged.token, names: names.value, noName: noName.checked, grade: byId('grade').value,
      showNames: byId('show-names').checked,
    }), {}, {
      signal: controller.signal,
      onProgress: ({ done, total }) => {
        if (controller.signal.aborted || result?.spellingDictionary !== 'pending' ||
            !total || performance.now() - lastProgress < 1000) return;
        lastProgress = performance.now();
        byId('spelling-dictionary-status').textContent =
          '한국어 철자 사전 검사 중 · 확인할 단어 ' + done + '/' + total;
      },
    });
    result = initialResult;
    staged = undefined;
    names.value = '';
    showResult();
    if (spellingUpdate) {
      void spellingUpdate.then(next => {
        if (!next || controller.signal.aborted) return;
        result = next;
        spellingController = undefined;
        showResult(true);
      });
    } else {
      spellingController = undefined;
    }
  } catch (error) {
    spellingController = undefined;
    showError(error.message || '검토를 완료하지 못했습니다.');
  } finally {
    setBusy(false);
  }
});
byId('replace-file').addEventListener('click', reset);
byId('restart').addEventListener('click', reset);
more.addEventListener('click', () => renderIssues(false));
studentFilter.addEventListener('change', () => renderIssues(true));
setBusy(false);
window.addEventListener('pagehide', () => {
  spellingController?.abort();
  if (!staged) return;
  if (globalThis.studentReviewTransport) {
    void api('discard', JSON.stringify({ token: staged.token })).catch(() => {});
    return;
  }
  void fetch('/api/discard', {
    method: 'POST', headers: { 'X-Review-Request': '1' }, body: JSON.stringify({ token: staged.token }), keepalive: true,
  }).catch(() => {});
});
window.addEventListener('pageshow', event => {
  if (event.persisted) reset();
});

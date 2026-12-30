let dictionaryWorker;

export function checkBrowserSpelling(text, pdf) {
  return new Promise((resolve, reject) => {
    try {
      dictionaryWorker ??= new Worker(new URL('./vendor/spell-worker.js?v=a804f89db5ce', import.meta.url), { type: 'module' });
    } catch (error) {
      reject(error);
      return;
    }
    const cleanup = () => {
      clearTimeout(timer);
      dictionaryWorker.removeEventListener('message', receive);
      dictionaryWorker.removeEventListener('error', fail);
    };
    const fail = () => {
      cleanup();
      dictionaryWorker.terminate();
      dictionaryWorker = undefined;
      reject(new Error('일반 철자 사전을 불러오거나 실행하지 못했습니다.'));
    };
    const receive = ({ data }) => {
      if (data.error) { fail(); return; }
      cleanup();
      resolve(data);
    };
    const timer = setTimeout(fail, 90000);
    dictionaryWorker.addEventListener('message', receive);
    dictionaryWorker.addEventListener('error', fail);
    dictionaryWorker.postMessage({ text, pdf });
  });
}

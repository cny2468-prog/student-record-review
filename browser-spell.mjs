let dictionaryWorker;

export function checkBrowserSpelling(text, pdf, { signal, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    try {
      dictionaryWorker ??= new Worker(new URL('./vendor/spell-worker.js?v=e0132ebf547b', import.meta.url), { type: 'module' });
    } catch (error) {
      reject(error);
      return;
    }
    const worker = dictionaryWorker;
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      worker.removeEventListener('message', receive);
      worker.removeEventListener('error', fail);
      signal?.removeEventListener('abort', cancel);
    };
    const stop = error => {
      cleanup();
      worker.terminate();
      if (dictionaryWorker === worker) dictionaryWorker = undefined;
      reject(error);
    };
    const fail = () => stop(new Error('일반 철자 사전을 불러오거나 실행하지 못했습니다.'));
    const cancel = () => stop(signal.reason);
    const waitForProgress = () => {
      clearTimeout(timer);
      timer = setTimeout(fail, 45000);
    };
    const receive = ({ data }) => {
      if (data.error) { fail(); return; }
      if (data.progress) {
        waitForProgress();
        onProgress?.(data.progress);
        return;
      }
      cleanup();
      resolve(data);
    };
    waitForProgress();
    worker.addEventListener('message', receive);
    worker.addEventListener('error', fail);
    signal?.addEventListener('abort', cancel, { once: true });
    worker.postMessage({ text, pdf });
  });
}

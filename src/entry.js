// Where both threads begin. The same code runs in the page and in the workers that crew.js starts; each only wakes up the modules it needs.
import { CODE } from './code.js';
import { keepAt } from './store.js';
if (typeof document === 'undefined') {
  const waiting = [];
  let work = null;
  onmessage = ({ data }) => {
    if (data.base !== undefined) {
      globalThis.IMPACT_DATA = data.data; // before the modules look for it
      keepAt(data.base);
      return;
    }
    if (!work) {
      waiting.push(data);
      if (waiting.length > 1) return;
      import('./worker.js').then(({ WORK }) => {
        work = WORK;
        for (const [what, with_] of waiting) work[what](with_);
      });
    } else work[data[0]](data[1]);
  };
} else {
  // has to be asked while the script runs, afterwards the page no longer knows which one it is
  const { src, textContent } = document.currentScript;
  CODE.url = src;
  CODE.text = globalThis.IMPACT_CODE ?? textContent;
  CODE.base = new URL('.', document.baseURI).href;
  keepAt(CODE.base);
  import('./main.js');
}

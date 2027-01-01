// Where both threads begin. The same code runs in the page and in the workers that crew.js starts; each only wakes up the modules it needs.
import { CODE } from './code.js';
if (typeof document === 'undefined') {
  const waiting = [];
  let work = null;
  onmessage = ({ data }) => {
    if (data.data) {
      globalThis.IMPACT_DATA = data.data; // before the modules look for it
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
  CODE.text = globalThis.IMPACT_CODE ?? document.currentScript?.textContent;
  import('./main.js');
}

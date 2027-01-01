// Baked light and recordings. Where they lie depends on the build (build.mjs): as text in the test page, as a piece of the packed block in the single
// file (IMPACT_DATA), and on the website as files of their own, fetched when somebody needs them, { file, pack }. Their names change with what is in
// them, so the browser keeps them for good, and after an update only what is really different is loaded again.
const got = new Map();
let base = '';
/** where the files lie, as a full address: a worker has none of its own */
export const keepAt = url => void (base = url);
export const addressOf = d => base + d.file;
/** has to be over before bytesOf() is asked for something out of a file */
export async function bring(...list) {
  await Promise.all(
    list.map(async d => {
      if (!d?.file || got.has(d.file)) return;
      for (let tries = 2; ; tries--)
        try {
          const r = await fetch(addressOf(d), { cache: 'force-cache' });
          if (!r.ok) throw new Error(`${r.status} for ${d.file}`);
          got.set(d.file, new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
          return;
        } catch (e) {
          if (!tries) throw e;
          await new Promise(go => setTimeout(go, 700));
        }
    })
  );
}
/** the bytes themselves, null if they are still in a file */
export function bytesOf(d) {
  if (typeof d === 'string') return Uint8Array.from(atob(d), c => c.charCodeAt(0));
  return d?.file ? (got.get(d.file) ?? null) : d;
}
/** no longer needed here; the browser still has the file */
export const drop = d => void got.delete(d?.file);

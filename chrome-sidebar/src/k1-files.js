// Gets every final K-1 out of the connected tax folder and reads it here. The
// files come to this device and nothing read from them is sent anywhere.
import {taxTypeFromName} from './tax-data.js';
import {pdfText} from './pdf-text.js';
import {readK1} from './k1.js';

const filesIn = tree => [...(tree.files || []), ...(tree.groups || []).flatMap(filesIn)];
// An estimate is replaced by the form itself. Forms are also filed under the
// name of a fund or a partner alone, so a file whose name says nothing is opened
// too, and is counted only if it turns out to be one; `said` marks the rest.
const NOT_ONE = /estimat|returns?\b|extension|payment|e-?mail|invoice|agreement|waiver|fees|NYS|W-?\d|SS-4|\bform\b|\b2848\b|83\s?\(b\)|409a|mortgage|summary/i;
export const k1Files = years => years.flatMap(filesIn).filter(file => /\.pdf$/i.test(file.name) && !NOT_ONE.test(file.name))
  .map(file => ({...file, type: taxTypeFromName(file.name)})).filter(file => file.type === 'k1' || file.type === 'other')
  .map(file => ({id: file.id, name: file.name, said: file.type === 'k1'}));

export async function readFiledK1s(token, {remote, download, onProgress = () => {}, atOnce = 4}) {
  const {years = []} = await remote(token, '/v1/drive/filed?year=all', {timeoutMs: 60000});
  const files = k1Files(years), forms = [];
  let next = 0, done = 0;
  const work = async () => {
    while (next < files.length) {
      const at = next++, file = files[at];
      // A file that is gone, too large or will not open is one form unread, not a
      // reason to lose the rest. A refused connection is every form, and is said.
      let form = {problem: 'could not be read'}, sent = null;
      try {sent = await download(token, `/v1/drive/file?id=${encodeURIComponent(file.id)}`, {name: file.name});}
      catch (error) {if (![404, 413].includes(error.status)) throw error;}
      if (sent) try {form = readK1((await pdfText(new Uint8Array(await sent.arrayBuffer()))).text);} catch {}
      if (file.said || !form.problem) forms[at] = {...form, name: file.name};
      onProgress(`Reading K-1s… ${++done} of ${files.length}`);
    }
  };
  await Promise.all(Array.from({length: atOnce}, work));
  return forms.filter(Boolean);
}

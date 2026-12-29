import {createCorpusRuntime} from './corpus-runtime.mjs';
const api=createCorpusRuntime({factory:self.indexedDB,keyRange:self.IDBKeyRange,locks:self.navigator?.locks,post:m=>self.postMessage(m)});
self.onmessage=e=>void api.dispatch(e.data);

import {offlineResource} from './offline-resource.js';
import {encryptedDeviceStore} from './offline-storage.js';
import {cloudRequest} from './cloud-storage.js';
// Read-only here, like a program's catalogue: a product's perks are written by
// the Worker's own lookup (`tools-api/src/perks.js`) and read by every device,
// so the list is there with no signal.
export const perksOffline=(options={})=>offlineResource({resource:'perks',path:'/v1/perks',store:encryptedDeviceStore(),remote:cloudRequest,
  normalize:value=>value,metadata:value=>value,...options});

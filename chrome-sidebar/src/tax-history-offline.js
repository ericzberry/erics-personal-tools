import {offlineResource} from './offline-resource.js';
import {encryptedDeviceStore} from './offline-storage.js';
import {cloudRequest} from './cloud-storage.js';
import {normalizeTaxFigures} from './tax-history-data.js';
// One record per filed document. All of them are on the device, because every
// total is added up there.
export const taxHistoryOffline=(options={})=>offlineResource({resource:'tax-figures',path:'/v1/tax-figures',store:encryptedDeviceStore(),remote:cloudRequest,normalize:normalizeTaxFigures,metadata:record=>record,...options});

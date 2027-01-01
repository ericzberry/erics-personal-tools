import {offlineResource} from './offline-resource.js';
import {encryptedDeviceStore} from './offline-storage.js';
import {cloudRequest} from './cloud-storage.js';
import {normalizePlanning} from './planning-data.js';
// Every term, link and gift is carried to the device, so a trust can be read
// with no signal.
export const planningOffline=(options={})=>offlineResource({resource:'planning',path:'/v1/planning',store:encryptedDeviceStore(),remote:cloudRequest,normalize:normalizePlanning,metadata:record=>record,...options});

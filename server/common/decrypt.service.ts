import { PMS_UTIL } from '@amurahealth/pms-utils';
import log from '../../common/logger';
var Crypt = require('hybrid-crypto-js').Crypt;

class DecryptService {
    public unMaskEvent(eventBody: any): any {
        PMS_UTIL.maskEvent;

        const mEvent = Buffer.from(eventBody.payLoad, 'base64').toString();
        log.info('DecryptService:unMask: mEvent ');

        var privateKey =
            '-----BEGIN RSA PRIVATE KEY-----' +
            'MIIEpQIBAAKCAQEA2Bs6Af5SuRkNLTirqHUSVTHKG6RN4qDJUIWpSh5zUtp2FTmG' +
            '80hdajW3oxcAx0kPASM3Oe8++fsjSzExxDcoyZ7K9U94xojajOK9hE4LXIAbjFgi' +
            'Rv43iR2JGiz+NV+zYNUhfUgjwSH44JOf+H2FX0gXYUPybykE9c0Fv3PhbjZq/PXq' +
            'xLMXZWVoKqszLNxpfizLBgsJUe6d9VO3uiAr3+Vps+kwzN9SWjmJGTPfljRfKuX7' +
            'fA4QbV5WD+W3ZY4YRpzFP3ydpCwvI7EEeXWL0VWMAAAXuLd130O1PdnmvnoEv9Zc' +
            'FcDsbPTX0bgbgTFe9E4HXiSDog8uF6cTI0a4DQIDAQABAoIBAE4Pn6eCr2zvEKRq' +
            'GQ+Tolil0ISlmACp5a4xadI9J5khEpBeJFISrLOlzbyanYxe5o2Zo+RIeG4h+kC5' +
            '92kSJ6iUtGliGJVWb+N+L8jvzAjQuaK7Xz5Xq8XapmCPKhArjocG1b8EZO3pkJXG' +
            'nX1MEfY1+0QGIDdpEMKdGVtrx11gnrGMTvMOspZCnUSERcj+K4fYM2E80RxULuXZ' +
            'kIv6yKP3SIpjSbgLLX3+IvTivBQHhUxctU5/Qo8FJeLKj1mUWMPopNYBq2r6+vqQ' +
            'RFjRQKsjU1kJmz3BPQRZdLxciuncMZ5tIcN06z2sSB9NqBaG5/BB2NRjr5O2nGl0' +
            'UjVem6ECgYEA9hglr6kDYd0ua0GY5oCK6nEPfszhdN2trr60sTG/QeLSuw1qhFC4' +
            '2KujAi6c8c0G8mrOG8p7MR84K6ROzpDhdhpI2C2aeRY6+Hx64Ciy55ZagS2n5dOz' +
            'yiVHNEjYT371CtV6JxZg1WqzrmHNzTgfdIsnqHgsKJWA8dtxh2kZCKkCgYEA4M4S' +
            'T1ZS3+xnhrvJknE1n3ix8dXHkZvDzZeeKrttjIPWhLeavCafmOOtj7f+gXxyEY6e' +
            'fXqGOCOp/U4NNpT7rh6v29NGjpx40lNjs8XvNiwJJjht4oFLDnlCZ5FXYBei3y0x' +
            'haci8J+dRFjO4JNJXWe2xOpEvwUtrPhzlB9NXsUCgYEAnfp8XtqZwD4zqUjP9dC4' +
            '3K09rEGrzdDsyQvFhSaRR6Nrcga3xT7omrb8Cs+Pkq3ycrZbn32JPcxzy5hLutFI' +
            '2v8emiAUVP0PWCrY2oNl7cMYUGrVqHURqofpwMeujMHMXmsSYns8KGS5+gzxB3eq' +
            'wa7/A2g5uMfYoeokZC/0kRkCgYEA0YwlEyETNTlmsveeiEvQwSq/K/6q/TZlyOF4' +
            'hLqa/ezybFm8+X9DKz+nTB0lNkvrBCSd5bbtH61WyhAUTvmGtKJUKKOC1HJUSTGD' +
            '8VIijat0h9T30LfWX9J2LJYVDTRbFI9K5xuJfSQ7czcY98szCscfXeRFWo2YKvCY' +
            'w8x90UUCgYEA0oYs/TSg9+3pn5NagPmV3XszIL+ow7KhzwQCBU+1CZYyELOGVfhY' +
            'dVGWaxoIDexUNlHX+H7qbE1EoMk3uSlqgreCpUmEFwHD0zNS2C+K6LdDlYLz91mQ' +
            'pfv2RFBviVeWMvWJ8scLEkglK7AqA5zZHblaBW44PNlnpHDgn1f74uA=' +
            '-----END RSA PRIVATE KEY-----';
        var crypt = new Crypt();
        var decrypted = crypt.decrypt(privateKey, mEvent);
        const event = JSON.parse(decrypted.message);
        log.info('DecryptService: unMask: Event: ', JSON.stringify(event));
        return event;
    }
}

export default new DecryptService();

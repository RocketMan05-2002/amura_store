import { WebServiceClient } from '@maxmind/geoip2-node';
import { PMS_UTIL } from '@amurahealth/pms-utils';
import DB_CONSTANTS from '../../../common/db.constants';
import log from '../../../common/logger';

class MaxMindGeoLocationService {
    private client: WebServiceClient | null = null;

    private async initializeClient(): Promise<void> {
        if (this.client) return;

        try {
            const [accountIdParam, licenseKeyParam] = await Promise.all([
                PMS_UTIL.getParameter(DB_CONSTANTS.PARAMETER_STORE.MAXMIND_ACCOUNT_ID),
                PMS_UTIL.getParameter(DB_CONSTANTS.PARAMETER_STORE.MAXMIND_LICENSE_KEY),
            ]);

            const accountId = accountIdParam.Parameter?.Value;
            const licenseKey = licenseKeyParam.Parameter?.Value;

            if (!accountId || !licenseKey) {
                log.warn('MaxMindGeoLocationService:: Missing account ID or license key');
                return;
            }

            this.client = new WebServiceClient(accountId, licenseKey);
            log.info('MaxMindGeoLocationService:: Client initialized successfully');
        } catch (error) {
            log.error('MaxMindGeoLocationService:: Failed to initialize client', error);
        }
    }

    public async getInsights(ipAddress: string) {
        try {
            await this.initializeClient();

            if (!this.client) {
                log.error('MaxMindGeoLocationService:: Client not initialized');
                return null;
            }

            const response = await this.client.insights(ipAddress);
            return response;
        } catch (error) {
            log.error(`MaxMindGeoLocationService:: Failed to fetch insights for IP: ${ipAddress}`, error);
            throw error;
        }
    }

    public async getCity(ipAddress: string): Promise<any | null> {
        try {
            await this.initializeClient();
            if (!this.client) return null;
            const response = await this.client.city(ipAddress);
            return response;
        } catch (error) {
            log.error(`MaxMindGeoLocationService:: Failed to fetch city data for IP: ${ipAddress}`, error);
            throw error;
        }
    }
}

export default new MaxMindGeoLocationService();

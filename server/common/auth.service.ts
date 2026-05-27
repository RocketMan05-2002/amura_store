import log from '../../common/logger';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
let tokenValidationUrl: string = process.env.COGNITO_USER_POOL_URL ?? '';
let appId: string = process.env.COGNITO_USER_POO_WEB_CLIENT_ID ?? '';

const verifier = CognitoJwtVerifier.create([
    {
        userPoolId: process.env.COGNITO_USER_POOL_ID,
        tokenUse: null,
        clientId: [process.env.COGNITO_USER_POO_WEB_CLIENT_ID, process.env.COGNITO_USER_POOL_MACHINE_CLIENT_ID],
    },
]);

class AuthService {
    public authorize = async (headerToken: string): Promise<any> => {
        log.info(
            'AuthService:: Connecting to',
            JSON.stringify(tokenValidationUrl),
            'on',
            JSON.stringify(appId),
            'and',
            JSON.stringify(process.env.COGNITO_USER_POOL_MACHINE_CLIENT_ID),
        );
        let token = headerToken.split(' ')[1];
        try {
            const payload = await verifier.verify(token);

            log.debug('AuthService:: Auth successfull');
            return {
                sub: payload.sub,
                UserName: payload.token_use === 'id' ? payload.sub : '',
                LoggedInUserName: payload.token_use === 'id' ? `${payload.given_name} ${payload.family_name}` : '',
                UserEmail: '',
                UserPool: payload.iss,
                UserPoolId: this.getUserPoolId(payload.iss),
                AppClientId: payload.aud || payload.client_id,
                loggedInUserName: `${payload.given_name} ${payload.family_name}`,
                userPoolId: this.getUserPoolId(payload.iss),
            };
        } catch (err) {
            log.error('AuthService:: authorize :: Exception ', JSON.stringify(err));
            throw new Error('Authorization Failed');
        }
    };

    private getUserPoolId(poolName: string): string {
        var parts = poolName.split('/');
        return parts.pop() ?? '';
    }
}

export default new AuthService();

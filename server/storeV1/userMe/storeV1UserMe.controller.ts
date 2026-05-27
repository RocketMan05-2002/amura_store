// Self-profile lookup for the store back office. Wraps the existing
// api/user/service.getUserDetails so the back office gets the same ES-backed
// user info without going through the encryption gate that guards the
// original POST /user route.
//
// Mounted at POST /storeV1/user/me with
// storeV1Route({ auth: 'public', encryption: 'off' }) — the global authorize
// and decrypt middlewares are skipped. We re-do JWT verification inside the
// controller so unauthorized callers can't read other users' profiles.

import express from 'express';
import log from '../../../common/logger';
import authService from '../../common/auth.service';
import userService from '../../user/service';

class StoreV1UserMeController {
    async getMe(req: express.Request, res: express.Response) {
        try {
            const user = await authService.authorize(req.headers.authorization ?? 'Bearer NO_TOKEN');
            log.info('StoreV1UserMe::Controller::getMe::user', user?.UserName);
            const serviceResponse = await userService.getUserDetails(user);
            return res.status(200).send(serviceResponse);
        } catch (err: any) {
            log.error('StoreV1UserMe::Controller::getMe::Error', err);
            const isAuth = /token|auth/i.test(err?.message || '');
            return res.status(isAuth ? 401 : 500).send({
                Status: 'Failure',
                Message: isAuth ? 'Authentication Failed' : err?.message || 'Failed to fetch user details',
            });
        }
    }
}

export default new StoreV1UserMeController();

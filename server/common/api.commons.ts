import express from 'express';
import { PMS_DB, PMS_USR, PMS_UTIL } from '@amurahealth/pms-utils';
import { v4 as uuid4 } from 'uuid';
import log from '../../common/logger';
import authService from './auth.service';
import crypto from 'crypto';
import Prometheus from 'prom-client';
import httpContext from 'express-http-context';
import logger from '../../common/logger';

class ApiCommons {
    public async preset(req: express.Request, res: express.Response, next: express.NextFunction) {
        req.body.REQ_ID = req.body.REQ_ID || httpContext.get('xRequestId');
        log.info('ApiCommons::ApiRequest started ', JSON.stringify(req.body.REQ_ID));
        next();
    }

    public async presetForGet(req: express.Request, res: express.Response, next: express.NextFunction) {
        const reqId = httpContext.get('xRequestId');
        log.info('ApiCommons::ApiRequest started ', JSON.stringify(reqId));
        next();
    }

    public async authorizeEvent(req: express.Request, res: express.Response, next: express.NextFunction) {
        try {
            log.debug('ApiCommons::authorizeUser: Authorizing Event ');
            await PMS_USR.authorizeUser(req.body.user.UserName, req.body.payLoad.TenantId, req.body.payLoad.EventName);
            log.debug('ApiCommons::authorizeUser: Event Authorized');
            next();
        } catch (err) {
            res.status(600).send({ Status: 'Failure', Message: 'Event Authorization Failed' });
        }
    }

    public async authorize(req: express.Request, res: express.Response, next: express.NextFunction) {
        try {
            log.debug('ApiCommons::authorize: Authenticating User ');
            const user = await authService.authorize(req.headers.authorization ?? 'Bearer NO_TOKEN');
            log.debug('ApiCommons::authorize: User Authenticated ');
            req.body = {
                payLoad: req.body,
                user: user,
                REQ_ID: req.body.REQ_ID,
            };
            next();
        } catch (err) {
            res.status(401).send({ message: 'Authentication Failed' });
        }
    }

    public async authorizeStream(req: express.Request, res: express.Response, next: express.NextFunction) {
        try {
            log.debug('ApiCommons::authorize: Authenticating User ', req.body);
            const user = await authService.authorize(req.headers.authorization ?? 'Bearer NO_TOKEN');
            log.debug('ApiCommons::authorize: User Authenticated ');
            req.body = {
                payLoad: req.body.payLoad,
                user: user,
                REQ_ID: req.body.REQ_ID,
            };
            next();
        } catch (err) {
            res.status(600).send({ Status: 'Failure', Message: 'Authentication Failed' });
        }
    }

    public async validateRequiredPayLoad(req: express.Request, res: express.Response, next: express.NextFunction) {
        if (req.body && req.body.payLoad) {
            next();
        } else {
            res.status(600).send({
                Status: 'Failure',
                Message: `Missing required payload`,
            });
        }
    }

    public async decryptPayLoad(req: express.Request, res: express.Response, next: express.NextFunction) {
        try {
            let event = await PMS_UTIL.unMaskEventAsync(req.body.payLoad);
            // let event = req.body.payLoad;
            // req.body.payLoad = {...event, ...req.body.user };
            req.body = {
                payLoad: event,
                user: req.body.user,
                REQ_ID: req.body.REQ_ID,
            };
            logger.info('ApiCommons::decryptPayLoad: Event Decrypted ', JSON.stringify(event));
            next();
        } catch (e) {
            res.status(600).send({ Status: 'Failure', Message: 'Issue while parsing the payload' });
        }
    }

    public async decryptPayLoadStream(req: express.Request, res: express.Response, next: express.NextFunction) {
        try {
            logger.info('Decrypting payload:::', req.body);
            if (!req.body.payLoad) {
                throw new Error('Missing payload field');
            }
            let event = await PMS_UTIL.unMaskEventAsync(req.body);
            req.body.payLoad = { ...(event as any), ...req.body.user };
            logger.info('ApiCommons::decryptPayLoad: Event Decrypted ', JSON.stringify(event));
            next();
        } catch (e) {
            logger.error(e);
            res.status(600).send({ Status: 'Failure', Message: 'Issue while parsing the payload' });
        }
    }

    public async generateApiKey(req: express.Request, res: express.Response): Promise<any> {
        log.info(`Inside generate key`);
        try {
            log.info('req.headers.authorization value:: ', JSON.stringify(req.headers.authorization));
            log.info('process.env.AUTH_KEY value:: ', JSON.stringify(process.env.AUTH_KEY));
            // log.info('is valid token :' ,JSON.stringify(req.headers.authorization == process.env.AUTH_KEY)
            if (req.headers.authorization == process.env.AUTH_KEY && req.body.userId) {
                const algorithm = 'aes-256-cbc';
                const publicKey = crypto.randomBytes(16);

                const data = req.body.userId;

                const privateKey = crypto.randomBytes(32);

                const cipher = crypto.createCipheriv(algorithm, privateKey, publicKey);

                let encryptedData = cipher.update(data, 'utf-8', 'hex');

                encryptedData += cipher.final('hex');

                log.info('Encrypted message: ', JSON.stringify(encryptedData));
                const uniqueKey = uuid4();
                let params = {
                    TableName: 'external-apis',
                    Item: {
                        part_key: '~auth~',
                        api_key: encryptedData,
                        id: uniqueKey,
                        publicKey,
                        privateKey,
                        status: 1,
                        createdOn: new Date().toISOString(),
                        modifierOn: new Date().toISOString(),
                    },
                };
                log.info('external-apis params:: ', JSON.stringify(params));
                await PMS_DB.put(params);
                let result = { apiKey: encryptedData };
                logger.info('Result :: apiKey ::' + JSON.stringify(result));
                res.status(200).send(result);
            } else {
                res.status(401).send({ warn: 'Api key or userId is not included' });
            }
        } catch (e) {
            res.status(500).send(e);
        }
    }

    public async verifyUser(apiKey: any, userId: any) {
        log.info(`Inside verify user : apiKey - ${apiKey}, userId - ${userId}`);
        const params = {
            TableName: 'external-apis',
            Key: {
                part_key: '~auth~',
                api_key: apiKey,
            },
        };
        const algorithm = 'aes-256-cbc';
        let result = await PMS_DB.get(params);
        if (Object.keys(result).length) {
            log.info(result);
            const { privateKey, publicKey } = result.Item;
            const decipher = crypto.createDecipheriv(algorithm, privateKey, publicKey);

            let decryptedData = decipher.update(apiKey, 'hex', 'utf-8');

            decryptedData += decipher.final('utf8');
            log.info('decrypted data :', JSON.stringify(decryptedData));
            return decryptedData === userId;
        }
        return false;
    }

    public async createMetric(req: any): Promise<any> {
        return {
            StartTime: new Date().getMilliseconds(),
            Metric: new Prometheus.Histogram({
                name: 'http_request_duration_ms',
                help: 'Duration of HTTP requests in ms',
                labelNames: [req.route.path],
                // buckets for response time from 0.1ms to 500ms
                buckets: [0.1, 5, 15, 50, 100, 200, 300, 400, 500],
            }),
        };
    }

    public async sendResponse(
        res: express.Response,
        responseObject: any,
        statusCode?: number,
        req?: express.Request,
        metric?: any,
    ) {
        res.status(statusCode ?? 201).send({
            ...responseObject,
            Status: statusCode === 200 || statusCode === 201 ? 'Success' : 'Failure',
        });

        // if (req && metric)
        //   metric.Metric.labelNames(req.route.path).observe(new Date().getMilliseconds() - metric.Metric.StartTime);
    }

    public async noAuthorize(req: express.Request, res: express.Response, next: express.NextFunction) {
        try {
            log.debug('ApiCommons::noAuthorize: Authenticating User ');
            //const user = await authService.authorize(req.headers.authorization ?? 'Bearer NO_TOKEN');
            log.debug('ApiCommons::noAuthorize: User Authenticated ');
            req.body = {
                payLoad: req.body,
                user: req.body,
                REQ_ID: req.body.REQ_ID,
            };
            await next();
        } catch (err) {
            res.status(600).send({ error: 'Authentication Failed' });
        }
    }

    public async authorizeRequest(req: express.Request): Promise<any> {
        try {
            log.debug('ApiCommons::authorize: Authenticating User ');
            const user = await authService.authorize(req.headers.authorization ?? 'Bearer NO_TOKEN');
            log.debug('ApiCommons::authorize: User Authenticated ');
            return user;
        } catch (err) {
            log.error('ApiCommons::authorizeRequest: Auth failed ', err);
            throw new Error('Authorization Failed');
        }
    }

    public async transformPayLoad(req: express.Request, res: express.Response, next: express.NextFunction) {
        req.body.payLoad = { ...req.body.payLoad, ...req.body.user };
        await next();
    }

    /*public setTracingContextTags(
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ): void {
      try {
        const userId: string | undefined = req.body?.user?.UserName;
        const razorpayOrderId: string | undefined = req.body?.payload?.order?.entity?.id;
    
        const span = tracer.scope().active();
        if (userId) {
          httpContext.set('userId', userId);
          if (span) {
              span.setTag('userId', userId);     
          }
        }
        if (razorpayOrderId && span) {
          span.setTag('razorpayOrderId', razorpayOrderId);
        }
        next();
      } catch (err) {
        logger.error("ApiCommons::traceUserId: Failed to tag trace with userId", err);
        next();
      }
    }*/
}

export default new ApiCommons();

import express from 'express';

export class AbstractValidator {
    public async validate(req: express.Request) {
        return req.body && req.body.payLoad.UserName && req.body.payLoad.loggedInUserName;
    }
}

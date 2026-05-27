import express from 'express';
//import cors from 'cors';

/**
 * Swagger component initialization
 *
 */
// const swaggerUi = require('swagger-ui-express'),
//     swaggerDocument = require('../../swagger.json');
// var subpath = express();
// var swagger = require('swagger-node-express').createNew(subpath);

// swagger.setApiInfo({
//     title: "Amura Platform API",
//     description: "Amura health platform backend API",
//     termsOfServiceUrl: "",
//     contact: "sar@amura.ai",
//     license: "Commercial",
//     licenseUrl: ""
// });

export abstract class CommonRoutesConfig {
    app: express.Application;
    name: string;

    constructor(app: express.Application, name: string) {
        this.app = app;
        this.name = name;

        // this.app.use(cors({
        //     origin: '*',
        //     optionsSuccessStatus: 200
        // }))

        var applicationUrl = this.configureRoutes();

        //Adding swagger ui documentation in middleware
        // Set api-doc path
        // swagger.configureSwaggerPaths('', 'api-docs', '');
        // swagger.configure('/api/v1', '1.0.0');
        // this.app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
    }

    getName() {
        return this.name;
    }

    abstract configureRoutes(): express.Application;
}

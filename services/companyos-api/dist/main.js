"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
// Safely load .env into backend environment without exposing secrets
if (typeof process.loadEnvFile === 'function') {
    for (const envPath of ['.env', path.resolve(__dirname, '../.env'), path.resolve(__dirname, '../../.env')]) {
        try {
            if (fs.existsSync(envPath)) {
                process.loadEnvFile(envPath);
            }
        }
        catch {
            // ignore
        }
    }
}
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.setGlobalPrefix('api/v1');
    app.enableCors({ origin: true, credentials: true });
    app.set('trust proxy', true);
    // Business modules are wired statically through AppModule (business.module.ts).
    const swagger = new swagger_1.DocumentBuilder()
        .setTitle('Company OS API')
        .setDescription('AI-Native Company Operating System — REST API v1')
        .setVersion('1.0')
        .addBearerAuth()
        .build();
    swagger_1.SwaggerModule.setup('api/v1/docs', app, swagger_1.SwaggerModule.createDocument(app, swagger));
    const port = Number(process.env.API_PORT || 4000);
    await app.listen(port, '0.0.0.0');
    common_1.Logger.log(`CompanyOS API listening on http://127.0.0.1:${port}/api/v1`, 'Bootstrap');
}
bootstrap();

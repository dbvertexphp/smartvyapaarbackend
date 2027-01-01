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
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const fs = __importStar(require("fs"));
const path_1 = require("path");
const app_module_1 = require("./app.module");
BigInt.prototype.toJSON = function () {
    return Number(this);
};
async function bootstrap() {
    const port = Number(process.env.PORT ?? 3001);
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    const uploadsDir = (0, path_1.join)(process.cwd(), 'uploads');
    const storageDir = process.env.STORAGE_PATH || (0, path_1.join)(process.cwd(), 'storage');
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.mkdirSync(storageDir, { recursive: true });
    app.useStaticAssets(uploadsDir, { prefix: '/uploads/' });
    app.useStaticAssets(storageDir, { prefix: '/uploads/' });
    app.useStaticAssets(uploadsDir, { prefix: '/storage/' });
    app.useStaticAssets(storageDir, { prefix: '/storage/' });
    const allowedOrigins = [
        'http://localhost:4200',
        'http://localhost:3000',
        process.env.FRONTEND_URL,
    ].filter(Boolean);
    app.enableCors({
        origin: allowedOrigins,
        credentials: true,
    });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
    }));
    await app.listen(port);
    const logger = new common_1.Logger('Bootstrap');
    logger.log(`Server URL: http://localhost:${port}/api`);
    logger.log(`Admin Login URL: http://localhost:${port}/api/auth/login`);
    logger.log(`API v1 URL: http://localhost:${port}/api/v1`);
}
bootstrap();
//# sourceMappingURL=main.js.map
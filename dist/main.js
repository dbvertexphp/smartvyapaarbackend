"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const path_1 = require("path");
const app_module_1 = require("./app.module");
BigInt.prototype.toJSON = function () {
    return Number(this);
};
async function bootstrap() {
    const port = Number(process.env.PORT ?? 3001);
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.useStaticAssets((0, path_1.join)(process.cwd(), 'uploads'), { prefix: '/uploads/' });
    app.useStaticAssets('D:\\dentist\\html_latest_2026-12-29\\html\\storage\\app\\public', { prefix: '/storage/' });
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
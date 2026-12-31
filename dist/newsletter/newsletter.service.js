"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NewsletterService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const api_v1_helpers_1 = require("../api/v1/common/api-v1.helpers");
const prisma_service_1 = require("../prisma/prisma.service");
let NewsletterService = class NewsletterService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async subscribe(dto) {
        const existing = await this.prisma.newsletters.findFirst({
            where: { email: dto.email },
            select: { id: true },
        });
        if (existing) {
            throw new common_1.HttpException((0, api_v1_helpers_1.apiError)('email', 'The email has already been taken.'), 403);
        }
        const now = new Date();
        try {
            await this.prisma.newsletters.create({
                data: { email: dto.email, created_at: now, updated_at: now },
            });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
                throw new common_1.HttpException((0, api_v1_helpers_1.apiError)('email', 'The email has already been taken.'), 403);
            }
            throw error;
        }
        return { message: 'Subscription successful' };
    }
};
exports.NewsletterService = NewsletterService;
exports.NewsletterService = NewsletterService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], NewsletterService);
//# sourceMappingURL=newsletter.service.js.map
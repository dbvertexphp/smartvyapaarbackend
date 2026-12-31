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
exports.UserAccessTokenService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
let UserAccessTokenService = class UserAccessTokenService {
    jwtService;
    constructor(jwtService) {
        this.jwtService = jwtService;
    }
    async generateAccessToken(user) {
        return this.jwtService.signAsync({ sub: String(user.id), role: 'user', token_type: 'user_access' }, { secret: this.getUserSecret() });
    }
    async verifyAccessToken(token) {
        const secret = this.getUserSecret();
        let payload;
        try {
            payload = await this.jwtService.verifyAsync(token, { secret });
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid user access token.');
        }
        if (typeof payload !== 'object' ||
            payload === null ||
            !('sub' in payload) ||
            typeof payload.sub !== 'string' ||
            !('role' in payload) ||
            payload.role !== 'user' ||
            !('token_type' in payload) ||
            payload.token_type !== 'user_access') {
            throw new common_1.UnauthorizedException('Invalid user access token.');
        }
        return {
            sub: payload.sub,
            role: 'user',
            token_type: 'user_access',
        };
    }
    getUserSecret() {
        const secret = process.env.USER_JWT_SECRET || 'smart_vyapar_user_jwt_secret_key';
        return secret;
    }
};
exports.UserAccessTokenService = UserAccessTokenService;
exports.UserAccessTokenService = UserAccessTokenService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService])
], UserAccessTokenService);
//# sourceMappingURL=user-access-token.service.js.map
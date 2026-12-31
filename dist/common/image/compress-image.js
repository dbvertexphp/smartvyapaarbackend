"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.compressImage = compressImage;
const common_1 = require("@nestjs/common");
const sharp_1 = __importDefault(require("sharp"));
const MAX_SIZE = 800;
const WEBP_QUALITY = 80;
async function compressImage(buffer) {
    try {
        return await (0, sharp_1.default)(buffer)
            .rotate()
            .resize({
            width: MAX_SIZE,
            height: MAX_SIZE,
            fit: 'inside',
            withoutEnlargement: true,
        })
            .webp({ quality: WEBP_QUALITY })
            .toBuffer();
    }
    catch {
        throw new common_1.BadRequestException('Image file sahi nahi hai');
    }
}
//# sourceMappingURL=compress-image.js.map
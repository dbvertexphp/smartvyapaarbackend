"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.imageMulterOptions = void 0;
const common_1 = require("@nestjs/common");
const multer_1 = require("multer");
exports.imageMulterOptions = {
    storage: (0, multer_1.memoryStorage)(),
    fileFilter: (_req, file, cb) => {
        if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype)) {
            return cb(new common_1.BadRequestException('Sirf png, jpg, webp ya gif image allowed hai'), false);
        }
        cb(null, true);
    },
    limits: { fileSize: 20 * 1024 * 1024 },
};
//# sourceMappingURL=multer.config.js.map
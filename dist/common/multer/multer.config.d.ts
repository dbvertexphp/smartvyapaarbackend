export declare const imageMulterOptions: {
    storage: import("multer").StorageEngine;
    fileFilter: (_req: any, file: Express.Multer.File, cb: any) => any;
    limits: {
        fileSize: number;
    };
};

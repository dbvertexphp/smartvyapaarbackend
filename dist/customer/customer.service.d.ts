import { PrismaService } from '../prisma/prisma.service';
import { AddCustomerAddressDto } from './dto/add-customer-address.dto';
import { UpdateCustomerAddressDto } from './dto/update-customer-address.dto';
import { UpdateCustomerProfileDto } from './dto/update-customer-profile.dto';
export declare class CustomerService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    private findMatchingZoneIds;
    getInfo(userId: string, lang?: string): Promise<any>;
    updateProfile(userId: string, dto: UpdateCustomerProfileDto & {
        phone?: string;
        password?: string;
    }, image?: Express.Multer.File): Promise<{
        message: string;
    }>;
    removeAccount(userId: string): Promise<never[]>;
    addAddress(userId: string, dto: AddCustomerAddressDto): Promise<{
        message: string;
        zone_ids: number[];
    }>;
    getAddressList(userId: string, limit?: string, offset?: string): Promise<{
        total_size: number;
        limit: number;
        offset: number;
        addresses: {
            id: bigint;
            created_at: Date | null;
            updated_at: Date | null;
            zone_id: bigint;
            user_id: bigint | null;
            address_type: string;
            contact_person_number: string;
            address: string | null;
            latitude: string | null;
            longitude: string | null;
            contact_person_name: string | null;
            road: string | null;
            house: string | null;
            floor: string | null;
            pincode: number;
        }[];
    }>;
    updateAddress(userId: string, addressId: number, dto: UpdateCustomerAddressDto): Promise<{
        message: string;
        zone_id: number | null;
    }>;
    deleteAddress(userId: string, addressId: number): Promise<{
        message: string;
    }>;
    private removeImage;
}

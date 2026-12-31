import type { Request } from 'express';
import type { UserAccessTokenPayload } from '../user/auth/V1/token/user-access-token.service';
import { CustomerService } from './customer.service';
import { AddCustomerAddressDto } from './dto/add-customer-address.dto';
import { UpdateCustomerAddressDto } from './dto/update-customer-address.dto';
import { UpdateCustomerProfileDto } from './dto/update-customer-profile.dto';
export declare class CustomerController {
    private readonly customerService;
    constructor(customerService: CustomerService);
    info(request: Request & {
        user: UserAccessTokenPayload;
    }, lang?: string): Promise<any>;
    updateProfile(dto: UpdateCustomerProfileDto, image: Express.Multer.File | undefined, request: Request & {
        user: UserAccessTokenPayload;
    }): Promise<{
        message: string;
    }>;
    addAddress(dto: AddCustomerAddressDto, request: Request & {
        user: UserAccessTokenPayload;
    }): Promise<{
        message: string;
        zone_ids: number[];
    }>;
    updateAddress(addressId: number, dto: UpdateCustomerAddressDto, request: Request & {
        user: UserAccessTokenPayload;
    }): Promise<{
        message: string;
        zone_id: number | null;
    }>;
    deleteAddress(addressId: number, request: Request & {
        user: UserAccessTokenPayload;
    }): Promise<{
        message: string;
    }>;
    getAddressList(request: Request & {
        user: UserAccessTokenPayload;
    }, limit?: string, offset?: string): Promise<{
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
    removeAccount(request: Request & {
        user: UserAccessTokenPayload;
    }): Promise<never[]>;
}

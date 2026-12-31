jest.mock('fs/promises', () => ({
  mkdir: jest.fn(),
  unlink: jest.fn(),
  writeFile: jest.fn(),
}));

jest.mock('../common/image/compress-image', () => ({
  compressImage: jest.fn().mockResolvedValue(Buffer.from('compressed-image')),
}));

import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerService } from './customer.service';

describe('CustomerService', () => {
  let service: CustomerService;
  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    customerAddress: {
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      findFirst: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomerService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();
    service = module.get(CustomerService);
  });

  it('queries by the authenticated user ID and excludes sensitive fields', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      name: 'Amit Kumar',
      phone: '+919876543210',
      email: 'amit@example.com',
      image: null,
      isPhoneVerified: true,
      isPersonalInfo: false,
    });

    const result = await service.getInfo('customer-1');

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'customer-1' },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        image: true,
        isPhoneVerified: true,
        isPersonalInfo: true,
      },
    });
    expect(result).toEqual({
      message: 'Customer information retrieved successfully',
      user: {
        id: 'customer-1',
        name: 'Amit Kumar',
        phone: '+919876543210',
        email: 'amit@example.com',
        image: null,
        is_phone_verified: 1,
        is_personal_info: 0,
      },
    });
    expect(JSON.stringify(result)).not.toContain('passwordHash');
  });

  it('returns not found when the authenticated user no longer exists', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    await expect(service.getInfo('deleted-customer')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updates the authenticated user name and email', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      image: null,
    });
    prismaMock.user.update.mockResolvedValue({
      id: 'customer-1',
      name: 'Updated Name',
      phone: '+919876543210',
      email: 'other@example.com',
      image: null,
      isPhoneVerified: true,
      isPersonalInfo: true,
    });

    const result = await service.updateProfile('customer-1', {
      name: 'Updated Name',
      email: 'other@example.com',
      phone: '+919000000000',
      otp: '123456',
    });

    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'customer-1' },
      data: {
        name: 'Updated Name',
        isPersonalInfo: true,
        email: 'other@example.com',
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        image: true,
        isPhoneVerified: true,
        isPersonalInfo: true,
      },
    });
    expect(result.user.phone).toBe('+919876543210');
    expect(result.user.email).toBe('other@example.com');
  });

  it('allows updating only the email', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      image: null,
    });
    prismaMock.user.update.mockResolvedValue({
      id: 'customer-1',
      name: 'Amit Kumar',
      phone: '+919876543210',
      email: 'new@example.com',
      image: null,
      isPhoneVerified: true,
      isPersonalInfo: true,
    });

    await service.updateProfile('customer-1', { email: 'NEW@example.com' });

    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { email: 'NEW@example.com' },
      }),
    );
  });

  it('returns a conflict when the email is already in use', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      image: null,
    });
    prismaMock.user.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.updateProfile('customer-1', { email: 'taken@example.com' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('deletes only the authenticated customer account and its profile image', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      image: 'profile.webp',
    });
    prismaMock.user.delete.mockResolvedValue({ id: 'customer-1' });

    const result = await service.removeAccount('customer-1');

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'customer-1' },
      select: { id: true, image: true },
    });
    expect(prismaMock.user.delete).toHaveBeenCalledWith({
      where: { id: 'customer-1' },
    });
    expect(unlink).toHaveBeenCalledWith(
      join(process.cwd(), 'uploads', 'customer', 'profile.webp'),
    );
    expect(result).toEqual({
      message: 'Customer account deleted successfully',
    });
  });

  it('returns not found when deleting a nonexistent customer', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    await expect(
      service.removeAccount('deleted-customer'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prismaMock.user.delete).not.toHaveBeenCalled();
  });

  it('creates an address owned by the authenticated customer', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'customer-1' });
    prismaMock.customerAddress.create.mockResolvedValue({
      id: 17,
      addressType: 'home',
      contactPersonNumber: '+919876543210',
      address: '182, Indrapuri Colony',
      additionalAddress: '',
      latitude: '22.73',
      longitude: '75.86',
      zoneId: 8,
      zoneIds: [8],
      contactPersonName: '',
      road: '12',
      house: '3',
      floor: '4',
      pincode: '452001',
      areaIds: [],
      contactPersonEmail: 'amit@example.com',
    });

    const result = await service.addAddress('customer-1', {
      id: null,
      address_type: 'home',
      contact_person_number: '+919876543210',
      address: '182, Indrapuri Colony',
      additional_address: '',
      latitude: '22.73',
      longitude: '75.86',
      zone_id: 8,
      zone_ids: [8],
      _method: null,
      contact_person_name: '',
      road: '12',
      house: '3',
      floor: '4',
      pincode: '452001',
      area_ids: [],
      contact_person_email: 'amit@example.com',
    });

    expect(prismaMock.customerAddress.create).toHaveBeenCalledWith({
      data: {
        userId: 'customer-1',
        addressType: 'home',
        contactPersonNumber: '+919876543210',
        address: '182, Indrapuri Colony',
        additionalAddress: '',
        latitude: '22.73',
        longitude: '75.86',
        zoneId: 8,
        zoneIds: [8],
        contactPersonName: '',
        road: '12',
        house: '3',
        floor: '4',
        pincode: '452001',
        areaIds: [],
        contactPersonEmail: 'amit@example.com',
      },
    });
    expect(result.address.id).toBe(17);
    expect(result.address.contact_person_email).toBe('amit@example.com');
  });

  it('does not create an address when the authenticated user is missing', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    await expect(
      service.addAddress('deleted-customer', {
        id: null,
        address_type: 'home',
        contact_person_number: '+919876543210',
        address: '182, Indrapuri Colony',
        latitude: '22.73',
        longitude: '75.86',
        zone_id: 8,
        zone_ids: [8],
        _method: null,
        area_ids: [],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prismaMock.customerAddress.create).not.toHaveBeenCalled();
  });

  it('lists only the authenticated customer addresses, newest first', async () => {
    prismaMock.customerAddress.findMany.mockResolvedValue([
      {
        id: 17,
        addressType: 'home',
        contactPersonNumber: '+919876543210',
        address: '182, Indrapuri Colony',
        additionalAddress: '',
        latitude: '22.73',
        longitude: '75.86',
        zoneId: 8,
        zoneIds: [8],
        contactPersonName: '',
        road: '12',
        house: '3',
        floor: '4',
        pincode: '452001',
        areaIds: [],
        contactPersonEmail: null,
      },
    ]);

    const result = await service.getAddressList('customer-1');

    expect(prismaMock.customerAddress.findMany).toHaveBeenCalledWith({
      where: { userId: 'customer-1' },
      select: {
        id: true,
        addressType: true,
        contactPersonNumber: true,
        address: true,
        additionalAddress: true,
        latitude: true,
        longitude: true,
        zoneId: true,
        zoneIds: true,
        contactPersonName: true,
        road: true,
        house: true,
        floor: true,
        pincode: true,
        areaIds: true,
        contactPersonEmail: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    expect(result).toEqual({
      message: 'Customer addresses retrieved successfully',
      addresses: [
        {
          id: 17,
          address_type: 'home',
          contact_person_number: '+919876543210',
          address: '182, Indrapuri Colony',
          additional_address: '',
          latitude: '22.73',
          longitude: '75.86',
          zone_id: 8,
          zone_ids: [8],
          contact_person_name: '',
          road: '12',
          house: '3',
          floor: '4',
          pincode: '452001',
          area_ids: [],
          contact_person_email: null,
        },
      ],
    });
  });

  it('returns an empty array when the customer has no saved addresses', async () => {
    prismaMock.customerAddress.findMany.mockResolvedValue([]);

    await expect(service.getAddressList('customer-1')).resolves.toEqual({
      message: 'Customer addresses retrieved successfully',
      addresses: [],
    });
  });

  it('updates only the address owned by the authenticated customer', async () => {
    prismaMock.customerAddress.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.customerAddress.findFirst.mockResolvedValue({
      id: 17,
      addressType: 'home',
      contactPersonNumber: '+919876543210',
      address: 'Updated address',
      additionalAddress: '',
      latitude: '22.73',
      longitude: '75.86',
      zoneId: 8,
      zoneIds: [8],
      contactPersonName: '',
      road: '12',
      house: '3',
      floor: '4',
      pincode: '452001',
      areaIds: [],
      contactPersonEmail: null,
    });

    const result = await service.updateAddress('customer-1', 17, {
      address: 'Updated address',
    });

    expect(prismaMock.customerAddress.updateMany).toHaveBeenCalledWith({
      where: { id: 17, userId: 'customer-1' },
      data: { address: 'Updated address' },
    });
    expect(prismaMock.customerAddress.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 17, userId: 'customer-1' },
      }),
    );
    expect(result.address.address).toBe('Updated address');
  });

  it('returns not found when the address is not owned by the customer', async () => {
    prismaMock.customerAddress.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.updateAddress('customer-1', 17, { address: 'Updated address' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prismaMock.customerAddress.findFirst).not.toHaveBeenCalled();
  });

  it('rejects address updates with no editable fields', async () => {
    await expect(
      service.updateAddress('customer-1', 17, { id: null, _method: null }),
    ).rejects.toThrow('Provide at least one address field to update.');
    expect(prismaMock.customerAddress.updateMany).not.toHaveBeenCalled();
  });

  it('deletes an address only when it belongs to the authenticated customer', async () => {
    prismaMock.customerAddress.deleteMany.mockResolvedValue({ count: 1 });

    await expect(service.deleteAddress('customer-1', 17)).resolves.toEqual({
      message: 'Address deleted successfully',
    });

    expect(prismaMock.customerAddress.deleteMany).toHaveBeenCalledWith({
      where: { id: 17, userId: 'customer-1' },
    });
  });

  it('returns not found when the address is not owned by the customer', async () => {
    prismaMock.customerAddress.deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.deleteAddress('customer-1', 17)).rejects.toThrow(
      NotFoundException,
    );
    expect(prismaMock.customerAddress.deleteMany).toHaveBeenCalledWith({
      where: { id: 17, userId: 'customer-1' },
    });
  });

  it('rejects requests that contain no updateable fields', async () => {
    await expect(service.updateProfile('customer-1', {})).rejects.toThrow(
      'Provide a name, email, or image to update.',
    );
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('stores the compressed image and removes the previous profile image', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      image: 'old-image.webp',
    });
    prismaMock.user.update.mockResolvedValue({
      id: 'customer-1',
      name: 'Amit Kumar',
      phone: '+919876543210',
      email: 'amit@example.com',
      image: 'new-image.webp',
      isPhoneVerified: true,
      isPersonalInfo: true,
    });

    const result = await service.updateProfile(
      'customer-1',
      {},
      {
        buffer: Buffer.from('source-image'),
      },
    );
    const imageFolder = join(process.cwd(), 'uploads', 'customer');

    expect(mkdir).toHaveBeenCalledWith(imageFolder, { recursive: true });
    expect(writeFile).toHaveBeenCalledWith(
      expect.stringMatching(/uploads[\\/]customer[\\/][\da-f-]+\.webp$/i),
      Buffer.from('compressed-image'),
    );
    expect(unlink).toHaveBeenCalledWith(join(imageFolder, 'old-image.webp'));
    expect(result.user.image).toBe('/uploads/customer/new-image.webp');
    expect(prismaMock.user.update).toHaveBeenCalledTimes(1);
  });
});

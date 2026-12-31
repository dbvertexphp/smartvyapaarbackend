jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import {
  INestApplication,
  NotFoundException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { UserAuthGuard } from '../user/auth/V1/user-auth.guard';
import { UserAccessTokenService } from '../user/auth/V1/token/user-access-token.service';
import { CustomerController } from './customer.controller';
import { CustomerService } from './customer.service';

describe('CustomerController', () => {
  let app: INestApplication;
  const customerServiceMock = {
    getInfo: jest.fn(),
    getAddressList: jest.fn(),
    updateProfile: jest.fn(),
    removeAccount: jest.fn(),
    addAddress: jest.fn(),
    updateAddress: jest.fn(),
    deleteAddress: jest.fn(),
  };
  const tokenServiceMock = {
    verifyAccessToken: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    customerServiceMock.getInfo.mockResolvedValue({
      message: 'Customer information retrieved successfully',
      user: {
        id: 'customer-1',
        name: 'Amit Kumar',
        phone: '+919876543210',
        email: 'amit@example.com',
        image: null,
        is_phone_verified: 1,
        is_personal_info: 1,
      },
    });
    customerServiceMock.getAddressList.mockResolvedValue({
      message: 'Customer addresses retrieved successfully',
      addresses: [],
    });
    customerServiceMock.updateProfile.mockResolvedValue({
      message: 'Customer profile updated successfully',
      user: {
        id: 'customer-1',
        name: 'Updated Name',
        phone: '+919876543210',
        email: 'amit@example.com',
        image: null,
        is_phone_verified: 1,
        is_personal_info: 1,
      },
    });
    customerServiceMock.removeAccount.mockResolvedValue({
      message: 'Customer account deleted successfully',
    });
    customerServiceMock.addAddress.mockResolvedValue({
      message: 'Address added successfully',
      address: {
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
        contact_person_email: 'amit@example.com',
      },
    });
    customerServiceMock.updateAddress.mockResolvedValue({
      message: 'Address updated successfully',
      address: {
        id: 17,
        address_type: 'home',
        contact_person_number: '+919876543210',
        address: 'Updated address',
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
        contact_person_email: 'amit@example.com',
      },
    });
    customerServiceMock.deleteAddress.mockResolvedValue({
      message: 'Address deleted successfully',
    });
    tokenServiceMock.verifyAccessToken.mockResolvedValue({
      sub: 'customer-1',
      role: 'user',
      token_type: 'user_access',
    });

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CustomerController],
      providers: [
        UserAuthGuard,
        { provide: UserAccessTokenService, useValue: tokenServiceMock },
        { provide: CustomerService, useValue: customerServiceMock },
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns only the authenticated customer profile', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/customer/info')
      .set('Authorization', 'Bearer valid-customer-token')
      .expect(200)
      .expect({
        message: 'Customer information retrieved successfully',
        user: {
          id: 'customer-1',
          name: 'Amit Kumar',
          phone: '+919876543210',
          email: 'amit@example.com',
          image: null,
          is_phone_verified: 1,
          is_personal_info: 1,
        },
      });

    expect(tokenServiceMock.verifyAccessToken).toHaveBeenCalledWith(
      'valid-customer-token',
    );
    expect(customerServiceMock.getInfo).toHaveBeenCalledWith('customer-1');
  });

  it('returns the authenticated customer address list', async () => {
    customerServiceMock.getAddressList.mockResolvedValue({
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

    await request(app.getHttpServer())
      .get('/api/v1/customer/address/list')
      .set('Authorization', 'Bearer valid-customer-token')
      .expect(200)
      .expect({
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

    expect(customerServiceMock.getAddressList).toHaveBeenCalledWith(
      'customer-1',
    );
  });

  it('requires authentication to fetch the customer address list', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/customer/address/list')
      .expect(401);

    expect(customerServiceMock.getAddressList).not.toHaveBeenCalled();
  });

  it('updates the authenticated customer profile from the request body', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/customer/update-profile')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({
        name: ' Updated Name ',
        email: 'AMIT@example.com',
        phone: '+919876543210',
        otp: '123456',
        button_type: 'update',
        session_info: 'session',
        verification_on: 'phone',
        verification_medium: 'sms',
      })
      .expect(201)
      .expect({
        message: 'Customer profile updated successfully',
        user: {
          id: 'customer-1',
          name: 'Updated Name',
          phone: '+919876543210',
          email: 'amit@example.com',
          image: null,
          is_phone_verified: 1,
          is_personal_info: 1,
        },
      });

    expect(customerServiceMock.updateProfile).toHaveBeenCalledWith(
      'customer-1',
      expect.objectContaining({
        name: 'Updated Name',
        email: 'amit@example.com',
        phone: '+919876543210',
        otp: '123456',
      }),
      undefined,
    );
  });

  it('requires authentication to update profile', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/customer/update-profile')
      .send({ name: 'Updated Name' })
      .expect(401);

    expect(customerServiceMock.updateProfile).not.toHaveBeenCalled();
  });

  it('adds an address for the authenticated customer', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/customer/address/add')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({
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
        contact_person_email: 'AMIT@example.com',
      })
      .expect(201)
      .expect({
        message: 'Address added successfully',
        address: {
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
          contact_person_email: 'amit@example.com',
        },
      });

    expect(customerServiceMock.addAddress).toHaveBeenCalledWith(
      'customer-1',
      expect.objectContaining({
        id: null,
        address_type: 'home',
        contact_person_email: 'amit@example.com',
      }),
    );
  });

  it('requires a customer token and validates address fields', async () => {
    const address = {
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
    };

    await request(app.getHttpServer())
      .post('/api/v1/customer/address/add')
      .send(address)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/customer/address/add')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({ ...address, contact_person_number: '12345' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/customer/address/add')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({ ...address, id: 17 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/customer/address/add')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({ ...address, contact_person_email: '(optional)' })
      .expect(400);

    expect(customerServiceMock.addAddress).not.toHaveBeenCalled();
  });

  it('updates the address identified by the path for the authenticated customer', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/customer/address/update/17')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({
        address: ' Updated address ',
        contact_person_email: 'AMIT@example.com',
      })
      .expect(200)
      .expect({
        message: 'Address updated successfully',
        address: {
          id: 17,
          address_type: 'home',
          contact_person_number: '+919876543210',
          address: 'Updated address',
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
          contact_person_email: 'amit@example.com',
        },
      });

    expect(customerServiceMock.updateAddress).toHaveBeenCalledWith(
      'customer-1',
      17,
      expect.objectContaining({
        address: ' Updated address ',
        contact_person_email: 'amit@example.com',
      }),
    );
  });

  it('requires a customer token and valid address ID to update an address', async () => {
    await request(app.getHttpServer())
      .put('/api/v1/customer/address/update/17')
      .send({ address: 'Updated address' })
      .expect(401);

    await request(app.getHttpServer())
      .put('/api/v1/customer/address/update/not-an-id')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({ address: 'Updated address' })
      .expect(400);

    await request(app.getHttpServer())
      .put('/api/v1/customer/address/update/17')
      .set('Authorization', 'Bearer valid-customer-token')
      .send({ contact_person_number: '12345' })
      .expect(400);

    expect(customerServiceMock.updateAddress).not.toHaveBeenCalled();
  });

  it('deletes only the address ID requested by the authenticated customer', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/customer/address/delete?address_id=17')
      .set('Authorization', 'Bearer valid-customer-token')
      .expect(200)
      .expect({ message: 'Address deleted successfully' });

    expect(customerServiceMock.deleteAddress).toHaveBeenCalledWith(
      'customer-1',
      17,
    );
  });

  it('requires a customer token and valid address ID to delete an address', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/customer/address/delete?address_id=17')
      .expect(401);

    await request(app.getHttpServer())
      .delete('/api/v1/customer/address/delete?address_id=not-an-id')
      .set('Authorization', 'Bearer valid-customer-token')
      .expect(400);

    expect(customerServiceMock.deleteAddress).not.toHaveBeenCalled();
  });

  it('deletes the authenticated customer account', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/customer/remove-account')
      .set('Authorization', 'Bearer valid-customer-token')
      .expect(200)
      .expect({ message: 'Customer account deleted successfully' });

    expect(customerServiceMock.removeAccount).toHaveBeenCalledWith(
      'customer-1',
    );
  });

  it('requires authentication for account removal', async () => {
    await request(app.getHttpServer())
      .delete('/api/v1/customer/remove-account')
      .expect(401);

    expect(customerServiceMock.removeAccount).not.toHaveBeenCalled();
  });

  it.each([
    { email: 'invalid-email' },
    { phone: '12345' },
    { otp: 'wrong' },
    { name: 123 },
  ])('rejects invalid update-profile input: %o', async (body) => {
    await request(app.getHttpServer())
      .post('/api/v1/customer/update-profile')
      .set('Authorization', 'Bearer valid-customer-token')
      .send(body)
      .expect(400);

    expect(customerServiceMock.updateProfile).not.toHaveBeenCalled();
  });

  it('rejects a missing token', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/customer/info')
      .expect(401)
      .expect({
        statusCode: 401,
        message: 'Missing or invalid user access token.',
        error: 'Unauthorized',
      });

    expect(customerServiceMock.getInfo).not.toHaveBeenCalled();
  });

  it('rejects an invalid token', async () => {
    tokenServiceMock.verifyAccessToken.mockRejectedValue(
      new UnauthorizedException('Invalid user access token.'),
    );

    await request(app.getHttpServer())
      .get('/api/v1/customer/info')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401)
      .expect({
        statusCode: 401,
        message: 'Invalid user access token.',
        error: 'Unauthorized',
      });

    expect(customerServiceMock.getInfo).not.toHaveBeenCalled();
  });

  it('returns not found when the token subject has no customer record', async () => {
    customerServiceMock.getInfo.mockRejectedValue(
      new NotFoundException('User not found.'),
    );

    await request(app.getHttpServer())
      .get('/api/v1/customer/info')
      .set('Authorization', 'Bearer valid-customer-token')
      .expect(404)
      .expect({
        statusCode: 404,
        message: 'User not found.',
        error: 'Not Found',
      });
  });
});

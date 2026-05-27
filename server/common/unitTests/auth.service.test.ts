import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockVerify } = vi.hoisted(() => ({
    mockVerify: vi.fn(),
}));

vi.mock('aws-jwt-verify', () => ({
    CognitoJwtVerifier: {
        create: vi.fn(() => ({ verify: mockVerify })),
    },
}));

vi.mock('../../../common/logger', () => ({
    default: { info: vi.fn(), debug: vi.fn(), error: vi.fn() },
}));

import authService from '../auth.service';

describe('AuthService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('authorize - success scenarios', () => {
        it('should return correct user info for an ID token with aud field', async () => {
            const issuer = 'https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_ABC123';
            mockVerify.mockResolvedValueOnce({
                sub: 'user-sub-123',
                token_use: 'id',
                given_name: 'John',
                family_name: 'Doe',
                iss: issuer,
                aud: 'my-app-client-id',
            });

            const result = await authService.authorize('Bearer some-jwt-token');

            expect(result).toEqual({
                sub: 'user-sub-123',
                UserName: 'user-sub-123',
                LoggedInUserName: 'John Doe',
                UserEmail: '',
                UserPool: issuer,
                UserPoolId: 'ap-south-1_ABC123',
                AppClientId: 'my-app-client-id',
                loggedInUserName: 'John Doe',
                userPoolId: 'ap-south-1_ABC123',
            });
        });

        it('should return empty UserName and LoggedInUserName for access tokens, and use client_id as AppClientId', async () => {
            const issuer = 'https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_XYZ789';
            mockVerify.mockResolvedValueOnce({
                sub: 'machine-sub-456',
                token_use: 'access',
                given_name: 'Machine',
                family_name: 'User',
                iss: issuer,
                client_id: 'machine-client-id',
            });

            const result = await authService.authorize('Bearer access-token');

            expect(result.UserName).toBe('');
            expect(result.LoggedInUserName).toBe('');
            expect(result.AppClientId).toBe('machine-client-id');
        });

        it('should strip the Bearer prefix before verifying the token', async () => {
            mockVerify.mockResolvedValueOnce({
                sub: 'sub',
                token_use: 'id',
                given_name: 'A',
                family_name: 'B',
                iss: 'https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_Pool1',
                aud: 'client',
            });

            await authService.authorize('Bearer my-actual-jwt-token');

            expect(mockVerify).toHaveBeenCalledWith('my-actual-jwt-token');
        });
    });

    describe('authorize - error scenarios', () => {
        it('should throw "Authorization Faield" when verify rejects', async () => {
            mockVerify.mockRejectedValueOnce(new Error('Token expired'));

            await expect(authService.authorize('Bearer bad-token')).rejects.toThrow('Authorization Faield');
        });
    });

    describe('getUserPoolId (tested indirectly via authorize return)', () => {
        it('should extract user pool id from the issuer URL', async () => {
            const issuer = 'https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_ABC123';
            mockVerify.mockResolvedValueOnce({
                sub: 's',
                token_use: 'id',
                given_name: 'A',
                family_name: 'B',
                iss: issuer,
                aud: 'c',
            });

            const result = await authService.authorize('Bearer token');

            expect(result.UserPoolId).toBe('ap-south-1_ABC123');
            expect(result.userPoolId).toBe('ap-south-1_ABC123');
        });
    });
});

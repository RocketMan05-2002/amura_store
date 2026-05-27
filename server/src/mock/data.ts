// Seed data for offline mock mode. Shapes mirror what the real storeV1 backend
// returns so the frontend can be developed without an upstream host.

// Raw self-profile, as returned by POST /storeV1/user/me. This endpoint is one
// of the documented exceptions to the { message, body } envelope — it returns
// the raw object from api/user/service.getUserDetails(). The frontend's
// normalizeUserMe() adapter maps these fields to the header + tenant card.
export const mockUserMe = {
    UserId: '11111111-1111-1111-1111-111111111111',
    UserName: 'tejesh.diviti',
    FirstName: 'Tejesh',
    LastName: 'diviti',
    EmailId: 'apps@amura.ai',
    TenantId: 'amura',
    TenantName: 'Amura',
    Service: 'basic_user',
    Role: 'basic_user',
    Roles: ['basic_user'],
};

// POST /storeV1/offerings/list → body items remapped to this dropdown shape.
// Seeded with the company's real programs so offering-driven screens have data.
export const mockOfferings = [
    { offeringId: '00000000-0000-0000-0000-0000000000d1', offeringName: 'DRP', description: 'Diabetes Reversal Program' },
    { offeringId: '00000000-0000-0000-0000-0000000000a1', offeringName: 'Alpha', description: 'Alpha wellness program' },
    { offeringId: '00000000-0000-0000-0000-000000000h1c', offeringName: 'HIC', description: 'Health Improvement Care' },
    { offeringId: '00000000-0000-0000-0000-000000000h3c', offeringName: 'HEC', description: 'Health Enhancement Care' },
];

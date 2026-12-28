export const makeHttp200Response = () => ({ status: 200, data: {} });

export const makeHttp200Response2 = () => ({ status: 200, data: [] });

export const mockEstablishmentId = 'est-1';

export const makePublishedFetchCompetitions = () => ({ status: 'published' as const, sportCode: 'futbol' });

export const makeHttp201Id = () => ({ status: 201, data: { id: 'c1' } });

export const makeCompetitionInput = () => ({
  name: 'Copa',
  sportId: 'sport-1',
  modality: 'teams' as const,
  registrationFeeMinor: 50000,
  currency: 'COP' as const,
});

export const mockFetchRegistrations = 'c1';

export const makeRegistrationsInput = () => ({ limit: 100 });

export const makeConfirmedStatus = () => ({ status: 200, data: { status: 'confirmed' as const } });

export const mockUpdateRegistrationStatus = 'r1';

export const mockUpdateRegistrationStatus2 = 'confirmed';

export const makeConfirmedStatus2 = () => ({ status: 201, data: { status: 'confirmed' as const } });

export const makeHttp201Id2 = () => ({ status: 201, data: { id: 'm1' } });

export const makeRegisterMatchResult = () => ({
  homeScore: 2,
  awayScore: 1,
  homeGames: 6,
  awayGames: 4,
});

export const makeHttp200Rows = () => ({ status: 200, data: { rows: [] } });

export const makeCalendarInput = () => ({
  from: '2027-01-01T00:00:00.000Z',
  to: '2027-01-31T00:00:00.000Z',
});

export const makeHttp201Id3 = () => ({ status: 201, data: { id: 'block-1' } });

export const mockCreateScheduleBlock = 'm1';

export const makeScheduleBlockInput = () => ({
  establishmentId: 'est-2',
  spaceId: 'space-9',
  startsAt: '2027-03-05T10:00:00.000Z',
  endsAt: '2027-03-05T11:30:00.000Z',
});

export const makeHttp204Response = () => ({ status: 204 });

export const mockBlockId = 'block-1';

export const makeConflict = () => ({
  spaceId: 'space-9',
  startsAt: '2027-03-05T10:00:00.000Z',
  endsAt: '2027-03-05T11:30:00.000Z',
  occupiedBy: 'booking' as const,
  occupyingBookingId: 'bk-1',
  occupyingMatchId: null,
  occupyingStartsAt: '2027-03-05T10:30:00.000Z',
  occupyingEndsAt: '2027-03-05T11:00:00.000Z',
  occupyingPublicCode: 'BK1',
});

export const mockCode = 'SCHEDULE_CONFLICT';

export const makeScheduleBlockInput2 = () => ({
  establishmentId: 'est-1',
  spaceId: 'space-9',
  startsAt: '2027-03-05T10:00:00.000Z',
  endsAt: '2027-03-05T11:30:00.000Z',
});

export const mockFetchPlayerCompetitions = 'padel';

export const mockFetchPlayerCompetition = 'comp/1';

export const mockFetchTeamJoinRequests = 'team/1';

export const mockFetchTeamJoinRequests2 = 'approved';

export const makeHttp201Response = () => ({ status: 201, data: {} });

export const mockCompId = 'comp-1';

export const makeTeamInput = () => ({ name: 'Los Tigres', visibility: 'private' as const });

export const mockJoinTeam = 'team-1';

export const mockResolveTeamJoinRequest = 'req-1';

export const makePendingStatus = () => ({
    status: 201,
    data: {
      paymentId: 'p1',
      reference: 'evt_1',
      status: 'pending' as const,
      amountMinor: '50000',
      currency: 'COP' as const,
      checkout: {
        sessionId: 'sess-1',
        checkoutScriptUrl: 'https://checkout.davipay.test/checkout.js',
        testMode: true,
      },
    },
  });

export const mockRegId = 'reg-1';

export const mockFetchCompetition = 'c/1';

export const makePublishedUpdateCompetition = () => ({ status: 'published' as const });

export const makeScheduledFetchMatches = () => ({ groupId: 'g1', status: 'scheduled' as const });

export const makeMatchInput = () => ({
  homeRegistrationId: 'r1',
  awayRegistrationId: 'r2',
  scheduledAt: '2026-12-20T15:00:00.000Z',
});

export const mockUpdateScheduleBlock = 'b/1';

export const makeScheduleBlockInput3 = () => ({
  startsAt: '2026-12-20T15:00:00.000Z',
});

export const makeCheckout = () => ({
  sessionId: 'sess-1',
  checkoutScriptUrl: 'https://checkout.davipay.test/checkout.js',
  testMode: true,
});

export const mockPaymentId = 'p1';

export const mockReference = 'evt_1';

export const makeCheckout2 = () => ({ sessionId: 's' });

export const mockCheckoutScriptUrl = 'javascript:alert(1)';

export const makeRegistrationAlreadyPaidError = () => ({
  status: 409,
  data: { statusCode: 409, code: 'REGISTRATION_ALREADY_PAID' as const, message: 'Pagada.' },
});

export const mockEmail = 'first@example.test';

export const mockPassword = 'password';

export const mockEmail2 = 'second@example.test';

export const makeConfirmedSendReply = () => ({ status: 201, data: { id: 'r-1', status: 'confirmed' as const } });

export const sampleData = {
  c1Id: 'c1',
  r1Id: 'r1',
  transfer: 'transfer',
  m1Id: 'm1',
  message: 'La franja está ocupada.',
  rejected: 'rejected',
  status: 'pending',
  amountMinor: '50000',
  currency: 'COP',
  reg1: 'reg/1',
} as const;

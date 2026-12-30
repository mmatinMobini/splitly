import { calculateSplit } from '../../domain/finance';
import type {
  Currency,
  ExpenseShare,
  Group,
  SplitInput,
} from '../../domain/models';
import type {
  DbExpense,
  DbGroupMember,
  DbSettlement,
  MockDb,
  MockUser,
} from './types';

const DEMO_PASSWORD = 'splitly123';

const users: MockUser[] = [
  {
    id: 'u-alex',
    email: 'alex@splitly.demo',
    password: DEMO_PASSWORD,
    displayName: 'Alex Morgan',
  },
  {
    id: 'u-sam',
    email: 'sam@splitly.demo',
    password: DEMO_PASSWORD,
    displayName: 'Sam Rivera',
  },
  {
    id: 'u-jordan',
    email: 'jordan@splitly.demo',
    password: DEMO_PASSWORD,
    displayName: 'Jordan Lee',
  },
  {
    id: 'u-priya',
    email: 'priya@splitly.demo',
    password: DEMO_PASSWORD,
    displayName: 'Priya Shah',
  },
  {
    id: 'u-mia',
    email: 'mia@splitly.demo',
    password: DEMO_PASSWORD,
    displayName: 'Mia Chen',
  },
];

function member(
  groupId: string,
  userId: string,
  role: DbGroupMember['role'],
  joinSeq: number,
  joinedAt: string,
): DbGroupMember {
  return { groupId, userId, role, joinSeq, joinedAt };
}

function makeShares(
  amountMinor: number,
  split: SplitInput,
  groupMembers: DbGroupMember[],
): ExpenseShare[] {
  const result = calculateSplit(
    amountMinor,
    split,
    groupMembers.map((m) => ({ userId: m.userId, joinSeq: m.joinSeq })),
  );
  if (!result.ok) {
    throw new Error(`Invalid seed split: ${result.error}`);
  }
  return result.shares;
}

interface ExpenseSeed {
  id: string;
  groupId: string;
  description: string;
  amountMinor: number;
  expenseDate: string;
  payerId: string;
  createdBy: string;
  timestamp: string;
  split: SplitInput;
  members: DbGroupMember[];
}

function makeExpense(seed: ExpenseSeed): DbExpense {
  return {
    id: seed.id,
    groupId: seed.groupId,
    description: seed.description,
    amountMinor: seed.amountMinor,
    expenseDate: seed.expenseDate,
    payerId: seed.payerId,
    splitMethod: seed.split.method,
    createdBy: seed.createdBy,
    createdAt: seed.timestamp,
    updatedAt: seed.timestamp,
    deletedAt: null,
    deletedBy: null,
    version: 1,
    clientRequestId: null,
    shares: makeShares(seed.amountMinor, seed.split, seed.members),
  };
}

function makeSettlement(seed: Omit<DbSettlement, 'clientRequestId'>): DbSettlement {
  return { ...seed, clientRequestId: null };
}

export const DEMO_ACCOUNTS = [
  { name: 'Alex Morgan', email: 'alex@splitly.demo', role: 'Demo member · 3 groups' },
  { name: 'Sam Rivera', email: 'sam@splitly.demo', role: 'Has a payment to confirm' },
  { name: 'Priya Shah', email: 'priya@splitly.demo', role: 'Toman group owner' },
] as const;

export const DEMO_PASSWORD_HINT = DEMO_PASSWORD;

export function createSeedDb(): MockDb {
  const groups: Group[] = [
    {
      id: 'g-lisbon',
      name: 'Lisbon Trip',
      currency: 'EUR' satisfies Currency,
      ownerId: 'u-alex',
      createdAt: '2026-12-10T09:00:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z',
    },
    {
      id: 'g-apartment',
      name: 'Apartment 4B',
      currency: 'USD' satisfies Currency,
      ownerId: 'u-sam',
      createdAt: '2026-11-28T18:00:00.000Z',
      updatedAt: '2026-11-28T18:00:00.000Z',
    },
    {
      id: 'g-birthday',
      name: "Priya's Birthday Dinner",
      currency: 'TOMAN' satisfies Currency,
      ownerId: 'u-priya',
      createdAt: '2026-12-14T12:00:00.000Z',
      updatedAt: '2026-12-14T12:00:00.000Z',
    },
  ];

  const lisbonMembers: DbGroupMember[] = [
    member('g-lisbon', 'u-alex', 'owner', 1, '2026-12-10T09:00:00.000Z'),
    member('g-lisbon', 'u-sam', 'member', 2, '2026-12-10T09:04:00.000Z'),
    member('g-lisbon', 'u-jordan', 'member', 3, '2026-12-11T08:15:00.000Z'),
    member('g-lisbon', 'u-priya', 'member', 4, '2026-12-12T10:30:00.000Z'),
  ];

  const apartmentMembers: DbGroupMember[] = [
    member('g-apartment', 'u-sam', 'owner', 1, '2026-11-28T18:00:00.000Z'),
    member('g-apartment', 'u-alex', 'member', 2, '2026-11-28T18:05:00.000Z'),
    member('g-apartment', 'u-jordan', 'member', 3, '2026-11-29T09:10:00.000Z'),
  ];

  const birthdayMembers: DbGroupMember[] = [
    member('g-birthday', 'u-priya', 'owner', 1, '2026-12-14T12:00:00.000Z'),
    member('g-birthday', 'u-alex', 'member', 2, '2026-12-14T12:04:00.000Z'),
    member('g-birthday', 'u-mia', 'member', 3, '2026-12-14T12:08:00.000Z'),
  ];

  const groupMembers = [...lisbonMembers, ...apartmentMembers, ...birthdayMembers];

  const expenses: DbExpense[] = [
    makeExpense({
      id: 'e-lisbon-stay',
      groupId: 'g-lisbon',
      description: 'Casa do Bairro · 3 nights',
      amountMinor: 72000,
      expenseDate: '2026-12-18',
      payerId: 'u-alex',
      createdBy: 'u-alex',
      timestamp: '2026-12-18T15:10:00.000Z',
      split: {
        method: 'equal',
        userIds: ['u-alex', 'u-sam', 'u-jordan', 'u-priya'],
      },
      members: lisbonMembers,
    }),
    makeExpense({
      id: 'e-lisbon-dinner',
      groupId: 'g-lisbon',
      description: 'Welcome dinner at Time Out',
      amountMinor: 9640,
      expenseDate: '2026-12-18',
      payerId: 'u-sam',
      createdBy: 'u-sam',
      timestamp: '2026-12-18T21:40:00.000Z',
      split: {
        method: 'equal',
        userIds: ['u-alex', 'u-sam', 'u-jordan', 'u-priya'],
      },
      members: lisbonMembers,
    }),
    makeExpense({
      id: 'e-lisbon-trams',
      groupId: 'g-lisbon',
      description: 'Tram 28 tickets',
      amountMinor: 1800,
      expenseDate: '2026-12-19',
      payerId: 'u-jordan',
      createdBy: 'u-jordan',
      timestamp: '2026-12-19T11:05:00.000Z',
      split: {
        method: 'exact',
        allocations: [
          { userId: 'u-alex', amountMinor: 450 },
          { userId: 'u-sam', amountMinor: 450 },
          { userId: 'u-jordan', amountMinor: 450 },
          { userId: 'u-priya', amountMinor: 450 },
        ],
      },
      members: lisbonMembers,
    }),
    makeExpense({
      id: 'e-lisbon-cafe',
      groupId: 'g-lisbon',
      description: 'Pastéis & coffee in Belém',
      amountMinor: 1270,
      expenseDate: '2026-12-20',
      payerId: 'u-priya',
      createdBy: 'u-priya',
      timestamp: '2026-12-20T10:25:00.000Z',
      split: {
        method: 'equal',
        userIds: ['u-alex', 'u-sam', 'u-priya'],
      },
      members: lisbonMembers,
    }),
    makeExpense({
      id: 'e-apt-rent',
      groupId: 'g-apartment',
      description: 'December rent',
      amountMinor: 240000,
      expenseDate: '2026-12-01',
      payerId: 'u-sam',
      createdBy: 'u-sam',
      timestamp: '2026-12-01T09:00:00.000Z',
      split: {
        method: 'equal',
        userIds: ['u-sam', 'u-alex', 'u-jordan'],
      },
      members: apartmentMembers,
    }),
    makeExpense({
      id: 'e-apt-internet',
      groupId: 'g-apartment',
      description: 'Fiber internet',
      amountMinor: 6000,
      expenseDate: '2026-12-05',
      payerId: 'u-alex',
      createdBy: 'u-alex',
      timestamp: '2026-12-05T14:20:00.000Z',
      split: {
        method: 'equal',
        userIds: ['u-sam', 'u-alex', 'u-jordan'],
      },
      members: apartmentMembers,
    }),
    makeExpense({
      id: 'e-apt-groceries',
      groupId: 'g-apartment',
      description: 'Whole Foods run',
      amountMinor: 14237,
      expenseDate: '2026-12-08',
      payerId: 'u-jordan',
      createdBy: 'u-jordan',
      timestamp: '2026-12-08T19:30:00.000Z',
      split: {
        method: 'exact',
        allocations: [
          { userId: 'u-sam', amountMinor: 5210 },
          { userId: 'u-alex', amountMinor: 4517 },
          { userId: 'u-jordan', amountMinor: 4510 },
        ],
      },
      members: apartmentMembers,
    }),
    makeExpense({
      id: 'e-bday-dinner',
      groupId: 'g-birthday',
      description: 'Cafe dinner',
      amountMinor: 4850000,
      expenseDate: '2026-12-14',
      payerId: 'u-priya',
      createdBy: 'u-priya',
      timestamp: '2026-12-14T20:45:00.000Z',
      split: {
        method: 'equal',
        userIds: ['u-priya', 'u-alex', 'u-mia'],
      },
      members: birthdayMembers,
    }),
    makeExpense({
      id: 'e-bday-taxi',
      groupId: 'g-birthday',
      description: 'Taxi home',
      amountMinor: 320000,
      expenseDate: '2026-12-14',
      payerId: 'u-alex',
      createdBy: 'u-alex',
      timestamp: '2026-12-14T23:05:00.000Z',
      split: {
        method: 'exact',
        allocations: [
          { userId: 'u-priya', amountMinor: 100000 },
          { userId: 'u-alex', amountMinor: 120000 },
          { userId: 'u-mia', amountMinor: 100000 },
        ],
      },
      members: birthdayMembers,
    }),
  ];

  const settlements: DbSettlement[] = [
    makeSettlement({
      id: 's-lisbon-sam-alex',
      groupId: 'g-lisbon',
      fromUserId: 'u-sam',
      toUserId: 'u-alex',
      amountMinor: 5000,
      status: 'confirmed',
      createdBy: 'u-sam',
      resolvedBy: 'u-alex',
      createdAt: '2026-12-21T09:15:00.000Z',
      updatedAt: '2026-12-21T10:02:00.000Z',
      resolvedAt: '2026-12-21T10:02:00.000Z',
    }),
    makeSettlement({
      id: 's-lisbon-jordan-alex',
      groupId: 'g-lisbon',
      fromUserId: 'u-jordan',
      toUserId: 'u-alex',
      amountMinor: 8000,
      status: 'pending',
      createdBy: 'u-jordan',
      resolvedBy: null,
      createdAt: '2026-12-29T17:30:00.000Z',
      updatedAt: '2026-12-29T17:30:00.000Z',
      resolvedAt: null,
    }),
    makeSettlement({
      id: 's-apt-alex-sam',
      groupId: 'g-apartment',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 40000,
      status: 'pending',
      createdBy: 'u-alex',
      resolvedBy: null,
      createdAt: '2026-12-28T12:10:00.000Z',
      updatedAt: '2026-12-28T12:10:00.000Z',
      resolvedAt: null,
    }),
  ];

  return {
    version: 1,
    users,
    groups,
    groupMembers,
    invitations: [],
    expenses,
    settlements,
  };
}

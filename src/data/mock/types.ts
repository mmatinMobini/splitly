import type {
  Expense,
  Group,
  GroupMember,
  Invitation,
  Settlement,
} from '../../domain/models';

export interface MockUser {
  id: string;
  email: string;
  password: string;
  displayName: string;
}

export interface DbGroupMember {
  groupId: string;
  userId: string;
  role: GroupMember['role'];
  joinSeq: number;
  joinedAt: string;
}

export interface DbExpense extends Expense {
  clientRequestId: string | null;
}

export interface DbSettlement extends Settlement {
  clientRequestId: string | null;
}

export interface DbInvitation extends Invitation {
  /** Mock-only: in the real backend only a hash is stored. */
  token: string;
}

export interface MockDb {
  version: 1;
  users: MockUser[];
  groups: Group[];
  groupMembers: DbGroupMember[];
  invitations: DbInvitation[];
  expenses: DbExpense[];
  settlements: DbSettlement[];
}

export const MOCK_DB_KEY = 'splitly.mock.db.v1';
export const MOCK_SESSION_KEY = 'splitly.mock.session.v1';

export function emptyDb(): MockDb {
  return {
    version: 1,
    users: [],
    groups: [],
    groupMembers: [],
    invitations: [],
    expenses: [],
    settlements: [],
  };
}

export type { Expense, Group, Invitation, Settlement };

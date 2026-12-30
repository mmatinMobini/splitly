export const queryKeys = {
  groups: ['groups'] as const,
  group: (groupId: string) => ['group', groupId] as const,
  invitations: (groupId: string) => ['invitations', groupId] as const,
};

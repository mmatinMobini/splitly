import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { repository } from '../data';
import { queryKeys } from './queryKeys';

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title ? `${title} · Splitly` : 'Splitly — Split expenses with friends';
  }, [title]);
}

export function useGroupsQuery() {
  return useQuery({
    queryKey: queryKeys.groups,
    queryFn: () => repository.listGroupSnapshots(),
  });
}

export function useGroupQuery(groupId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.group(groupId ?? 'missing'),
    queryFn: () => repository.getGroupSnapshot(groupId ?? ''),
    enabled: Boolean(groupId),
  });
}

export function useInvitationsQuery(groupId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.invitations(groupId ?? 'missing'),
    queryFn: () => repository.listInvitations(groupId ?? ''),
    enabled: Boolean(groupId) && enabled,
  });
}

/**
 * Subscribes to group-scoped invalidation signals. Signals carry no trusted financial
 * data; every signal simply marks the relevant server state stale and triggers a refetch.
 * Duplicate signals are harmless because invalidation is idempotent.
 */
export function useGroupLiveSync(groupIds: string[]): void {
  const queryClient = useQueryClient();
  const key = [...new Set(groupIds)].sort().join('|');

  useEffect(() => {
    const ids = key.length > 0 ? key.split('|') : [];
    if (ids.length === 0) return undefined;

    return repository.subscribeToGroupInvalidations(ids, (groupId) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.invitations(groupId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups });
    });
  }, [key, queryClient]);
}

export function useInvalidateGroup(): (groupId: string) => Promise<void> {
  const queryClient = useQueryClient();
  return async (groupId: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations(groupId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.groups }),
    ]);
  };
}

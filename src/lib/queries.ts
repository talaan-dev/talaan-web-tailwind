import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@/api'

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: api.me })
export const useGroups = () => useQuery({ queryKey: ['groups'], queryFn: () => api.groups() })
export const useCluster = () => useQuery({ queryKey: ['cluster'], queryFn: api.cluster, retry: false, refetchInterval: 10_000 })
export const useTimeline = () => useQuery({ queryKey: ['timeline'], queryFn: api.timeline })
export const useEvents = () => useQuery({ queryKey: ['events'], queryFn: api.events })
export const useHistory = (dn: string | null) =>
  useQuery({ queryKey: ['history', dn], queryFn: () => api.history(dn!), enabled: !!dn })
/** Everyone, now (seq null) or as of a past sequence number. */
export const usePeople = (seq: number | null = null) =>
  useQuery({
    queryKey: ['search', seq ?? 'now'],
    queryFn: () => api.search(seq == null ? {} : { asOf: seq }),
    placeholderData: keepPreviousData, // the org keeps its shape while the scrubber fetches
  })

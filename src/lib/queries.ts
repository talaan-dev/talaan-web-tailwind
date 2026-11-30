import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@/api'

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: ({ signal }) => api.me(signal) })
export const useGroups = () => useQuery({ queryKey: ['groups'], queryFn: ({ signal }) => api.groups({}, signal) })
export const useCluster = () => useQuery({ queryKey: ['cluster'], queryFn: ({ signal }) => api.cluster(signal), retry: false, refetchInterval: 10_000 })
export const useTimeline = () => useQuery({ queryKey: ['timeline'], queryFn: ({ signal }) => api.timeline(signal) })
export const useEvents = () => useQuery({ queryKey: ['events'], queryFn: ({ signal }) => api.events(signal) })
export const useHistory = (dn: string | null) =>
  useQuery({ queryKey: ['history', dn], queryFn: ({ signal }) => api.history(dn!, signal), enabled: !!dn })
/** Everyone, now (seq null) or as of a past sequence number. */
export const usePeople = (seq: number | null = null) =>
  useQuery({
    queryKey: ['search', seq ?? 'now'],
    queryFn: ({ signal }) => api.search(seq == null ? {} : { asOf: seq }, signal),
    placeholderData: keepPreviousData, // the org keeps its shape while the scrubber fetches
  })

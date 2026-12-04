import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@/api'

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: ({ signal }) => api.me(signal) })
export const useGroups = () => useQuery({ queryKey: ['groups'], queryFn: ({ signal }) => api.groups({}, signal) })
export const useCluster = (paused = false) =>
  useQuery({
    queryKey: ['cluster'],
    queryFn: ({ signal }) => api.cluster(signal),
    retry: false,
    // Paused means no refetch at all: not on the timer, on focus or on reconnect (Carl).
    refetchInterval: paused ? false : 10_000,
    refetchOnWindowFocus: !paused,
    refetchOnReconnect: !paused,
  })
export const useTimeline = () => useQuery({ queryKey: ['timeline'], queryFn: ({ signal }) => api.timeline(signal) })
/** The change feed (/ui/api/events) is for directory managers and the configured admin only
 *  (can.admin); the server refuses everyone else, so we don't even ask. */
export const useCanReadFeed = () => useMe().data?.can.admin === true
export const useEvents = () => {
  const enabled = useCanReadFeed()
  return useQuery({ queryKey: ['events'], queryFn: ({ signal }) => api.events(signal), enabled })
}
export const useHistory = (dn: string | null) =>
  useQuery({ queryKey: ['history', dn], queryFn: ({ signal }) => api.history(dn!, signal), enabled: !!dn })
/** Everyone, now (seq null) or as of a past sequence number. */
export const usePeople = (seq: number | null = null) =>
  useQuery({
    queryKey: ['search', seq ?? 'now'],
    queryFn: ({ signal }) => api.search(seq == null ? {} : { asOf: seq }, signal),
    placeholderData: keepPreviousData, // the org keeps its shape while the scrubber fetches
  })

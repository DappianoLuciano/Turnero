import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

export type Business = components['schemas']['CurrentBusinessResponse'];
export type BusinessInput = components['schemas']['UpdateBusinessRequest'];

const businessKey = ['business', 'current'] as const;

/** The business of the current session (its time zone drives every date shown in the panel). */
export function useBusiness() {
  return useQuery({
    queryKey: businessKey,
    queryFn: () => unwrap(api.GET('/api/businesses/current')),
    staleTime: 5 * 60_000,
  });
}

/** Name and contact details shown to customers (owner only). */
export function useUpdateBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BusinessInput) => unwrap(api.PUT('/api/businesses/current', { body: input })),
    onSuccess: (business) => queryClient.setQueryData(businessKey, business),
  });
}

/** Google Maps search for an address (opens the app on a phone). */
export const mapsLink = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export const instagramLink = (handle: string) => `https://www.instagram.com/${encodeURIComponent(handle)}/`;

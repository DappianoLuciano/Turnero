import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

type CustomerDto = components['schemas']['CustomerResponse'];
type CustomerPageDto = components['schemas']['CustomerPage'];
type AppointmentDto = components['schemas']['AppointmentResponse'];

/** Customer with numeric visit count (the generated types allow `number | string`). */
export type Customer = Omit<CustomerDto, 'visits'> & { visits: number };

/** A past or upcoming appointment of a customer, newest first. */
export type CustomerAppointment = Omit<AppointmentDto, 'price'> & { price: number };

/** Page with numeric fields (the generated types allow `number | string`). */
export interface CustomerPage {
  items: Customer[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CustomerInput {
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
}

export interface CustomerFilters {
  search: string;
  includeArchived: boolean;
  /** Only customers whose last visit was more than this many days ago and have nothing booked. */
  inactiveDays?: number | null;
  page: number;
}

export const PAGE_SIZE = 25;

const customersKey = ['customers'] as const;

const toCustomer = (dto: CustomerDto): Customer => ({ ...dto, visits: Number(dto.visits) });

const toPage = (dto: CustomerPageDto): CustomerPage => ({
  items: dto.items.map(toCustomer),
  total: Number(dto.total),
  page: Number(dto.page),
  pageSize: Number(dto.pageSize),
});

export function useCustomers({ search, includeArchived, inactiveDays, page }: CustomerFilters) {
  return useQuery({
    queryKey: [...customersKey, { search, includeArchived, inactiveDays, page }],
    queryFn: async () =>
      toPage(
        await unwrap(
          api.GET('/api/customers', {
            params: {
              query: {
                search: search || undefined,
                includeArchived,
                inactiveDays: inactiveDays ?? undefined,
                page,
                pageSize: PAGE_SIZE,
              },
            },
          }),
        ),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: [...customersKey, 'detail', id],
    queryFn: async () =>
      toCustomer(await unwrap(api.GET('/api/customers/{id}', { params: { path: { id } } }))),
  });
}

export function useCustomerAppointments(customerId: string) {
  return useQuery({
    queryKey: [...customersKey, 'detail', customerId, 'appointments'],
    queryFn: async (): Promise<CustomerAppointment[]> =>
      (
        await unwrap(
          api.GET('/api/customers/{customerId}/appointments', { params: { path: { customerId } } }),
        )
      ).map((a) => ({ ...a, price: Number(a.price) })),
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerInput) => unwrap(api.POST('/api/customers', { body: input })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersKey }),
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.DELETE('/api/customers/{id}', { params: { path: { id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersKey }),
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: CustomerInput & { id: string; isArchived: boolean }) =>
      unwrap(api.PUT('/api/customers/{id}', { params: { path: { id } }, body: input })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersKey }),
  });
}

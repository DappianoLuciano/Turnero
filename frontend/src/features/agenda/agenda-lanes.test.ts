import { describe, expect, it } from 'vitest';
import type { Appointment } from './agenda-api';
import { layOutLanes } from './agenda-lanes';

const at = (id: string, start: number, end: number, status: Appointment['status'] = 'Scheduled') => ({
  appointment: { id, status } as Appointment,
  start,
  end,
});

const lanes = (items: ReturnType<typeof at>[]) =>
  Object.fromEntries(layOutLanes(items).map((l) => [l.appointment.id, `${l.lane}/${l.lanes}`]));

describe('agenda lanes', () => {
  it('keeps appointments that do not overlap full width', () => {
    expect(lanes([at('a', 600, 630), at('b', 630, 660)])).toEqual({ a: '0/1', b: '0/1' });
  });

  it('puts a cancelled appointment beside the booking that overlaps it, the active one first', () => {
    expect(lanes([at('x', 930, 960, 'Cancelled'), at('y', 915, 960)])).toEqual({ y: '0/2', x: '1/2' });
  });

  it('reuses a lane once it is free within the same group', () => {
    expect(lanes([at('a', 600, 690), at('b', 600, 630), at('c', 630, 660), at('d', 700, 730)])).toEqual({
      a: '0/2',
      b: '1/2',
      c: '1/2',
      d: '0/1',
    });
  });
});

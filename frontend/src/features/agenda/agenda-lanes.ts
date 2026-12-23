import type { Appointment } from './agenda-api';

export interface Placed {
  appointment: Appointment;
  start: number;
  end: number;
}

export interface Laid extends Placed {
  lane: number;
  lanes: number;
}

const isActive = (a: Appointment) => a.status === 'Scheduled' || a.status === 'Completed';

/**
 * Appointments of one column that overlap (typically a cancelled one and the booking that took its time) go side
 * by side instead of on top of each other. Active ones take the left lanes.
 */
export function layOutLanes(items: Placed[]): Laid[] {
  const sorted = [...items].sort(
    (a, b) =>
      a.start - b.start || Number(isActive(b.appointment)) - Number(isActive(a.appointment)) || b.end - a.end,
  );
  const result: Laid[] = [];
  let cluster: Laid[] = [];
  let clusterEnd = -1;
  const close = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) result.push({ ...c, lanes });
    cluster = [];
  };
  for (const item of sorted) {
    if (item.start >= clusterEnd) close();
    const laneEnds = new Map<number, number>();
    for (const c of cluster) laneEnds.set(c.lane, Math.max(laneEnds.get(c.lane) ?? 0, c.end));
    let lane = 0;
    while ((laneEnds.get(lane) ?? -1) > item.start) lane++;
    cluster.push({ ...item, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  close();
  return result;
}

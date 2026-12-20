using Api.Modules.Appointments.Contracts;
using Api.Modules.Appointments.Domain;
using Api.Shared.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Api.Modules.Appointments.Features;

internal sealed class CustomerVisits(AppDbContext db) : ICustomerVisits
{
    public async Task<IReadOnlyList<CustomerVisitStats>> GetStatsAsync(
        IReadOnlyCollection<Guid> customerIds, DateTimeOffset now, CancellationToken cancellationToken = default)
    {
        if (customerIds.Count == 0)
        {
            return [];
        }

        return await db.Set<Appointment>().AsNoTracking()
            .Where(a => customerIds.Contains(a.CustomerId))
            .GroupBy(a => a.CustomerId)
            .Select(g => new CustomerVisitStats(
                g.Key,
                g.Where(a => a.Status == AppointmentStatus.Completed).Max(a => (DateTimeOffset?)a.StartsAt),
                g.Count(a => a.Status == AppointmentStatus.Completed),
                g.Where(a => a.Status == AppointmentStatus.Scheduled && a.StartsAt >= now)
                    .Min(a => (DateTimeOffset?)a.StartsAt)))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Guid>> GetLapsedAsync(
        DateTimeOffset lastVisitBefore, DateTimeOffset now, CancellationToken cancellationToken = default) =>
        await db.Set<Appointment>().AsNoTracking()
            .GroupBy(a => a.CustomerId)
            .Where(g => g.Any(a => a.Status == AppointmentStatus.Completed)
                && g.Where(a => a.Status == AppointmentStatus.Completed).Max(a => a.StartsAt) < lastVisitBefore
                && !g.Any(a => a.Status == AppointmentStatus.Scheduled && a.StartsAt >= now))
            .Select(g => g.Key)
            .ToListAsync(cancellationToken);
}

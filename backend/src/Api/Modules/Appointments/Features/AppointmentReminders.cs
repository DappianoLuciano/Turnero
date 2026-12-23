using Api.Modules.Appointments.Contracts;
using Api.Modules.Appointments.Domain;
using Api.Shared.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Api.Modules.Appointments.Features;

internal sealed class AppointmentReminders(AppDbContext db) : IAppointmentReminders
{
    internal static readonly TimeSpan DayBeforeFrom = TimeSpan.FromHours(24);
    internal static readonly TimeSpan DayBeforeUntil = TimeSpan.FromHours(3);
    internal static readonly TimeSpan SoonFrom = TimeSpan.FromHours(2);

    public async Task<IReadOnlyList<DueReminder>> GetDueAsync(
        DateTimeOffset now, CancellationToken cancellationToken = default)
    {
        var dayBeforeStart = now + DayBeforeUntil;
        var dayBeforeEnd = now + DayBeforeFrom;
        var soonEnd = now + SoonFrom;

        var dayBefore = await db.Set<Appointment>().AsNoTracking()
            .Where(a => a.Status == AppointmentStatus.Scheduled && a.DayBeforeReminderAt == null
                && a.StartsAt > dayBeforeStart && a.StartsAt <= dayBeforeEnd
                && a.CreatedAt <= a.StartsAt - DayBeforeFrom)
            .Select(a => new DueReminder(a.Id, ReminderKind.DayBefore, a.CustomerId, a.ProfessionalId, a.ServiceId, a.StartsAt))
            .ToListAsync(cancellationToken);

        var soon = await db.Set<Appointment>().AsNoTracking()
            .Where(a => a.Status == AppointmentStatus.Scheduled && a.SoonReminderAt == null
                && a.StartsAt > now && a.StartsAt <= soonEnd
                && a.CreatedAt <= a.StartsAt - DayBeforeUntil)
            .Select(a => new DueReminder(a.Id, ReminderKind.Soon, a.CustomerId, a.ProfessionalId, a.ServiceId, a.StartsAt))
            .ToListAsync(cancellationToken);

        return [.. dayBefore, .. soon];
    }

    public async Task MarkSentAsync(Guid appointmentId, ReminderKind kind, DateTimeOffset now,
        CancellationToken cancellationToken = default)
    {
        var appointment = await db.Set<Appointment>().SingleOrDefaultAsync(a => a.Id == appointmentId, cancellationToken);
        if (appointment is null)
        {
            return;
        }

        appointment.MarkReminded(kind == ReminderKind.DayBefore, now);
        await db.SaveChangesAsync(cancellationToken);
    }
}

using Api.Modules.Appointments.Contracts;
using Api.Modules.Appointments.Domain;
using Api.Shared.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Api.Modules.Appointments.Features;

internal sealed class AppointmentSelfService(AppDbContext db, TimeProvider clock) : IAppointmentSelfService
{
    public Task<SelfServiceAppointment?> FindAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Set<Appointment>().AsNoTracking()
            .Where(a => a.Id == id)
            .Select(a => new SelfServiceAppointment(a.Id, a.CustomerId, a.ProfessionalId, a.ServiceId, a.StartsAt,
                a.EndsAt, a.Status.ToString(), a.Price, a.Currency))
            .SingleOrDefaultAsync(cancellationToken);

    public async Task<bool> CancelAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var appointment = await db.Set<Appointment>().SingleOrDefaultAsync(a => a.Id == id, cancellationToken);
        if (appointment is not { Status: AppointmentStatus.Scheduled })
        {
            return false;
        }

        appointment.SetStatus(AppointmentStatus.Cancelled, clock.GetUtcNow());
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }
}

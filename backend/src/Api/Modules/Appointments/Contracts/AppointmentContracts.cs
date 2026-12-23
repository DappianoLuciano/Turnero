namespace Api.Modules.Appointments.Contracts;

/// <summary>Public view of an appointment for other modules (for example, to collect payments).</summary>
/// <param name="AcceptsPayments">False for cancelled and no-show appointments.</param>
public sealed record AppointmentSummary(
    Guid Id, Guid CustomerId, DateTimeOffset StartsAt, decimal Price, string Currency, bool AcceptsPayments);

/// <summary>Read access to the appointments of the current tenant. Use this instead of querying <c>appointments</c>.</summary>
public interface IAppointmentLookup
{
    /// <summary>The appointments of the current business that exist among <paramref name="ids"/> (unknown ids are omitted).</summary>
    Task<IReadOnlyList<AppointmentSummary>> GetByIdsAsync(
        IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default);

    /// <summary>
    /// Locks the appointment row (<c>SELECT … FOR UPDATE</c>) until the current transaction ends, so read-then-write
    /// operations on the same appointment (for example, checking the balance before collecting a payment) run one after
    /// the other instead of both reading the same state. Does nothing if the appointment does not exist.
    /// </summary>
    Task LockAsync(Guid appointmentId, CancellationToken cancellationToken = default);

    /// <summary>How many scheduled appointments of the customer start at or after <paramref name="from"/>.</summary>
    Task<int> CountUpcomingAsync(Guid customerId, DateTimeOffset from, CancellationToken cancellationToken = default);
}

/// <summary>Number of appointments in one status.</summary>
public sealed record StatusCount(string Status, int Count);

/// <summary>Completed appointments of one professional or service: how many and how much they were worth.</summary>
public sealed record GroupStats(Guid Id, int Count, decimal Value);

public sealed record AppointmentStats(
    IReadOnlyList<StatusCount> ByStatus,
    decimal CompletedValue,
    IReadOnlyList<GroupStats> ByProfessional,
    IReadOnlyList<GroupStats> ByService);

/// <summary>Aggregates over the appointments of the current tenant (for reports).</summary>
public interface IAppointmentStatistics
{
    /// <summary>Appointments starting in [<paramref name="from"/>, <paramref name="to"/>).</summary>
    Task<AppointmentStats> GetAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken cancellationToken = default);
}

/// <summary>A period of time already taken by an appointment.</summary>
public sealed record OccupiedPeriod(DateTimeOffset Start, DateTimeOffset End);

/// <summary>Which periods of a professional are taken (for availability).</summary>
public interface IAppointmentOccupancy
{
    /// <summary>
    /// Periods of scheduled or completed appointments of the professional that intersect [from, to), optionally
    /// leaving out one appointment (the one being rescheduled must not block its own new time).
    /// </summary>
    Task<IReadOnlyList<OccupiedPeriod>> GetOccupiedAsync(
        Guid professionalId, DateTimeOffset from, DateTimeOffset to, Guid? ignoreAppointmentId = null,
        CancellationToken cancellationToken = default);
}

/// <summary>An appointment that was just booked.</summary>
public sealed record CreatedAppointment(
    Guid Id, Guid CustomerId, DateTimeOffset StartsAt, DateTimeOffset EndsAt, decimal Price, string Currency);

/// <summary>Books appointments on behalf of other modules (public booking).</summary>
public interface IAppointmentCreator
{
    /// <summary>
    /// Books a scheduled appointment. Applies the same rules as the agenda: active professional and service, the
    /// professional performs the service, the customer exists and is not archived. An overlap with another appointment
    /// of the professional throws a 409 <c>AppException</c> (<c>appointment_overlap</c>).
    /// </summary>
    Task<CreatedAppointment> CreateAsync(
        Guid customerId, Guid professionalId, Guid serviceId, DateTimeOffset startsAt,
        CancellationToken cancellationToken = default);
}

/// <summary>How a customer has been coming: last completed visit, how many, and the next booked appointment.</summary>
public sealed record CustomerVisitStats(
    Guid CustomerId, DateTimeOffset? LastVisitAt, int Visits, DateTimeOffset? NextAppointmentAt);

/// <summary>Visit history of customers (customer list, win-back of customers who stopped coming).</summary>
public interface ICustomerVisits
{
    /// <summary>Stats of <paramref name="customerIds"/>; customers without appointments are omitted.</summary>
    Task<IReadOnlyList<CustomerVisitStats>> GetStatsAsync(
        IReadOnlyCollection<Guid> customerIds, DateTimeOffset now, CancellationToken cancellationToken = default);

    /// <summary>
    /// Customers who came at least once, whose last completed visit started before <paramref name="lastVisitBefore"/>
    /// and who have nothing booked from <paramref name="now"/> on.
    /// </summary>
    Task<IReadOnlyList<Guid>> GetLapsedAsync(
        DateTimeOffset lastVisitBefore, DateTimeOffset now, CancellationToken cancellationToken = default);
}

/// <summary>An appointment as its customer sees it when managing it from a link (no login).</summary>
public sealed record SelfServiceAppointment(
    Guid Id, Guid CustomerId, Guid ProfessionalId, Guid ServiceId, DateTimeOffset StartsAt, DateTimeOffset EndsAt,
    string Status, decimal Price, string Currency);

/// <summary>Lets customers see and cancel their own appointment (public booking site, signed link).</summary>
public interface IAppointmentSelfService
{
    Task<SelfServiceAppointment?> FindAsync(Guid id, CancellationToken cancellationToken = default);

    /// <summary>Cancels a scheduled appointment. False when it is not scheduled anymore (or does not exist).</summary>
    Task<bool> CancelAsync(Guid id, CancellationToken cancellationToken = default);
}

public enum ReminderKind
{
    /// <summary>The day before (between 24 and 3 hours ahead).</summary>
    DayBefore,

    /// <summary>A couple of hours before (2 hours ahead or less).</summary>
    Soon,
}

/// <summary>A reminder that should go out now.</summary>
public sealed record DueReminder(
    Guid AppointmentId, ReminderKind Kind, Guid CustomerId, Guid ProfessionalId, Guid ServiceId, DateTimeOffset StartsAt);

/// <summary>Which scheduled appointments of the current tenant need a reminder, and recording that it went out.</summary>
public interface IAppointmentReminders
{
    /// <summary>
    /// Scheduled appointments whose reminder is due at <paramref name="now"/> and was not sent. An appointment
    /// booked too close to its start gets no reminder of that kind (the confirmation is fresh).
    /// </summary>
    Task<IReadOnlyList<DueReminder>> GetDueAsync(DateTimeOffset now, CancellationToken cancellationToken = default);

    Task MarkSentAsync(Guid appointmentId, ReminderKind kind, DateTimeOffset now,
        CancellationToken cancellationToken = default);
}

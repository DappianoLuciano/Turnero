using System.Globalization;
using System.Text;
using Api.Modules.Appointments.Contracts;
using Api.Modules.Businesses.Contracts;
using Api.Modules.Customers.Contracts;
using Api.Modules.Notifications.Contracts;
using Api.Modules.Schedules.Contracts;
using Api.Modules.Services.Contracts;
using Api.Modules.Staff.Contracts;
using Api.Shared.Auth;
using Api.Shared.Errors;
using Api.Shared.Tenancy;
using Api.Shared.Time;
using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Api.Modules.Booking.Features;

// Everything in this file is PUBLIC (no login): responses carry only what a customer needs to book.
// Never add customers, prices of past appointments, notes or anything about other people. The one exception is the
// customer's own booking, behind its signed link (GetManagedBooking).

public sealed record PublicBusinessResponse(
    string Name, string Slug, string TimeZone, string Currency, string? WhatsAppPhone, string? Address, string? Instagram);

public sealed record PublicServiceResponse(Guid Id, string Name, int DurationMinutes, decimal Price, string Currency);

public sealed record PublicProfessionalResponse(Guid Id, string Name, IReadOnlyList<Guid> ServiceIds);

public sealed record PublicCatalogResponse(
    PublicBusinessResponse Business,
    IReadOnlyList<PublicServiceResponse> Services,
    IReadOnlyList<PublicProfessionalResponse> Professionals);

public sealed record PublicSlotResponse(DateTimeOffset StartsAt, int Minutes);

public sealed record PublicAvailabilityResponse(DateOnly Date, bool IsClosed, IReadOnlyList<PublicSlotResponse> Slots);

public sealed record PublicBookingResponse(
    Guid AppointmentId,
    string BusinessName,
    string ServiceName,
    string ProfessionalName,
    string CustomerName,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    decimal Price,
    string Currency,
    string ManageToken);

/// <param name="CanCancel">Scheduled and still far enough ahead (<see cref="BookingRules.CancelHoursBefore"/>).</param>
public sealed record PublicManagedBookingResponse(
    Guid AppointmentId,
    string BusinessName,
    Guid ServiceId,
    string ServiceName,
    string ProfessionalName,
    string CustomerName,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    decimal Price,
    string Currency,
    string Status,
    bool CanCancel);

public sealed record CancelManagedBookingRequest(string Token);

/// <summary>GET /api/public/{slug}/catalog: the business, what it offers and who performs it.</summary>
internal static class GetPublicCatalog
{
    public static void Map(RouteGroupBuilder group) =>
        group.MapGet("/catalog", HandleAsync)
            .WithName("GetPublicCatalog")
            .WithTags("PublicBooking")
            .Produces<PublicCatalogResponse>()
            .ProducesProblem(StatusCodes.Status404NotFound);

    private static async Task<IResult> HandleAsync(
        [FromRoute] string slug, IBusinessDirectory businesses, IServiceCatalog catalog,
        IProfessionalDirectory professionals, CancellationToken cancellationToken)
    {
        _ = slug; // Resolved to the tenant by PublicTenantFilter; declared so it appears in the OpenAPI contract.
        var business = await businesses.GetCurrentAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");
        var allServices = await catalog.ListActiveAsync(cancellationToken);
        var allProfessionals = await professionals.ListActiveAsync(cancellationToken);

        // Only what can actually be booked: services someone performs and professionals who perform something.
        var activeServiceIds = allServices.Select(s => s.Id).ToHashSet();
        var bookable = allProfessionals
            .Select(p => new PublicProfessionalResponse(p.Id, p.Name, p.ServiceIds.Where(activeServiceIds.Contains).ToList()))
            .Where(p => p.ServiceIds.Count > 0)
            .ToList();
        var offered = bookable.SelectMany(p => p.ServiceIds).ToHashSet();

        return TypedResults.Ok(new PublicCatalogResponse(
            new PublicBusinessResponse(business.Name, business.Slug, business.TimeZone, business.Currency,
                business.WhatsAppPhone, business.Address, business.Instagram),
            allServices.Where(s => offered.Contains(s.Id))
                .Select(s => new PublicServiceResponse(s.Id, s.Name, s.DurationMinutes, s.Price, s.Currency)).ToList(),
            bookable));
    }
}

/// <summary>GET /api/public/{slug}/availability?professionalId=&amp;serviceId=&amp;date=: free start times of a day.</summary>
internal static class GetPublicAvailability
{
    public static void Map(RouteGroupBuilder group) =>
        group.MapGet("/availability", HandleAsync)
            .WithName("GetPublicAvailability")
            .WithTags("PublicBooking")
            .Produces<PublicAvailabilityResponse>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

    private static async Task<IResult> HandleAsync(
        [FromRoute] string slug, Guid professionalId, Guid serviceId, DateOnly date, IBusinessDirectory businesses,
        IAvailabilityService availability, TimeProvider clock, CancellationToken cancellationToken)
    {
        _ = slug; // Resolved to the tenant by PublicTenantFilter; declared so it appears in the OpenAPI contract.
        var business = await businesses.GetCurrentAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");
        BookingRules.EnsureBookableDate(date, business.TimeZone, clock);

        var result = await availability.GetAsync(professionalId, serviceId, date, cancellationToken: cancellationToken);
        return TypedResults.Ok(new PublicAvailabilityResponse(
            result.Date, result.IsClosed, result.Slots.Select(s => new PublicSlotResponse(s.StartsAt, s.Minutes)).ToList()));
    }
}

/// <summary>
/// POST /api/public/{slug}/appointments: books a time without an account. The customer is found by phone or created
/// (an existing customer keeps the name the business has). Only a time that availability offers can be booked.
/// The response never reveals data the business has stored about a phone number: it echoes back the name that was
/// typed, so the endpoint cannot be used to find out who a phone belongs to. A phone can hold at most
/// <see cref="BookingRules.MaxUpcomingPerCustomer"/> upcoming appointments, so one person cannot fill an agenda.
/// </summary>
internal static class CreatePublicBooking
{
    public const int PhoneMaxLength = 30;

    public sealed record CreatePublicBookingRequest(
        Guid ProfessionalId, Guid ServiceId, DateTimeOffset StartsAt, string CustomerName, string CustomerPhone);

    internal sealed class Validator : AbstractValidator<CreatePublicBookingRequest>
    {
        public Validator()
        {
            RuleFor(r => r.ProfessionalId).NotEmpty().WithErrorCode("required");
            RuleFor(r => r.ServiceId).NotEmpty().WithErrorCode("required");
            RuleFor(r => r.StartsAt).NotEqual(default(DateTimeOffset)).WithErrorCode("required");
            RuleFor(r => r.CustomerName).NotEmpty().WithErrorCode("required").MaximumLength(120).WithErrorCode("too_long");
            RuleFor(r => r.CustomerPhone).NotEmpty().WithErrorCode("required")
                .MaximumLength(PhoneMaxLength).WithErrorCode("too_long");
        }
    }

    public static void Map(RouteGroupBuilder group) =>
        group.MapPost("/appointments", HandleAsync)
            .WithName("CreatePublicBooking")
            .WithTags("PublicBooking")
            .RequireRateLimiting(PublicRateLimiting.BookingPolicy)
            .Produces<PublicBookingResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

    private static async Task<IResult> HandleAsync(
        [FromRoute] string slug, CreatePublicBookingRequest request, IBusinessDirectory businesses,
        IServiceCatalog catalog, IProfessionalDirectory professionals, IAvailabilityService availability,
        ICustomerRegistry customers, IAppointmentCreator appointments, IAppointmentLookup lookup, IBookingNotifier notifier, SignedLinks links,
        HttpContext httpContext, TimeProvider clock, CancellationToken cancellationToken)
    {
        _ = slug; // Resolved to the tenant by PublicTenantFilter; declared so it appears in the OpenAPI contract.
        var business = await businesses.GetCurrentAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");

        var date = DateOnly.FromDateTime(BusinessTimeZone.ToLocal(request.StartsAt, business.TimeZone).DateTime);
        BookingRules.EnsureBookableDate(date, business.TimeZone, clock);

        // The time must be one the availability offers right now: it is the single source of truth for working
        // hours, closed days and existing appointments.
        var offered = await availability.GetAsync(request.ProfessionalId, request.ServiceId, date, cancellationToken: cancellationToken);
        if (!offered.Slots.Any(s => s.StartsAt == request.StartsAt))
        {
            throw BookingRules.SlotUnavailable();
        }

        var customer = await customers.FindOrCreateByPhoneAsync(request.CustomerName, request.CustomerPhone, cancellationToken);
        if (await lookup.CountUpcomingAsync(customer.Id, clock.GetUtcNow(), cancellationToken)
            >= BookingRules.MaxUpcomingPerCustomer)
        {
            throw AppException.Conflict("too_many_upcoming_appointments",
                "This phone already has the maximum number of upcoming appointments.");
        }

        CreatedAppointment created;
        try
        {
            created = await appointments.CreateAsync(
                customer.Id, request.ProfessionalId, request.ServiceId, request.StartsAt, cancellationToken);
        }
        catch (AppException ex) when (ex.Code == "appointment_overlap")
        {
            // Someone else took the time between the check above and the insert: the database decided.
            throw BookingRules.SlotUnavailable();
        }

        var service = (await catalog.GetByIdsAsync([request.ServiceId], cancellationToken)).Single();
        var professional = (await professionals.GetByIdsAsync([request.ProfessionalId], cancellationToken)).Single();

        // WhatsApp confirmation only once the response went out: by then the transaction is committed (a failed
        // commit turns the response into an error, and nothing is sent).
        var confirmation = new BookingConfirmation(customer.Name, request.CustomerPhone, business.Name, service.Name,
            professional.Name, created.StartsAt, business.TimeZone, created.Price, created.Currency);
        httpContext.Response.OnCompleted(() =>
        {
            if (httpContext.Response.StatusCode == StatusCodes.Status201Created)
            {
                notifier.BookingConfirmed(confirmation);
            }

            return Task.CompletedTask;
        });

        return TypedResults.Created($"/api/public/{business.Slug}/appointments/{created.Id}", new PublicBookingResponse(
            created.Id, business.Name, service.Name, professional.Name, request.CustomerName.Trim(), created.StartsAt,
            created.EndsAt,
            created.Price, created.Currency, links.Sign(SignedLinks.ManageBooking, created.Id)));
    }
}

/// <summary>GET /api/public/{slug}/appointments/{id}?token=: the customer's own booking, from the link they got.</summary>
internal static class GetManagedBooking
{
    public static void Map(RouteGroupBuilder group) =>
        group.MapGet("/appointments/{id:guid}", HandleAsync)
            .WithName("GetManagedBooking")
            .WithTags("PublicBooking")
            .Produces<PublicManagedBookingResponse>()
            .ProducesProblem(StatusCodes.Status404NotFound);

    private static async Task<IResult> HandleAsync(
        [FromRoute] string slug, Guid id, string? token, SignedLinks links, IAppointmentSelfService appointments,
        IBusinessDirectory businesses, IServiceCatalog catalog, IProfessionalDirectory professionals,
        ICustomerDirectory customers, TimeProvider clock, CancellationToken cancellationToken)
    {
        _ = slug;
        var appointment = await ManagedBooking.FindAsync(id, token, links, appointments, cancellationToken);
        var business = await businesses.GetCurrentAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");
        var service = (await catalog.GetByIdsAsync([appointment.ServiceId], cancellationToken)).SingleOrDefault();
        var professional = (await professionals.GetByIdsAsync([appointment.ProfessionalId], cancellationToken))
            .SingleOrDefault();
        var customer = (await customers.GetByIdsAsync([appointment.CustomerId], cancellationToken)).SingleOrDefault();

        return TypedResults.Ok(new PublicManagedBookingResponse(
            appointment.Id, business.Name, appointment.ServiceId, service?.Name ?? string.Empty,
            professional?.Name ?? string.Empty, customer?.Name ?? string.Empty, appointment.StartsAt, appointment.EndsAt,
            appointment.Price, appointment.Currency, appointment.Status,
            ManagedBooking.CanCancel(appointment, clock.GetUtcNow())));
    }
}

/// <summary>
/// GET /api/public/{slug}/appointments/{id}/calendar.ics?token=: the booking as an iCalendar event, with a reminder two
/// hours before and the link to change or cancel it. Served (not built in the browser) because Safari on iPhone only
/// offers "add to calendar" for a <c>text/calendar</c> response (ADR 0019).
/// </summary>
internal static class GetManagedBookingCalendar
{
    private const int ReminderMinutes = 120;
    private static readonly CultureInfo SpanishAr = CultureInfo.GetCultureInfo("es-AR");

    public static void Map(RouteGroupBuilder group) =>
        group.MapGet("/appointments/{id:guid}/calendar.ics", HandleAsync)
            .WithName("GetManagedBookingCalendar")
            .WithTags("PublicBooking")
            .Produces(StatusCodes.Status200OK, contentType: "text/calendar")
            .ProducesProblem(StatusCodes.Status404NotFound);

    private static async Task<IResult> HandleAsync(
        [FromRoute] string slug, Guid id, string? token, HttpContext http, SignedLinks links,
        IAppointmentSelfService appointments, IBusinessDirectory businesses, IServiceCatalog catalog,
        IProfessionalDirectory professionals, TimeProvider clock, CancellationToken cancellationToken)
    {
        var appointment = await ManagedBooking.FindAsync(id, token, links, appointments, cancellationToken);
        var business = await businesses.GetCurrentAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");
        var service = (await catalog.GetByIdsAsync([appointment.ServiceId], cancellationToken)).SingleOrDefault();
        var professional = (await professionals.GetByIdsAsync([appointment.ProfessionalId], cancellationToken))
            .SingleOrDefault();

        var price = appointment.Price % 1 == 0
            ? appointment.Price.ToString("N0", SpanishAr)
            : appointment.Price.ToString("N2", SpanishAr);
        var details = $"Con {professional?.Name} · $ {price}. El pago se hace en el local.";
        if (links.ManageBookingUrl(business.Slug, appointment.Id) is { } manage)
        {
            details += $"\n\nPara cancelar o cambiar el turno: {manage}";
        }

        var ics = ICalendar.Event(
            uid: $"{appointment.Id}@turnero",
            title: $"{service?.Name} en {business.Name}",
            details: details,
            location: business.Address,
            startsAt: appointment.StartsAt,
            endsAt: appointment.EndsAt,
            now: clock.GetUtcNow(),
            reminderMinutes: ReminderMinutes,
            cancelled: appointment.Status == "Cancelled");

        _ = slug;
        http.Response.Headers.ContentDisposition = "inline; filename=\"turno.ics\"";
        http.Response.Headers.CacheControl = "no-store";
        return Results.Bytes(Encoding.UTF8.GetBytes(ics), "text/calendar; charset=utf-8");
    }
}

/// <summary>Minimal RFC 5545 writer: one event, times in UTC (every calendar shows them in its own zone).</summary>
internal static class ICalendar
{
    public static string Event(
        string uid, string title, string details, string? location, DateTimeOffset startsAt, DateTimeOffset endsAt,
        DateTimeOffset now, int reminderMinutes, bool cancelled)
    {
        var lines = new List<string>
        {
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Turnero//Reservas//ES",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            $"UID:{uid}",
            $"DTSTAMP:{Stamp(now)}",
            $"DTSTART:{Stamp(startsAt)}",
            $"DTEND:{Stamp(endsAt)}",
            $"SUMMARY:{Text(title)}",
            $"DESCRIPTION:{Text(details)}",
        };
        if (!string.IsNullOrWhiteSpace(location))
        {
            lines.Add($"LOCATION:{Text(location)}");
        }

        if (cancelled)
        {
            lines.Add("STATUS:CANCELLED");
        }
        else
        {
            lines.AddRange(
            [
                "BEGIN:VALARM",
                "ACTION:DISPLAY",
                $"DESCRIPTION:{Text(title)}",
                $"TRIGGER:-PT{reminderMinutes}M",
                "END:VALARM",
            ]);
        }

        lines.AddRange(["END:VEVENT", "END:VCALENDAR"]);
        return string.Join("\r\n", lines.Select(Fold)) + "\r\n";
    }

    private static string Stamp(DateTimeOffset instant) =>
        instant.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);

    /// <summary>Backslash, semicolon and comma escaped; line breaks written as \n.</summary>
    private static string Text(string value) =>
        value.Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace(";", "\\;", StringComparison.Ordinal)
            .Replace(",", "\\,", StringComparison.Ordinal)
            .Replace("\r\n", "\\n", StringComparison.Ordinal)
            .Replace("\n", "\\n", StringComparison.Ordinal);

    /// <summary>Lines longer than 75 bytes continue on the next line, starting with a space.</summary>
    private static string Fold(string line)
    {
        var bytes = Encoding.UTF8.GetByteCount(line);
        if (bytes <= 75)
        {
            return line;
        }

        var builder = new StringBuilder();
        var count = 0;
        foreach (var rune in line.EnumerateRunes())
        {
            var size = rune.Utf8SequenceLength;
            if (count + size > (builder.Length == 0 ? 75 : 74) && count > 0)
            {
                builder.Append("\r\n ");
                count = 0;
            }

            builder.Append(rune.ToString());
            count += size;
        }

        return builder.ToString();
    }
}

/// <summary>POST /api/public/{slug}/appointments/{id}/cancel: the customer cancels from their link.</summary>
internal static class CancelManagedBooking
{
    internal sealed class Validator : AbstractValidator<CancelManagedBookingRequest>
    {
        public Validator() => RuleFor(r => r.Token).NotEmpty().WithErrorCode("required").MaximumLength(64);
    }

    public static void Map(RouteGroupBuilder group) =>
        group.MapPost("/appointments/{id:guid}/cancel", HandleAsync)
            .WithName("CancelManagedBooking")
            .WithTags("PublicBooking")
            .RequireRateLimiting(PublicRateLimiting.BookingPolicy)
            .Produces(StatusCodes.Status204NoContent)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

    private static async Task<IResult> HandleAsync(
        [FromRoute] string slug, Guid id, CancelManagedBookingRequest request, SignedLinks links,
        IAppointmentSelfService appointments, TimeProvider clock, CancellationToken cancellationToken)
    {
        _ = slug;
        var appointment = await ManagedBooking.FindAsync(id, request.Token, links, appointments, cancellationToken);
        if (!ManagedBooking.CanCancel(appointment, clock.GetUtcNow()) || !await appointments.CancelAsync(id, cancellationToken))
        {
            throw AppException.Conflict("cannot_cancel",
                "This appointment can no longer be cancelled online.");
        }

        return TypedResults.NoContent();
    }
}

internal static class ManagedBooking
{
    /// <summary>A wrong token looks exactly like a missing appointment.</summary>
    public static async Task<SelfServiceAppointment> FindAsync(
        Guid id, string? token, SignedLinks links, IAppointmentSelfService appointments,
        CancellationToken cancellationToken)
    {
        var found = links.Verify(SignedLinks.ManageBooking, id, token)
            ? await appointments.FindAsync(id, cancellationToken)
            : null;
        return found ?? throw AppException.NotFound("appointment_not_found", "Appointment not found.");
    }

    public static bool CanCancel(SelfServiceAppointment appointment, DateTimeOffset now) =>
        appointment.Status == "Scheduled"
        && appointment.StartsAt - now >= TimeSpan.FromHours(BookingRules.CancelHoursBefore);
}

internal static class BookingRules
{
    /// <summary>How far ahead a customer can book.</summary>
    public const int MaxDaysAhead = 90;

    /// <summary>Upcoming (scheduled) appointments one phone can hold through the public site.</summary>
    public const int MaxUpcomingPerCustomer = 3;
    /// <summary>Customers can cancel or change their booking online up to this many hours before it starts.</summary>
    public const int CancelHoursBefore = 2;


    public static void EnsureBookableDate(DateOnly date, string timeZone, TimeProvider clock)
    {
        var today = DateOnly.FromDateTime(BusinessTimeZone.ToLocal(clock.GetUtcNow(), timeZone).DateTime);
        if (date < today || date.DayNumber - today.DayNumber > MaxDaysAhead)
        {
            throw new AppException(StatusCodes.Status400BadRequest, "date_out_of_range",
                "That date cannot be booked.");
        }
    }

    public static AppException SlotUnavailable() =>
        AppException.Conflict("slot_unavailable", "That time is no longer available.");
}

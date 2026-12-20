using System.Globalization;
using Api.Modules.Appointments.Contracts;
using Api.Modules.Businesses.Contracts;
using Api.Modules.Customers.Contracts;
using Api.Modules.Services.Contracts;
using Api.Modules.Staff.Contracts;
using Api.Shared.Auth;
using Api.Shared.Tenancy;
using Api.Shared.Time;
using Microsoft.Extensions.Options;

namespace Api.Modules.Notifications.Features;

/// <summary>Section <c>Reminders</c>: automatic WhatsApp reminders of scheduled appointments (ADR 0016).</summary>
public sealed class RemindersOptions
{
    public const string Section = "Reminders";

    public bool Enabled { get; set; } = true;

    /// <summary>How often due reminders are looked for.</summary>
    public int IntervalMinutes { get; set; } = 5;

    /// <summary>Public site (e.g. https://turnero-demo.vercel.app): reminders link to "cancel or change". Empty: no link.</summary>
    public string PublicUrl { get; set; } = string.Empty;
}

/// <summary>One reminder, ready to go.</summary>
internal sealed record ReminderMessage(
    ReminderKind Kind, string CustomerName, string BusinessName, string ServiceName, string ProfessionalName,
    DateTimeOffset StartsAt, string TimeZone, string? ManageUrl)
{
    private static readonly CultureInfo SpanishAr = CultureInfo.GetCultureInfo("es-AR");

    public string FirstName =>
        CustomerName.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? CustomerName;

    /// <summary>"mañana jueves 10 de diciembre a las 10:00" / "hoy a las 10:00".</summary>
    public string When
    {
        get
        {
            var local = BusinessTimeZone.ToLocal(StartsAt, TimeZone);
            var time = local.ToString("HH:mm", SpanishAr);
            return Kind == ReminderKind.Soon
                ? $"hoy a las {time}"
                : $"mañana {local.ToString("dddd d 'de' MMMM", SpanishAr)} a las {time}";
        }
    }

    public string What => $"{ServiceName} con {ProfessionalName}";

    public string Text =>
        (Kind == ReminderKind.Soon
            ? $"¡Hola {FirstName}! Te esperamos {When} en *{BusinessName}* ({What}) 💈"
            : $"¡Hola {FirstName}! Te recordamos tu turno en *{BusinessName}*: {When} ({What}) 💈")
        + (ManageUrl is null ? string.Empty : $"\n\nSi no podés venir, cancelalo o cambialo acá: {ManageUrl}");

    public IReadOnlyList<string> TemplateParameters => [FirstName, BusinessName, When, What, ManageUrl ?? string.Empty];
}

/// <summary>Delivers a reminder. Swapped in tests.</summary>
internal interface IReminderSender
{
    Task SendAsync(string phone, ReminderMessage message, CancellationToken cancellationToken);
}

internal sealed class WhatsAppReminderSender(
    WhatsAppClient client, IOptionsMonitor<WhatsAppOptions> options, ILogger<WhatsAppReminderSender> logger)
    : IReminderSender
{
    public async Task SendAsync(string phone, ReminderMessage message, CancellationToken cancellationToken)
    {
        var settings = options.CurrentValue;
        var to = WhatsAppPhone.Normalize(phone, settings);
        if (to is null)
        {
            logger.LogInformation("Reminder skipped: the customer's phone is not a valid number.");
            return;
        }

        if (!settings.IsConfigured)
        {
            logger.LogInformation("WhatsApp disabled. Would send reminder to {To}:\n{Text}",
                NotificationWorker.Mask(to), message.Text);
            return;
        }

        await client.SendAsync(to, message.Text, settings.ReminderTemplateName, message.TemplateParameters, settings,
            cancellationToken);
        logger.LogInformation("WhatsApp reminder sent to {To}.", NotificationWorker.Mask(to));
    }
}

/// <summary>
/// One pass over every business: sends the reminders that are due and records them, so each goes out once. A failed
/// send is logged and also recorded (no retries every few minutes to the same person).
/// </summary>
internal sealed class ReminderRunner(
    IBusinessRegistry registry, TenantScope scope, IBusinessDirectory businesses, IAppointmentReminders reminders,
    ICustomerDirectory customers, IServiceCatalog catalog, IProfessionalDirectory professionals, SignedLinks links,
    IReminderSender sender, IOptionsMonitor<RemindersOptions> options, ILogger<ReminderRunner> logger)
{
    public async Task<int> RunOnceAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        var sent = 0;
        foreach (var businessId in await registry.ListIdsAsync(cancellationToken))
        {
            sent += await scope.RunAsync(businessId, null, ct => RunForBusinessAsync(now, ct), cancellationToken);
        }

        return sent;
    }

    private async Task<int> RunForBusinessAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        var due = await reminders.GetDueAsync(now, cancellationToken);
        if (due.Count == 0)
        {
            return 0;
        }

        var business = await businesses.GetCurrentAsync(cancellationToken);
        if (business is null)
        {
            return 0;
        }

        var customerById = (await customers.GetByIdsAsync([.. due.Select(d => d.CustomerId).Distinct()], cancellationToken))
            .ToDictionary(c => c.Id);
        var serviceNames = (await catalog.GetByIdsAsync([.. due.Select(d => d.ServiceId).Distinct()], cancellationToken))
            .ToDictionary(s => s.Id, s => s.Name);
        var professionalNames = (await professionals.GetByIdsAsync(
                [.. due.Select(d => d.ProfessionalId).Distinct()], cancellationToken))
            .ToDictionary(p => p.Id, p => p.Name);
        var publicUrl = options.CurrentValue.PublicUrl.TrimEnd('/');

        foreach (var reminder in due)
        {
            if (customerById.GetValueOrDefault(reminder.CustomerId) is { Phone: { } phone } customer)
            {
                var message = new ReminderMessage(reminder.Kind, customer.Name, business.Name,
                    serviceNames.GetValueOrDefault(reminder.ServiceId, string.Empty),
                    professionalNames.GetValueOrDefault(reminder.ProfessionalId, string.Empty),
                    reminder.StartsAt, business.TimeZone,
                    publicUrl.Length > 0 ? publicUrl + links.ManageBookingPath(business.Slug, reminder.AppointmentId) : null);
                try
                {
                    await sender.SendAsync(phone, message, cancellationToken);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogWarning(ex, "WhatsApp reminder failed.");
                }
            }

            await reminders.MarkSentAsync(reminder.AppointmentId, reminder.Kind, now, cancellationToken);
        }

        return due.Count;
    }
}

/// <summary>Runs <see cref="ReminderRunner"/> every few minutes while the API is up.</summary>
internal sealed class ReminderWorker(
    IServiceScopeFactory scopes, IOptionsMonitor<RemindersOptions> options, TimeProvider clock,
    ILogger<ReminderWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.CurrentValue.Enabled)
        {
            return;
        }

        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(Math.Max(1, options.CurrentValue.IntervalMinutes)));
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var runner = scope.ServiceProvider.GetRequiredService<ReminderRunner>();
                var count = await runner.RunOnceAsync(clock.GetUtcNow(), stoppingToken);
                if (count > 0)
                {
                    logger.LogInformation("{Count} reminder(s) processed.", count);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "Reminder pass failed.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}

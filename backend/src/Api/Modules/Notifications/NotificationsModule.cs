using Api.Modules.Notifications.Contracts;
using Api.Modules.Notifications.Features;

namespace Api.Modules.Notifications;

/// <summary>
/// Messages to customers (WhatsApp Cloud API). Owns no tables and no endpoints: other modules call
/// <see cref="IBookingNotifier"/>, which queues, and a background worker sends (ADR 0014). Reminders of
/// scheduled appointments go out from <see cref="ReminderWorker"/> (ADR 0016).
/// </summary>
internal static class NotificationsModule
{
    public static IServiceCollection AddNotificationsModule(this IServiceCollection services)
    {
        services.AddOptions<WhatsAppOptions>().BindConfiguration(WhatsAppOptions.Section);
        services.AddSingleton<NotificationQueue>();
        services.AddSingleton<IBookingNotifier>(sp => sp.GetRequiredService<NotificationQueue>());
        services.AddHostedService<NotificationWorker>();
        services.AddOptions<RemindersOptions>().BindConfiguration(RemindersOptions.Section);
        services.AddScoped<IReminderSender, WhatsAppReminderSender>();
        services.AddScoped<ReminderRunner>();
        services.AddHostedService<ReminderWorker>();
        services.AddHttpClient<WhatsAppClient>(http =>
        {
            http.BaseAddress = new Uri(WhatsAppClient.BaseAddress);
            http.Timeout = TimeSpan.FromSeconds(15);
        });
        return services;
    }
}

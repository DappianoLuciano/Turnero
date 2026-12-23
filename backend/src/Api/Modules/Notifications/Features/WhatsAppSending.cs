using System.Net.Http.Headers;
using System.Text.Json;
using System.Threading.Channels;
using Api.Modules.Notifications.Contracts;
using Microsoft.Extensions.Options;

namespace Api.Modules.Notifications.Features;

/// <summary>
/// In-memory queue between the request and the sender. A message waiting here is lost if the API stops; a
/// persistent outbox would fix that when notifications become critical (reminders, payments).
/// </summary>
internal sealed class NotificationQueue(ILogger<NotificationQueue> logger) : IBookingNotifier
{
    private readonly Channel<BookingConfirmation> _channel = Channel.CreateBounded<BookingConfirmation>(
        new BoundedChannelOptions(1_000) { FullMode = BoundedChannelFullMode.DropWrite, SingleReader = true });

    public ChannelReader<BookingConfirmation> Reader => _channel.Reader;

    public void BookingConfirmed(BookingConfirmation confirmation)
    {
        if (!_channel.Writer.TryWrite(confirmation))
        {
            logger.LogWarning("Notification queue full: booking confirmation dropped.");
        }
    }
}

/// <summary>Sends the queued confirmations one by one. Errors are logged and never retried.</summary>
internal sealed class NotificationWorker(
    NotificationQueue queue, IServiceScopeFactory scopes, IOptionsMonitor<WhatsAppOptions> options,
    ILogger<NotificationWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var confirmation in queue.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                await SendAsync(confirmation, stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "WhatsApp booking confirmation failed.");
            }
        }
    }

    private async Task SendAsync(BookingConfirmation confirmation, CancellationToken cancellationToken)
    {
        var settings = options.CurrentValue;
        var to = WhatsAppPhone.Normalize(confirmation.CustomerPhone, settings);
        if (to is null)
        {
            logger.LogInformation("WhatsApp confirmation skipped: the customer's phone is not a valid number.");
            return;
        }

        if (!settings.IsConfigured)
        {
            logger.LogInformation("WhatsApp disabled. Would send to {To}:\n{Text}", Mask(to), BookingMessage.Text(confirmation));
            return;
        }

        await using var scope = scopes.CreateAsyncScope();
        var client = scope.ServiceProvider.GetRequiredService<WhatsAppClient>();
        await client.SendBookingConfirmationAsync(to, confirmation, settings, cancellationToken);
        logger.LogInformation("WhatsApp booking confirmation sent to {To}.", Mask(to));
    }

    /// <summary>Logs never carry the full phone number.</summary>
    internal static string Mask(string phone) => phone.Length <= 4 ? "****" : $"…{phone[^4..]}";
}

/// <summary>WhatsApp Cloud API: POST /{version}/{phone-number-id}/messages.</summary>
internal sealed class WhatsAppClient(HttpClient http)
{
    public const string BaseAddress = "https://graph.facebook.com/";

    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };

    public Task SendBookingConfirmationAsync(
        string to, BookingConfirmation confirmation, WhatsAppOptions settings, CancellationToken cancellationToken) =>
        SendAsync(to, BookingMessage.Text(confirmation), settings.TemplateName,
            BookingMessage.TemplateParameters(confirmation), settings, cancellationToken);

    /// <summary>A template message when <paramref name="templateName"/> is set, otherwise free text.</summary>
    public async Task SendAsync(string to, string text, string templateName, IReadOnlyList<string> templateParameters,
        WhatsAppOptions settings, CancellationToken cancellationToken)
    {
        object body = templateName.Length > 0
            ? new TemplateMessage(Product, to, "template", new Template(
                templateName,
                new Language(settings.TemplateLanguage),
                [new Component("body", [.. templateParameters.Select(p => new Parameter("text", p))])]))
            : new TextMessage(Product, to, "text", new Text(text, PreviewUrl: false));

        using var request = new HttpRequestMessage(HttpMethod.Post, $"{settings.ApiVersion}/{settings.PhoneNumberId}/messages")
        {
            Content = JsonContent.Create(body, body.GetType(), options: Json),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.AccessToken);

        using var response = await http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            // Meta explains the problem in the body (never contains the token).
            var detail = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new HttpRequestException($"WhatsApp API {(int)response.StatusCode}: {detail}");
        }
    }

    private const string Product = "whatsapp";

    // Serialized in snake_case: messaging_product, preview_url, ...
    private sealed record TextMessage(string MessagingProduct, string To, string Type, Text Text);

    private sealed record Text(string Body, bool PreviewUrl);

    private sealed record TemplateMessage(string MessagingProduct, string To, string Type, Template Template);

    private sealed record Template(string Name, Language Language, IReadOnlyList<Component> Components);

    private sealed record Language(string Code);

    private sealed record Component(string Type, IReadOnlyList<Parameter> Parameters);

    private sealed record Parameter(string Type, string Text);
}

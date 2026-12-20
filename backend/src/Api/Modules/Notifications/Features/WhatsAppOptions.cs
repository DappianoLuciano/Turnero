namespace Api.Modules.Notifications.Features;

/// <summary>
/// WhatsApp Cloud API (Meta). Section <c>WhatsApp</c>; in .env: <c>WhatsApp__Enabled</c>, <c>WhatsApp__PhoneNumberId</c>,
/// <c>WhatsApp__AccessToken</c>, ... Disabled by default: messages are only logged.
/// </summary>
public sealed class WhatsAppOptions
{
    public const string Section = "WhatsApp";

    public bool Enabled { get; set; }

    /// <summary>Graph API version, e.g. <c>v23.0</c>.</summary>
    public string ApiVersion { get; set; } = "v23.0";

    /// <summary>"Phone number ID" of the sender (Meta for Developers → WhatsApp → API Setup).</summary>
    public string PhoneNumberId { get; set; } = string.Empty;

    /// <summary>Access token (temporary or of a system user). Never committed.</summary>
    public string AccessToken { get; set; } = string.Empty;

    /// <summary>
    /// Approved template to use. Empty: a free text message, which WhatsApp only delivers when the customer wrote
    /// to the sender number in the last 24 hours (enough for a demo). The template receives five body
    /// parameters: name, business, date and time, service with professional, price.
    /// </summary>
    public string TemplateName { get; set; } = string.Empty;

    public string TemplateLanguage { get; set; } = "es_AR";

    /// <summary>
    /// Approved template for reminders (they start the conversation, so outside a demo they need one). Five body
    /// parameters: name, business, date and time, service with professional, link to cancel or change. Empty: text.
    /// </summary>
    public string ReminderTemplateName { get; set; } = string.Empty;

    /// <summary>Country code added to local numbers (Argentina: 54).</summary>
    public string DefaultCountryCode { get; set; } = "54";

    /// <summary>
    /// Argentine mobiles are written 54 9 + area + number. Some sender setups (Meta's test number and its
    /// allowed list) expect them without the 9; turn this on if Meta answers "Recipient phone number not in
    /// allowed list" (error 131030).
    /// </summary>
    public bool DropArgentineMobileNine { get; set; }

    public bool IsConfigured => Enabled && PhoneNumberId.Length > 0 && AccessToken.Length > 0;
}

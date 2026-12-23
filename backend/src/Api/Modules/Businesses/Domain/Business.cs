using System.Text.RegularExpressions;
using Api.Shared.Monetary;
using Api.Shared.Persistence;
using Api.Shared.Time;

namespace Api.Modules.Businesses.Domain;

/// <summary>The tenant. Its <see cref="Id"/> is the <c>business_id</c> of every business table.</summary>
public sealed partial class Business : ITenantRoot
{
    public const int NameMaxLength = 120;
    public const int SlugMaxLength = 63;
    public const int AddressMaxLength = 200;

    private Business()
    {
    }

    public Guid Id { get; private set; }
    public string Name { get; private set; } = string.Empty;

    /// <summary>Public identifier for the booking site (/r/{slug} or {slug}.domain).</summary>
    public string Slug { get; private set; } = string.Empty;

    /// <summary>IANA time zone used for every local-time conversion of this business.</summary>
    public string TimeZone { get; private set; } = BusinessTimeZone.Default;

    public string Currency { get; private set; } = Money.DefaultCurrency;

    /// <summary>WhatsApp of the business, digits with an optional leading +. Shown to customers to get in touch.</summary>
    public string? WhatsAppPhone { get; private set; }

    /// <summary>Street address, free text (customers get a map link to it).</summary>
    public string? Address { get; private set; }

    /// <summary>Instagram username, without @.</summary>
    public string? Instagram { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public static Business Create(string name, string slug, DateTimeOffset now, string? timeZone = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (!IsValidSlug(slug))
        {
            throw new ArgumentException("Invalid slug.", nameof(slug));
        }

        var zone = timeZone ?? BusinessTimeZone.Default;
        if (!BusinessTimeZone.IsValid(zone))
        {
            throw new ArgumentException("Unknown time zone.", nameof(timeZone));
        }

        return new Business
        {
            Id = Guid.CreateVersion7(),
            Name = name.Trim(),
            Slug = slug,
            TimeZone = zone,
            Currency = Money.DefaultCurrency,
            CreatedAt = BusinessTimeZone.EnsureUtc(now),
        };
    }

    /// <summary>Name and contact details the business edits itself. Blank values are stored as null.</summary>
    public void UpdateProfile(string name, string? whatsAppPhone, string? address, string? instagram)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        Name = name.Trim();
        WhatsAppPhone = NormalizePhone(whatsAppPhone);
        Address = string.IsNullOrWhiteSpace(address) ? null : address.Trim();
        Instagram = NormalizeInstagram(instagram);
    }

    /// <summary>Strips spaces, dashes, dots and parentheses; null when blank.</summary>
    public static string? NormalizePhone(string? phone) =>
        string.IsNullOrWhiteSpace(phone) ? null : PhoneSeparators().Replace(phone, string.Empty);

    public static bool IsValidPhone(string? phone) => NormalizePhone(phone) is not { } p || PhoneShape().IsMatch(p);

    /// <summary>"@panny.barber", "instagram.com/panny.barber/" and "panny.barber" are all "panny.barber".</summary>
    public static string? NormalizeInstagram(string? instagram)
    {
        if (string.IsNullOrWhiteSpace(instagram))
        {
            return null;
        }

        var value = instagram.Trim().TrimEnd('/');
        var slash = value.LastIndexOf('/');
        return (slash >= 0 ? value[(slash + 1)..] : value).TrimStart('@');
    }

    public static bool IsValidInstagram(string? instagram) =>
        NormalizeInstagram(instagram) is not { } i || InstagramShape().IsMatch(i);

    /// <summary>Lowercase letters, digits and inner hyphens; valid as a DNS label (subdomain-ready).</summary>
    public static bool IsValidSlug(string? slug) =>
        slug is { Length: > 0 and <= SlugMaxLength } && SlugRegex().IsMatch(slug);

    [GeneratedRegex("^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$")]
    private static partial Regex SlugRegex();

    [GeneratedRegex(@"[\s\-\.\(\)]")]
    private static partial Regex PhoneSeparators();

    [GeneratedRegex(@"^\+?[0-9]{6,15}$")]
    private static partial Regex PhoneShape();

    [GeneratedRegex(@"^[A-Za-z0-9._]{1,30}$")]
    private static partial Regex InstagramShape();
}

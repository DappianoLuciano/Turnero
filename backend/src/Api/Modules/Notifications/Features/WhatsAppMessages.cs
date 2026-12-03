using System.Globalization;
using Api.Modules.Notifications.Contracts;
using Api.Shared.Time;

namespace Api.Modules.Notifications.Features;

/// <summary>Phone numbers as WhatsApp expects them: country code + number, digits only (E.164 without "+").</summary>
internal static class WhatsAppPhone
{
    private const string Argentina = "54";

    /// <summary>
    /// "11 5555-1234", "011 15 5555-1234", "+54 9 11 5555 1234" → "5491155551234". Null when it cannot be a
    /// phone number. Argentine numbers are taken as mobiles (WhatsApp lives on mobiles).
    /// </summary>
    public static string? Normalize(string phone, WhatsAppOptions options)
    {
        var digits = new string(phone.Where(char.IsAsciiDigit).ToArray());
        if (digits.StartsWith("00", StringComparison.Ordinal))
        {
            digits = digits[2..];
        }
        else if (!phone.TrimStart().StartsWith('+'))
        {
            // Local number: drop the trunk 0 and add the default country code.
            digits = options.DefaultCountryCode + digits.TrimStart('0');
        }

        if (digits.StartsWith(Argentina, StringComparison.Ordinal))
        {
            digits = Argentine(digits[Argentina.Length..], options.DropArgentineMobileNine);
        }

        return digits.Length is >= 8 and <= 15 ? digits : null;
    }

    private static string Argentine(string national, bool dropMobileNine)
    {
        if (national.StartsWith('9'))
        {
            national = national[1..];
        }

        // Area code (2 to 4 digits) + "15" + number is the local way to write a mobile: the 15 goes away.
        if (national.Length == 12)
        {
            foreach (var areaLength in new[] { 2, 3, 4 })
            {
                if (national.AsSpan(areaLength, 2).SequenceEqual("15"))
                {
                    national = national.Remove(areaLength, 2);
                    break;
                }
            }
        }

        return Argentina + (dropMobileNine ? string.Empty : "9") + national;
    }
}

/// <summary>Texts of the booking confirmation (Spanish, rioplatense).</summary>
internal static class BookingMessage
{
    private static readonly CultureInfo SpanishAr = CultureInfo.GetCultureInfo("es-AR");

    /// <summary>"Jueves 4 de diciembre, 10:00" in the business's time zone.</summary>
    public static string When(BookingConfirmation booking)
    {
        var local = BusinessTimeZone.ToLocal(booking.StartsAt, booking.TimeZone);
        var text = local.ToString("dddd d 'de' MMMM, HH:mm", SpanishAr);
        return char.ToUpper(text[0], SpanishAr) + text[1..];
    }

    /// <summary>"$ 14.000" (cents only when there are any); other currencies keep their code.</summary>
    public static string Price(BookingConfirmation booking)
    {
        var amount = booking.Price.ToString(booking.Price % 1 == 0 ? "N0" : "N2", SpanishAr);
        return booking.Currency == "ARS" ? $"$ {amount}" : $"{booking.Currency} {amount}";
    }

    public static string FirstName(BookingConfirmation booking) =>
        booking.CustomerName.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? booking.CustomerName;

    public static string What(BookingConfirmation booking) => $"{booking.ServiceName} con {booking.ProfessionalName}";

    /// <summary>Free text version (no template).</summary>
    public static string Text(BookingConfirmation booking) =>
        $"""
        ¡Hola {FirstName(booking)}! Tu turno en *{booking.BusinessName}* quedó confirmado ✂️

        📅 {When(booking)}
        💈 {What(booking)}
        💵 {Price(booking)}

        El pago se hace en el local. ¡Te esperamos!
        """;

    /// <summary>Body parameters of the approved template, in order {{1}}..{{5}}.</summary>
    public static IReadOnlyList<string> TemplateParameters(BookingConfirmation booking) =>
        [FirstName(booking), booking.BusinessName, When(booking), What(booking), Price(booking)];
}

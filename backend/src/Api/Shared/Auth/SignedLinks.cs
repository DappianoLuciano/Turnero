using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace Api.Shared.Auth;

/// <summary>
/// Unguessable tokens for links sent to people without an account (manage my booking). The token is an HMAC of the
/// purpose and the id with the JWT signing key, so nothing is stored and any link can be rebuilt (reminders).
/// Rotating <c>Jwt:SigningKey</c> invalidates every link.
/// </summary>
public sealed class SignedLinks(IOptions<JwtOptions> options)
{
    /// <summary>Purpose of the "manage my booking" link: /r/{slug}/turno/{id}?t={token}.</summary>
    public const string ManageBooking = "manage-booking";

    private const int TokenBytes = 16;

    /// <summary>Path of the page where a customer sees, cancels or changes their booking (frontend route).</summary>
    public string ManageBookingPath(string slug, Guid appointmentId) =>
        $"/r/{slug}/turno/{appointmentId}?t={Sign(ManageBooking, appointmentId)}";

    public string Sign(string purpose, Guid id) => Base64Url(Mac(purpose, id));

    public bool Verify(string purpose, Guid id, string? token)
    {
        if (string.IsNullOrEmpty(token) || token.Length > 64)
        {
            return false;
        }

        byte[] given;
        try
        {
            given = Convert.FromBase64String(FromBase64Url(token));
        }
        catch (FormatException)
        {
            return false;
        }

        return CryptographicOperations.FixedTimeEquals(given, Mac(purpose, id));
    }

    private byte[] Mac(string purpose, Guid id)
    {
        var key = Encoding.UTF8.GetBytes(options.Value.SigningKey);
        var data = Encoding.UTF8.GetBytes($"{purpose}:{id:N}");
        return HMACSHA256.HashData(key, data)[..TokenBytes];
    }

    private static string Base64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static string FromBase64Url(string token)
    {
        var base64 = token.Replace('-', '+').Replace('_', '/');
        return base64.PadRight(base64.Length + ((4 - (base64.Length % 4)) % 4), '=');
    }
}

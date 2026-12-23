namespace Api.Modules.Notifications.Contracts;

/// <summary>What a customer needs to know about a booking they just made.</summary>
public sealed record BookingConfirmation(
    string CustomerName,
    string CustomerPhone,
    string BusinessName,
    string ServiceName,
    string ProfessionalName,
    DateTimeOffset StartsAt,
    string TimeZone,
    decimal Price,
    string Currency);

/// <summary>
/// Tells customers about their bookings (WhatsApp). Queues the message and returns at once: sending happens
/// in the background and a failure never affects the booking.
/// </summary>
public interface IBookingNotifier
{
    void BookingConfirmed(BookingConfirmation confirmation);
}

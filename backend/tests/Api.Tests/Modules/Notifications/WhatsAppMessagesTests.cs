using Api.Modules.Notifications.Contracts;
using Api.Modules.Notifications.Features;

namespace Api.Tests.Modules.Notifications;

public sealed class WhatsAppMessagesTests
{
    private static readonly WhatsAppOptions Defaults = new();

    [Theory]
    [InlineData("11 5555-1234", "5491155551234")]
    [InlineData("011 15 5555-1234", "5491155551234")]
    [InlineData("11 15 5555 1234", "5491155551234")]
    [InlineData("+54 9 11 5555 1234", "5491155551234")]
    [InlineData("+54 11 5555 1234", "5491155551234")]
    [InlineData("0054 9 351 555 1234", "5493515551234")]
    [InlineData("0351 15 555-1234", "5493515551234")]
    [InlineData("+1 (415) 555-0100", "14155550100")]
    public void Normalizes_phones_to_the_international_format_WhatsApp_expects(string phone, string expected) =>
        WhatsAppPhone.Normalize(phone, Defaults).ShouldBe(expected);

    [Fact]
    public void Can_drop_the_mobile_nine_for_senders_that_expect_it_that_way() =>
        WhatsAppPhone.Normalize("11 5555-1234", new WhatsAppOptions { DropArgentineMobileNine = true })
            .ShouldBe("541155551234");

    [Theory]
    [InlineData("")]
    [InlineData("123")]
    [InlineData("sin número")]
    public void Rejects_what_cannot_be_a_phone(string phone) =>
        WhatsAppPhone.Normalize(phone, Defaults).ShouldBeNull();

    [Fact]
    public void The_confirmation_shows_local_time_price_and_who_in_spanish()
    {
        // 13:00Z on a Thursday is 10:00 in Buenos Aires (UTC-3).
        var booking = new BookingConfirmation("Ana Pérez", "11 5555-1234", "Panny Barber", "Corte", "Agustín",
            new DateTimeOffset(2026, 12, 10, 13, 0, 0, TimeSpan.Zero), "America/Argentina/Buenos_Aires", 14000m, "ARS");

        var text = BookingMessage.Text(booking);

        text.ShouldStartWith("¡Hola Ana! Tu turno en *Panny Barber* quedó confirmado");
        text.ShouldContain("Jueves 10 de diciembre, 10:00");
        text.ShouldContain("Corte con Agustín");
        text.ShouldContain("$ 14.000");
        BookingMessage.TemplateParameters(booking)
            .ShouldBe(["Ana", "Panny Barber", "Jueves 10 de diciembre, 10:00", "Corte con Agustín", "$ 14.000"]);
    }

    [Fact]
    public void Prices_with_cents_and_other_currencies_keep_their_detail()
    {
        var booking = new BookingConfirmation("Ana", "1", "B", "S", "P", DateTimeOffset.UtcNow,
            "America/Argentina/Buenos_Aires", 8500.5m, "USD");

        BookingMessage.Price(booking).ShouldBe("USD 8.500,50");
    }

    [Fact]
    public void Logs_only_show_the_last_digits_of_a_phone() =>
        NotificationWorker.Mask("5491155551234").ShouldBe("…1234");
}

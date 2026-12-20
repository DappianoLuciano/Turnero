using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Api.Modules.Notifications.Features;
using Api.Tests.Infrastructure;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Api.Tests.Modules.Notifications;

[Collection(PostgresCollection.Name)]
[Trait("Category", "Integration")]
public sealed class ReminderRunnerTests(PostgresFixture db) : IAsyncLifetime
{
    private readonly ConcurrentBag<(string Phone, ReminderMessage Message)> _sent = [];
    private TwoTenants _t = null!;
    private Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> _app = null!;
    private HttpClient _client = null!;
    private string _token = null!;
    private string _business = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _t = await TwoTenants.CreateAsync(db);
        _app = db.Api.WithWebHostBuilder(b => b.ConfigureTestServices(services =>
            services.AddScoped<IReminderSender>(_ => new CapturingSender(_sent))));
        _client = _app.CreateClient(new() { BaseAddress = new Uri("https://localhost") });
        _token = await TokenAsync(_t.A.OwnerEmail);
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/businesses/current");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        _business = (await (await _client.SendAsync(request, Ct)).Content.ReadFromJsonAsync<JsonElement>(Ct))
            .GetProperty("name").GetString()!;
    }

    public async ValueTask DisposeAsync()
    {
        _client.Dispose();
        await _app.DisposeAsync();
    }

    [Fact]
    public async Task Sends_the_day_before_and_the_soon_reminder_once_each_with_the_manage_link()
    {
        var customer = await CreateAsync("/api/customers", new { name = "Ana Pérez", phone = "11 5555-1234" });
        var service = await CreateAsync("/api/services", new { name = "Corte", durationMinutes = 30, price = 8500m });
        var professional = await CreateAsync("/api/professionals", new { name = "Lucas", serviceIds = new[] { service } });
        var startsAt = new DateTimeOffset(DateTimeOffset.UtcNow.AddDays(3).UtcDateTime.Date.AddHours(13), TimeSpan.Zero);
        var appointment = await CreateAsync("/api/appointments",
            new { customerId = customer, professionalId = professional, serviceId = service, startsAt });

        // Nothing is due three days ahead.
        (await RunAsync(DateTimeOffset.UtcNow)).ShouldBe(0);

        // 20 hours before: the day-before reminder, once.
        (await RunAsync(startsAt.AddHours(-20))).ShouldBe(1);
        (await RunAsync(startsAt.AddHours(-19))).ShouldBe(0);
        var dayBefore = Mine().Single(s => s.Message.Kind == Api.Modules.Appointments.Contracts.ReminderKind.DayBefore);
        dayBefore.Phone.ShouldBe("1155551234"); // as stored; the WhatsApp sender normalizes it
        dayBefore.Message.Text.ShouldStartWith("¡Hola Ana! Te recordamos tu turno en *");
        dayBefore.Message.Text.ShouldContain("a las 10:00 (Corte con Lucas)");
        dayBefore.Message.ManageUrl.ShouldStartWith($"https://turnero.test/r/{_t.A.Slug}/turno/{appointment}?t=");

        // An hour before: the "see you soon" one, once.
        (await RunAsync(startsAt.AddHours(-1))).ShouldBe(1);
        (await RunAsync(startsAt.AddMinutes(-30))).ShouldBe(0);
        Mine().Count.ShouldBe(2);

        // The link in the reminder opens the booking.
        var token = dayBefore.Message.ManageUrl!.Split("?t=")[1];
        (await _client.GetAsync($"/api/public/{_t.A.Slug}/appointments/{appointment}?token={token}", Ct))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Cancelled_and_last_minute_appointments_get_no_reminder()
    {
        var customer = await CreateAsync("/api/customers", new { name = "Beto", phone = "1155550001" });
        var service = await CreateAsync("/api/services", new { name = "Barba", durationMinutes = 30, price = 5000m });
        var professional = await CreateAsync("/api/professionals", new { name = "Mateo", serviceIds = new[] { service } });
        var startsAt = new DateTimeOffset(DateTimeOffset.UtcNow.AddDays(4).UtcDateTime.Date.AddHours(14), TimeSpan.Zero);
        var cancelled = await CreateAsync("/api/appointments",
            new { customerId = customer, professionalId = professional, serviceId = service, startsAt });
        await SendAsync(HttpMethod.Put, $"/api/appointments/{cancelled}/status", new { status = "Cancelled" });

        // Booked one hour ahead of its start (seen from "now" = its creation): no reminder of either kind.
        var lastMinute = DateTimeOffset.UtcNow.AddMinutes(90);
        lastMinute = new DateTimeOffset(lastMinute.Year, lastMinute.Month, lastMinute.Day, lastMinute.Hour, 0, 0, TimeSpan.Zero);
        await CreateAsync("/api/appointments",
            new { customerId = customer, professionalId = professional, serviceId = service, startsAt = lastMinute });

        (await RunAsync(startsAt.AddHours(-20))).ShouldBe(0);
        (await RunAsync(lastMinute.AddMinutes(-30))).ShouldBe(0);
        Mine().ShouldBeEmpty();
    }

    private async Task<int> RunAsync(DateTimeOffset now)
    {
        await using var scope = _app.Services.CreateAsyncScope();
        // The pass covers every business in the database: count only this test's.
        var before = Mine().Count;
        await scope.ServiceProvider.GetRequiredService<ReminderRunner>().RunOnceAsync(now, Ct);
        return Mine().Count - before;
    }

    private List<(string Phone, ReminderMessage Message)> Mine() =>
        [.. _sent.Where(s => s.Message.BusinessName == _business)];

    private async Task<Guid> CreateAsync(string path, object body)
    {
        var response = await SendAsync(HttpMethod.Post, path, body);
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("id").GetGuid();
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, object body)
    {
        var request = new HttpRequestMessage(method, path) { Content = JsonContent.Create(body) };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        return _client.SendAsync(request, Ct);
    }

    private async Task<string> TokenAsync(string email)
    {
        var response = await _client.PostAsJsonAsync("/api/auth/login",
            new { email, password = TwoTenants.Password }, Ct);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("accessToken").GetString()!;
    }

    private sealed class CapturingSender(ConcurrentBag<(string, ReminderMessage)> sent) : IReminderSender
    {
        public Task SendAsync(string phone, ReminderMessage message, CancellationToken cancellationToken)
        {
            sent.Add((phone, message));
            return Task.CompletedTask;
        }
    }
}

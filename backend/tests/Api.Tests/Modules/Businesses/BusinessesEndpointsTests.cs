using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Api.Tests.Infrastructure;

namespace Api.Tests.Modules.Businesses;

[Collection(PostgresCollection.Name)]
[Trait("Category", "Integration")]
public sealed class BusinessesEndpointsTests(PostgresFixture db) : IAsyncLifetime
{
    private TwoTenants _t = null!;
    private HttpClient _client = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _t = await TwoTenants.CreateAsync(db);
        _client = db.Api.CreateApiClient();
    }

    public ValueTask DisposeAsync()
    {
        _client.Dispose();
        return ValueTask.CompletedTask;
    }

    [Fact]
    public async Task Owner_updates_the_profile_and_customers_see_it_in_the_catalog()
    {
        var token = await TokenAsync(_t.A.OwnerEmail);

        var updated = await SendAsync(HttpMethod.Put, "/api/businesses/current", token, new
        {
            name = " Barbería Nueva ",
            whatsAppPhone = "+54 9 11 6542-6547",
            address = " Av. Corrientes 1234, CABA ",
            instagram = "https://instagram.com/barberia.nueva/",
        });
        updated.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await updated.Content.ReadFromJsonAsync<JsonElement>(Ct);
        body.GetProperty("name").GetString().ShouldBe("Barbería Nueva");
        body.GetProperty("whatsAppPhone").GetString().ShouldBe("+5491165426547");
        body.GetProperty("address").GetString().ShouldBe("Av. Corrientes 1234, CABA");
        body.GetProperty("instagram").GetString().ShouldBe("barberia.nueva");

        var catalog = await _client.GetFromJsonAsync<JsonElement>($"/api/public/{_t.A.Slug}/catalog", Ct);
        var business = catalog.GetProperty("business");
        business.GetProperty("whatsAppPhone").GetString().ShouldBe("+5491165426547");
        business.GetProperty("instagram").GetString().ShouldBe("barberia.nueva");

        // The other tenant is untouched.
        var tokenB = await TokenAsync(_t.B.OwnerEmail);
        var other = await (await SendAsync(HttpMethod.Get, "/api/businesses/current", tokenB)).Content
            .ReadFromJsonAsync<JsonElement>(Ct);
        other.GetProperty("whatsAppPhone").ValueKind.ShouldBe(JsonValueKind.Null);
    }

    [Fact]
    public async Task Invalid_contact_details_are_rejected()
    {
        var token = await TokenAsync(_t.A.OwnerEmail);

        var response = await SendAsync(HttpMethod.Put, "/api/businesses/current", token,
            new { name = "Ok", whatsAppPhone = "abc", instagram = "no válido!" });

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Staff_cannot_update_the_profile()
    {
        var token = await TokenAsync($"staff-{_t.A.Slug}@test.local");

        (await SendAsync(HttpMethod.Put, "/api/businesses/current", token, new { name = "X" }))
            .StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    private async Task<string> TokenAsync(string email)
    {
        var response = await _client.PostAsJsonAsync("/api/auth/login",
            new { email, password = TwoTenants.Password }, Ct);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Ct)).GetProperty("accessToken").GetString()!;
    }

    private Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, string? token, object? body = null)
    {
        var request = new HttpRequestMessage(method, path);
        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }

        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return _client.SendAsync(request, Ct);
    }
}

using Api.Modules.Businesses.Contracts;
using Api.Modules.Users.Contracts;
using Api.Shared.Auth;
using Api.Shared.Errors;

namespace Api.Hosting;

/// <summary>
/// Development data: <c>dotnet run --project src/Api -- seed</c>. Idempotent.
/// Uses only module contracts (no direct table access). Catalog, staff, schedules and appointments of the
/// sales demo are loaded through the HTTP API by <c>scripts/seed-panny-demo.mjs</c>.
/// </summary>
internal static class DevSeed
{
    public const string Command = "seed";
    public const string OwnerEmail = "owner@demo.local";
    public const string OwnerPassword = "Demo1234!";
    public const string BusinessSlug = "demo";

    public const string PannySlug = "panny-barber";
    public const string PannyOwnerEmail = "agustin@pannybarber.local";
    public const string PannyOwnerPassword = "Panny1234!";

    private sealed record SeedBusiness(string Name, string Slug, string OwnerEmail, string OwnerName, string Password);

    private static readonly SeedBusiness[] Businesses =
    [
        new("Barbería Demo", BusinessSlug, OwnerEmail, "Dueño Demo", OwnerPassword),
        new("Panny Barber", PannySlug, PannyOwnerEmail, "Agustín", PannyOwnerPassword),
    ];

    public static async Task RunAsync(WebApplication app)
    {
        if (!app.Environment.IsDevelopment())
        {
            throw new InvalidOperationException("The dev seed only runs in Development.");
        }

        foreach (var seed in Businesses)
        {
            await SeedBusinessAsync(app, seed);
        }
    }

    private static async Task SeedBusinessAsync(WebApplication app, SeedBusiness seed)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var businesses = scope.ServiceProvider.GetRequiredService<IBusinessProvisioning>();
        var logger = scope.ServiceProvider.GetRequiredService<ILogger<WebApplication>>();

        BusinessSummary business;
        try
        {
            business = await businesses.CreateAsync(seed.Name, seed.Slug);
        }
        catch (AppException ex) when (ex.Code == "slug_taken")
        {
            logger.LogInformation("Seed already applied (business '{Slug}' exists).", seed.Slug);
            return;
        }

        // Fresh scope: TenantScope requires no open transaction and a clean tenant context.
        await using var userScope = app.Services.CreateAsyncScope();
        var users = userScope.ServiceProvider.GetRequiredService<IUserProvisioning>();
        await users.AddMemberAsync(business.Id, seed.OwnerEmail, seed.OwnerName, seed.Password, BusinessRole.Owner);

        logger.LogInformation("Seed created business '{Slug}' and owner {Email} / {Password}",
            seed.Slug, seed.OwnerEmail, seed.Password);
    }
}

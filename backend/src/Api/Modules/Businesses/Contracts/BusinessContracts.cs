namespace Api.Modules.Businesses.Contracts;

/// <summary>Public view of a business for other modules.</summary>
public sealed record BusinessSummary(
    Guid Id, string Name, string Slug, string TimeZone, string Currency,
    string? WhatsAppPhone = null, string? Address = null, string? Instagram = null);

/// <summary>Read access to the current tenant's business. Use this instead of querying <c>businesses</c>.</summary>
public interface IBusinessDirectory
{
    /// <summary>The business of the current tenant scope, or null if there is none.</summary>
    Task<BusinessSummary?> GetCurrentAsync(CancellationToken cancellationToken = default);
}

/// <summary>Finds a business by its public slug, without a tenant (operator tools, signup).</summary>
public interface IBusinessLookup
{
    /// <summary>Id of the business with this slug, or null. Must be called with no open transaction.</summary>
    Task<Guid?> FindIdBySlugAsync(string slug, CancellationToken cancellationToken = default);
}

/// <summary>Creates new tenants (signup, admin tools, dev seed).</summary>
public interface IBusinessProvisioning
{
    /// <summary>Creates a business in its own tenant transaction. Must be called with no open transaction.</summary>
    Task<BusinessSummary> CreateAsync(string name, string slug, string? timeZone = null,
        CancellationToken cancellationToken = default);
}

/// <summary>Every business, for background jobs that work tenant by tenant (reminders). ADR 0019.</summary>
public interface IBusinessRegistry
{
    /// <summary>Ids of all businesses. Must be called with no open transaction.</summary>
    Task<IReadOnlyList<Guid>> ListIdsAsync(CancellationToken cancellationToken = default);
}

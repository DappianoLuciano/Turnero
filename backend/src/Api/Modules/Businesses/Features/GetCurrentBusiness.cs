using Api.Modules.Businesses.Contracts;
using Api.Modules.Businesses.Domain;
using Api.Shared.Auth;
using Api.Shared.Errors;
using Api.Shared.Persistence;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace Api.Modules.Businesses.Features;

public sealed record CurrentBusinessResponse(
    Guid Id, string Name, string Slug, string TimeZone, string Currency,
    string? WhatsAppPhone, string? Address, string? Instagram)
{
    internal static CurrentBusinessResponse From(BusinessSummary b) =>
        new(b.Id, b.Name, b.Slug, b.TimeZone, b.Currency, b.WhatsAppPhone, b.Address, b.Instagram);
}

/// <summary>GET /api/businesses/current: the business the access token is bound to.</summary>
internal static class GetCurrentBusiness
{
    public static void Map(RouteGroupBuilder group) =>
        group.MapGet("/businesses/current", HandleAsync)
            .WithName("GetCurrentBusiness")
            .WithTags("Businesses")
            .Produces<CurrentBusinessResponse>()
            .ProducesProblem(StatusCodes.Status404NotFound);

    private static async Task<IResult> HandleAsync(IBusinessDirectory directory, CancellationToken cancellationToken)
    {
        var business = await directory.GetCurrentAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");
        return TypedResults.Ok(CurrentBusinessResponse.From(business));
    }
}

/// <summary>PUT /api/businesses/current (owner only): name and contact details shown to customers.</summary>
internal static class UpdateCurrentBusiness
{
    public sealed record UpdateBusinessRequest(string Name, string? WhatsAppPhone, string? Address, string? Instagram);

    internal sealed class Validator : AbstractValidator<UpdateBusinessRequest>
    {
        public Validator()
        {
            RuleFor(r => r.Name).NotEmpty().WithErrorCode("required")
                .MaximumLength(Business.NameMaxLength).WithErrorCode("too_long");
            RuleFor(r => r.WhatsAppPhone).Must(Business.IsValidPhone).WithErrorCode("invalid_phone");
            RuleFor(r => r.Address).MaximumLength(Business.AddressMaxLength).WithErrorCode("too_long");
            RuleFor(r => r.Instagram).Must(Business.IsValidInstagram).WithErrorCode("invalid_instagram");
        }
    }

    public static void Map(RouteGroupBuilder group) =>
        group.MapPut("/businesses/current", HandleAsync)
            .WithName("UpdateCurrentBusiness")
            .WithTags("Businesses")
            .RequireAuthorization(AuthPolicies.Owner)
            .Produces<CurrentBusinessResponse>()
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound);

    private static async Task<IResult> HandleAsync(
        UpdateBusinessRequest request, AppDbContext db, IBusinessDirectory directory, CancellationToken cancellationToken)
    {
        // RLS: the only row visible is the business of the token.
        var business = await db.Set<Business>().SingleOrDefaultAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");
        business.UpdateProfile(request.Name, request.WhatsAppPhone, request.Address, request.Instagram);
        await db.SaveChangesAsync(cancellationToken);

        var updated = await directory.GetCurrentAsync(cancellationToken)
            ?? throw AppException.NotFound("business_not_found", "Business not found.");
        return TypedResults.Ok(CurrentBusinessResponse.From(updated));
    }
}

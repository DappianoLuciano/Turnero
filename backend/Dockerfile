# API image for hosting (Render). Build context: the repo root, because the API copies /product.json.
#   docker build -f backend/Dockerfile -t turnero-api .
# global.json is left out on purpose: it pins a Visual Studio SDK band the official images don't ship.

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY product.json .editorconfig ./
COPY backend/Directory.Build.props backend/Directory.Packages.props backend/nuget.config backend/
COPY backend/src/Api/Api.csproj backend/src/Api/
RUN dotnet restore backend/src/Api/Api.csproj
COPY backend/src/Api/ backend/src/Api/
# The OpenAPI document is generated (and committed) on dev builds; it is not needed in the image.
RUN dotnet publish backend/src/Api/Api.csproj -c Release -o /app --no-restore -p:OpenApiGenerateDocuments=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
# tzdata: business time zones (America/Argentina/Buenos_Aires) come from the system database.
# libgssapi-krb5-2: Npgsql probes for it at startup and logs an error without it.
RUN apt-get update && apt-get install -y --no-install-recommends tzdata libgssapi-krb5-2 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app ./
ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Api.dll"]

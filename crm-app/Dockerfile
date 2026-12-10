# API .NET 10 (CrmApp.Api). Build com contexto em crm-app/ e o contexto adicional "seed" = crm-web/ (de onde vem o
# db.json da carga base). O docker-compose.yml da raiz já passa os dois; à mão:
#   docker build --build-context seed=crm-web -t mvp-crm-api crm-app
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY . .
RUN dotnet publish src/CrmApp.Api/CrmApp.Api.csproj -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
COPY --from=seed db.json /app/seed/db.json

# Porta interna da API. Development liga as migrations na subida e o Swagger/Scalar.
# Cargas do db.json (ver docker-compose.yml): Seed__Base e Seed__DevUsers; os dados de exemplo (Seed__Enabled) ficam
# desligados.
ENV ASPNETCORE_HTTP_PORTS=8080 \
    ASPNETCORE_ENVIRONMENT=Development \
    Seed__DbJsonPath=/app/seed/db.json
EXPOSE 8080

ENTRYPOINT ["dotnet", "CrmApp.Api.dll"]

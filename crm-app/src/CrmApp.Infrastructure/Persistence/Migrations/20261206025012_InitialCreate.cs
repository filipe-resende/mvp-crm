using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CrmApp.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Brokers",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ShortName = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Brokers", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DashboardDaily",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    LeadsReceived = table.Column<int>(type: "int", nullable: false),
                    HotLeads = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DashboardDaily", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DutySchedule",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DutySchedule", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "IncomeRanges",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Label = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ShortLabel = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Tone = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    LeadCount = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_IncomeRanges", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "InviteCodes",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Uses = table.Column<int>(type: "int", nullable: false),
                    MaxUses = table.Column<int>(type: "int", nullable: false),
                    IsDefault = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    RevokedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_InviteCodes", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "LeadImports",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Source = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(260)", maxLength: 260, nullable: true),
                    FileSize = table.Column<long>(type: "bigint", nullable: true),
                    Content = table.Column<string>(type: "nvarchar(max)", maxLength: -1, nullable: true),
                    RequestedBy = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    RequestedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    SummaryCreated = table.Column<int>(type: "int", nullable: true),
                    SummaryDuplicated = table.Column<int>(type: "int", nullable: true),
                    SummaryInvalid = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LeadImports", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "MetaAdsSettings",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    AppId = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ApiVersion = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    SyncIntervalMinutes = table.Column<int>(type: "int", nullable: false),
                    LastSyncAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    LastSyncMode = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    LastSyncProvider = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    LastSyncImported = table.Column<int>(type: "int", nullable: true),
                    LastSyncDuplicated = table.Column<int>(type: "int", nullable: true),
                    LastSyncErrors = table.Column<int>(type: "int", nullable: true),
                    MainTab = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    FacebookPageConnected = table.Column<bool>(type: "bit", nullable: false),
                    WebhookCallbackUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    OauthRedirectPath = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    VerifyTokenName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    AppSecretConfigured = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MetaAdsSettings", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Origins",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    LeadCount = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Origins", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "RouletteDays",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    NextIndex = table.Column<int>(type: "int", nullable: false),
                    DistributedCount = table.Column<int>(type: "int", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RouletteDays", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "SourcePages",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SourcePages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Stages",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Order = table.Column<int>(type: "int", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Total = table.Column<int>(type: "int", nullable: false),
                    Tone = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    AllowsBulkForward = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Stages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Typologies",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Typologies", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(512)", maxLength: 512, nullable: false),
                    Role = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Phone = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    Creci = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    WhatsappConnected = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "BrokerDaily",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    LeadsReceived = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BrokerDaily", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BrokerDaily_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "BrokerStats",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    ActiveLeads = table.Column<int>(type: "int", nullable: false),
                    HotLeads = table.Column<int>(type: "int", nullable: false),
                    Closings = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BrokerStats", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BrokerStats_Brokers_Id",
                        column: x => x.Id,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Sales",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    LeadName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Value = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    ClosedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Sales", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Sales_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DutyScheduleBrokers",
                columns: table => new
                {
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    DutyShiftId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Position = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DutyScheduleBrokers", x => new { x.DutyShiftId, x.BrokerId });
                    table.ForeignKey(
                        name: "FK_DutyScheduleBrokers_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DutyScheduleBrokers_DutySchedule_DutyShiftId",
                        column: x => x.DutyShiftId,
                        principalTable: "DutySchedule",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MetaAdsCampaignRegions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Code = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Region = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    MetaAdsSettingsId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MetaAdsCampaignRegions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MetaAdsCampaignRegions_MetaAdsSettings_MetaAdsSettingsId",
                        column: x => x.MetaAdsSettingsId,
                        principalTable: "MetaAdsSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MetaAdsExtraTabs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Active = table.Column<bool>(type: "bit", nullable: false),
                    MetaAdsSettingsId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MetaAdsExtraTabs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MetaAdsExtraTabs_MetaAdsSettings_MetaAdsSettingsId",
                        column: x => x.MetaAdsSettingsId,
                        principalTable: "MetaAdsSettings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DashboardDailyOriginLeads",
                columns: table => new
                {
                    OriginId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    DashboardDailyId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Count = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DashboardDailyOriginLeads", x => new { x.DashboardDailyId, x.OriginId });
                    table.ForeignKey(
                        name: "FK_DashboardDailyOriginLeads_DashboardDaily_DashboardDailyId",
                        column: x => x.DashboardDailyId,
                        principalTable: "DashboardDaily",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DashboardDailyOriginLeads_Origins_OriginId",
                        column: x => x.OriginId,
                        principalTable: "Origins",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "OriginVariants",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    LeadCount = table.Column<int>(type: "int", nullable: false),
                    SuggestedOriginId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OriginVariants", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OriginVariants_Origins_SuggestedOriginId",
                        column: x => x.SuggestedOriginId,
                        principalTable: "Origins",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RouletteDayBrokers",
                columns: table => new
                {
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    RouletteDayId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Position = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RouletteDayBrokers", x => new { x.RouletteDayId, x.BrokerId });
                    table.ForeignKey(
                        name: "FK_RouletteDayBrokers_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RouletteDayBrokers_RouletteDays_RouletteDayId",
                        column: x => x.RouletteDayId,
                        principalTable: "RouletteDays",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DailyQueue",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    LeadName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Phone = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    StageId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    DueDate = table.Column<DateOnly>(type: "date", nullable: true),
                    LastContactAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CompletedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyQueue", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DailyQueue_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_DailyQueue_Stages_StageId",
                        column: x => x.StageId,
                        principalTable: "Stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DashboardDailyStagePassages",
                columns: table => new
                {
                    StageId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    DashboardDailyId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Count = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DashboardDailyStagePassages", x => new { x.DashboardDailyId, x.StageId });
                    table.ForeignKey(
                        name: "FK_DashboardDailyStagePassages_DashboardDaily_DashboardDailyId",
                        column: x => x.DashboardDailyId,
                        principalTable: "DashboardDaily",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DashboardDailyStagePassages_Stages_StageId",
                        column: x => x.StageId,
                        principalTable: "Stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "LeadHistory",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Phone = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    OriginId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Temperature = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Awareness = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    StageId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    FirstContactAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    LastContactAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ScheduledAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    VisitScheduledFor = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    VisitedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    NegotiationAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ClosedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    SaleValue = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: true),
                    Region = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Redistributed = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LeadHistory", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LeadHistory_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LeadHistory_Origins_OriginId",
                        column: x => x.OriginId,
                        principalTable: "Origins",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_LeadHistory_Stages_StageId",
                        column: x => x.StageId,
                        principalTable: "Stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Leads",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    StageId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Temperature = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Awareness = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    TypologyId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    PrimaryPhone = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    SecondaryPhone = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    IncomeRangeId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    OriginId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    SourcePageId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    ReferredBy = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: true),
                    Region = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Purpose = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    BudgetRange = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    DownPayment = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Timeframe = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    PaymentMethod = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Leads", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Leads_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Leads_IncomeRanges_IncomeRangeId",
                        column: x => x.IncomeRangeId,
                        principalTable: "IncomeRanges",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Leads_Origins_OriginId",
                        column: x => x.OriginId,
                        principalTable: "Origins",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Leads_SourcePages_SourcePageId",
                        column: x => x.SourcePageId,
                        principalTable: "SourcePages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Leads_Stages_StageId",
                        column: x => x.StageId,
                        principalTable: "Stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Leads_Typologies_TypologyId",
                        column: x => x.TypologyId,
                        principalTable: "Typologies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Accounts",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: true),
                    Role = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Phone = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    Creci = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    UserId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    PasswordResetRequestedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Accounts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Accounts_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Accounts_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "BrokerDailyStagePassages",
                columns: table => new
                {
                    StageId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    BrokerDailyId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Count = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BrokerDailyStagePassages", x => new { x.BrokerDailyId, x.StageId });
                    table.ForeignKey(
                        name: "FK_BrokerDailyStagePassages_BrokerDaily_BrokerDailyId",
                        column: x => x.BrokerDailyId,
                        principalTable: "BrokerDaily",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_BrokerDailyStagePassages_Stages_StageId",
                        column: x => x.StageId,
                        principalTable: "Stages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Interactions",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    QueueItemId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    BrokerId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    Kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Interactions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Interactions_Brokers_BrokerId",
                        column: x => x.BrokerId,
                        principalTable: "Brokers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Interactions_DailyQueue_QueueItemId",
                        column: x => x.QueueItemId,
                        principalTable: "DailyQueue",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_BrokerId",
                table: "Accounts",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_Email",
                table: "Accounts",
                column: "Email",
                unique: true,
                filter: "[Email] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Accounts_UserId",
                table: "Accounts",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_BrokerDaily_BrokerId",
                table: "BrokerDaily",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_BrokerDaily_Date_BrokerId",
                table: "BrokerDaily",
                columns: new[] { "Date", "BrokerId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BrokerDailyStagePassages_StageId",
                table: "BrokerDailyStagePassages",
                column: "StageId");

            migrationBuilder.CreateIndex(
                name: "IX_DailyQueue_BrokerId",
                table: "DailyQueue",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_DailyQueue_DueDate",
                table: "DailyQueue",
                column: "DueDate");

            migrationBuilder.CreateIndex(
                name: "IX_DailyQueue_StageId",
                table: "DailyQueue",
                column: "StageId");

            migrationBuilder.CreateIndex(
                name: "IX_DashboardDaily_Date",
                table: "DashboardDaily",
                column: "Date",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DashboardDailyOriginLeads_OriginId",
                table: "DashboardDailyOriginLeads",
                column: "OriginId");

            migrationBuilder.CreateIndex(
                name: "IX_DashboardDailyStagePassages_StageId",
                table: "DashboardDailyStagePassages",
                column: "StageId");

            migrationBuilder.CreateIndex(
                name: "IX_DutySchedule_Date",
                table: "DutySchedule",
                column: "Date",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DutyScheduleBrokers_BrokerId",
                table: "DutyScheduleBrokers",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_Interactions_BrokerId",
                table: "Interactions",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_Interactions_QueueItemId",
                table: "Interactions",
                column: "QueueItemId");

            migrationBuilder.CreateIndex(
                name: "IX_InviteCodes_Code",
                table: "InviteCodes",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LeadHistory_BrokerId",
                table: "LeadHistory",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_LeadHistory_CreatedAt",
                table: "LeadHistory",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "IX_LeadHistory_OriginId",
                table: "LeadHistory",
                column: "OriginId");

            migrationBuilder.CreateIndex(
                name: "IX_LeadHistory_StageId",
                table: "LeadHistory",
                column: "StageId");

            migrationBuilder.CreateIndex(
                name: "IX_LeadImports_RequestedAt",
                table: "LeadImports",
                column: "RequestedAt");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_BrokerId",
                table: "Leads",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_CreatedAt",
                table: "Leads",
                column: "CreatedAt");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_IncomeRangeId",
                table: "Leads",
                column: "IncomeRangeId");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_OriginId",
                table: "Leads",
                column: "OriginId");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_PrimaryPhone",
                table: "Leads",
                column: "PrimaryPhone");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_SourcePageId",
                table: "Leads",
                column: "SourcePageId");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_StageId",
                table: "Leads",
                column: "StageId");

            migrationBuilder.CreateIndex(
                name: "IX_Leads_TypologyId",
                table: "Leads",
                column: "TypologyId");

            migrationBuilder.CreateIndex(
                name: "IX_MetaAdsCampaignRegions_MetaAdsSettingsId",
                table: "MetaAdsCampaignRegions",
                column: "MetaAdsSettingsId");

            migrationBuilder.CreateIndex(
                name: "IX_MetaAdsExtraTabs_MetaAdsSettingsId",
                table: "MetaAdsExtraTabs",
                column: "MetaAdsSettingsId");

            migrationBuilder.CreateIndex(
                name: "IX_OriginVariants_SuggestedOriginId",
                table: "OriginVariants",
                column: "SuggestedOriginId");

            migrationBuilder.CreateIndex(
                name: "IX_RouletteDayBrokers_BrokerId",
                table: "RouletteDayBrokers",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_RouletteDays_Date",
                table: "RouletteDays",
                column: "Date",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Sales_BrokerId",
                table: "Sales",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_Sales_ClosedAt",
                table: "Sales",
                column: "ClosedAt");

            migrationBuilder.CreateIndex(
                name: "IX_Stages_Order",
                table: "Stages",
                column: "Order",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Accounts");

            migrationBuilder.DropTable(
                name: "BrokerDailyStagePassages");

            migrationBuilder.DropTable(
                name: "BrokerStats");

            migrationBuilder.DropTable(
                name: "DashboardDailyOriginLeads");

            migrationBuilder.DropTable(
                name: "DashboardDailyStagePassages");

            migrationBuilder.DropTable(
                name: "DutyScheduleBrokers");

            migrationBuilder.DropTable(
                name: "Interactions");

            migrationBuilder.DropTable(
                name: "InviteCodes");

            migrationBuilder.DropTable(
                name: "LeadHistory");

            migrationBuilder.DropTable(
                name: "LeadImports");

            migrationBuilder.DropTable(
                name: "Leads");

            migrationBuilder.DropTable(
                name: "MetaAdsCampaignRegions");

            migrationBuilder.DropTable(
                name: "MetaAdsExtraTabs");

            migrationBuilder.DropTable(
                name: "OriginVariants");

            migrationBuilder.DropTable(
                name: "RouletteDayBrokers");

            migrationBuilder.DropTable(
                name: "Sales");

            migrationBuilder.DropTable(
                name: "Users");

            migrationBuilder.DropTable(
                name: "BrokerDaily");

            migrationBuilder.DropTable(
                name: "DashboardDaily");

            migrationBuilder.DropTable(
                name: "DutySchedule");

            migrationBuilder.DropTable(
                name: "DailyQueue");

            migrationBuilder.DropTable(
                name: "IncomeRanges");

            migrationBuilder.DropTable(
                name: "SourcePages");

            migrationBuilder.DropTable(
                name: "Typologies");

            migrationBuilder.DropTable(
                name: "MetaAdsSettings");

            migrationBuilder.DropTable(
                name: "Origins");

            migrationBuilder.DropTable(
                name: "RouletteDays");

            migrationBuilder.DropTable(
                name: "Brokers");

            migrationBuilder.DropTable(
                name: "Stages");
        }
    }
}

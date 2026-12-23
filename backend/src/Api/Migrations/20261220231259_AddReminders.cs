using System;
using Api.Shared.Persistence;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Api.Migrations
{
    /// <inheritdoc />
    public partial class AddReminders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Reminders (ADR 0016) run without a request: a background job must list every business to then work
            // tenant by tenant. This PERMISSIVE policy (OR-ed with tenant_isolation) lets SELECT see every row of
            // businesses only while app.system_scan = 'on', which only BusinessRegistry sets, in its own short
            // transaction. No other table has it: everything else is still read inside each tenant.
            migrationBuilder.Sql($"""
                CREATE POLICY system_scan ON businesses
                    FOR SELECT
                    USING (current_setting('{TenantSettings.SystemScan}', true) = 'on');
                """);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "day_before_reminder_at",
                table: "appointments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "soon_reminder_at",
                table: "appointments",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP POLICY IF EXISTS system_scan ON businesses;");

            migrationBuilder.DropColumn(
                name: "day_before_reminder_at",
                table: "appointments");

            migrationBuilder.DropColumn(
                name: "soon_reminder_at",
                table: "appointments");
        }
    }
}

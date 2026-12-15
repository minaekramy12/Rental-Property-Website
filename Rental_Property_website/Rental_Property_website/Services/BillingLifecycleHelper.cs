using Microsoft.EntityFrameworkCore;
using Rental_Property_website.Data;
using Rental_Property_website.Models;

namespace Rental_Property_website.Services
{
    public static class BillingLifecycleHelper
    {
        public static readonly HashSet<string> AllowedInvoiceTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "Monthly Rent",
            "Security Deposit",
            "Penalty Adjustment",
            "Inspection Settlement",
            "Utility"
        };

        public static readonly HashSet<string> AllowedInvoiceStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Unpaid",
            "Partially Paid",
            "Paid",
            "Overdue",
            "Cancelled"
        };

        public static readonly HashSet<string> AllowedPaymentMethods = new(StringComparer.OrdinalIgnoreCase)
        {
            "Bank Transfer",
            "Credit Card",
            "Debit Card",
            "Cash",
            "Digital Wallet"
        };

        public static string NormalizeValue(IEnumerable<string> allowed, string input)
        {
            return allowed.FirstOrDefault(v => string.Equals(v, input.Trim(), StringComparison.OrdinalIgnoreCase))
                   ?? input.Trim();
        }

        public static async Task SyncOverdueInvoicesAsync(AppDbContext context)
        {
            var today = DateOnly.FromDateTime(DateTime.Today);

            var overdueCandidates = await context.Invoices
                .Where(i => (i.Status == "Unpaid" || i.Status == "Partially Paid") && i.DueDate < today)
                .ToListAsync();

            if (overdueCandidates.Count == 0)
                return;

            foreach (var invoice in overdueCandidates)
            {
                invoice.Status = "Overdue";
            }

            await context.SaveChangesAsync();
        }

        public static string ComputeInvoiceStatus(Invoice invoice, decimal completedPaidTotal, DateOnly today)
        {
            if (string.Equals(invoice.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                return "Cancelled";

            if (completedPaidTotal >= invoice.AmountToPay)
                return "Paid";

            if (invoice.DueDate < today)
                return "Overdue";

            if (completedPaidTotal > 0)
                return "Partially Paid";

            return "Unpaid";
        }

        public static List<Invoice> BuildInitialInvoicesForLease(
            LeaseContract lease,
            decimal monthlyRent,
            DateOnly today)
        {
            var invoices = new List<Invoice>();
            var issueDate = today;
            var dueDate = lease.StartDate > issueDate ? lease.StartDate : issueDate;
            var initialStatus = dueDate < today ? "Overdue" : "Unpaid";

            if (monthlyRent > 0)
            {
                invoices.Add(new Invoice
                {
                    Lease = lease,
                    IssueDate = issueDate,
                    DueDate = dueDate,
                    AmountToPay = monthlyRent,
                    Type = "Monthly Rent",
                    Status = initialStatus
                });
            }

            if (lease.SecurityDeposit.HasValue && lease.SecurityDeposit.Value > 0)
            {
                invoices.Add(new Invoice
                {
                    Lease = lease,
                    IssueDate = issueDate,
                    DueDate = dueDate,
                    AmountToPay = lease.SecurityDeposit.Value,
                    Type = "Security Deposit",
                    Status = initialStatus
                });
            }

            return invoices;
        }

        public static async Task EnsureInitialInvoicesForActiveLeasesAsync(AppDbContext context)
        {
            var leasesWithoutInvoices = await context.LeaseContracts
                .Include(l => l.Application)
                    .ThenInclude(a => a.Property)
                .Where(l => l.Status == "Active" && !l.Invoices.Any())
                .ToListAsync();

            if (leasesWithoutInvoices.Count == 0)
                return;

            var today = DateOnly.FromDateTime(DateTime.Today);
            var createdAny = false;

            foreach (var lease in leasesWithoutInvoices)
            {
                var monthlyRent = lease.Application.MonthlyRent ?? lease.Application.Property.Price;
                var newInvoices = BuildInitialInvoicesForLease(lease, monthlyRent, today);
                if (newInvoices.Count > 0)
                {
                    context.Invoices.AddRange(newInvoices);
                    createdAny = true;
                }
            }

            if (createdAny)
            {
                await context.SaveChangesAsync();
            }
        }
    }
}

using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rental_Property_website.Data;
using Rental_Property_website.DTOs;
using Rental_Property_website.Models;
using Rental_Property_website.Services;

namespace Rental_Property_website.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Tenant,Admin")]
    public class BillingController : ControllerBase
    {
        private readonly AppDbContext _context;

        public BillingController(AppDbContext context)
        {
            _context = context;
        }

        private bool TryGetCurrentUserId(out int userId)
        {
            var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(idClaim, out userId);
        }

        private string GetCurrentRole()
        {
            return User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        }

        private bool IsAdmin() => string.Equals(GetCurrentRole(), "Admin", StringComparison.OrdinalIgnoreCase);
        private bool IsTenant() => string.Equals(GetCurrentRole(), "Tenant", StringComparison.OrdinalIgnoreCase);

        private IQueryable<Invoice> ScopeInvoicesByRole(IQueryable<Invoice> query, int currentUserId)
        {
            if (IsAdmin())
                return query;

            if (IsTenant())
                return query.Where(i => i.Lease.Application.TenantId == currentUserId);

            return query.Where(_ => false);
        }

        // GET: api/billing/invoices
        [HttpGet("invoices")]
        public async Task<IActionResult> GetInvoices(
            [FromQuery] string? status = null,
            [FromQuery] string? type = null,
            [FromQuery] int? leaseId = null,
            [FromQuery] string? search = null,
            [FromQuery] string? sortBy = "dueDate",
            [FromQuery] string? sortDir = "asc")
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            await BillingLifecycleHelper.EnsureInitialInvoicesForActiveLeasesAsync(_context);
            await BillingLifecycleHelper.SyncOverdueInvoicesAsync(_context);

            var scopedQuery = ScopeInvoicesByRole(_context.Invoices.AsNoTracking(), currentUserId);

            if (leaseId.HasValue && leaseId.Value > 0)
            {
                scopedQuery = scopedQuery.Where(i => i.LeaseId == leaseId.Value);
            }

            if (!string.IsNullOrWhiteSpace(type) && !string.Equals(type, "all", StringComparison.OrdinalIgnoreCase))
            {
                var normalizedType = BillingLifecycleHelper.NormalizeValue(BillingLifecycleHelper.AllowedInvoiceTypes, type);
                scopedQuery = scopedQuery.Where(i => i.Type == normalizedType);
            }

            var rawInvoices = await scopedQuery
                .Select(i => new
                {
                    i.InvoiceId,
                    i.LeaseId,
                    i.IssueDate,
                    i.DueDate,
                    i.AmountToPay,
                    i.Type,
                    i.Status,
                    LeaseStatus = i.Lease.Status,
                    LeaseStartDate = i.Lease.StartDate,
                    LeaseEndDate = i.Lease.EndDate,
                    PropertyId = i.Lease.Application.Property.PropertyId,
                    PropertyAddress = i.Lease.Application.Property.Address,
                    PropertyDistrict = i.Lease.Application.Property.District,
                    TenantId = i.Lease.Application.TenantId,
                    TenantName = i.Lease.Application.Tenant.User.Fname + " " + i.Lease.Application.Tenant.User.Lname,
                    LandlordId = i.Lease.Application.Property.LandlordId,
                    LandlordName = i.Lease.Application.Property.Landlord.User.Fname + " " + i.Lease.Application.Property.Landlord.User.Lname,
                    AmountPaid = i.RentPayments
                        .Where(p => p.Status == "Completed")
                        .Select(p => (decimal?)p.AmountPaid)
                        .Sum() ?? 0m,
                    PaymentsCount = i.RentPayments.Count(p => p.Status == "Completed")
                })
                .ToListAsync();

            var today = DateOnly.FromDateTime(DateTime.Today);

            var enriched = rawInvoices.Select(i =>
            {
                var remaining = Math.Max(0m, i.AmountToPay - i.AmountPaid);
                var isOverdue = (i.Status == "Overdue") ||
                                ((i.Status == "Unpaid" || i.Status == "Partially Paid") && i.DueDate < today && remaining > 0);
                var daysOverdue = isOverdue && i.DueDate < today
                    ? today.DayNumber - i.DueDate.DayNumber
                    : 0;

                return new
                {
                    i.InvoiceId,
                    InvoiceNumber = $"INV-{i.InvoiceId:D5}",
                    i.LeaseId,
                    i.IssueDate,
                    i.DueDate,
                    BillingPeriod = $"{i.IssueDate:MMM yyyy}",
                    i.AmountToPay,
                    i.AmountPaid,
                    RemainingBalance = remaining,
                    i.Type,
                    i.Status,
                    IsOverdue = isOverdue,
                    DaysOverdue = daysOverdue,
                    i.LeaseStatus,
                    i.LeaseStartDate,
                    i.LeaseEndDate,
                    i.PropertyId,
                    i.PropertyAddress,
                    i.PropertyDistrict,
                    i.TenantId,
                    i.TenantName,
                    i.LandlordId,
                    i.LandlordName,
                    i.PaymentsCount
                };
            }).ToList();

            var summary = new
            {
                TotalInvoices = enriched.Count,
                TotalDueAmount = enriched
                    .Where(x => x.Status != "Paid" && x.Status != "Cancelled")
                    .Sum(x => x.RemainingBalance),
                DueCount = enriched.Count(x => x.Status == "Unpaid" || x.Status == "Partially Paid" || x.Status == "Overdue"),
                OverdueCount = enriched.Count(x => x.IsOverdue),
                OverdueAmount = enriched
                    .Where(x => x.IsOverdue)
                    .Sum(x => x.RemainingBalance),
                PaidCount = enriched.Count(x => x.Status == "Paid"),
                PaidTotalAmount = enriched.Sum(x => x.AmountPaid)
            };

            IEnumerable<dynamic> filtered = enriched;

            if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "all", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim().ToLowerInvariant();
                filtered = st switch
                {
                    "due" or "pending" or "open" => filtered.Where(x =>
                        x.Status == "Unpaid" || x.Status == "Partially Paid" || x.Status == "Overdue"),
                    "unpaid" => filtered.Where(x => x.Status == "Unpaid"),
                    "partially-paid" or "partially paid" or "partial" => filtered.Where(x => x.Status == "Partially Paid"),
                    "overdue" => filtered.Where(x => x.IsOverdue),
                    "paid" => filtered.Where(x => x.Status == "Paid"),
                    "cancelled" => filtered.Where(x => x.Status == "Cancelled"),
                    _ => filtered
                };
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var q = search.Trim().ToLowerInvariant();
                filtered = filtered.Where(x =>
                    x.InvoiceNumber.ToLowerInvariant().Contains(q) ||
                    x.InvoiceId.ToString().Contains(q) ||
                    x.LeaseId.ToString().Contains(q) ||
                    x.PropertyAddress.ToLowerInvariant().Contains(q) ||
                    x.PropertyDistrict.ToLowerInvariant().Contains(q) ||
                    x.TenantName.ToLowerInvariant().Contains(q) ||
                    x.LandlordName.ToLowerInvariant().Contains(q) ||
                    x.Type.ToLowerInvariant().Contains(q));
            }

            var desc = string.Equals(sortDir, "desc", StringComparison.OrdinalIgnoreCase);
            var sorted = (sortBy?.Trim().ToLowerInvariant()) switch
            {
                "amountdue" or "amount" => desc
                    ? filtered.OrderByDescending(x => (decimal)x.RemainingBalance).ThenBy(x => (DateOnly)x.DueDate)
                    : filtered.OrderBy(x => (decimal)x.RemainingBalance).ThenBy(x => (DateOnly)x.DueDate),
                "issuedate" => desc
                    ? filtered.OrderByDescending(x => (DateOnly)x.IssueDate).ThenByDescending(x => (int)x.InvoiceId)
                    : filtered.OrderBy(x => (DateOnly)x.IssueDate).ThenBy(x => (int)x.InvoiceId),
                "status" => desc
                    ? filtered.OrderByDescending(x => (string)x.Status).ThenBy(x => (DateOnly)x.DueDate)
                    : filtered.OrderBy(x => (string)x.Status).ThenBy(x => (DateOnly)x.DueDate),
                _ => desc
                    ? filtered.OrderByDescending(x => (DateOnly)x.DueDate).ThenByDescending(x => (int)x.InvoiceId)
                    : filtered.OrderBy(x => (DateOnly)x.DueDate).ThenBy(x => (int)x.InvoiceId)
            };

            return Ok(new
            {
                summary,
                items = sorted.ToList()
            });
        }

        // GET: api/billing/invoices/{invoiceId}
        [HttpGet("invoices/{invoiceId:int}")]
        public async Task<IActionResult> GetInvoiceById(int invoiceId)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            await BillingLifecycleHelper.EnsureInitialInvoicesForActiveLeasesAsync(_context);
            await BillingLifecycleHelper.SyncOverdueInvoicesAsync(_context);

            var invoice = await _context.Invoices
                .AsNoTracking()
                .Where(i => i.InvoiceId == invoiceId)
                .Select(i => new
                {
                    i.InvoiceId,
                    i.LeaseId,
                    i.IssueDate,
                    i.DueDate,
                    i.AmountToPay,
                    i.Type,
                    i.Status,
                    Lease = new
                    {
                        i.Lease.LeaseId,
                        i.Lease.StartDate,
                        i.Lease.EndDate,
                        i.Lease.Status,
                        MonthlyRent = i.Lease.Application.MonthlyRent,
                        SecurityDeposit = i.Lease.SecurityDeposit
                    },
                    Property = new
                    {
                        i.Lease.Application.Property.PropertyId,
                        i.Lease.Application.Property.Address,
                        i.Lease.Application.Property.District,
                        i.Lease.Application.Property.LandlordId
                    },
                    Tenant = new
                    {
                        i.Lease.Application.TenantId,
                        FullName = i.Lease.Application.Tenant.User.Fname + " " + i.Lease.Application.Tenant.User.Lname,
                        Email = i.Lease.Application.Tenant.User.Email,
                        Phone = i.Lease.Application.Tenant.User.Phone
                    },
                    Landlord = new
                    {
                        i.Lease.Application.Property.LandlordId,
                        FullName = i.Lease.Application.Property.Landlord.User.Fname + " " + i.Lease.Application.Property.Landlord.User.Lname,
                        Email = i.Lease.Application.Property.Landlord.User.Email
                    },
                    Penalty = i.Penalty == null ? null : new
                    {
                        i.Penalty.PenaltyId,
                        i.Penalty.Type,
                        i.Penalty.Amount,
                        i.Penalty.Reason,
                        i.Penalty.IssuedAt
                    },
                    Payments = i.RentPayments
                        .OrderByDescending(p => p.PaymentDate)
                        .ThenByDescending(p => p.PaymentId)
                        .Select(p => new
                        {
                            p.PaymentId,
                            p.InvoiceId,
                            p.TransactionRef,
                            p.PaymentDate,
                            p.AmountPaid,
                            p.Method,
                            p.Status
                        })
                        .ToList()
                })
                .FirstOrDefaultAsync();

            if (invoice == null)
                return NotFound(new { message = "Invoice not found." });

            var isTenantOwner = invoice.Tenant.TenantId == currentUserId;
            if (!isTenantOwner && !IsAdmin())
                return StatusCode(403, new { message = "Access denied. You can only view your own invoices." });

            var amountPaid = invoice.Payments
                .Where(p => p.Status == "Completed")
                .Sum(p => p.AmountPaid);
            var remainingBalance = Math.Max(0m, invoice.AmountToPay - amountPaid);
            var today = DateOnly.FromDateTime(DateTime.Today);
            var isOverdue = invoice.Status == "Overdue" ||
                            ((invoice.Status == "Unpaid" || invoice.Status == "Partially Paid") && invoice.DueDate < today && remainingBalance > 0);

            return Ok(new
            {
                invoice.InvoiceId,
                InvoiceNumber = $"INV-{invoice.InvoiceId:D5}",
                invoice.LeaseId,
                invoice.IssueDate,
                invoice.DueDate,
                BillingPeriod = $"{invoice.IssueDate:MMM yyyy}",
                invoice.AmountToPay,
                AmountPaid = amountPaid,
                RemainingBalance = remainingBalance,
                invoice.Type,
                invoice.Status,
                IsOverdue = isOverdue,
                DaysOverdue = isOverdue && invoice.DueDate < today ? today.DayNumber - invoice.DueDate.DayNumber : 0,
                invoice.Lease,
                invoice.Property,
                invoice.Tenant,
                invoice.Landlord,
                invoice.Penalty,
                invoice.Payments
            });
        }

        // POST: api/billing/invoices
        [HttpPost("invoices")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> CreateInvoice([FromBody] CreateInvoiceDto dto)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            if (!BillingLifecycleHelper.AllowedInvoiceTypes.Contains(dto.Type.Trim()))
            {
                return BadRequest(new
                {
                    message = $"Invalid invoice type. Allowed values: {string.Join(", ", BillingLifecycleHelper.AllowedInvoiceTypes)}."
                });
            }

            var lease = await _context.LeaseContracts
                .Include(l => l.Application)
                    .ThenInclude(a => a.Property)
                .FirstOrDefaultAsync(l => l.LeaseId == dto.LeaseId);

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            if (!string.Equals(lease.Status, "Active", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = $"Invoices can only be issued for Active leases (current status: {lease.Status})." });

            var today = DateOnly.FromDateTime(DateTime.Today);
            var issueDate = dto.IssueDate ?? today;

            if (dto.DueDate < issueDate)
                return BadRequest(new { message = "Due date cannot be earlier than the issue date." });

            var normalizedType = BillingLifecycleHelper.NormalizeValue(BillingLifecycleHelper.AllowedInvoiceTypes, dto.Type);
            var initialStatus = dto.DueDate < today ? "Overdue" : "Unpaid";

            var invoice = new Invoice
            {
                LeaseId = dto.LeaseId,
                IssueDate = issueDate,
                DueDate = dto.DueDate,
                AmountToPay = dto.AmountToPay,
                Type = normalizedType,
                Status = initialStatus
            };

            _context.Invoices.Add(invoice);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetInvoiceById), new { invoiceId = invoice.InvoiceId }, new
            {
                message = "Invoice created successfully.",
                invoiceId = invoice.InvoiceId,
                invoiceNumber = $"INV-{invoice.InvoiceId:D5}",
                invoice.LeaseId,
                invoice.IssueDate,
                invoice.DueDate,
                invoice.AmountToPay,
                invoice.Type,
                invoice.Status
            });
        }

        // PATCH: api/billing/invoices/{invoiceId}/cancel
        [HttpPatch("invoices/{invoiceId:int}/cancel")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> CancelInvoice(int invoiceId)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            var invoice = await _context.Invoices
                .Include(i => i.Lease)
                    .ThenInclude(l => l.Application)
                        .ThenInclude(a => a.Property)
                .Include(i => i.RentPayments)
                .FirstOrDefaultAsync(i => i.InvoiceId == invoiceId);

            if (invoice == null)
                return NotFound(new { message = "Invoice not found." });

            if (invoice.Status == "Cancelled")
                return BadRequest(new { message = "Invoice is already cancelled." });

            if (invoice.Status == "Paid" || invoice.RentPayments.Any(p => p.Status == "Completed"))
                return BadRequest(new { message = "Cannot cancel an invoice that already has completed payments." });

            invoice.Status = "Cancelled";
            await _context.SaveChangesAsync();

            return Ok(new { message = "Invoice cancelled successfully.", invoiceId = invoice.InvoiceId, status = invoice.Status });
        }

        // POST: api/billing/payments
        [HttpPost("payments")]
        [Authorize(Roles = "Tenant,Admin")]
        public async Task<IActionResult> CreatePayment([FromBody] CreateRentPaymentDto dto)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            if (!BillingLifecycleHelper.AllowedPaymentMethods.Contains(dto.Method.Trim()))
            {
                return BadRequest(new
                {
                    message = $"Invalid payment method. Allowed methods: {string.Join(", ", BillingLifecycleHelper.AllowedPaymentMethods)}."
                });
            }

            await using var tx = await _context.Database.BeginTransactionAsync();

            var invoice = await _context.Invoices
                .Include(i => i.Lease)
                    .ThenInclude(l => l.Application)
                        .ThenInclude(a => a.Property)
                .Include(i => i.RentPayments)
                .FirstOrDefaultAsync(i => i.InvoiceId == dto.InvoiceId);

            if (invoice == null)
                return NotFound(new { message = "Invoice not found." });

            if (IsTenant() && invoice.Lease.Application.TenantId != currentUserId)
                return StatusCode(403, new { message = "Access denied. You can only pay your own invoices." });

            if (string.Equals(invoice.Status, "Cancelled", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "Cannot pay a cancelled invoice." });

            var alreadyPaid = invoice.RentPayments
                .Where(p => p.Status == "Completed")
                .Sum(p => p.AmountPaid);
            var remainingBalance = Math.Max(0m, invoice.AmountToPay - alreadyPaid);

            if (remainingBalance <= 0m || string.Equals(invoice.Status, "Paid", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "This invoice has already been paid in full." });

            if (dto.AmountPaid <= 0m)
                return BadRequest(new { message = "Payment amount must be greater than 0." });

            if (dto.AmountPaid > remainingBalance)
            {
                return BadRequest(new
                {
                    message = $"Payment amount ({dto.AmountPaid:N2}) exceeds the remaining balance ({remainingBalance:N2})."
                });
            }

            var txRef = string.IsNullOrWhiteSpace(dto.TransactionRef)
                ? $"TXN-{DateTime.UtcNow:yyyyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}"
                : dto.TransactionRef.Trim();

            var duplicateRef = await _context.RentPayments
                .AnyAsync(p => p.TransactionRef == txRef);
            if (duplicateRef)
                return Conflict(new { message = $"Transaction reference '{txRef}' already exists. Please use a unique reference." });

            var today = DateOnly.FromDateTime(DateTime.Today);
            var normalizedMethod = BillingLifecycleHelper.NormalizeValue(BillingLifecycleHelper.AllowedPaymentMethods, dto.Method);

            var payment = new RentPayment
            {
                InvoiceId = invoice.InvoiceId,
                TransactionRef = txRef,
                PaymentDate = today,
                AmountPaid = dto.AmountPaid,
                Method = normalizedMethod,
                Status = "Completed"
            };

            _context.RentPayments.Add(payment);

            var newTotalPaid = alreadyPaid + dto.AmountPaid;
            invoice.Status = BillingLifecycleHelper.ComputeInvoiceStatus(invoice, newTotalPaid, today);

            await _context.SaveChangesAsync();
            await tx.CommitAsync();

            var newRemaining = Math.Max(0m, invoice.AmountToPay - newTotalPaid);

            return Ok(new
            {
                message = newRemaining == 0m
                    ? "Payment completed and invoice marked as Paid."
                    : "Partial payment recorded successfully.",
                payment = new
                {
                    payment.PaymentId,
                    payment.InvoiceId,
                    InvoiceNumber = $"INV-{invoice.InvoiceId:D5}",
                    payment.TransactionRef,
                    payment.PaymentDate,
                    payment.AmountPaid,
                    payment.Method,
                    payment.Status
                },
                invoice = new
                {
                    invoice.InvoiceId,
                    InvoiceNumber = $"INV-{invoice.InvoiceId:D5}",
                    invoice.Status,
                    invoice.AmountToPay,
                    AmountPaid = newTotalPaid,
                    RemainingBalance = newRemaining
                }
            });
        }

        // GET: api/billing/payments
        [HttpGet("payments")]
        public async Task<IActionResult> GetPayments(
            [FromQuery] string? status = null,
            [FromQuery] string? method = null,
            [FromQuery] int? invoiceId = null,
            [FromQuery] int? leaseId = null,
            [FromQuery] string? search = null,
            [FromQuery] DateOnly? fromDate = null,
            [FromQuery] DateOnly? toDate = null)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            var query = _context.RentPayments.AsNoTracking();

            if (IsTenant())
                query = query.Where(p => p.Invoice.Lease.Application.TenantId == currentUserId);
            else if (!IsAdmin())
                return StatusCode(403, new { message = "Access denied." });

            if (invoiceId.HasValue && invoiceId.Value > 0)
                query = query.Where(p => p.InvoiceId == invoiceId.Value);

            if (leaseId.HasValue && leaseId.Value > 0)
                query = query.Where(p => p.Invoice.LeaseId == leaseId.Value);

            if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "all", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim();
                query = query.Where(p => p.Status == st);
            }

            if (!string.IsNullOrWhiteSpace(method) && !string.Equals(method, "all", StringComparison.OrdinalIgnoreCase))
            {
                var normalizedMethod = BillingLifecycleHelper.NormalizeValue(BillingLifecycleHelper.AllowedPaymentMethods, method);
                query = query.Where(p => p.Method == normalizedMethod);
            }

            if (fromDate.HasValue)
                query = query.Where(p => p.PaymentDate >= fromDate.Value);

            if (toDate.HasValue)
                query = query.Where(p => p.PaymentDate <= toDate.Value);

            var raw = await query
                .OrderByDescending(p => p.PaymentDate)
                .ThenByDescending(p => p.PaymentId)
                .Select(p => new
                {
                    p.PaymentId,
                    p.InvoiceId,
                    p.TransactionRef,
                    p.PaymentDate,
                    p.AmountPaid,
                    p.Method,
                    p.Status,
                    InvoiceType = p.Invoice.Type,
                    InvoiceStatus = p.Invoice.Status,
                    InvoiceAmount = p.Invoice.AmountToPay,
                    InvoiceDueDate = p.Invoice.DueDate,
                    LeaseId = p.Invoice.LeaseId,
                    PropertyId = p.Invoice.Lease.Application.Property.PropertyId,
                    PropertyAddress = p.Invoice.Lease.Application.Property.Address,
                    PropertyDistrict = p.Invoice.Lease.Application.Property.District,
                    TenantId = p.Invoice.Lease.Application.TenantId,
                    TenantName = p.Invoice.Lease.Application.Tenant.User.Fname + " " + p.Invoice.Lease.Application.Tenant.User.Lname,
                    LandlordId = p.Invoice.Lease.Application.Property.LandlordId,
                    LandlordName = p.Invoice.Lease.Application.Property.Landlord.User.Fname + " " + p.Invoice.Lease.Application.Property.Landlord.User.Lname
                })
                .ToListAsync();

            var items = raw.Select(p => new
            {
                p.PaymentId,
                ReceiptNumber = $"RCP-{p.PaymentId:D5}",
                p.InvoiceId,
                InvoiceNumber = $"INV-{p.InvoiceId:D5}",
                p.TransactionRef,
                p.PaymentDate,
                p.AmountPaid,
                p.Method,
                p.Status,
                p.InvoiceType,
                p.InvoiceStatus,
                p.InvoiceAmount,
                p.InvoiceDueDate,
                p.LeaseId,
                p.PropertyId,
                p.PropertyAddress,
                p.PropertyDistrict,
                p.TenantId,
                p.TenantName,
                p.LandlordId,
                p.LandlordName
            }).ToList();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var q = search.Trim().ToLowerInvariant();
                items = items.Where(p =>
                    p.ReceiptNumber.ToLowerInvariant().Contains(q) ||
                    p.InvoiceNumber.ToLowerInvariant().Contains(q) ||
                    (p.TransactionRef ?? string.Empty).ToLowerInvariant().Contains(q) ||
                    p.PropertyAddress.ToLowerInvariant().Contains(q) ||
                    p.PropertyDistrict.ToLowerInvariant().Contains(q) ||
                    p.TenantName.ToLowerInvariant().Contains(q) ||
                    p.LandlordName.ToLowerInvariant().Contains(q) ||
                    p.Method.ToLowerInvariant().Contains(q)
                ).ToList();
            }

            var summary = new
            {
                TotalPayments = items.Count,
                TotalCompletedAmount = items.Where(p => p.Status == "Completed").Sum(p => p.AmountPaid),
                CompletedCount = items.Count(p => p.Status == "Completed")
            };

            return Ok(new
            {
                summary,
                items
            });
        }

        // GET: api/billing/payments/{paymentId}
        [HttpGet("payments/{paymentId:int}")]
        public async Task<IActionResult> GetPaymentById(int paymentId)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            var payment = await _context.RentPayments
                .AsNoTracking()
                .Where(p => p.PaymentId == paymentId)
                .Select(p => new
                {
                    p.PaymentId,
                    p.InvoiceId,
                    p.TransactionRef,
                    p.PaymentDate,
                    p.AmountPaid,
                    p.Method,
                    p.Status,
                    Invoice = new
                    {
                        p.Invoice.InvoiceId,
                        p.Invoice.LeaseId,
                        p.Invoice.IssueDate,
                        p.Invoice.DueDate,
                        p.Invoice.AmountToPay,
                        p.Invoice.Type,
                        p.Invoice.Status
                    },
                    Property = new
                    {
                        p.Invoice.Lease.Application.Property.PropertyId,
                        p.Invoice.Lease.Application.Property.Address,
                        p.Invoice.Lease.Application.Property.District
                    },
                    Tenant = new
                    {
                        p.Invoice.Lease.Application.TenantId,
                        FullName = p.Invoice.Lease.Application.Tenant.User.Fname + " " + p.Invoice.Lease.Application.Tenant.User.Lname,
                        Email = p.Invoice.Lease.Application.Tenant.User.Email
                    },
                    Landlord = new
                    {
                        p.Invoice.Lease.Application.Property.LandlordId,
                        FullName = p.Invoice.Lease.Application.Property.Landlord.User.Fname + " " + p.Invoice.Lease.Application.Property.Landlord.User.Lname
                    }
                })
                .FirstOrDefaultAsync();

            if (payment == null)
                return NotFound(new { message = "Payment record not found." });

            var isTenantOwner = payment.Tenant.TenantId == currentUserId;
            if (!isTenantOwner && !IsAdmin())
                return StatusCode(403, new { message = "Access denied. You can only view your own payment receipts." });

            return Ok(new
            {
                payment.PaymentId,
                ReceiptNumber = $"RCP-{payment.PaymentId:D5}",
                payment.InvoiceId,
                InvoiceNumber = $"INV-{payment.InvoiceId:D5}",
                payment.TransactionRef,
                payment.PaymentDate,
                payment.AmountPaid,
                payment.Method,
                payment.Status,
                payment.Invoice,
                payment.Property,
                payment.Tenant,
                payment.Landlord
            });
        }

        // GET: api/billing/leases
        [HttpGet("leases")]
        public async Task<IActionResult> GetBillingLeases()
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            var query = _context.LeaseContracts.AsNoTracking();

            if (IsTenant())
                query = query.Where(l => l.Application.TenantId == currentUserId);
            else if (!IsAdmin())
                return StatusCode(403, new { message = "Access denied." });

            var leases = await query
                .OrderByDescending(l => l.LeaseId)
                .Select(l => new
                {
                    l.LeaseId,
                    l.Status,
                    l.StartDate,
                    l.EndDate,
                    MonthlyRent = l.Application.MonthlyRent ?? l.Application.Property.Price,
                    PropertyAddress = l.Application.Property.Address,
                    PropertyDistrict = l.Application.Property.District,
                    TenantName = l.Application.Tenant.User.Fname + " " + l.Application.Tenant.User.Lname
                })
                .ToListAsync();

            return Ok(leases);
        }
    }
}

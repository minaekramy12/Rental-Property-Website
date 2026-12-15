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
    [Authorize]
    public class ApplicationsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ApplicationsController(AppDbContext context)
        {
            _context = context;
        }

        private bool TryGetCurrentUserId(out int userId)
        {
            var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(idClaim, out userId);
        }

        private bool IsCurrentUserAdmin()
        {
            return string.Equals(User.FindFirstValue(ClaimTypes.Role), "Admin", StringComparison.OrdinalIgnoreCase);
        }

        [HttpPost]
        [Authorize(Roles = "Tenant")]
        public async Task<IActionResult> Create([FromBody] CreateApplicationDto dto)
        {
            if (!TryGetCurrentUserId(out var tenantId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            if (dto.PropertyId <= 0)
                return BadRequest(new { message = "Invalid PropertyId." });

            var isTenant = await _context.Tenants.AnyAsync(t => t.UserId == tenantId);
            if (!isTenant)
                return StatusCode(403, new { message = "Access denied. Only tenants can submit rental applications." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var property = await _context.RentalProperties.FindAsync(dto.PropertyId);
            if (property == null)
                return NotFound(new { message = "Property not found." });

            if (property.LandlordId == tenantId)
                return BadRequest(new { message = "You cannot apply to rent your own property." });

            if (property.Status != "Available")
                return BadRequest(new { message = "This property is not currently available for rent." });

            var finalRent = dto.MonthlyRent ?? property.Price;
            if (finalRent <= 0 || finalRent > 100000000m)
                return BadRequest(new { message = "Monthly rent must be between 1 and 100,000,000 EGP." });

            var today = DateOnly.FromDateTime(DateTime.Today);
            if (dto.MoveInDate.HasValue && dto.MoveInDate.Value < today)
                return BadRequest(new { message = "Move-in date cannot be in the past." });

            var cleanedNotes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
            if (cleanedNotes != null && cleanedNotes.Length > 500)
                return BadRequest(new { message = "Notes cannot exceed 500 characters." });

            var alreadyApplied = await _context.RentalApplications.AnyAsync(a =>
                a.TenantId == tenantId &&
                a.PropertyId == dto.PropertyId &&
                (a.Status == "Pending" ||
                 (a.Status == "Approved" && (a.LeaseContract == null || a.LeaseContract.Status == "Active"))));

            if (alreadyApplied)
                return BadRequest(new { message = "You already have a pending application or active lease for this property." });

            var application = new RentalApplication
            {
                TenantId = tenantId,
                PropertyId = dto.PropertyId,
                ApplicationDate = today,
                MoveInDate = dto.MoveInDate,
                MonthlyRent = finalRent,
                Status = "Pending",
                Notes = cleanedNotes
            };

            _context.RentalApplications.Add(application);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Rental application submitted successfully.",
                application.ApplicationId,
                application.TenantId,
                application.PropertyId,
                application.ApplicationDate,
                application.MoveInDate,
                application.MonthlyRent,
                application.Status,
                application.Notes
            });
        }

        [HttpGet("tenant/{userName}")]
        [Authorize(Roles = "Tenant,Admin")]
        public async Task<IActionResult> GetByTenant(string userName)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            if (string.IsNullOrWhiteSpace(userName))
                return BadRequest(new { message = "UserName is required." });

            var isAdmin = IsCurrentUserAdmin();
            var targetUser = await _context.Users.FirstOrDefaultAsync(u => u.UserName == userName.Trim());

            if (!isAdmin)
            {
                if (targetUser == null || targetUser.UserId != currentUserId)
                    return StatusCode(403, new { message = "Access denied. You can only view your own applications." });
            }
            else if (targetUser == null)
            {
                return NotFound(new { message = "User not found." });
            }

            var isTenant = await _context.Tenants.AnyAsync(t => t.UserId == targetUser.UserId);
            if (!isTenant)
                return StatusCode(403, new { message = "Access denied. This user is not a tenant." });

            var result = await _context.RentalApplications
                .Where(a => a.TenantId == targetUser.UserId)
                .OrderByDescending(a => a.ApplicationId)
                .Select(a => new
                {
                    a.ApplicationId,
                    a.PropertyId,
                    PropertyAddress = a.Property.Address,
                    PropertyDistrict = a.Property.District,
                    a.ApplicationDate,
                    a.MoveInDate,
                    a.MonthlyRent,
                    a.Status,
                    a.Notes,
                    LeaseId = a.LeaseContract != null ? (int?)a.LeaseContract.LeaseId : null
                })
                .ToListAsync();

            return Ok(result);
        }

        [HttpGet("landlord/{userName}")]
        [Authorize(Roles = "Landlord,Admin")]
        public async Task<IActionResult> GetByLandlord(string userName)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            if (string.IsNullOrWhiteSpace(userName))
                return BadRequest(new { message = "UserName is required." });

            var isAdmin = IsCurrentUserAdmin();
            var targetUser = await _context.Users.FirstOrDefaultAsync(u => u.UserName == userName.Trim());

            if (!isAdmin)
            {
                if (targetUser == null || targetUser.UserId != currentUserId)
                    return StatusCode(403, new { message = "Access denied. You can only view applications for your own properties." });
            }
            else if (targetUser == null)
            {
                return NotFound(new { message = "User not found." });
            }

            var isLandlord = await _context.Landlords.AnyAsync(l => l.UserId == targetUser.UserId);
            if (!isLandlord)
                return StatusCode(403, new { message = "Access denied. This user is not a landlord." });

            var result = await _context.RentalApplications
                .Where(a => a.Property.LandlordId == targetUser.UserId && a.Status != "Withdrawn")
                .OrderByDescending(a => a.ApplicationId)
                .Select(a => new
                {
                    a.ApplicationId,
                    a.TenantId,
                    a.PropertyId,
                    PropertyAddress = a.Property.Address,
                    PropertyDistrict = a.Property.District,
                    a.ApplicationDate,
                    a.MoveInDate,
                    a.MonthlyRent,
                    a.Status,
                    a.Notes,
                    LeaseId = a.LeaseContract != null ? (int?)a.LeaseContract.LeaseId : null
                })
                .ToListAsync();

            return Ok(result);
        }

        [HttpPut("{id:int}/decide")]
        [Authorize(Roles = "Landlord")]
        public async Task<IActionResult> Decide(int id, [FromBody] DecideApplicationDto dto)
        {
            if (!TryGetCurrentUserId(out var landlordId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            var isLandlord = await _context.Landlords.AnyAsync(l => l.UserId == landlordId);
            if (!isLandlord)
                return StatusCode(403, new { message = "Access denied. Only landlords can decide on applications." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var application = await _context.RentalApplications
                .Include(a => a.Property)
                .Include(a => a.LeaseContract)
                .FirstOrDefaultAsync(a => a.ApplicationId == id);

            if (application == null)
                return NotFound(new { message = "Application not found." });

            if (application.Property.LandlordId != landlordId)
                return StatusCode(403, new { message = "Access denied. You can only manage applications for your own properties." });

            if (application.Status != "Pending")
                return BadRequest(new { message = $"Application has already been processed (Current status: {application.Status})." });

            var cleanedNotes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();
            if (cleanedNotes != null && cleanedNotes.Length > 500)
                return BadRequest(new { message = "Notes cannot exceed 500 characters." });

            if (!dto.IsApproved)
            {
                application.Status = "Rejected";
                if (cleanedNotes != null)
                {
                    application.Notes = cleanedNotes;
                }

                await _context.SaveChangesAsync();
                return Ok(new
                {
                    message = "Application rejected.",
                    application.ApplicationId,
                    application.Status,
                    application.Notes
                });
            }

            var startDate = dto.StartDate ?? application.MoveInDate ?? DateOnly.FromDateTime(DateTime.Today);
            if (dto.EndDate == null || dto.EndDate.Value <= startDate)
                return BadRequest(new { message = "End date must be after start date." });

            var deposit = dto.SecurityDeposit ?? 0m;
            if (deposit < 0 || deposit > 100000000m)
                return BadRequest(new { message = "Security deposit must be between 0 and 100,000,000 EGP." });

            if (!string.IsNullOrWhiteSpace(dto.TermsAndConditions) && dto.TermsAndConditions.Trim().Length > 1000)
                return BadRequest(new { message = "Terms and conditions cannot exceed 1000 characters." });

            if (application.LeaseContract != null)
                return BadRequest(new { message = "A lease contract already exists for this application." });

            if (application.Property.Status != "Available")
                return BadRequest(new { message = "This property is no longer available." });

            var hasActiveLease = await _context.LeaseContracts
                .AnyAsync(l => l.Application.PropertyId == application.PropertyId && l.Status == "Active");
            if (hasActiveLease)
                return BadRequest(new { message = "This property already has an active lease contract." });

            application.Status = "Approved";
            application.Property.Status = "Rented";
            if (cleanedNotes != null)
            {
                application.Notes = cleanedNotes;
            }

            // Auto-reject competing pending applications for the same property
            var otherPendingApps = await _context.RentalApplications
                .Where(a =>
                    a.PropertyId == application.PropertyId &&
                    a.ApplicationId != application.ApplicationId &&
                    a.Status == "Pending")
                .ToListAsync();

            foreach (var other in otherPendingApps)
            {
                other.Status = "Rejected";
                other.Notes = "Property was rented to another applicant.";
            }

            // Auto-cancel scheduled viewings for the now-rented property
            var scheduledViewings = await _context.PropertyViewings
                .Where(v =>
                    v.PropertyId == application.PropertyId &&
                    v.Status == "Scheduled")
                .ToListAsync();

            foreach (var viewing in scheduledViewings)
            {
                viewing.Status = "Cancelled";
                viewing.FeedbackNotes = "Automatically cancelled because the property has been rented.";
            }

            var lease = new LeaseContract
            {
                ApplicationId = application.ApplicationId,
                StartDate = startDate,
                EndDate = dto.EndDate.Value,
                SecurityDeposit = deposit,
                TermsAndConditions = string.IsNullOrWhiteSpace(dto.TermsAndConditions) ? null : dto.TermsAndConditions.Trim(),
                Status = "Active"
            };

            _context.LeaseContracts.Add(lease);

            var today = DateOnly.FromDateTime(DateTime.Today);
            var monthlyRent = application.MonthlyRent ?? application.Property.Price;
            var initialInvoices = BillingLifecycleHelper.BuildInitialInvoicesForLease(lease, monthlyRent, today);
            if (initialInvoices.Count > 0)
            {
                _context.Invoices.AddRange(initialInvoices);
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Application approved and lease contract created.",
                application.ApplicationId,
                ApplicationStatus = application.Status,
                application.Notes,
                CancelledViewingsCount = scheduledViewings.Count,
                GeneratedInvoicesCount = initialInvoices.Count,
                Lease = new
                {
                    lease.LeaseId,
                    lease.ApplicationId,
                    lease.StartDate,
                    lease.EndDate,
                    lease.SecurityDeposit,
                    lease.TermsAndConditions,
                    lease.Status
                }
            });
        }

        [HttpPut("{id:int}/cancel")]
        [Authorize(Roles = "Tenant")]
        public async Task<IActionResult> Cancel(int id, [FromQuery] string? userName = null, [FromQuery] string? notes = null)
        {
            if (!TryGetCurrentUserId(out var tenantId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            var isTenant = await _context.Tenants.AnyAsync(t => t.UserId == tenantId);
            if (!isTenant)
                return StatusCode(403, new { message = "Access denied. Only tenants can cancel applications." });

            var application = await _context.RentalApplications
                .Include(a => a.LeaseContract)
                .FirstOrDefaultAsync(a => a.ApplicationId == id);

            if (application == null)
                return NotFound(new { message = "Application not found." });

            if (application.TenantId != tenantId)
                return StatusCode(403, new { message = "Access denied. You can only cancel your own applications." });

            if (application.Status != "Pending")
                return BadRequest(new { message = $"Only pending applications can be cancelled (Current status: {application.Status})." });

            if (application.LeaseContract != null)
                return BadRequest(new { message = "Cannot cancel an application that already has a lease contract." });

            if (!string.IsNullOrWhiteSpace(notes))
            {
                var trimmedNotes = notes.Trim();
                if (trimmedNotes.Length > 500)
                    return BadRequest(new { message = "Notes cannot exceed 500 characters." });

                application.Notes = trimmedNotes;
            }

            application.Status = "Withdrawn";
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Application withdrawn successfully.",
                application.ApplicationId,
                application.Status,
                application.Notes
            });
        }
    }
}
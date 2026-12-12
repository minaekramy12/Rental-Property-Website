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
    public class LeasesController : ControllerBase
    {
        private readonly AppDbContext _context;

        private static readonly HashSet<string> ValidRelationships = new(StringComparer.OrdinalIgnoreCase)
        {
            "Spouse", "Child", "Son", "Daughter", "Sibling", "Parent"
        };

        public LeasesController(AppDbContext context)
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

        // 0) للأدمن: عرض كل العقود على المنصة
        [HttpGet("all")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> GetAllForAdmin()
        {
            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var leases = await _context.LeaseContracts
                .OrderByDescending(l => l.LeaseId)
                .Select(l => new
                {
                    l.LeaseId,
                    l.ApplicationId,
                    l.StartDate,
                    l.EndDate,
                    l.SecurityDeposit,
                    l.TermsAndConditions,
                    l.Status,
                    MonthlyRent = l.Application.MonthlyRent,
                    PropertyAddress = l.Application.Property.Address,
                    PropertyDistrict = l.Application.Property.District,
                    OccupantsCount = l.LeaseOccupants.Count
                })
                .ToListAsync();

            return Ok(leases);
        }

        // 1) عرض عقد محدد بكل تفاصيله والمرافقين اللي فيه (لطرفي العقد أو الأدمن فقط)
        [HttpGet("{leaseId:int}")]
        public async Task<IActionResult> GetById(int leaseId)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var lease = await _context.LeaseContracts
                .Where(l => l.LeaseId == leaseId)
                .Select(l => new
                {
                    l.LeaseId,
                    l.ApplicationId,
                    l.StartDate,
                    l.EndDate,
                    l.SecurityDeposit,
                    l.TermsAndConditions,
                    l.Status,
                    MonthlyRent = l.Application.MonthlyRent,
                    TenantId = l.Application.TenantId,
                    Property = new
                    {
                        l.Application.Property.PropertyId,
                        l.Application.Property.LandlordId,
                        l.Application.Property.Address,
                        l.Application.Property.District,
                        l.Application.Property.MaxOccupants
                    },
                    Occupants = l.LeaseOccupants
                        .OrderBy(o => o.OccupantNo)
                        .Select(o => new
                        {
                            o.OccupantNo,
                            o.Fname,
                            o.Lname,
                            o.Relationship,
                            o.DateOfBirth
                        })
                        .ToList()
                })
                .FirstOrDefaultAsync();

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            var isParty = lease.TenantId == currentUserId || lease.Property.LandlordId == currentUserId;
            if (!isParty && !IsCurrentUserAdmin())
                return StatusCode(403, new { message = "Access denied. You can only view your own lease contracts." });

            return Ok(lease);
        }

        // 2) عرض كل عقود مستخدم معين (للمستخدم نفسه أو الأدمن فقط)
        [HttpGet("user/{userName}")]
        public async Task<IActionResult> GetByUser(string userName)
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
                    return StatusCode(403, new { message = "Access denied. You can only view your own leases." });
            }
            else if (targetUser == null)
            {
                return NotFound(new { message = "User not found." });
            }

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var leases = await _context.LeaseContracts
                .Where(l => l.Application.TenantId == targetUser.UserId || l.Application.Property.LandlordId == targetUser.UserId)
                .OrderByDescending(l => l.LeaseId)
                .Select(l => new
                {
                    l.LeaseId,
                    l.ApplicationId,
                    l.StartDate,
                    l.EndDate,
                    l.SecurityDeposit,
                    l.TermsAndConditions,
                    l.Status,
                    MonthlyRent = l.Application.MonthlyRent,
                    PropertyAddress = l.Application.Property.Address,
                    PropertyDistrict = l.Application.Property.District,
                    OccupantsCount = l.LeaseOccupants.Count
                })
                .ToListAsync();

            return Ok(leases);
        }

        // 3) للأدمن: تعديل تفاصيل عقد نشط (التواريخ، مبلغ التأمين، الشروط والأحكام)
        [HttpPut("{leaseId:int}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> Update(int leaseId, [FromBody] UpdateLeaseDto dto)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            if (!IsCurrentUserAdmin() || !await _context.Admins.AnyAsync(a => a.UserId == currentUserId))
                return StatusCode(403, new { message = "Access denied. Only admins can update lease contract details." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var lease = await _context.LeaseContracts
                .FirstOrDefaultAsync(l => l.LeaseId == leaseId);

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            if (lease.Status != "Active")
                return BadRequest(new { message = $"Only active leases can be updated (Current status: {lease.Status})." });

            var newStartDate = dto.StartDate ?? lease.StartDate;
            if (!dto.EndDate.HasValue || dto.EndDate.Value <= newStartDate)
                return BadRequest(new { message = "End date must be after start date." });

            var today = DateOnly.FromDateTime(DateTime.Today);
            if (dto.EndDate.Value < today)
                return BadRequest(new { message = "End date cannot be in the past for an active lease. Use Terminate Lease to end it early." });

            if (dto.SecurityDeposit < 0 || dto.SecurityDeposit > 100000000m)
                return BadRequest(new { message = "Security deposit must be between 0 and 100,000,000 EGP." });

            var cleanedTerms = string.IsNullOrWhiteSpace(dto.TermsAndConditions)
                ? null
                : dto.TermsAndConditions.Trim();

            if (cleanedTerms != null && cleanedTerms.Length > 1000)
                return BadRequest(new { message = "Terms and conditions cannot exceed 1000 characters." });

            lease.StartDate = newStartDate;
            lease.EndDate = dto.EndDate.Value;
            lease.SecurityDeposit = dto.SecurityDeposit;
            lease.TermsAndConditions = cleanedTerms;

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Lease contract updated successfully.",
                lease.LeaseId,
                lease.StartDate,
                lease.EndDate,
                lease.SecurityDeposit,
                lease.TermsAndConditions,
                lease.Status
            });
        }

        // 4) إضافة مرافق جديد للعقد (لمالك العقار أو الأدمن فقط)
        [HttpPost("{leaseId:int}/occupants")]
        [Authorize(Roles = "Landlord,Admin")]
        public async Task<IActionResult> AddOccupant(int leaseId, [FromBody] AddOccupantDto dto)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            if (string.IsNullOrWhiteSpace(dto.Fname) || string.IsNullOrWhiteSpace(dto.Lname))
                return BadRequest(new { message = "First name and last name are required." });

            if (dto.Fname.Trim().Length > 50 || dto.Lname.Trim().Length > 50)
                return BadRequest(new { message = "First name and last name cannot exceed 50 characters." });

            string? normalizedRelationship = null;
            if (!string.IsNullOrWhiteSpace(dto.Relationship))
            {
                var trimmedRel = dto.Relationship.Trim();
                normalizedRelationship = ValidRelationships
                    .FirstOrDefault(r => r.Equals(trimmedRel, StringComparison.OrdinalIgnoreCase));

                if (normalizedRelationship == null)
                {
                    return BadRequest(new
                    {
                        message = "Invalid relationship. Allowed values: Spouse, Child, Son, Daughter, Sibling, Parent."
                    });
                }
            }

            if (dto.DateOfBirth.HasValue && dto.DateOfBirth.Value > DateOnly.FromDateTime(DateTime.Today))
                return BadRequest(new { message = "Date of birth cannot be in the future." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var lease = await _context.LeaseContracts
                .Include(l => l.Application)
                    .ThenInclude(a => a.Property)
                .FirstOrDefaultAsync(l => l.LeaseId == leaseId);

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            var isAdmin = IsCurrentUserAdmin() && await _context.Admins.AnyAsync(a => a.UserId == currentUserId);
            var isLandlordOwner = lease.Application.Property.LandlordId == currentUserId
                                  && await _context.Landlords.AnyAsync(l => l.UserId == currentUserId);

            if (!isLandlordOwner && !isAdmin)
                return StatusCode(403, new { message = "Access denied. Only the property landlord or an admin can add occupants to this lease." });

            if (lease.Status != "Active")
                return BadRequest(new { message = "Cannot add occupants to an inactive lease contract." });

            var maxOccupants = lease.Application.Property.MaxOccupants;
            const int maxAttempts = 3;

            for (var attempt = 1; attempt <= maxAttempts; attempt++)
            {
                var currentOccupants = await _context.LeaseOccupants
                    .AsNoTracking()
                    .Where(o => o.LeaseId == leaseId)
                    .Select(o => o.OccupantNo)
                    .ToListAsync();

                if (maxOccupants.HasValue && currentOccupants.Count >= maxOccupants.Value)
                    return BadRequest(new { message = "Maximum number of occupants for this property has been reached." });

                var nextOccupantNo = currentOccupants.Count > 0 ? currentOccupants.Max() + 1 : 1;

                var occupant = new LeaseOccupant
                {
                    LeaseId = leaseId,
                    OccupantNo = nextOccupantNo,
                    Fname = dto.Fname.Trim(),
                    Lname = dto.Lname.Trim(),
                    Relationship = normalizedRelationship,
                    DateOfBirth = dto.DateOfBirth
                };

                _context.LeaseOccupants.Add(occupant);

                try
                {
                    await _context.SaveChangesAsync();

                    return Ok(new
                    {
                        message = "Occupant added successfully.",
                        occupant.LeaseId,
                        occupant.OccupantNo,
                        occupant.Fname,
                        occupant.Lname,
                        occupant.Relationship,
                        occupant.DateOfBirth
                    });
                }
                catch (DbUpdateException)
                {
                    _context.Entry(occupant).State = EntityState.Detached;

                    if (attempt == maxAttempts)
                        return Conflict(new { message = "Could not add occupant due to a concurrent update. Please try again." });
                }
            }

            return Conflict(new { message = "Could not add occupant. Please try again." });
        }

        // 5) حذف مرافق من العقد (لمالك العقار أو الأدمن فقط)
        [HttpDelete("{leaseId:int}/occupants/{occupantNo:int}")]
        [Authorize(Roles = "Landlord,Admin")]
        public async Task<IActionResult> RemoveOccupant(int leaseId, int occupantNo, [FromQuery] string? userName = null)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var lease = await _context.LeaseContracts
                .Include(l => l.Application)
                    .ThenInclude(a => a.Property)
                .Include(l => l.LeaseOccupants)
                .FirstOrDefaultAsync(l => l.LeaseId == leaseId);

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            var isAdmin = IsCurrentUserAdmin() && await _context.Admins.AnyAsync(a => a.UserId == currentUserId);
            var isLandlordOwner = lease.Application.Property.LandlordId == currentUserId
                                  && await _context.Landlords.AnyAsync(l => l.UserId == currentUserId);

            if (!isLandlordOwner && !isAdmin)
                return StatusCode(403, new { message = "Access denied. Only the property landlord or an admin can remove occupants from this lease." });

            if (lease.Status != "Active")
                return BadRequest(new { message = "Cannot remove occupants from an inactive lease contract." });

            var occupant = await _context.LeaseOccupants
                .FirstOrDefaultAsync(o => o.LeaseId == leaseId && o.OccupantNo == occupantNo);

            if (occupant == null)
                return NotFound(new { message = "Occupant not found." });

            _context.LeaseOccupants.Remove(occupant);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Occupant removed successfully." });
        }

        // 6) إنهاء عقد إيجار نشط وإعادة الشقة لحالة Available إن كانت Rented (لمالك العقار أو الأدمن فقط)
        [HttpPut("{leaseId:int}/terminate")]
        [Authorize(Roles = "Landlord,Admin")]
        public async Task<IActionResult> Terminate(int leaseId, [FromQuery] string? userName = null)
        {
            if (!TryGetCurrentUserId(out var currentUserId))
                return Unauthorized(new { message = "Invalid or missing authentication token." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var lease = await _context.LeaseContracts
                .Include(l => l.Application)
                    .ThenInclude(a => a.Property)
                .FirstOrDefaultAsync(l => l.LeaseId == leaseId);

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            var isAdmin = IsCurrentUserAdmin() && await _context.Admins.AnyAsync(a => a.UserId == currentUserId);
            var isLandlordOwner = lease.Application.Property.LandlordId == currentUserId
                                  && await _context.Landlords.AnyAsync(l => l.UserId == currentUserId);

            if (!isLandlordOwner && !isAdmin)
                return StatusCode(403, new { message = "Access denied. Only the property landlord or an admin can terminate this lease." });

            if (lease.Status != "Active")
                return BadRequest(new { message = $"Only active leases can be terminated (Current status: {lease.Status})." });

            lease.Status = "Terminated";

            var property = lease.Application.Property;
            var hasOtherActiveLease = await _context.LeaseContracts.AnyAsync(l =>
                l.LeaseId != leaseId &&
                l.Application.PropertyId == property.PropertyId &&
                l.Status == "Active");

            if (property.Status == "Rented" && !hasOtherActiveLease)
            {
                property.Status = "Available";
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = property.Status == "Available"
                    ? "Lease terminated and property is now Available."
                    : $"Lease terminated. Property status remains \"{property.Status}\".",
                lease.LeaseId,
                lease.Status,
                PropertyStatus = property.Status
            });
        }
    }
}
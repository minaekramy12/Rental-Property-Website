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
    public class ViewingsController : ControllerBase
    {
        private readonly AppDbContext _context;

        private static readonly HashSet<string> ValidStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Scheduled", "Completed", "Cancelled", "No-Show"
        };

        public ViewingsController(AppDbContext context)
        {
            _context = context;
        }

        private int GetCurrentUserId()
        {
            var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.Parse(idClaim!);
        }

        private string GetCurrentUserRole()
        {
            return User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;
        }

        private static ViewingResponseDto MapToDto(PropertyViewing v)
        {
            return new ViewingResponseDto
            {
                TenantId = v.TenantId,
                TenantName = v.Tenant?.User != null
                    ? $"{v.Tenant.User.Fname} {v.Tenant.User.Lname}"
                    : string.Empty,
                TenantPhone = v.Tenant?.User?.Phone,
                PropertyId = v.PropertyId,
                PropertyAddress = v.Property?.Address ?? string.Empty,
                PropertyDistrict = v.Property?.District ?? string.Empty,
                PropertyPrice = v.Property?.Price ?? 0m,
                LandlordId = v.Property?.LandlordId ?? 0,
                LandlordName = v.Property?.Landlord?.User != null
                    ? $"{v.Property.Landlord.User.Fname} {v.Property.Landlord.User.Lname}"
                    : string.Empty,
                LandlordPhone = v.Property?.Landlord?.User?.Phone,
                ViewingDate = v.ViewingDate,
                ViewingTime = v.ViewingTime.ToString("HH:mm"),
                Status = v.Status,
                FeedbackNotes = v.FeedbackNotes
            };
        }

        [HttpPost]
        [Authorize(Roles = "Tenant")]
        public async Task<ActionResult<ViewingResponseDto>> Schedule([FromBody] CreateViewingDto dto)
        {
            var tenantId = GetCurrentUserId();

            if (!await _context.Tenants.AnyAsync(t => t.UserId == tenantId))
                return StatusCode(403, new { message = "Only tenants can schedule property viewings." });

            if (!TimeOnly.TryParse(dto.ViewingTime.Trim(), out var parsedTime))
                return BadRequest(new { message = "Invalid viewingTime format. Use HH:mm (e.g. 14:30)." });

            var today = DateOnly.FromDateTime(DateTime.Today);
            if (dto.ViewingDate < today)
                return BadRequest(new { message = "Viewing date cannot be in the past." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var property = await _context.RentalProperties
                .FirstOrDefaultAsync(p => p.PropertyId == dto.PropertyId);

            if (property == null)
                return NotFound(new { message = "Property not found." });

            if (property.LandlordId == tenantId)
                return BadRequest(new { message = "You cannot schedule a viewing for your own property." });

            if (property.Status != "Available")
                return BadRequest(new { message = "You can only schedule viewings for available properties." });

            var cleanedNotes = string.IsNullOrWhiteSpace(dto.FeedbackNotes) ? null : dto.FeedbackNotes.Trim();

            var existingViewing = await _context.PropertyViewings
                .FirstOrDefaultAsync(v =>
                    v.TenantId == tenantId &&
                    v.PropertyId == dto.PropertyId &&
                    v.ViewingDate == dto.ViewingDate);

            if (existingViewing != null)
            {
                if (existingViewing.Status == "Cancelled")
                {
                    existingViewing.ViewingTime = parsedTime;
                    existingViewing.Status = "Scheduled";
                    existingViewing.FeedbackNotes = cleanedNotes;
                }
                else
                {
                    return Conflict(new
                    {
                        message = $"You already have a viewing record for this property on {dto.ViewingDate:yyyy-MM-dd} (Status: {existingViewing.Status})."
                    });
                }
            }
            else
            {
                var viewing = new PropertyViewing
                {
                    TenantId = tenantId,
                    PropertyId = dto.PropertyId,
                    ViewingDate = dto.ViewingDate,
                    ViewingTime = parsedTime,
                    Status = "Scheduled",
                    FeedbackNotes = cleanedNotes
                };

                _context.PropertyViewings.Add(viewing);
            }

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                return Conflict(new { message = "A viewing for this property on this date already exists." });
            }

            var saved = await _context.PropertyViewings
                .Include(v => v.Tenant).ThenInclude(t => t.User)
                .Include(v => v.Property).ThenInclude(p => p.Landlord).ThenInclude(l => l.User)
                .FirstAsync(v =>
                    v.TenantId == tenantId &&
                    v.PropertyId == dto.PropertyId &&
                    v.ViewingDate == dto.ViewingDate);

            return Ok(MapToDto(saved));
        }

        [HttpGet("my")]
        [Authorize(Roles = "Tenant")]
        public async Task<ActionResult<List<ViewingResponseDto>>> GetMyViewings()
        {
            var tenantId = GetCurrentUserId();

            var viewings = await _context.PropertyViewings
                .Include(v => v.Tenant).ThenInclude(t => t.User)
                .Include(v => v.Property).ThenInclude(p => p.Landlord).ThenInclude(l => l.User)
                .Where(v => v.TenantId == tenantId)
                .OrderByDescending(v => v.ViewingDate)
                .ThenByDescending(v => v.ViewingTime)
                .ToListAsync();

            return Ok(viewings.Select(MapToDto).ToList());
        }

        [HttpGet("landlord")]
        [Authorize(Roles = "Landlord")]
        public async Task<ActionResult<List<ViewingResponseDto>>> GetLandlordViewings([FromQuery] string? status)
        {
            var landlordId = GetCurrentUserId();

            var query = _context.PropertyViewings
                .Include(v => v.Tenant).ThenInclude(t => t.User)
                .Include(v => v.Property).ThenInclude(p => p.Landlord).ThenInclude(l => l.User)
                .Where(v => v.Property.LandlordId == landlordId);

            if (!string.IsNullOrWhiteSpace(status))
            {
                var st = status.Trim();
                query = query.Where(v => v.Status == st);
            }

            var viewings = await query
                .OrderByDescending(v => v.ViewingDate)
                .ThenByDescending(v => v.ViewingTime)
                .ToListAsync();

            return Ok(viewings.Select(MapToDto).ToList());
        }

        [HttpGet("all")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<List<ViewingResponseDto>>> GetAllViewings([FromQuery] string? status)
        {
            var query = _context.PropertyViewings
                .Include(v => v.Tenant).ThenInclude(t => t.User)
                .Include(v => v.Property).ThenInclude(p => p.Landlord).ThenInclude(l => l.User)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(status))
            {
                var st = status.Trim();
                query = query.Where(v => v.Status == st);
            }

            var viewings = await query
                .OrderByDescending(v => v.ViewingDate)
                .ThenByDescending(v => v.ViewingTime)
                .ToListAsync();

            return Ok(viewings.Select(MapToDto).ToList());
        }

        [HttpPut("{propertyId:int}/{tenantId:int}/{viewingDate}")]
        public async Task<ActionResult<ViewingResponseDto>> UpdateStatus(
            int propertyId,
            int tenantId,
            DateOnly viewingDate,
            [FromBody] UpdateViewingStatusDto dto)
        {
            var normalizedStatus = ValidStatuses
                .FirstOrDefault(s => s.Equals(dto.Status.Trim(), StringComparison.OrdinalIgnoreCase));

            if (normalizedStatus == null)
                return BadRequest(new { message = "Invalid status. Allowed: Scheduled, Completed, Cancelled, No-Show." });

            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var viewing = await _context.PropertyViewings
                .Include(v => v.Tenant).ThenInclude(t => t.User)
                .Include(v => v.Property).ThenInclude(p => p.Landlord).ThenInclude(l => l.User)
                .FirstOrDefaultAsync(v =>
                    v.PropertyId == propertyId &&
                    v.TenantId == tenantId &&
                    v.ViewingDate == viewingDate);

            if (viewing == null)
                return NotFound(new { message = "Viewing appointment not found." });

            var currentUserId = GetCurrentUserId();
            var role = GetCurrentUserRole();

            if (role == "Tenant")
            {
                if (viewing.TenantId != currentUserId)
                    return StatusCode(403, new { message = "You can only manage your own viewings." });

                if (normalizedStatus != "Cancelled")
                    return StatusCode(403, new { message = "Tenants can only cancel their scheduled viewings." });

                if (viewing.Status != "Scheduled")
                    return BadRequest(new { message = "Only scheduled viewings can be cancelled." });
            }
            else if (role == "Landlord")
            {
                if (viewing.Property.LandlordId != currentUserId)
                    return StatusCode(403, new { message = "You can only manage viewings for your own properties." });
            }
            else if (role != "Admin")
            {
                return Forbid();
            }

            if (normalizedStatus == "Scheduled" &&
                viewing.Status != "Scheduled" &&
                viewing.Property.Status != "Available")
            {
                return BadRequest(new
                {
                    message = $"Cannot reschedule viewing because this property is currently \"{viewing.Property.Status}\"."
                });
            }

            viewing.Status = normalizedStatus;
            if (dto.FeedbackNotes != null)
                viewing.FeedbackNotes = string.IsNullOrWhiteSpace(dto.FeedbackNotes) ? null : dto.FeedbackNotes.Trim();

            await _context.SaveChangesAsync();

            return Ok(MapToDto(viewing));
        }
    }
}
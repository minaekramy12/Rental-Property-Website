using System.ComponentModel.DataAnnotations;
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
    public class PropertiesController : ControllerBase
    {
        private readonly AppDbContext _context;

        private static readonly HashSet<string> ValidStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Pending Approval", "Available", "Rented", "Under Maintenance", "Inactive"
        };

        private static readonly HashSet<string> LandlordAllowedStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Available", "Under Maintenance", "Inactive"
        };

        public PropertiesController(AppDbContext context)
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

        private static PropertyResponseDto MapToDto(
            RentalProperty p,
            Dictionary<int, (decimal? Avg, int? Count)> ratings)
        {
            ratings.TryGetValue(p.PropertyId, out var rating);

            return new PropertyResponseDto
            {
                PropertyId = p.PropertyId,
                LandlordId = p.LandlordId,
                LandlordName = p.Landlord?.User != null
                    ? $"{p.Landlord.User.Fname} {p.Landlord.User.Lname}"
                    : string.Empty,
                LandlordUserName = p.Landlord?.User?.UserName ?? string.Empty,
                LandlordPhone = p.Landlord?.User?.Phone,
                AdminId = p.AdminId,
                Address = p.Address,
                District = p.District,
                RoomsCount = p.RoomsCount,
                BathroomsCount = p.BathroomsCount,
                Size = p.Size,
                Price = p.Price,
                MaxOccupants = p.MaxOccupants,
                Status = p.Status,
                Description = p.Description,
                AvgRating = rating.Avg ?? 0m,
                ReviewCount = rating.Count ?? 0,
                Amenities = p.Amenities
                    .OrderBy(a => a.Name)
                    .Select(a => new AmenityDto
                    {
                        AmenityId = a.AmenityId,
                        Name = a.Name,
                        Description = a.Description
                    })
                    .ToList()
            };
        }

        // 1. تصفح وبحث العقارات المتاحة فقط (للكل والمستأجرين)
        // GET: api/Properties?district=Maadi&minPrice=10000&maxPrice=30000&minRooms=2&amenityId=1&search=bright
        [HttpGet]
        [AllowAnonymous]
        public async Task<ActionResult<List<PropertyResponseDto>>> GetAvailable(
            [FromQuery] string? district,
            [FromQuery, Range(0, 100000000, ErrorMessage = "Minimum price must be between 0 and 100,000,000.")] decimal? minPrice,
            [FromQuery, Range(0, 100000000, ErrorMessage = "Maximum price must be between 0 and 100,000,000.")] decimal? maxPrice,
            [FromQuery, Range(1, 50, ErrorMessage = "Minimum rooms must be between 1 and 50.")] int? minRooms,
            [FromQuery, Range(1, int.MaxValue, ErrorMessage = "Invalid amenity ID.")] int? amenityId,
            [FromQuery] string? search)
        {
            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var query = _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .Where(p => p.Status == "Available");

            if (!string.IsNullOrWhiteSpace(district))
            {
                var d = district.Trim().ToLower();
                query = query.Where(p => p.District.ToLower().Contains(d));
            }

            if (minPrice.HasValue)
                query = query.Where(p => p.Price >= minPrice.Value);

            if (maxPrice.HasValue)
                query = query.Where(p => p.Price <= maxPrice.Value);

            if (minRooms.HasValue)
                query = query.Where(p => p.RoomsCount >= minRooms.Value);

            if (amenityId.HasValue)
                query = query.Where(p => p.Amenities.Any(a => a.AmenityId == amenityId.Value));

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(p =>
                    p.Address.ToLower().Contains(s) ||
                    p.District.ToLower().Contains(s) ||
                    (p.Description != null && p.Description.ToLower().Contains(s)));
            }

            var properties = await query.OrderByDescending(p => p.PropertyId).ToListAsync();
            var ratings = await _context.VwRentalPropertyRatings
                .ToDictionaryAsync(r => r.PropertyId, r => (Avg: (decimal?)r.AvgRating, Count: (int?)r.ReviewCount));

            return Ok(properties.Select(p => MapToDto(p, ratings)).ToList());
        }

        // 2. للأدمن: عرض كل العقارات بكل حالاتها مع فلترة
        // GET: api/Properties/all?status=Pending Approval
        [HttpGet("all")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<List<PropertyResponseDto>>> GetAllForAdmin(
            [FromQuery] string? status,
            [FromQuery] string? search)
        {
            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var query = _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(status))
            {
                var st = status.Trim();
                query = query.Where(p => p.Status == st);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(p =>
                    p.Address.ToLower().Contains(s) ||
                    p.District.ToLower().Contains(s) ||
                    p.Landlord.User.Fname.ToLower().Contains(s) ||
                    p.Landlord.User.Lname.ToLower().Contains(s));
            }

            var properties = await query.OrderByDescending(p => p.PropertyId).ToListAsync();
            var ratings = await _context.VwRentalPropertyRatings
                .ToDictionaryAsync(r => r.PropertyId, r => (Avg: (decimal?)r.AvgRating, Count: (int?)r.ReviewCount));

            return Ok(properties.Select(p => MapToDto(p, ratings)).ToList());
        }

        // 3. للمالك: عرض كل شققه الشخصية (يقرأ هويته من التوكن مباشرة)
        // GET: api/Properties/my
        [HttpGet("my")]
        [Authorize(Roles = "Landlord")]
        public async Task<ActionResult<List<PropertyResponseDto>>> GetMyProperties()
        {
            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var landlordId = GetCurrentUserId();

            var properties = await _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .Where(p => p.LandlordId == landlordId)
                .OrderByDescending(p => p.PropertyId)
                .ToListAsync();

            var ratings = await _context.VwRentalPropertyRatings
                .ToDictionaryAsync(r => r.PropertyId, r => (Avg: (decimal?)r.AvgRating, Count: (int?)r.ReviewCount));

            return Ok(properties.Select(p => MapToDto(p, ratings)).ToList());
        }

        // 4. تفاصيل شقة واحدة بالـ ID
        // GET: api/Properties/1
        [HttpGet("{id:int}")]
        [AllowAnonymous]
        public async Task<ActionResult<PropertyResponseDto>> GetById(int id)
        {
            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var property = await _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .FirstOrDefaultAsync(p => p.PropertyId == id);

            if (property == null)
                return NotFound(new { message = "Property not found." });

            var ratings = await _context.VwRentalPropertyRatings
                .Where(r => r.PropertyId == id)
                .ToDictionaryAsync(r => r.PropertyId, r => (Avg: (decimal?)r.AvgRating, Count: (int?)r.ReviewCount));

            return Ok(MapToDto(property, ratings));
        }

        // 5. للمالك: إضافة شقة جديدة مع اختيار الـ Amenities (تنزل Pending Approval)
        // POST: api/Properties
        [HttpPost]
        [Authorize(Roles = "Landlord")]
        public async Task<ActionResult<PropertyResponseDto>> Create([FromBody] Add_PropertyDtos dto)
        {
            var landlordId = GetCurrentUserId();

            if (!await _context.Landlords.AnyAsync(l => l.UserId == landlordId))
                return Forbid();

            var property = new RentalProperty
            {
                LandlordId = landlordId,
                Address = dto.Address.Trim(),
                District = dto.District.Trim(),
                RoomsCount = dto.RoomsCount,
                BathroomsCount = dto.BathroomsCount,
                Size = dto.Size,
                Price = dto.Price,
                MaxOccupants = dto.MaxOccupants,
                Status = "Pending Approval",
                Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim()
            };

            if (dto.AmenityIds.Count > 0)
            {
                var amenities = await _context.Amenities
                    .Where(a => dto.AmenityIds.Contains(a.AmenityId))
                    .ToListAsync();
                foreach (var amenity in amenities)
                    property.Amenities.Add(amenity);
            }

            _context.RentalProperties.Add(property);
            await _context.SaveChangesAsync();

            var created = await _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .FirstAsync(p => p.PropertyId == property.PropertyId);

            var ratings = new Dictionary<int, (decimal? Avg, int? Count)>();
            return CreatedAtAction(nameof(GetById), new { id = created.PropertyId }, MapToDto(created, ratings));
        }

        // 6. للمالك: تعديل شقته هو فقط + تحديث الـ Amenities
        // PUT: api/Properties/23
        [HttpPut("{id:int}")]
        [Authorize(Roles = "Landlord")]
        public async Task<ActionResult<PropertyResponseDto>> Update(int id, [FromBody] UpdatePropertyDto dto)
        {
            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var landlordId = GetCurrentUserId();

            var property = await _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .FirstOrDefaultAsync(p => p.PropertyId == id);

            if (property == null)
                return NotFound(new { message = "Property not found." });

            if (property.LandlordId != landlordId)
                return StatusCode(403, new { message = "You can only edit your own properties." });

            var activeLease = await _context.LeaseContracts
                .Include(l => l.LeaseOccupants)
                .FirstOrDefaultAsync(l => l.Application.PropertyId == id && l.Status == "Active");

            var hasActiveLease = activeLease != null;
            var isRentedOrLeased = property.Status == "Rented" || hasActiveLease;

            var newAddress = dto.Address.Trim();
            var newDistrict = dto.District.Trim();

            if (isRentedOrLeased)
            {
                var coreSpecChanged =
                    !string.Equals(property.Address, newAddress, StringComparison.Ordinal) ||
                    !string.Equals(property.District, newDistrict, StringComparison.Ordinal) ||
                    property.RoomsCount != dto.RoomsCount ||
                    property.BathroomsCount != dto.BathroomsCount ||
                    property.Size != dto.Size ||
                    property.Price != dto.Price;

                if (coreSpecChanged)
                {
                    return BadRequest(new
                    {
                        message = "Cannot modify core property specs (address, district, rooms, bathrooms, size, or price) while the property is rented or has an active lease."
                    });
                }

                if (!property.MaxOccupants.HasValue && dto.MaxOccupants.HasValue)
                {
                    return BadRequest(new
                    {
                        message = "Cannot add a Max Occupants limit while the property is rented or has an active lease."
                    });
                }

                if (property.MaxOccupants.HasValue &&
                    dto.MaxOccupants.HasValue &&
                    dto.MaxOccupants.Value < property.MaxOccupants.Value)
                {
                    return BadRequest(new
                    {
                        message = $"Cannot lower Max Occupants below {property.MaxOccupants.Value} while the property is rented or has an active lease."
                    });
                }

                var currentOccupantsCount = activeLease?.LeaseOccupants.Count ?? 0;
                if (dto.MaxOccupants.HasValue && dto.MaxOccupants.Value < currentOccupantsCount)
                {
                    return BadRequest(new
                    {
                        message = $"Max Occupants cannot be lower than the {currentOccupantsCount} currently registered lease occupant(s)."
                    });
                }
            }

            // منع المالك من تجاوز موافقة أو رفض/تعطيل الأدمن أو تغيير شقة مؤجرة
            if (!string.IsNullOrWhiteSpace(dto.Status))
            {
                var requested = dto.Status.Trim();

                if (!requested.Equals(property.Status, StringComparison.OrdinalIgnoreCase))
                {
                    if (property.Status == "Pending Approval")
                        return BadRequest(new { message = "Cannot change status while this property is pending Admin approval." });

                    if (property.Status == "Rented")
                        return BadRequest(new { message = "Cannot change status while this property is rented." });

                    if (property.Status == "Inactive")
                    {
                        if (hasActiveLease)
                            return BadRequest(new { message = "Cannot change status while this property has an active lease. Contact an Admin." });

                        if (!requested.Equals("Pending Approval", StringComparison.OrdinalIgnoreCase))
                            return BadRequest(new { message = "Inactive or rejected properties cannot be set to Available directly. Resubmit for Admin approval instead." });

                        property.Status = "Pending Approval";
                        property.AdminId = null;
                    }
                    else
                    {
                        var normalizedRequested = LandlordAllowedStatuses
                            .FirstOrDefault(s => s.Equals(requested, StringComparison.OrdinalIgnoreCase));

                        if (normalizedRequested == null)
                            return BadRequest(new { message = "Landlord can only set status to: Available, Under Maintenance, or Inactive." });

                        if (normalizedRequested == "Available" && hasActiveLease)
                            return BadRequest(new { message = "Cannot set status to 'Available' while this property has an active lease." });

                        property.Status = normalizedRequested;
                    }
                }
            }

            if (!isRentedOrLeased)
            {
                property.Address = newAddress;
                property.District = newDistrict;
                property.RoomsCount = dto.RoomsCount;
                property.BathroomsCount = dto.BathroomsCount;
                property.Size = dto.Size;
                property.Price = dto.Price;
            }

            property.MaxOccupants = dto.MaxOccupants;
            property.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();

            // تحديث جدول Property_Amenity
            property.Amenities.Clear();
            if (dto.AmenityIds.Count > 0)
            {
                var amenities = await _context.Amenities
                    .Where(a => dto.AmenityIds.Contains(a.AmenityId))
                    .ToListAsync();
                foreach (var amenity in amenities)
                    property.Amenities.Add(amenity);
            }

            await _context.SaveChangesAsync();

            var ratings = await _context.VwRentalPropertyRatings
                .Where(r => r.PropertyId == id)
                .ToDictionaryAsync(r => r.PropertyId, r => (Avg: (decimal?)r.AvgRating, Count: (int?)r.ReviewCount));

            return Ok(MapToDto(property, ratings));
        }

        // 7. للأدمن: الموافقة على الشقة أو تغيير حالتها وتسجيل AdminId
        // PATCH: api/Properties/23/status
        [HttpPatch("{id:int}/status")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<PropertyResponseDto>> UpdateStatus(int id, [FromBody] UpdatePropertyStatusDto dto)
        {
            await LeaseLifecycleHelper.SyncExpiredLeasesAsync(_context);

            var normalizedStatus = ValidStatuses
                .FirstOrDefault(s => s.Equals(dto.Status.Trim(), StringComparison.OrdinalIgnoreCase));

            if (normalizedStatus == null)
                return BadRequest(new
                {
                    message = "Invalid status. Allowed: Pending Approval, Available, Rented, Under Maintenance, Inactive."
                });

            var property = await _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .FirstOrDefaultAsync(p => p.PropertyId == id);

            if (property == null)
                return NotFound(new { message = "Property not found." });

            var hasActiveLease = await _context.LeaseContracts
                .AnyAsync(l => l.Application.PropertyId == id && l.Status == "Active");

            if (normalizedStatus == "Available" && hasActiveLease)
            {
                normalizedStatus = "Rented";
            }
            else if (normalizedStatus == "Rented" && !hasActiveLease)
            {
                return BadRequest(new
                {
                    message = "Cannot set status to 'Rented' because this property has no active lease."
                });
            }

            property.Status = normalizedStatus;
            property.AdminId = GetCurrentUserId();

            await _context.SaveChangesAsync();

            var ratings = await _context.VwRentalPropertyRatings
                .Where(r => r.PropertyId == id)
                .ToDictionaryAsync(r => r.PropertyId, r => (Avg: (decimal?)r.AvgRating, Count: (int?)r.ReviewCount));

            return Ok(MapToDto(property, ratings));
        }

        // 8. للمالك (شقته فقط) أو للأدمن: حذف شقة بأمان
        // DELETE: api/Properties/23
        [HttpDelete("{id:int}")]
        [Authorize(Roles = "Landlord,Admin")]
        public async Task<IActionResult> Delete(int id)
        {
            var property = await _context.RentalProperties
                .Include(p => p.Amenities)
                .Include(p => p.PropertyViewings)
                .Include(p => p.RentalApplications)
                .Include(p => p.PropertyReviews)
                .FirstOrDefaultAsync(p => p.PropertyId == id);

            if (property == null)
                return NotFound(new { message = "Property not found." });

            var role = GetCurrentUserRole();
            if (role == "Landlord" && property.LandlordId != GetCurrentUserId())
                return StatusCode(403, new { message = "You can only delete your own properties." });

            if (property.RentalApplications.Any() || property.PropertyViewings.Any() || property.PropertyReviews.Any())
            {
                return BadRequest(new
                {
                    message = "Cannot delete this property because it has existing applications, viewings, or reviews. Set its status to 'Inactive' instead."
                });
            }

            property.Amenities.Clear();
            _context.RentalProperties.Remove(property);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Property deleted successfully." });
        }
    }
}
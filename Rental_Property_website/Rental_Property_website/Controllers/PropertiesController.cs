using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rental_Property_website.Data;
using Rental_Property_website.DTOs;
using Rental_Property_website.Models;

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
            [FromQuery] decimal? minPrice,
            [FromQuery] decimal? maxPrice,
            [FromQuery] int? minRooms,
            [FromQuery] int? amenityId,
            [FromQuery] string? search)
        {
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
            var landlordId = GetCurrentUserId();

            var property = await _context.RentalProperties
                .Include(p => p.Landlord).ThenInclude(l => l.User)
                .Include(p => p.Amenities)
                .FirstOrDefaultAsync(p => p.PropertyId == id);

            if (property == null)
                return NotFound(new { message = "Property not found." });

            if (property.LandlordId != landlordId)
                return StatusCode(403, new { message = "You can only edit your own properties." });

            property.Address = dto.Address.Trim();
            property.District = dto.District.Trim();
            property.RoomsCount = dto.RoomsCount;
            property.BathroomsCount = dto.BathroomsCount;
            property.Size = dto.Size;
            property.Price = dto.Price;
            property.MaxOccupants = dto.MaxOccupants;
            property.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();

            // منع المالك من تجاوز موافقة الأدمن أو تغيير شقة مؤجرة
            if (!string.IsNullOrWhiteSpace(dto.Status) &&
                property.Status != "Pending Approval" &&
                property.Status != "Rented")
            {
                var requested = dto.Status.Trim();
                if (!LandlordAllowedStatuses.Contains(requested))
                    return BadRequest(new { message = "Landlord can only set status to: Available, Under Maintenance, or Inactive." });

                property.Status = requested;
            }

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
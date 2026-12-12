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
    public class AmenitiesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public AmenitiesController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/Amenities (متاح للكل عشان الفلتر و Checkboxes إضافة الشقة)
        [HttpGet]
        [AllowAnonymous]
        public async Task<ActionResult<List<AmenityDto>>> GetAll()
        {
            var amenities = await _context.Amenities
                .OrderBy(a => a.Name)
                .Select(a => new AmenityDto
                {
                    AmenityId = a.AmenityId,
                    Name = a.Name,
                    Description = a.Description
                })
                .ToListAsync();

            return Ok(amenities);
        }

        // POST: api/Amenities (للأدمن فقط)
        [HttpPost]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<AmenityDto>> Create([FromBody] CreateAmenityDto dto)
        {
            var name = dto.Name.Trim();
            if (string.IsNullOrWhiteSpace(name))
                return BadRequest(new { message = "Amenity name is required." });

            var exists = await _context.Amenities.AnyAsync(a => a.Name.ToLower() == name.ToLower());
            if (exists)
                return Conflict(new { message = "An amenity with this name already exists." });

            var amenity = new Amenity
            {
                Name = name,
                Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim()
            };

            _context.Amenities.Add(amenity);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                return Conflict(new { message = "An amenity with this name already exists." });
            }

            return CreatedAtAction(nameof(GetAll), new { id = amenity.AmenityId }, new AmenityDto
            {
                AmenityId = amenity.AmenityId,
                Name = amenity.Name,
                Description = amenity.Description
            });
        }

        // PUT: api/Amenities/1 (للأدمن فقط)
        [HttpPut("{id:int}")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<AmenityDto>> Update(int id, [FromBody] CreateAmenityDto dto)
        {
            var amenity = await _context.Amenities.FindAsync(id);
            if (amenity == null)
                return NotFound(new { message = "Amenity not found." });

            var name = dto.Name.Trim();
            if (string.IsNullOrWhiteSpace(name))
                return BadRequest(new { message = "Amenity name is required." });

            var exists = await _context.Amenities
                .AnyAsync(a => a.AmenityId != id && a.Name.ToLower() == name.ToLower());
            if (exists)
                return Conflict(new { message = "An amenity with this name already exists." });

            amenity.Name = name;
            amenity.Description = string.IsNullOrWhiteSpace(dto.Description) ? null : dto.Description.Trim();

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                return Conflict(new { message = "An amenity with this name already exists." });
            }

            return Ok(new AmenityDto
            {
                AmenityId = amenity.AmenityId,
                Name = amenity.Name,
                Description = amenity.Description
            });
        }

        // DELETE: api/Amenities/1 (للأدمن فقط)
        [HttpDelete("{id:int}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> Delete(int id)
        {
            var amenity = await _context.Amenities
                .Include(a => a.Properties)
                .FirstOrDefaultAsync(a => a.AmenityId == id);

            if (amenity == null)
                return NotFound(new { message = "Amenity not found." });

            amenity.Properties.Clear();
            _context.Amenities.Remove(amenity);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Amenity deleted successfully." });
        }
    }
}
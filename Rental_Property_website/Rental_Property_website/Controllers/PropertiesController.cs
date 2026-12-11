using Microsoft.AspNetCore.Http;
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

        public PropertiesController(AppDbContext context)
        {
            _context = context;
        }


        [HttpGet]
        public async Task<IActionResult> GetAvailable(
    [FromQuery] string? district,
    [FromQuery] decimal? maxPrice)
        {
            var query = _context.RentalProperties
                .Where(p => p.Status == "Available");

            if (!string.IsNullOrEmpty(district))
                query = query.Where(p => p.District.Contains(district));

            if (maxPrice.HasValue)
                query = query.Where(p => p.Price <= maxPrice.Value);

            var result = await query.Select(p => new
            {
                p.PropertyId,
                p.LandlordId,
                p.Address,
                p.District,
                p.RoomsCount,
                p.BathroomsCount,
                p.Size,
                p.Price,
                p.MaxOccupants,
                p.Status,
                p.Description
            }).ToListAsync();

            return Ok(result);
        }

        
        [HttpGet("all")]
        public async Task<IActionResult> GetAllForAdmin([FromQuery] string? status)
        {
            var query = _context.RentalProperties.AsQueryable();

            if (!string.IsNullOrEmpty(status))
                query = query.Where(p => p.Status == status);

            var result = await query.Select(p => new
            {
                p.PropertyId,
                p.LandlordId,
                p.AdminId,
                p.Address,
                p.District,
                p.RoomsCount,
                p.BathroomsCount,
                p.Size,
                p.Price,
                p.MaxOccupants,
                p.Status,
                p.Description
            }).ToListAsync();

            return Ok(result);
        }

        [HttpGet("landlord/{userName}")]
        public async Task<IActionResult> GetByLandlord(string userName)
        {
           
            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == userName);
            if (user == null)
                return NotFound(new { message = "User not found." });

            
            var isLandlord = await _context.Landlords.AnyAsync(l => l.UserId == user.UserId);
            if (!isLandlord)
                return StatusCode(403, new { message = "Access denied. This user is not a landlord." });

            
            var result = await _context.RentalProperties
                .Where(p => p.LandlordId == user.UserId)
                .Select(p => new
                {
                    p.PropertyId,
                    p.Address,
                    p.District,
                    p.RoomsCount,
                    p.BathroomsCount,
                    p.Size,
                    p.Price,
                    p.MaxOccupants,
                    p.Status,
                    p.Description
                }).ToListAsync();

            return Ok(result);
        }


        [HttpGet("{id}")]
        public async Task<IActionResult> GetById(int id)
        {
            var property = await _context.RentalProperties.FindAsync(id);
            if (property == null)
                return NotFound(new { message = "Property not found." });

            return Ok(property);
        }

        
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] Add_PropertyDtos dto)
        {
            
            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == dto.UserName);
            if (user == null)
                return NotFound(new { message = "User not found." });

            
            var isLandlord = await _context.Landlords.AnyAsync(l => l.UserId == user.UserId);
            if (!isLandlord)
                return StatusCode(403, new { message = "Access denied. Only landlords can add properties." });

            
            if (dto.RoomsCount <= 0 || dto.BathroomsCount <= 0 || dto.Size <= 0 || dto.Price <= 0)
                return BadRequest(new { message = "RoomsCount, BathroomsCount, Size, and Price must be greater than 0." });

            var property = new RentalProperty
            {
                LandlordId = user.UserId, 
                Address = dto.Address,
                District = dto.District,
                RoomsCount = dto.RoomsCount,
                BathroomsCount = dto.BathroomsCount,
                Size = dto.Size,
                Price = dto.Price,
                MaxOccupants = dto.MaxOccupants,
                Status = "Pending Approval",
                Description = dto.Description
            };

            _context.RentalProperties.Add(property);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetById), new { id = property.PropertyId }, property);
        }

        
        [HttpPut("{id}")]
        public async Task<IActionResult> Update(int id, [FromBody] UpdatePropertyDto dto)
        {
           
            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == dto.UserName);
            if (user == null)
                return NotFound(new { message = "User not found." });

            
            var isLandlord = await _context.Landlords.AnyAsync(l => l.UserId == user.UserId);
            if (!isLandlord)
                return StatusCode(403, new { message = "Access denied. Only landlords can edit properties." });

            
            var property = await _context.RentalProperties.FindAsync(id);
            if (property == null)
                return NotFound(new { message = "Property not found." });

           
            if (property.LandlordId != user.UserId)
                return StatusCode(403, new { message = "Access denied. You can only edit your own properties." });

           
            if (dto.RoomsCount <= 0 || dto.BathroomsCount <= 0 || dto.Size <= 0 || dto.Price <= 0)
                return BadRequest(new { message = "RoomsCount, BathroomsCount, Size, and Price must be greater than 0." });

            property.Address = dto.Address;
            property.District = dto.District;
            property.RoomsCount = dto.RoomsCount;
            property.BathroomsCount = dto.BathroomsCount;
            property.Size = dto.Size;
            property.Price = dto.Price;
            property.MaxOccupants = dto.MaxOccupants;
            property.Status = dto.Status;
            property.Description = dto.Description;

            await _context.SaveChangesAsync();
            return Ok(property);
        }


        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            var property = await _context.RentalProperties.FindAsync(id);
            if (property == null)
                return NotFound(new { message = "Property not found." });

            _context.RentalProperties.Remove(property);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Property deleted successfully." });
        }
    }
}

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
    public class AuthController : ControllerBase
    {

        private readonly AppDbContext _context;

        public AuthController(AppDbContext context)
        {
            _context = context;
        }

        
        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] RegisterDto dto)
        {
            var role = dto.Role.Trim();
            if (role != "Tenant" && role != "Landlord" )
                return BadRequest(new { message = "Role must be 'Tenant'or 'Landlord'." });

            if (await _context.Users.AnyAsync(u => u.Email == dto.Email))
                return BadRequest(new { message = "Email already exists." });

            if (await _context.Users.AnyAsync(u => u.UserName == dto.UserName))
                return BadRequest(new { message = "UserName already exists." });

            
            var user = new User
            {
                Fname = dto.FName,
                Lname = dto.LName,
                UserName = dto.UserName,
                Email = dto.Email,
                Password = dto.Password,
                Phone = dto.Phone,
                DateOfBirth = dto.DateOfBirth
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            
            if (role == "Tenant")
                _context.Tenants.Add(new Tenant { UserId = user.UserId });
            else if (role == "Landlord")
                _context.Landlords.Add(new Landlord { UserId = user.UserId });
            

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Registered successfully",
                userId = user.UserId,
                fullName = $"{user.Fname} {user.Lname}",
                userName = user.UserName,
                email = user.Email,
                role = role
            });
        }

        
        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginDto dto)
        {
            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.Email == dto.Email && u.Password == dto.Password);

            if (user == null)
                return Unauthorized(new { message = "Invalid email or password." });

           
            string role = "Unknown";
            if (await _context.Admins.AnyAsync(a => a.UserId == user.UserId))
                role = "Admin";
            else if (await _context.Landlords.AnyAsync(l => l.UserId == user.UserId))
                role = "Landlord";
            else if (await _context.Tenants.AnyAsync(t => t.UserId == user.UserId))
                role = "Tenant";

            return Ok(new
            {
                userId = user.UserId,
                fullName = $"{user.Fname} {user.Lname}",
                userName = user.UserName,
                email = user.Email,
                phone = user.Phone,
                role = role
            });
        }

    }
}


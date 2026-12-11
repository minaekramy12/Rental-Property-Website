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
    public class UsersController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly TokenService _tokenService;

        public UsersController(AppDbContext context, TokenService tokenService)
        {
            _context = context;
            _tokenService = tokenService;
        }

        private int GetCurrentUserId()
        {
            var idClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.Parse(idClaim!);
        }

        private static int? CalculateAge(DateOnly? dob)
        {
            if (!dob.HasValue) return null;
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            var age = today.Year - dob.Value.Year;
            if (dob.Value > today.AddYears(-age)) age--;
            return age;
        }

        private async Task<UserProfileDto?> BuildUserProfileAsync(int userId)
        {
            var user = await _context.Users
                .Include(u => u.Admin)
                .Include(u => u.Landlord)
                .Include(u => u.Tenant)
                .FirstOrDefaultAsync(u => u.UserId == userId);

            if (user == null) return null;

            string role = user.Admin != null ? "Admin"
                        : user.Landlord != null ? "Landlord"
                        : user.Tenant != null ? "Tenant"
                        : "Unknown";

            int reviewCount = 0;
            decimal avgRating = 0m;
            var recentReviews = new List<UserReviewItemDto>();

            if (role == "Landlord")
            {
                var rating = await _context.VwLandlordRatings
                    .FirstOrDefaultAsync(r => r.LandlordId == userId);
                if (rating != null)
                {
                    int? rc = rating.ReviewCount;
                    decimal? ar = rating.AvgRating;
                    reviewCount = rc ?? 0;
                    avgRating = ar ?? 0m;
                }

                recentReviews = await _context.LandlordReviews
                    .Where(r => r.LandlordId == userId)
                    .OrderByDescending(r => r.CreatedAt)
                    .Take(10)
                    .Select(r => new UserReviewItemDto
                    {
                        ReviewerId = r.TenantId,
                        ReviewerName = r.Tenant.User.Fname + " " + r.Tenant.User.Lname,
                        Rate = r.Rate,
                        Comment = r.Comment,
                        CreatedAt = r.CreatedAt
                    })
                    .ToListAsync();
            }
            else if (role == "Tenant")
            {
                var rating = await _context.VwTenantRatings
                    .FirstOrDefaultAsync(r => r.TenantId == userId);
                if (rating != null)
                {
                    int? rc = rating.ReviewCount;
                    decimal? ar = rating.AvgRating;
                    reviewCount = rc ?? 0;
                    avgRating = ar ?? 0m;
                }

                recentReviews = await _context.TenantReviews
                    .Where(r => r.TenantId == userId)
                    .OrderByDescending(r => r.CreatedAt)
                    .Take(10)
                    .Select(r => new UserReviewItemDto
                    {
                        ReviewerId = r.LandlordId,
                        ReviewerName = r.Landlord.User.Fname + " " + r.Landlord.User.Lname,
                        Rate = r.Rate,
                        Comment = r.Comment,
                        CreatedAt = r.CreatedAt
                    })
                    .ToListAsync();
            }

            return new UserProfileDto
            {
                UserId = user.UserId,
                FName = user.Fname,
                LName = user.Lname,
                FullName = $"{user.Fname} {user.Lname}",
                UserName = user.UserName,
                Email = user.Email,
                Phone = user.Phone,
                DateOfBirth = user.DateOfBirth,
                Age = CalculateAge(user.DateOfBirth),
                Role = role,
                ReviewCount = reviewCount,
                AvgRating = avgRating,
                RecentReviews = recentReviews
            };
        }

        // GET: api/users/me
        [HttpGet("me")]
        public async Task<ActionResult<UserProfileDto>> GetMyProfile()
        {
            var profile = await BuildUserProfileAsync(GetCurrentUserId());
            return profile == null ? NotFound() : Ok(profile);
        }

        // GET: api/users/5 (Public profile + Uber-style rating)
        [HttpGet("{id:int}")]
        [AllowAnonymous]
        public async Task<ActionResult<UserProfileDto>> GetUserProfile(int id)
        {
            var profile = await BuildUserProfileAsync(id);
            return profile == null ? NotFound(new { message = "User not found." }) : Ok(profile);
        }

        // PUT: api/users/me
        [HttpPut("me")]
        public async Task<ActionResult<UserProfileDto>> UpdateMyProfile([FromBody] UpdateProfileDto dto)
        {
            var userId = GetCurrentUserId();
            var user = await _context.Users.FindAsync(userId);
            if (user == null) return NotFound();

            if (dto.DateOfBirth.HasValue)
            {
                var today = DateOnly.FromDateTime(DateTime.UtcNow);
                if (dto.DateOfBirth.Value < new DateOnly(1900, 1, 1) || dto.DateOfBirth.Value > today)
                    return BadRequest(new { message = "Date of birth must be between 1900-01-01 and today." });
            }

            var normalizedUserName = dto.UserName.Trim();
            var usernameTaken = await _context.Users
                .AnyAsync(u => u.UserId != userId && u.UserName.ToLower() == normalizedUserName.ToLower());
            if (usernameTaken)
                return Conflict(new { message = "Username is already taken." });

            user.Fname = dto.FName.Trim();
            user.Lname = dto.LName.Trim();
            user.UserName = normalizedUserName;
            user.Phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim();
            user.DateOfBirth = dto.DateOfBirth;

            await _context.SaveChangesAsync();

            var updated = await BuildUserProfileAsync(userId);
            return Ok(updated);
        }

        // PUT: api/users/me/password
        [HttpPut("me/password")]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordDto dto)
        {
            var userId = GetCurrentUserId();
            var user = await _context.Users.FindAsync(userId);
            if (user == null) return NotFound();

            if (!_tokenService.VerifyPassword(user, dto.CurrentPassword))
                return BadRequest(new { message = "Current password is incorrect." });

            user.Password = _tokenService.HashPassword(user, dto.NewPassword);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Password updated successfully." });
        }

        // GET: api/users?role=Tenant&search=omar (Admin only)
        [HttpGet]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<List<UserListItemDto>>> GetAllUsers(
            [FromQuery] string? role,
            [FromQuery] string? search)
        {
            var query = _context.Users
                .Include(u => u.Admin)
                .Include(u => u.Landlord)
                .Include(u => u.Tenant)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(role))
            {
                var r = role.Trim().ToLower();
                query = r switch
                {
                    "admin" => query.Where(u => u.Admin != null),
                    "landlord" => query.Where(u => u.Landlord != null),
                    "tenant" => query.Where(u => u.Tenant != null),
                    _ => query
                };
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(u =>
                    u.Fname.ToLower().Contains(s) ||
                    u.Lname.ToLower().Contains(s) ||
                    u.Email.ToLower().Contains(s) ||
                    u.UserName.ToLower().Contains(s));
            }

            var users = await query.OrderBy(u => u.UserId).ToListAsync();
            var landlordRatings = await _context.VwLandlordRatings
                .ToDictionaryAsync(x => x.LandlordId, x => (Avg: (decimal?)x.AvgRating, Count: (int?)x.ReviewCount));
            var tenantRatings = await _context.VwTenantRatings
                .ToDictionaryAsync(x => x.TenantId, x => (Avg: (decimal?)x.AvgRating, Count: (int?)x.ReviewCount));

            var result = users.Select(u =>
            {
                string userRole = u.Admin != null ? "Admin"
                                : u.Landlord != null ? "Landlord"
                                : u.Tenant != null ? "Tenant"
                                : "Unknown";

                decimal? avg = null;
                int? cnt = null;
                if (userRole == "Landlord" && landlordRatings.TryGetValue(u.UserId, out var lr))
                {
                    avg = lr.Avg;
                    cnt = lr.Count;
                }
                else if (userRole == "Tenant" && tenantRatings.TryGetValue(u.UserId, out var tr))
                {
                    avg = tr.Avg;
                    cnt = tr.Count;
                }

                return new UserListItemDto
                {
                    UserId = u.UserId,
                    FullName = $"{u.Fname} {u.Lname}",
                    UserName = u.UserName,
                    Email = u.Email,
                    Phone = u.Phone,
                    Role = userRole,
                    AvgRating = avg,
                    ReviewCount = cnt
                };
            }).ToList();

            return Ok(result);
        }

        // POST: api/users/admin (Admin only - create another Admin)
        [HttpPost("admin")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<UserListItemDto>> CreateAdmin([FromBody] CreateAdminDto dto)
        {
            var normalizedEmail = dto.Email.Trim().ToLower();
            var normalizedUserName = dto.UserName.Trim();

            if (await _context.Users.AnyAsync(u => u.Email.ToLower() == normalizedEmail))
                return Conflict(new { message = "Email already exists." });

            if (await _context.Users.AnyAsync(u => u.UserName.ToLower() == normalizedUserName.ToLower()))
                return Conflict(new { message = "Username already exists." });

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var user = new User
                {
                    Fname = dto.FName.Trim(),
                    Lname = dto.LName.Trim(),
                    UserName = normalizedUserName,
                    Email = normalizedEmail,
                    Phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim(),
                    DateOfBirth = dto.DateOfBirth
                };
                user.Password = _tokenService.HashPassword(user, dto.Password);

                _context.Users.Add(user);
                await _context.SaveChangesAsync();

                _context.Admins.Add(new Admin { UserId = user.UserId });
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return CreatedAtAction(nameof(GetUserProfile), new { id = user.UserId }, new UserListItemDto
                {
                    UserId = user.UserId,
                    FullName = $"{user.Fname} {user.Lname}",
                    UserName = user.UserName,
                    Email = user.Email,
                    Phone = user.Phone,
                    Role = "Admin"
                });
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }
    }
}

using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Rental_Property_website.Data;
using Rental_Property_website.DTOs;
using Rental_Property_website.Models;
using Rental_Property_website.Services;

namespace Rental_Property_website.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly TokenService _tokenService;
        private readonly EmailService _emailService;
        private readonly IMemoryCache _cache;

        private const int OtpExpiryMinutes = 10;
        private const int ResendCooldownSeconds = 60;
        private const int MaxVerifyAttempts = 5;

        private static readonly Regex GmailRegex =
            new(@"^[a-zA-Z0-9._%+-]+@gmail\.com$", RegexOptions.IgnoreCase | RegexOptions.Compiled);

        public AuthController(
            AppDbContext context,
            TokenService tokenService,
            EmailService emailService,
            IMemoryCache cache)
        {
            _context = context;
            _tokenService = tokenService;
            _emailService = emailService;
            _cache = cache;
        }

        private class PendingRegistration
        {
            public string FName { get; set; } = string.Empty;
            public string LName { get; set; } = string.Empty;
            public string UserName { get; set; } = string.Empty;
            public string Email { get; set; } = string.Empty;
            public string PasswordHash { get; set; } = string.Empty;
            public string? Phone { get; set; }
            public DateOnly? DateOfBirth { get; set; }
            public string Role { get; set; } = "Tenant";
            public string OtpCode { get; set; } = string.Empty;
            public DateTime ExpiresAtUtc { get; set; }
            public DateTime LastSentAtUtc { get; set; }
            public int FailedAttempts { get; set; }
        }

        private static string CacheKey(string normalizedEmail) => $"pending_reg:{normalizedEmail}";

        private static string GenerateSixDigitOtp() =>
            RandomNumberGenerator.GetInt32(100000, 1000000).ToString();

        // STEP 1: Validate registration data & send 6-digit OTP to Gmail (does NOT insert into DB yet)
        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] RegisterDto dto)
        {
            var role = dto.Role.Trim();
            if (role != "Tenant" && role != "Landlord")
                return BadRequest(new { message = "Role must be 'Tenant' or 'Landlord'." });

            var normalizedEmail = dto.Email.Trim().ToLower();
            if (!GmailRegex.IsMatch(normalizedEmail))
                return BadRequest(new { message = "Only valid @gmail.com email addresses are allowed." });

            var normalizedUserName = dto.UserName.Trim();

            if (dto.DateOfBirth.HasValue)
            {
                var today = DateOnly.FromDateTime(DateTime.UtcNow);
                if (dto.DateOfBirth.Value < new DateOnly(1900, 1, 1) || dto.DateOfBirth.Value > today)
                    return BadRequest(new { message = "Date of birth must be between 1900-01-01 and today." });
            }

            if (await _context.Users.AnyAsync(u => u.Email.ToLower() == normalizedEmail))
                return Conflict(new { message = "This Gmail address is already registered." });

            if (await _context.Users.AnyAsync(u => u.UserName.ToLower() == normalizedUserName.ToLower()))
                return Conflict(new { message = "Username already exists." });

            var tempUser = new User { UserName = normalizedUserName, Email = normalizedEmail };
            var passwordHash = _tokenService.HashPassword(tempUser, dto.Password);
            var otpCode = GenerateSixDigitOtp();
            var now = DateTime.UtcNow;

            var pending = new PendingRegistration
            {
                FName = dto.FName.Trim(),
                LName = dto.LName.Trim(),
                UserName = normalizedUserName,
                Email = normalizedEmail,
                PasswordHash = passwordHash,
                Phone = string.IsNullOrWhiteSpace(dto.Phone) ? null : dto.Phone.Trim(),
                DateOfBirth = dto.DateOfBirth,
                Role = role,
                OtpCode = otpCode,
                ExpiresAtUtc = now.AddMinutes(OtpExpiryMinutes),
                LastSentAtUtc = now,
                FailedAttempts = 0
            };

            try
            {
                await _emailService.SendOtpEmailAsync(normalizedEmail, $"{pending.FName} {pending.LName}", otpCode);
            }
            catch (InvalidOperationException ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }

            _cache.Set(CacheKey(normalizedEmail), pending, TimeSpan.FromMinutes(OtpExpiryMinutes));

            return Ok(new
            {
                message = "Verification code sent to your Gmail.",
                email = normalizedEmail,
                expiresInMinutes = OtpExpiryMinutes
            });
        }

        // STEP 2: Verify OTP & permanently create the account in SQL Server
        [HttpPost("verify-otp")]
        public async Task<ActionResult<AuthResponseDto>> VerifyOtp([FromBody] VerifyOtpDto dto)
        {
            var normalizedEmail = dto.Email.Trim().ToLower();
            var key = CacheKey(normalizedEmail);

            if (!_cache.TryGetValue<PendingRegistration>(key, out var pending) || pending == null)
                return BadRequest(new { message = "Verification code expired or not found. Please register again." });

            if (DateTime.UtcNow > pending.ExpiresAtUtc)
            {
                _cache.Remove(key);
                return BadRequest(new { message = "Verification code has expired. Please request a new one." });
            }

            if (pending.OtpCode != dto.OtpCode.Trim())
            {
                pending.FailedAttempts++;
                if (pending.FailedAttempts >= MaxVerifyAttempts)
                {
                    _cache.Remove(key);
                    return BadRequest(new { message = "Too many invalid attempts. Please register again." });
                }

                var remainingTime = pending.ExpiresAtUtc - DateTime.UtcNow;
                if (remainingTime > TimeSpan.Zero)
                    _cache.Set(key, pending, remainingTime);

                return BadRequest(new
                {
                    message = $"Invalid verification code. {MaxVerifyAttempts - pending.FailedAttempts} attempts left."
                });
            }

            // Re-check uniqueness right before inserting
            if (await _context.Users.AnyAsync(u => u.Email.ToLower() == pending.Email))
            {
                _cache.Remove(key);
                return Conflict(new { message = "This Gmail address is already registered." });
            }

            if (await _context.Users.AnyAsync(u => u.UserName.ToLower() == pending.UserName.ToLower()))
            {
                _cache.Remove(key);
                return Conflict(new { message = "Username was just taken. Please register with another username." });
            }

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var user = new User
                {
                    Fname = pending.FName,
                    Lname = pending.LName,
                    UserName = pending.UserName,
                    Email = pending.Email,
                    Password = pending.PasswordHash,
                    Phone = pending.Phone,
                    DateOfBirth = pending.DateOfBirth
                };

                _context.Users.Add(user);
                await _context.SaveChangesAsync();

                if (pending.Role == "Tenant")
                    _context.Tenants.Add(new Tenant { UserId = user.UserId });
                else
                    _context.Landlords.Add(new Landlord { UserId = user.UserId });

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                _cache.Remove(key);

                var token = _tokenService.GenerateToken(user, pending.Role);

                return Ok(new AuthResponseDto
                {
                    Token = token,
                    UserId = user.UserId,
                    FName = user.Fname,
                    LName = user.Lname,
                    FullName = $"{user.Fname} {user.Lname}",
                    UserName = user.UserName,
                    Email = user.Email,
                    Phone = user.Phone,
                    DateOfBirth = user.DateOfBirth,
                    Role = pending.Role
                });
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        // STEP 3: Resend OTP with 60-second cooldown
        [HttpPost("resend-otp")]
        public async Task<IActionResult> ResendOtp([FromBody] ResendOtpDto dto)
        {
            var normalizedEmail = dto.Email.Trim().ToLower();
            var key = CacheKey(normalizedEmail);

            if (!_cache.TryGetValue<PendingRegistration>(key, out var pending) || pending == null)
                return BadRequest(new { message = "No pending registration found. Please fill out the signup form again." });

            var elapsed = (DateTime.UtcNow - pending.LastSentAtUtc).TotalSeconds;
            if (elapsed < ResendCooldownSeconds)
            {
                var waitSeconds = (int)Math.Ceiling(ResendCooldownSeconds - elapsed);
                return StatusCode(429, new { message = $"Please wait {waitSeconds} seconds before requesting a new code." });
            }

            pending.OtpCode = GenerateSixDigitOtp();
            pending.ExpiresAtUtc = DateTime.UtcNow.AddMinutes(OtpExpiryMinutes);
            pending.LastSentAtUtc = DateTime.UtcNow;
            pending.FailedAttempts = 0;

            try
            {
                await _emailService.SendOtpEmailAsync(normalizedEmail, $"{pending.FName} {pending.LName}", pending.OtpCode);
            }
            catch (InvalidOperationException ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }

            _cache.Set(key, pending, TimeSpan.FromMinutes(OtpExpiryMinutes));

            return Ok(new { message = "A new verification code has been sent to your Gmail." });
        }

        // Login accepts Username OR Email
        [HttpPost("login")]
        public async Task<ActionResult<AuthResponseDto>> Login([FromBody] LoginDto dto)
        {
            var identifier = dto.Identifier.Trim().ToLower();

            var user = await _context.Users
                .Include(u => u.Admin)
                .Include(u => u.Landlord)
                .Include(u => u.Tenant)
                .FirstOrDefaultAsync(u =>
                    u.UserName.ToLower() == identifier ||
                    u.Email.ToLower() == identifier);

            if (user == null || !_tokenService.VerifyPassword(user, dto.Password))
                return Unauthorized(new { message = "Invalid username/email or password." });

            string role = user.Admin != null ? "Admin"
                        : user.Landlord != null ? "Landlord"
                        : user.Tenant != null ? "Tenant"
                        : "Unknown";

            var token = _tokenService.GenerateToken(user, role);

            return Ok(new AuthResponseDto
            {
                Token = token,
                UserId = user.UserId,
                FName = user.Fname,
                LName = user.Lname,
                FullName = $"{user.Fname} {user.Lname}",
                UserName = user.UserName,
                Email = user.Email,
                Phone = user.Phone,
                DateOfBirth = user.DateOfBirth,
                Role = role
            });
        }
    }
}

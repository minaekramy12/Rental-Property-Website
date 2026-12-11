using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rental_Property_website.Data;
using Rental_Property_website.DTOs;
using Rental_Property_website.Models;

namespace Rental_Property_website.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ApplicationsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ApplicationsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateApplicationDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.UserName))
                return BadRequest(new { message = "UserName is required." });

            if (dto.PropertyId <= 0)
                return BadRequest(new { message = "Invalid PropertyId." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == dto.UserName.Trim());
            if (user == null)
                return NotFound(new { message = "User not found." });

            var isTenant = await _context.Tenants.AnyAsync(t => t.UserId == user.UserId);
            if (!isTenant)
                return StatusCode(403, new { message = "Access denied. Only tenants can submit rental applications." });

            var property = await _context.RentalProperties.FindAsync(dto.PropertyId);
            if (property == null)
                return NotFound(new { message = "Property not found." });

            if (property.LandlordId == user.UserId)
                return BadRequest(new { message = "You cannot apply to rent your own property." });

            if (property.Status != "Available")
                return BadRequest(new { message = "This property is not currently available for rent." });

            
            var finalRent = dto.MonthlyRent ?? property.Price;
            if (finalRent <= 0)
                return BadRequest(new { message = "Monthly rent must be greater than 0." });

    
            var today = DateOnly.FromDateTime(DateTime.Today);
            if (dto.MoveInDate.HasValue && dto.MoveInDate.Value < today)
                return BadRequest(new { message = "Move-in date cannot be in the past." });

            var alreadyApplied = await _context.RentalApplications.AnyAsync(a =>
                a.TenantId == user.UserId &&
                a.PropertyId == dto.PropertyId &&
                (a.Status == "Pending" || a.Status == "Approved"));

            if (alreadyApplied)
                return BadRequest(new { message = "You already have an active or pending application for this property." });

            var application = new RentalApplication
            {
                TenantId = user.UserId,
                PropertyId = dto.PropertyId,
                ApplicationDate = today,
                MoveInDate = dto.MoveInDate,
                MonthlyRent = finalRent,
                Status = "Pending"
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
                application.Status
            });
        }

        // 2) عرض طلبات المستأجر
        [HttpGet("tenant/{userName}")]
        public async Task<IActionResult> GetByTenant(string userName)
        {
            if (string.IsNullOrWhiteSpace(userName))
                return BadRequest(new { message = "UserName is required." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == userName.Trim());
            if (user == null)
                return NotFound(new { message = "User not found." });

            var isTenant = await _context.Tenants.AnyAsync(t => t.UserId == user.UserId);
            if (!isTenant)
                return StatusCode(403, new { message = "Access denied. This user is not a tenant." });

            var result = await _context.RentalApplications
                .Where(a => a.TenantId == user.UserId)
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
                    LeaseId = a.LeaseContract != null ? (int?)a.LeaseContract.LeaseId : null
                })
                .ToListAsync();

            return Ok(result);
        }

        // 3) عرض الطلبات الواردة على عقارات المالك
        [HttpGet("landlord/{userName}")]
        public async Task<IActionResult> GetByLandlord(string userName)
        {
            if (string.IsNullOrWhiteSpace(userName))
                return BadRequest(new { message = "UserName is required." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == userName.Trim());
            if (user == null)
                return NotFound(new { message = "User not found." });

            var isLandlord = await _context.Landlords.AnyAsync(l => l.UserId == user.UserId);
            if (!isLandlord)
                return StatusCode(403, new { message = "Access denied. This user is not a landlord." });

            var result = await _context.RentalApplications
                .Where(a => a.Property.LandlordId == user.UserId)
                .Select(a => new
                {
                    a.ApplicationId,
                    a.TenantId,
                    a.PropertyId,
                    PropertyAddress = a.Property.Address,
                    a.ApplicationDate,
                    a.MoveInDate,
                    a.MonthlyRent,
                    a.Status,
                    LeaseId = a.LeaseContract != null ? (int?)a.LeaseContract.LeaseId : null
                })
                .ToListAsync();

            return Ok(result);
        }

        // 4) قبول أو رفض الطلب (للمالك) + إنشاء العقد عند القبول
        [HttpPut("{id}/decide")]
        public async Task<IActionResult> Decide(int id, [FromBody] DecideApplicationDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.UserName))
                return BadRequest(new { message = "UserName is required." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == dto.UserName.Trim());
            if (user == null)
                return NotFound(new { message = "User not found." });

            var isLandlord = await _context.Landlords.AnyAsync(l => l.UserId == user.UserId);
            if (!isLandlord)
                return StatusCode(403, new { message = "Access denied. Only landlords can decide on applications." });

            var application = await _context.RentalApplications
                .Include(a => a.Property)
                .Include(a => a.LeaseContract)
                .FirstOrDefaultAsync(a => a.ApplicationId == id);

            if (application == null)
                return NotFound(new { message = "Application not found." });

            if (application.Property.LandlordId != user.UserId)
                return StatusCode(403, new { message = "Access denied. You can only manage applications for your own properties." });

            if (application.Status != "Pending")
                return BadRequest(new { message = $"Application has already been processed (Current status: {application.Status})." });

            if (!dto.IsApproved)
            {
                application.Status = "Rejected";
                await _context.SaveChangesAsync();
                return Ok(new { message = "Application rejected.", application.ApplicationId, application.Status });
            }

            // فحص تواريخ العقد ومبلغ التأمين وطول الشروط
            var startDate = dto.StartDate ?? application.MoveInDate ?? DateOnly.FromDateTime(DateTime.Today);
            if (dto.EndDate == null || dto.EndDate.Value <= startDate)
                return BadRequest(new { message = "End date must be after start date." });

            var deposit = dto.SecurityDeposit ?? 0m;
            if (deposit < 0)
                return BadRequest(new { message = "Security deposit cannot be negative." });

            if (!string.IsNullOrWhiteSpace(dto.TermsAndConditions) && dto.TermsAndConditions.Trim().Length > 1000)
                return BadRequest(new { message = "Terms and conditions cannot exceed 1000 characters." });

            if (application.LeaseContract != null)
                return BadRequest(new { message = "A lease contract already exists for this application." });

            if (application.Property.Status != "Available")
                return BadRequest(new { message = "This property is no longer available." });

            application.Status = "Approved";
            application.Property.Status = "Rented";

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
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Application approved and lease contract created.",
                application.ApplicationId,
                ApplicationStatus = application.Status,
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
    }
}
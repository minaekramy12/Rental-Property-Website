using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rental_Property_website.Data;
using Rental_Property_website.DTOs;
using Rental_Property_website.Models;

namespace Rental_Property_website.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class LeasesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public LeasesController(AppDbContext context)
        {
            _context = context;
        }

        // 1) عرض عقد محدد بكل تفاصيله والمرافقين اللي فيه
        [HttpGet("{leaseId}")]
        public async Task<IActionResult> GetById(int leaseId)
        {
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

            return Ok(lease);
        }

        // 2) عرض كل عقود مستخدم معين (سواء كان مستأجر أو مالك)
        [HttpGet("user/{userName}")]
        public async Task<IActionResult> GetByUser(string userName)
        {
            if (string.IsNullOrWhiteSpace(userName))
                return BadRequest(new { message = "UserName is required." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == userName.Trim());
            if (user == null)
                return NotFound(new { message = "User not found." });

            var leases = await _context.LeaseContracts
                .Where(l => l.Application.TenantId == user.UserId || l.Application.Property.LandlordId == user.UserId)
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

        // 3) إضافة مرافق جديد للعقد
        [HttpPost("{leaseId}/occupants")]
        public async Task<IActionResult> AddOccupant(int leaseId, [FromBody] AddOccupantDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.UserName))
                return BadRequest(new { message = "UserName is required." });

            if (string.IsNullOrWhiteSpace(dto.Fname) || string.IsNullOrWhiteSpace(dto.Lname))
                return BadRequest(new { message = "First name and last name are required." });

            if (dto.Fname.Trim().Length > 50 || dto.Lname.Trim().Length > 50)
                return BadRequest(new { message = "First name and last name cannot exceed 50 characters." });

            if (!string.IsNullOrWhiteSpace(dto.Relationship) && dto.Relationship.Trim().Length > 50)
                return BadRequest(new { message = "Relationship cannot exceed 50 characters." });

            if (dto.DateOfBirth.HasValue && dto.DateOfBirth.Value > DateOnly.FromDateTime(DateTime.Today))
                return BadRequest(new { message = "Date of birth cannot be in the future." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == dto.UserName.Trim());
            if (user == null)
                return NotFound(new { message = "User not found." });

            var lease = await _context.LeaseContracts
                .Include(l => l.Application)
                    .ThenInclude(a => a.Property)
                .Include(l => l.LeaseOccupants)
                .FirstOrDefaultAsync(l => l.LeaseId == leaseId);

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            if (lease.Status != "Active")
                return BadRequest(new { message = "Cannot add occupants to an inactive lease contract." });

            var isPartyToLease = lease.Application.TenantId == user.UserId
                              || lease.Application.Property.LandlordId == user.UserId;

            if (!isPartyToLease)
                return StatusCode(403, new { message = "Access denied. Only the tenant or landlord of this lease can add occupants." });

            if (lease.Application.Property.MaxOccupants.HasValue &&
                lease.LeaseOccupants.Count >= lease.Application.Property.MaxOccupants.Value)
            {
                return BadRequest(new { message = "Maximum number of occupants for this property has been reached." });
            }

            var nextOccupantNo = lease.LeaseOccupants.Any()
                ? lease.LeaseOccupants.Max(o => o.OccupantNo) + 1
                : 1;

            var occupant = new LeaseOccupant
            {
                LeaseId = leaseId,
                OccupantNo = nextOccupantNo,
                Fname = dto.Fname.Trim(),
                Lname = dto.Lname.Trim(),
                Relationship = string.IsNullOrWhiteSpace(dto.Relationship) ? null : dto.Relationship.Trim(),
                DateOfBirth = dto.DateOfBirth
            };

            _context.LeaseOccupants.Add(occupant);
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

        // 4) حذف مرافق من العقد
        [HttpDelete("{leaseId}/occupants/{occupantNo}")]
        public async Task<IActionResult> RemoveOccupant(int leaseId, int occupantNo, [FromQuery] string userName)
        {
            if (string.IsNullOrWhiteSpace(userName))
                return BadRequest(new { message = "UserName is required." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.UserName == userName.Trim());
            if (user == null)
                return NotFound(new { message = "User not found." });

            var lease = await _context.LeaseContracts
                .Include(l => l.Application)
                    .ThenInclude(a => a.Property)
                .FirstOrDefaultAsync(l => l.LeaseId == leaseId);

            if (lease == null)
                return NotFound(new { message = "Lease contract not found." });

            var isPartyToLease = lease.Application.TenantId == user.UserId
                              || lease.Application.Property.LandlordId == user.UserId;

            if (!isPartyToLease)
                return StatusCode(403, new { message = "Access denied." });

            var occupant = await _context.LeaseOccupants
                .FirstOrDefaultAsync(o => o.LeaseId == leaseId && o.OccupantNo == occupantNo);

            if (occupant == null)
                return NotFound(new { message = "Occupant not found." });

            _context.LeaseOccupants.Remove(occupant);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Occupant removed successfully." });
        }
    }
}
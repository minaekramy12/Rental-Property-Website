using System.ComponentModel.DataAnnotations;

namespace Rental_Property_website.DTOs
{
    public class CreateApplicationDto
    {
        [MaxLength(50)]
        public string? UserName { get; set; }

        [Range(1, int.MaxValue, ErrorMessage = "Invalid property ID.")]
        public int PropertyId { get; set; }

        [MaxLength(500)]
        public string? Notes { get; set; }

        public DateOnly? MoveInDate { get; set; }

        [Range(1, 100000000, ErrorMessage = "Monthly rent must be between 1 and 100,000,000 EGP.")]
        public decimal? MonthlyRent { get; set; }
    }

    public class DecideApplicationDto
    {
        [MaxLength(50)]
        public string? UserName { get; set; }

        public bool IsApproved { get; set; }

        public DateOnly? StartDate { get; set; }

        public DateOnly? EndDate { get; set; }

        [MaxLength(500)]
        public string? Notes { get; set; }

        [Range(0, 100000000, ErrorMessage = "Security deposit must be between 0 and 100,000,000 EGP.")]
        public decimal? SecurityDeposit { get; set; }

        [MaxLength(1000)]
        public string? TermsAndConditions { get; set; }
    }

    public class AddOccupantDto
    {
        [MaxLength(50)]
        public string? UserName { get; set; }

        [Required, MaxLength(50)]
        public string Fname { get; set; } = null!;

        [Required, MaxLength(50)]
        public string Lname { get; set; } = null!;

        [MaxLength(50)]
        public string? Relationship { get; set; }

        public DateOnly? DateOfBirth { get; set; }
    }

    public class UpdateLeaseDto
    {
        public DateOnly? StartDate { get; set; }

        [Required(ErrorMessage = "End date is required.")]
        public DateOnly? EndDate { get; set; }

        [Range(0, 100000000, ErrorMessage = "Security deposit must be between 0 and 100,000,000 EGP.")]
        public decimal SecurityDeposit { get; set; }

        [MaxLength(1000)]
        public string? TermsAndConditions { get; set; }
    }
}
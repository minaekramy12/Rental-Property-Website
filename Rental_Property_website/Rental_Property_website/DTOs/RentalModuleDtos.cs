namespace Rental_Property_website.DTOs
{
    
    public class CreateApplicationDto
    {
        public string UserName { get; set; } = null!;
        public int PropertyId { get; set; }
        public DateOnly? MoveInDate { get; set; }
        public decimal? MonthlyRent { get; set; }
    }

    
    public class DecideApplicationDto
    {
        public string UserName { get; set; } = null!;
        public bool IsApproved { get; set; } 
        public DateOnly? StartDate { get; set; }
        public DateOnly? EndDate { get; set; }
        public decimal? SecurityDeposit { get; set; }
        public string? TermsAndConditions { get; set; }
    }


    public class AddOccupantDto
    {
        public string UserName { get; set; } = null!;
        public string Fname { get; set; } = null!;
        public string Lname { get; set; } = null!;
        public string? Relationship { get; set; }
        public DateOnly? DateOfBirth { get; set; }
    }
}
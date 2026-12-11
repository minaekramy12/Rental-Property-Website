namespace Rental_Property_website.DTOs
{
    public class Add_PropertyDtos
    {

        public string UserName { get; set; } = string.Empty;
        public string Address { get; set; } = string.Empty;
        public string District { get; set; } = string.Empty;
        public int RoomsCount { get; set; }
        public int BathroomsCount { get; set; }
        public decimal Size { get; set; }
        public decimal Price { get; set; }
        public int? MaxOccupants { get; set; }
        public string? Description { get; set; }
    }

    public class UpdatePropertyDto
    {
        public string UserName { get; set; } = string.Empty;
        public string Address { get; set; } = string.Empty;
        public string District { get; set; } = string.Empty;
        public int RoomsCount { get; set; }
        public int BathroomsCount { get; set; }
        public decimal Size { get; set; }
        public decimal Price { get; set; }
        public int? MaxOccupants { get; set; }
        public string Status { get; set; } = "Pending Approval";
        public string? Description { get; set; }
    }
    
}

using System.ComponentModel.DataAnnotations;

namespace Rental_Property_website.DTOs
{
    public class Add_PropertyDtos
    {

        [Required, MaxLength(255)]
        public string Address { get; set; } = string.Empty;

        [Required, MaxLength(100)]
        public string District { get; set; } = string.Empty;

        [Range(1, 50)]
        public int RoomsCount { get; set; }

        [Range(1, 30)]
        public int BathroomsCount { get; set; }

        [Range(1, 100000)]
        public decimal Size { get; set; }

        [Range(1, 100000000)]
        public decimal Price { get; set; }

        [Range(1, 100)]
        public int? MaxOccupants { get; set; }

        [MaxLength(500)]
        public string? Description { get; set; }

        public List<int> AmenityIds { get; set; } = new();
    }

    public class UpdatePropertyDto
    {
        [Required, MaxLength(255)]
        public string Address { get; set; } = string.Empty;

        [Required, MaxLength(100)]
        public string District { get; set; } = string.Empty;

        [Range(1, 50)]
        public int RoomsCount { get; set; }

        [Range(1, 30)]
        public int BathroomsCount { get; set; }

        [Range(1, 100000)]
        public decimal Size { get; set; }

        [Range(1, 100000000)]
        public decimal Price { get; set; }

        [Range(1, 100)]
        public int? MaxOccupants { get; set; }

        // المالك يقدر يغير الحالة بين Available / Under Maintenance / Inactive لو الشقة متوافق عليها
        [MaxLength(30)]
        public string? Status { get; set; }

        [MaxLength(500)]
        public string? Description { get; set; }

        public List<int> AmenityIds { get; set; } = new();
    }

    public class UpdatePropertyStatusDto
    {
        [Required]
        public string Status { get; set; } = string.Empty;
    }

    public class PropertyResponseDto
    {
        public int PropertyId { get; set; }
        public int LandlordId { get; set; }
        public string LandlordName { get; set; } = string.Empty;
        public string LandlordUserName { get; set; } = string.Empty;
        public string? LandlordPhone { get; set; }
        public int? AdminId { get; set; }
        public string Address { get; set; } = string.Empty;
        public string District { get; set; } = string.Empty;
        public int RoomsCount { get; set; }
        public int BathroomsCount { get; set; }
        public decimal Size { get; set; }
        public decimal Price { get; set; }
        public int? MaxOccupants { get; set; }
        public string Status { get; set; } = string.Empty;
        public string? Description { get; set; }
        public decimal AvgRating { get; set; }
        public int ReviewCount { get; set; }
        public List<AmenityDto> Amenities { get; set; } = new();
    }
}


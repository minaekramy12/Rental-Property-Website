using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class RentalProperty
{
    public int PropertyId { get; set; }

    public int LandlordId { get; set; }

    public int? AdminId { get; set; }

    public string Address { get; set; } = null!;

    public string District { get; set; } = null!;

    public int RoomsCount { get; set; }

    public int BathroomsCount { get; set; }

    public decimal Size { get; set; }

    public decimal Price { get; set; }

    public int? MaxOccupants { get; set; }

    public string Status { get; set; } = null!;

    public string? Description { get; set; }

    public virtual Admin? Admin { get; set; }

    public virtual Landlord Landlord { get; set; } = null!;

    public virtual ICollection<PropertyReview> PropertyReviews { get; set; } = new List<PropertyReview>();

    public virtual ICollection<PropertyViewing> PropertyViewings { get; set; } = new List<PropertyViewing>();

    public virtual ICollection<RentalApplication> RentalApplications { get; set; } = new List<RentalApplication>();

    public virtual ICollection<Amenity> Amenities { get; set; } = new List<Amenity>();
}

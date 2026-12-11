using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class Amenity
{
    public int AmenityId { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public virtual ICollection<RentalProperty> Properties { get; set; } = new List<RentalProperty>();
}

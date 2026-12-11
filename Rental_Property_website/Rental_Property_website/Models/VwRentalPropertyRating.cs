using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class VwRentalPropertyRating
{
    public int PropertyId { get; set; }

    public string Address { get; set; } = null!;

    public string District { get; set; } = null!;

    public decimal Price { get; set; }

    public string Status { get; set; } = null!;

    public int? ReviewCount { get; set; }

    public decimal? AvgRating { get; set; }
}

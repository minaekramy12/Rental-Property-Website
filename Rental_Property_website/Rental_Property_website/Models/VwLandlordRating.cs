using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class VwLandlordRating
{
    public int LandlordId { get; set; }

    public string LandlordName { get; set; } = null!;

    public int? ReviewCount { get; set; }

    public decimal? AvgRating { get; set; }
}

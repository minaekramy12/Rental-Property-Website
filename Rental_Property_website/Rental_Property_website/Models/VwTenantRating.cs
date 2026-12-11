using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class VwTenantRating
{
    public int TenantId { get; set; }

    public string TenantName { get; set; } = null!;

    public int? ReviewCount { get; set; }

    public decimal? AvgRating { get; set; }
}

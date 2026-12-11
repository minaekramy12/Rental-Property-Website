using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class LandlordReview
{
    public int TenantId { get; set; }

    public int LandlordId { get; set; }

    public int Rate { get; set; }

    public string? Comment { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual Landlord Landlord { get; set; } = null!;

    public virtual Tenant Tenant { get; set; } = null!;
}

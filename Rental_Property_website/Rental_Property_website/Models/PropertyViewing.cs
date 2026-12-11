using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class PropertyViewing
{
    public int TenantId { get; set; }

    public int PropertyId { get; set; }

    public DateOnly ViewingDate { get; set; }

    public TimeOnly ViewingTime { get; set; }

    public string Status { get; set; } = null!;

    public string? FeedbackNotes { get; set; }

    public virtual RentalProperty Property { get; set; } = null!;

    public virtual Tenant Tenant { get; set; } = null!;
}

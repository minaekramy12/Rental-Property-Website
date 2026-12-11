using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class ServicePackage
{
    public int PackageId { get; set; }

    public int AdminId { get; set; }

    public DateOnly AddedDate { get; set; }

    public string Title { get; set; } = null!;

    public string ServiceCategory { get; set; } = null!;

    public string? Description { get; set; }

    public string? EstimatedTime { get; set; }

    public decimal Price { get; set; }

    public bool IsActive { get; set; }

    public virtual Admin Admin { get; set; } = null!;

    public virtual ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();
}

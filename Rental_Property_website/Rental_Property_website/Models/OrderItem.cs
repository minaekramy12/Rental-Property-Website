using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class OrderItem
{
    public int OrderId { get; set; }

    public int PackageId { get; set; }

    public int Quantity { get; set; }

    public decimal Price { get; set; }

    public virtual ServiceOrder Order { get; set; } = null!;

    public virtual ServicePackage Package { get; set; } = null!;
}

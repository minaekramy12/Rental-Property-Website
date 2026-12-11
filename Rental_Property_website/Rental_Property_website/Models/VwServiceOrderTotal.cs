using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class VwServiceOrderTotal
{
    public int OrderId { get; set; }

    public int LandlordId { get; set; }

    public int? MaintenanceReqId { get; set; }

    public DateOnly OrderDate { get; set; }

    public string Status { get; set; } = null!;

    public decimal? TotalAmount { get; set; }
}

using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class ServiceOrder
{
    public int OrderId { get; set; }

    public int LandlordId { get; set; }

    public int? MaintenanceReqId { get; set; }

    public DateOnly OrderDate { get; set; }

    public string Status { get; set; } = null!;

    public virtual Expense? Expense { get; set; }

    public virtual Landlord Landlord { get; set; } = null!;

    public virtual MaintenanceRequest? MaintenanceReq { get; set; }

    public virtual ICollection<OrderItem> OrderItems { get; set; } = new List<OrderItem>();
}

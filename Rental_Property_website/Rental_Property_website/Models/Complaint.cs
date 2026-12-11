using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class Complaint
{
    public int ComplaintId { get; set; }

    public int LeaseId { get; set; }

    public int? AdminId { get; set; }

    public string FiledBy { get; set; } = null!;

    public string Description { get; set; } = null!;

    public string Status { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public DateTime? ResolvedAt { get; set; }

    public virtual Admin? Admin { get; set; }

    public virtual LeaseContract Lease { get; set; } = null!;

    public virtual ICollection<Penalty> Penalties { get; set; } = new List<Penalty>();
}

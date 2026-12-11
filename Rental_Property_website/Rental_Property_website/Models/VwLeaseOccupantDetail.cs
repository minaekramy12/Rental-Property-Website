using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class VwLeaseOccupantDetail
{
    public int LeaseId { get; set; }

    public int OccupantNo { get; set; }

    public string Fname { get; set; } = null!;

    public string Lname { get; set; } = null!;

    public string FullName { get; set; } = null!;

    public string? Relationship { get; set; }

    public DateOnly? DateOfBirth { get; set; }

    public int? Age { get; set; }
}

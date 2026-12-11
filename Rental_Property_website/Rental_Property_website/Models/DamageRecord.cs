using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class DamageRecord
{
    public int ReportId { get; set; }

    public int ItemNo { get; set; }

    public string Description { get; set; } = null!;

    public decimal? Cost { get; set; }

    public virtual MaintenanceRequest? MaintenanceRequest { get; set; }

    public virtual InspectionReport Report { get; set; } = null!;
}

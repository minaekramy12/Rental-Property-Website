using System;
using System.Collections.Generic;

namespace Rental_Property_website.Models;

public partial class RentPayment
{
    public int PaymentId { get; set; }

    public int InvoiceId { get; set; }

    public string? TransactionRef { get; set; }

    public DateOnly PaymentDate { get; set; }

    public decimal AmountPaid { get; set; }

    public string Method { get; set; } = null!;

    public string Status { get; set; } = null!;

    public virtual Invoice Invoice { get; set; } = null!;
}

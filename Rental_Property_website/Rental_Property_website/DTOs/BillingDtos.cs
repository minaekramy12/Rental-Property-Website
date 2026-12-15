using System.ComponentModel.DataAnnotations;

namespace Rental_Property_website.DTOs
{
    public class CreateInvoiceDto
    {
        [Range(1, int.MaxValue, ErrorMessage = "Invalid lease ID.")]
        public int LeaseId { get; set; }

        public DateOnly? IssueDate { get; set; }

        [Required(ErrorMessage = "Due date is required.")]
        public DateOnly DueDate { get; set; }

        [Range(0.01, 100000000, ErrorMessage = "Amount to pay must be between 0.01 and 100,000,000.")]
        public decimal AmountToPay { get; set; }

        [Required(ErrorMessage = "Invoice type is required.")]
        [MaxLength(30)]
        public string Type { get; set; } = "Monthly Rent";
    }

    public class CreateRentPaymentDto
    {
        [Range(1, int.MaxValue, ErrorMessage = "Invalid invoice ID.")]
        public int InvoiceId { get; set; }

        [Range(0.01, 100000000, ErrorMessage = "Payment amount must be greater than 0.")]
        public decimal AmountPaid { get; set; }

        [Required(ErrorMessage = "Payment method is required.")]
        [MaxLength(30)]
        public string Method { get; set; } = null!;

        [MaxLength(60)]
        public string? TransactionRef { get; set; }
    }
}

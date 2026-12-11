using System.Net;
using System.Net.Mail;

namespace Rental_Property_website.Services
{
    public class EmailService
    {
        private readonly IConfiguration _config;
        private readonly ILogger<EmailService> _logger;

        public EmailService(IConfiguration config, ILogger<EmailService> logger)
        {
            _config = config;
            _logger = logger;
        }

        public async Task SendOtpEmailAsync(string toEmail, string fullName, string otpCode)
        {
            var emailSection = _config.GetSection("EmailSettings");
            var smtpHost = emailSection["SmtpHost"] ?? "smtp.gmail.com";
            var smtpPort = int.TryParse(emailSection["SmtpPort"], out var port) ? port : 587;
            var senderEmail = emailSection["SenderEmail"];
            var senderName = emailSection["SenderName"] ?? "Sakan";
            var appPassword = emailSection["AppPassword"];

            if (string.IsNullOrWhiteSpace(senderEmail) ||
                string.IsNullOrWhiteSpace(appPassword) ||
                appPassword.Contains("YOUR_GMAIL_APP_PASSWORD"))
            {
                throw new InvalidOperationException(
                    "Gmail SMTP is not configured. Please set EmailSettings:SenderEmail and EmailSettings:AppPassword in User Secrets or appsettings.Development.json."
                );
            }

            var htmlBody = $@"
                <div style='font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;'>
                    <h2 style='color: #1e293b; margin-top: 0;'>Verify your Gmail address</h2>
                    <p style='color: #475569; font-size: 15px;'>Hi {WebUtility.HtmlEncode(fullName)},</p>
                    <p style='color: #475569; font-size: 15px;'>Use the 6-digit verification code below to finish creating your Sakan account:</p>
                    <div style='text-align: center; margin: 24px 0;'>
                        <span style='display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #2563eb; background: #eff6ff; padding: 14px 24px; border-radius: 10px; border: 1px solid #bfdbfe;'>
                            {otpCode}
                        </span>
                    </div>
                    <p style='color: #64748b; font-size: 13px;'>This code expires in <strong>10 minutes</strong>. If you did not request this, you can safely ignore this email.</p>
                </div>";

            using var message = new MailMessage
            {
                From = new MailAddress(senderEmail, senderName),
                Subject = $"{otpCode} is your Sakan verification code",
                Body = htmlBody,
                IsBodyHtml = true
            };
            message.To.Add(toEmail);

            using var client = new SmtpClient(smtpHost, smtpPort)
            {
                EnableSsl = true,
                UseDefaultCredentials = false,
                Credentials = new NetworkCredential(senderEmail, appPassword),
                DeliveryMethod = SmtpDeliveryMethod.Network,
                Timeout = 15000
            };

            try
            {
                await client.SendMailAsync(message);
                _logger.LogInformation("OTP email sent successfully to {Email}", toEmail);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Failed to send OTP email to {Email}", toEmail);
                throw new InvalidOperationException("Failed to send verification email. Check Gmail SMTP settings.", ex);
            }
        }
    }
}
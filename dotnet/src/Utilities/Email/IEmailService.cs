namespace AQ.Utilities.Email;

public interface IEmailService
{
    Task SendAsync(EmailMessage message, CancellationToken ct = default);
}

/// <summary>
/// A ready-to-send email. <paramref name="Headers"/> carries extra message headers
/// (for example List-Unsubscribe); null for the usual transactional emails.
/// </summary>
public sealed record EmailMessage(
    string To,
    string Subject,
    string HtmlBody,
    string TextBody,
    IReadOnlyDictionary<string, string>? Headers = null);

using System.Globalization;

namespace AQ.Utilities.Email;

public interface IEmailTemplateService
{
    EmailMessage BuildVerificationEmail(string toEmail, string verificationUrl, string appName, CultureInfo? culture = null);
    EmailMessage BuildPasswordResetEmail(string toEmail, string resetUrl, string appName, CultureInfo? culture = null);
    EmailMessage BuildWorkspaceInvitationEmail(string toEmail, string acceptUrl, string workspaceName, string inviterName, string appName, CultureInfo? culture = null);

    /// <summary>
    /// A security-relevant account change notification (password changed, 2FA disabled,
    /// etc). Lets the user recognize and act on a change they didn't make.
    /// </summary>
    EmailMessage BuildSecurityAlertEmail(string toEmail, string eventDescription, string appName, CultureInfo? culture = null);

    /// <summary>
    /// A news email listing one or more posts. <paramref name="unsubscribeUrl"/> is the visible link;
    /// <paramref name="oneClickUnsubscribeUrl"/> (optional, must accept an HTTP POST) adds the
    /// List-Unsubscribe and List-Unsubscribe-Post headers so mail clients can offer one-click unsubscribe.
    /// </summary>
    /// <exception cref="ArgumentException"><paramref name="items"/> is empty.</exception>
    EmailMessage BuildNewsDigestEmail(string toEmail, IReadOnlyList<NewsDigestItem> items, string unsubscribeUrl, string? oneClickUnsubscribeUrl, string appName, CultureInfo? culture = null);
}

/// <summary>One post in a news email. <paramref name="Summary"/> is plain text (it is encoded for HTML).</summary>
public sealed record NewsDigestItem(string Title, string Summary, string Url);

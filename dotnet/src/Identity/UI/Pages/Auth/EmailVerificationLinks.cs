using AQ.Identity.Core.Configuration;

namespace AQ.Identity.UI.Pages.Auth;

/// <summary>Addresses used by the email-verification pages.</summary>
public static class EmailVerificationLinks
{
    private const string DefaultIssuer = "http://localhost:5001";

    /// <summary>
    /// The link in the verification email. The issuer is trimmed of any trailing slash, so a setting written as
    /// "https://id.example.com/" does not produce "//auth/verify-email".
    /// </summary>
    public static string Build(AqIdentityOptions options, Guid userId, string token)
    {
        var issuer = (string.IsNullOrWhiteSpace(options.Issuer) ? DefaultIssuer : options.Issuer).TrimEnd('/');
        return $"{issuer}/auth/verify-email?userId={Uri.EscapeDataString(userId.ToString())}&code={Uri.EscapeDataString(token)}";
    }

    /// <summary>Where "Sign in" on the confirmed page leads: the configured address, else this site's sign-in page.</summary>
    // RULE IDU-4
    // ADR-010: a configured address, not the sign-in request carried through the email link
    public static string ContinueUrl(AqIdentityOptions options) =>
        string.IsNullOrWhiteSpace(options.PostVerificationUrl) ? "/auth/login" : options.PostVerificationUrl.Trim();
}

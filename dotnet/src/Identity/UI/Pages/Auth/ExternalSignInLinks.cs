using AQ.Identity.Core.Configuration;

namespace AQ.Identity.UI.Pages.Auth;

/// <summary>Addresses used by the external (Google) sign-in pages.</summary>
public static class ExternalSignInLinks
{
    /// <summary>The address of the Google button: it carries the sign-in request to return to, when there is one.</summary>
    // RULE IDU-5
    public static string Challenge(string? returnUrl) =>
        string.IsNullOrEmpty(returnUrl) ? "/auth/google" : $"/auth/google?returnUrl={Uri.EscapeDataString(returnUrl)}";

    /// <summary>Where a sign-in with no return address leads; null when no app address is configured.</summary>
    public static string? AppUrl(AqIdentityOptions options) =>
        string.IsNullOrWhiteSpace(options.PostVerificationUrl) ? null : options.PostVerificationUrl.Trim();
}

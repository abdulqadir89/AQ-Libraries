using AQ.Utilities.Email;

namespace AQ.Identity.Core.Configuration;

public class AqIdentityOptions
{
    public string Issuer { get; set; } = default!;
    public string AppName { get; set; } = "AQ Identity";

    /// <summary>
    /// Where the "email confirmed" page sends the person next: an absolute http(s) address (usually the app, so it starts a
    /// fresh sign-in) or a path on this identity site. Empty keeps the identity site's own sign-in page. It is deliberately
    /// not the sign-in request the person came from: the confirmation link is often opened in another browser or the mail
    /// app's own viewer, where that request's state does not exist.
    /// </summary>
    public string? PostVerificationUrl { get; set; }
    public BrandingOptions Branding { get; set; } = new();
    public TokenLifetimeOptions Tokens { get; set; } = new();
    public PasswordPolicyOptions Password { get; set; } = new();
    public LockoutPolicyOptions Lockout { get; set; } = new();
    public KeyManagementOptions Keys { get; set; } = new();
    public HstsOptions Hsts { get; set; } = new();
    public EmailOptions Email { get; set; } = new();
    public GoogleOptions? Google { get; set; }
    public AdminUserOptions? AdminUser { get; set; }

    /// <summary>
    /// Audiences the IdP's own bearer-protected endpoints accept (OpenIddict validation
    /// AddAudiences). Must match the resources of the scopes that grant access to them.
    /// Empty = audience not checked.
    /// </summary>
    public List<string> Audiences { get; set; } = [];

    /// <summary>
    /// App-specific claim types a client's service-account claims may never set, added to the library's
    /// base set (sub, principal_type, client_id). An app that has such a claim must list it here, otherwise it is settable.
    /// </summary>
    public List<string> ReservedServiceAccountClaims { get; set; } = [];
}

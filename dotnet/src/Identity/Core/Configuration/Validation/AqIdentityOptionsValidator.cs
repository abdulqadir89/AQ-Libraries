using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace AQ.Identity.Core.Configuration.Validation;

/// <summary>
/// Aggregates the per-section validators so a single <c>IValidateOptions&lt;AqIdentityOptions&gt;</c>
/// registered with <c>ValidateOnStart()</c> fails fast (at <c>IHost.StartAsync</c>) on any
/// nonsensical security-relevant config value, instead of accepting it silently.
/// </summary>
public class AqIdentityOptionsValidator(ILogger<TokenLifetimeOptionsValidator> tokenLogger)
    : IValidateOptions<AqIdentityOptions>
{
    /// <summary>An absolute http(s) address, or a site path. Protocol-relative ("//host") and backslash forms are refused.</summary>
    public static bool IsValidPostVerificationUrl(string value)
    {
        if (value.StartsWith('/'))
            return !value.StartsWith("//", StringComparison.Ordinal) && !value.StartsWith("/\\", StringComparison.Ordinal);
        return Uri.TryCreate(value, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
    }

    public ValidateOptionsResult Validate(string? name, AqIdentityOptions options)
    {
        var failures = new List<string>();

        var passwordResult = PasswordPolicyOptionsValidator.Validate(options.Password);
        if (passwordResult.Failed) failures.AddRange(passwordResult.Failures!);

        var lockoutResult = LockoutPolicyOptionsValidator.Validate(options.Lockout);
        if (lockoutResult.Failed) failures.AddRange(lockoutResult.Failures!);

        var tokenResult = new TokenLifetimeOptionsValidator(tokenLogger).Validate(options.Tokens);
        if (tokenResult.Failed) failures.AddRange(tokenResult.Failures!);

        var keyResult = KeyManagementOptionsValidator.Validate(options.Keys);
        if (keyResult.Failed) failures.AddRange(keyResult.Failures!);

        if (options.ReservedServiceAccountClaims?.Any(string.IsNullOrWhiteSpace) == true)
        {
            failures.Add("ReservedServiceAccountClaims must not contain blank names.");
        }

        // RULE IDU-4
        if (!string.IsNullOrWhiteSpace(options.PostVerificationUrl) && !IsValidPostVerificationUrl(options.PostVerificationUrl))
        {
            failures.Add("PostVerificationUrl must be an absolute http(s) address or a path starting with a single '/'.");
        }

        return failures.Count > 0
            ? ValidateOptionsResult.Fail(failures)
            : ValidateOptionsResult.Success;
    }
}

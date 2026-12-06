using AQ.Identity.Core.Configuration;
using AQ.Identity.UI.Pages.Auth;
using FluentAssertions;
using Xunit;

namespace AQ.Identity.UI.Tests;

public class EmailVerificationLinksTests
{
    private static readonly Guid UserId = Guid.Parse("11111111-2222-3333-4444-555555555555");

    [Theory]
    [InlineData("https://id.example.com")]
    [InlineData("https://id.example.com/")]
    [InlineData("https://id.example.com///")]
    public void Build_NeverDoublesTheSlashAfterTheIssuer(string issuer)
    {
        var link = EmailVerificationLinks.Build(new AqIdentityOptions { Issuer = issuer }, UserId, "a+b/c=");

        link.Should().Be("https://id.example.com/auth/verify-email?userId=11111111-2222-3333-4444-555555555555&code=a%2Bb%2Fc%3D");
    }

    [Fact]
    public void Build_FallsBackToTheLocalIssuerWhenNoneIsSet()
    {
        var link = EmailVerificationLinks.Build(new AqIdentityOptions { Issuer = null! }, UserId, "t");

        link.Should().StartWith("http://localhost:5001/auth/verify-email?");
    }

    [Theory]
    [InlineData(null, "/auth/login")]
    [InlineData("", "/auth/login")]
    [InlineData("  ", "/auth/login")]
    [InlineData("https://app.example.com/dashboard", "https://app.example.com/dashboard")]
    [InlineData(" /apps ", "/apps")]
    public void ContinueUrl_IsTheConfiguredAddressOrTheSignInPage(string? configured, string expected)
    {
        EmailVerificationLinks.ContinueUrl(new AqIdentityOptions { PostVerificationUrl = configured }).Should().Be(expected);
    }
}

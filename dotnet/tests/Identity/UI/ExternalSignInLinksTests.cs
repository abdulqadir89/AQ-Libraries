using AQ.Identity.Core.Configuration;
using AQ.Identity.UI.Pages.Auth;
using FluentAssertions;
using Xunit;

namespace AQ.Identity.UI.Tests;

public class ExternalSignInLinksTests
{
    [Theory]
    [InlineData(null, "/auth/google")]
    [InlineData("", "/auth/google")]
    [InlineData("/connect/authorize?client_id=web&state=a b", "/auth/google?returnUrl=%2Fconnect%2Fauthorize%3Fclient_id%3Dweb%26state%3Da%20b")]
    public void Challenge_CarriesTheReturnAddress(string? returnUrl, string expected)
    {
        ExternalSignInLinks.Challenge(returnUrl).Should().Be(expected);
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("  ", null)]
    [InlineData(" https://app.example.com/dashboard ", "https://app.example.com/dashboard")]
    public void AppUrl_IsTheConfiguredAddressWhenThereIsOne(string? configured, string? expected)
    {
        ExternalSignInLinks.AppUrl(new AqIdentityOptions { PostVerificationUrl = configured }).Should().Be(expected);
    }
}

using System;
using System.Collections.Generic;
using UnityEngine;

namespace MiniMyths.Community
{
    /// <summary>
    /// Security-hardened UniWebView 6 bridge router.
    /// Rejects untrusted origins and unapproved economy-mutating actions.
    /// </summary>
    public sealed class CommunityBridgeRouter
    {
        private static readonly HashSet<string> AllowedOutboundActions = new HashSet<string>(StringComparer.Ordinal)
        {
            "ready",
            "closeCommunity",
            "navigateHomeEvent",
            "openExternal",
            "presentReward",
            "playUiSound",
            "notificationStateChanged",
            "refreshSession"
        };

        private readonly string _trustedHost;

        public CommunityBridgeRouter(string trustedCommunityUrl)
        {
            if (Uri.TryCreate(trustedCommunityUrl, UriKind.Absolute, out var uri))
            {
                _trustedHost = uri.Host;
            }
        }

        public bool IsTrustedOrigin(string currentUrl)
        {
            if (string.IsNullOrWhiteSpace(currentUrl)) return false;
            if (!Uri.TryCreate(currentUrl, UriKind.Absolute, out var uri)) return false;
            if (uri.Scheme != Uri.UriSchemeHttps && !IsLocalhost(uri)) return false;
            return string.Equals(uri.Host, _trustedHost, StringComparison.OrdinalIgnoreCase);
        }

        public bool ValidateIncomingWebAction(string currentUrl, string action, int version, out string rejectionReason)
        {
            if (!IsTrustedOrigin(currentUrl))
            {
                rejectionReason = "UNTRUSTED_ORIGIN";
                return false;
            }
            if (version != 1)
            {
                rejectionReason = "UNSUPPORTED_BRIDGE_VERSION";
                return false;
            }
            if (string.IsNullOrWhiteSpace(action) || !AllowedOutboundActions.Contains(action))
            {
                rejectionReason = "UNAUTHORIZED_BRIDGE_ACTION";
                return false;
            }
            rejectionReason = null;
            return true;
        }

        public static bool IsSafeExternalHttpsUrl(string rawUrl)
        {
            if (!Uri.TryCreate(rawUrl, UriKind.Absolute, out var uri)) return false;
            return uri.Scheme == Uri.UriSchemeHttps;
        }

        private static bool IsLocalhost(Uri uri)
        {
            return Debug.isDebugBuild &&
                   (string.Equals(uri.Host, "127.0.0.1", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase));
        }
    }
}

using NUnit.Framework;

namespace MiniMyths.Community.Tests
{
    public class CommunityBridgeTests
    {
        [Test]
        public void AllowsTrustedHttpsCommunityOriginAndApprovedActions()
        {
            var router = new CommunityBridgeRouter("https://community.minimyths.gg");
            var ok = router.ValidateIncomingWebAction("https://community.minimyths.gg/news", "presentReward", 1, out var reason);
            Assert.IsTrue(ok);
            Assert.IsNull(reason);
        }

        [Test]
        public void RejectsUntrustedExternalOrigin()
        {
            var router = new CommunityBridgeRouter("https://community.minimyths.gg");
            var ok = router.ValidateIncomingWebAction("https://evil.example.com/phish", "presentReward", 1, out var reason);
            Assert.IsFalse(ok);
            Assert.AreEqual("UNTRUSTED_ORIGIN", reason);
        }

        [Test]
        public void RejectsPrivilegedEconomyMutationActions()
        {
            var router = new CommunityBridgeRouter("https://community.minimyths.gg");
            var ok = router.ValidateIncomingWebAction("https://community.minimyths.gg", "grantCurrency", 1, out var reason);
            Assert.IsFalse(ok);
            Assert.AreEqual("UNAUTHORIZED_BRIDGE_ACTION", reason);
        }

        [Test]
        public void RejectsNonHttpsExternalNavigation()
        {
            Assert.IsFalse(CommunityBridgeRouter.IsSafeExternalHttpsUrl("javascript:alert(1)"));
            Assert.IsFalse(CommunityBridgeRouter.IsSafeExternalHttpsUrl("http://insecure.example.com"));
            Assert.IsTrue(CommunityBridgeRouter.IsSafeExternalHttpsUrl("https://discord.gg/minimyths"));
        }
    }
}

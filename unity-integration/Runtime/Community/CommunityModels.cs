using System;

namespace MiniMyths.Community
{
    [Serializable]
    public sealed class BridgeEnvelope
    {
        public int version = 1;
        public string requestId;
        public string action;
        public string payloadJson;
    }

    [Serializable]
    public sealed class SafeAreaInsetsPayload
    {
        public float top;
        public float right;
        public float bottom;
        public float left;
    }

    [Serializable]
    public sealed class PlayerPreferencesPayload
    {
        public string locale;
        public bool sfxEnabled;
        public bool musicEnabled;
        public bool reducedMotion;
        public SafeAreaInsetsPayload safeArea;
    }

    [Serializable]
    public sealed class InitializeSessionPayload
    {
        public string grant;
        public string platform;
        public string appVersion;
        public string initialTab;
        public PlayerPreferencesPayload preferences;
    }

    [Serializable]
    public sealed class OpenExternalPayload
    {
        public string url;
        public string source;
    }

    [Serializable]
    public sealed class PresentRewardPayload
    {
        public string receiptId;
        public string milestoneId;
        public string rewardType;
        public int rewardAmount;
        public string rewardLabel;
    }

    [Serializable]
    public sealed class NavigateHomeEventPayload
    {
        public string weeklyEventId;
        public string screen;
    }

    [Serializable]
    public sealed class PlayUiSoundPayload
    {
        public string soundKey;
    }

    [Serializable]
    public sealed class NotificationStatePayload
    {
        public int totalUnread;
        public bool hasActionRequired;
    }
}

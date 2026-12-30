using System;
using System.Collections;
using UnityEngine;

namespace MiniMyths.Community
{
    /// <summary>
    /// Fullscreen UniWebView 6 Community controller integrated with Mini Myths Home,
    /// safe-area insets, Android Back navigation, native reward overlays, and SFX preferences.
    /// </summary>
    public sealed class CommunityPage : MonoBehaviour
    {
        [Header("Endpoints")]
        [SerializeField] private string communityBaseUrl = "https://community.minimyths.example.com";

        [Header("Dependencies")]
        [SerializeField] private CommunitySessionService sessionService;
        [SerializeField] private GameObject fallbackErrorPanel;

        private CommunityBridgeRouter _router;
        private bool _isOpen;
        private bool _isPaused;
        private string _activeGameToken;

#if UNIWEBVIEW_PRESENT
        private UniWebView _webView;
#endif

        public event Action OnCommunityClosed;
        public event Action<string, string> OnNavigateHomeWeeklyEvent;
        public event Action<PresentRewardPayload> OnPresentVerifiedReward;
        public event Action<string> OnPlayGameUiSound;
        public event Action<NotificationStatePayload> OnNotificationBadgeUpdated;

        private void Awake()
        {
            _router = new CommunityBridgeRouter(communityBaseUrl);
        }

        private void Update()
        {
            if (!_isOpen) return;

#if UNITY_ANDROID
            if (Input.GetKeyDown(KeyCode.Escape))
            {
                DispatchToWeb("androidBackPressed", "{\"timestampMs\":" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + "}");
            }
#endif
        }

        private void OnApplicationPause(bool pauseStatus)
        {
            if (!_isOpen) return;
            _isPaused = pauseStatus;
            DispatchToWeb(pauseStatus ? "appPaused" : "appResumed",
                "{\"timestampMs\":" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + "}");
        }

        public void OpenCommunity(string gameSessionToken, string initialTab = "news", string locale = "en", bool sfxEnabled = true)
        {
            _activeGameToken = gameSessionToken;
            if (fallbackErrorPanel != null) fallbackErrorPanel.SetActive(false);

#if UNIWEBVIEW_PRESENT
            if (!UniWebView.IsWebViewSupported)
            {
                ShowFallbackError();
                return;
            }
#endif
            StartCoroutine(OpenRoutine(initialTab, locale, sfxEnabled));
        }

        private IEnumerator OpenRoutine(string initialTab, string locale, bool sfxEnabled)
        {
            string mintedGrant = null;
            string grantError = null;

            yield return sessionService.RequestCommunitySessionGrant(
                _activeGameToken,
                g => mintedGrant = g,
                err => grantError = err
            );

            if (!string.IsNullOrEmpty(grantError) || string.IsNullOrEmpty(mintedGrant))
            {
                Debug.LogError($"[CommunityPage] Session grant failed: {grantError}");
                ShowFallbackError();
                yield break;
            }

            MountAndShowWebView(mintedGrant, initialTab, locale, sfxEnabled);
        }

        private void MountAndShowWebView(string grant, string initialTab, string locale, bool sfxEnabled)
        {
            _isOpen = true;
            var safe = Screen.safeArea;
            var prefs = new PlayerPreferencesPayload
            {
                locale = locale,
                sfxEnabled = sfxEnabled,
                musicEnabled = true,
                reducedMotion = false,
                safeArea = new SafeAreaInsetsPayload
                {
                    top = Screen.height - (safe.y + safe.height),
                    right = Screen.width - (safe.x + safe.width),
                    bottom = safe.y,
                    left = safe.x
                }
            };

            var initPayload = new InitializeSessionPayload
            {
                grant = grant,
                platform = Application.platform == RuntimePlatform.IPhonePlayer ? "ios" : "android",
                appVersion = Application.version,
                initialTab = initialTab,
                preferences = prefs
            };

#if UNIWEBVIEW_PRESENT
            if (_webView == null)
            {
                var go = new GameObject("MiniMythsUniWebView");
                go.transform.SetParent(transform, false);
                _webView = go.AddComponent<UniWebView>();
                _webView.Frame = new Rect(0, 0, Screen.width, Screen.height);
                _webView.SetShowToolbar(false);
                _webView.SetBouncesEnabled(false);
                _webView.SetBackButtonEnabled(false);

                _webView.OnPageFinished += (view, statusCode, url) =>
                {
                    if (statusCode >= 400) ShowFallbackError();
                    else DispatchToWeb("initializeSession", JsonUtility.ToJson(initPayload));
                };

                _webView.OnPageErrorReceived += (view, errorCode, message) =>
                {
                    Debug.LogWarning($"[CommunityPage] WebView load error {errorCode}: {message}");
                    ShowFallbackError();
                };

                _webView.OnShouldClose += view =>
                {
                    CloseCommunity();
                    return false;
                };

                _webView.OnChannelMessageReceived += (view, msg) =>
                {
                    UniWebViewMainThreadDispatcher.Instance.Enqueue(() =>
                    {
                        HandleWebMessage(view.Url, msg.action, msg.data);
                    });
                    return null;
                };
            }

            _webView.Load(communityBaseUrl);
            _webView.Show(fade: true, edge: UniWebViewTransitionEdge.Bottom, duration: 0.2f);
#else
            Debug.Log($"[CommunityPage] Ready for UniWebView 6 with url={communityBaseUrl}, tab={initialTab}");
#endif
        }

        public void HandleWebMessage(string currentUrl, string action, string rawJson)
        {
            if (!_router.ValidateIncomingWebAction(currentUrl, action, 1, out var reason))
            {
                Debug.LogWarning($"[CommunityPage] Rejected bridge message '{action}': {reason}");
                return;
            }

            switch (action)
            {
                case "closeCommunity":
                    CloseCommunity();
                    break;
                case "navigateHomeEvent":
                {
                    var nav = JsonUtility.FromJson<NavigateHomeEventPayload>(rawJson);
                    CloseCommunity();
                    OnNavigateHomeWeeklyEvent?.Invoke(nav.weeklyEventId, nav.screen);
                    break;
                }
                case "openExternal":
                {
                    var ext = JsonUtility.FromJson<OpenExternalPayload>(rawJson);
                    if (CommunityBridgeRouter.IsSafeExternalHttpsUrl(ext.url))
                    {
                        Application.OpenURL(ext.url);
                    }
                    break;
                }
                case "presentReward":
                {
                    var reward = JsonUtility.FromJson<PresentRewardPayload>(rawJson);
                    StartCoroutine(PresentVerifiedRewardRoutine(reward));
                    break;
                }
                case "playUiSound":
                {
                    var sfx = JsonUtility.FromJson<PlayUiSoundPayload>(rawJson);
                    OnPlayGameUiSound?.Invoke(sfx.soundKey);
                    break;
                }
                case "notificationStateChanged":
                {
                    var notif = JsonUtility.FromJson<NotificationStatePayload>(rawJson);
                    OnNotificationBadgeUpdated?.Invoke(notif);
                    break;
                }
                case "refreshSession":
                    StartCoroutine(RefreshSessionRoutine());
                    break;
            }
        }

        private IEnumerator PresentVerifiedRewardRoutine(PresentRewardPayload reward)
        {
            bool verified = false;
            yield return sessionService.VerifyRewardReceipt(_activeGameToken, reward.receiptId, v => verified = v);
            if (!verified)
            {
                Debug.LogWarning($"[CommunityPage] Reward receipt verification failed for {reward.receiptId}");
                yield break;
            }

            // Temporarily hide WebView above Unity so native reward VFX plays cleanly
#if UNIWEBVIEW_PRESENT
            _webView?.Hide();
#endif
            OnPresentVerifiedReward?.Invoke(reward);
        }

        public void RestoreAfterNativeRewardAnimation()
        {
#if UNIWEBVIEW_PRESENT
            if (_isOpen && _webView != null)
            {
                _webView.Show();
            }
#endif
        }

        private IEnumerator RefreshSessionRoutine()
        {
            string freshGrant = null;
            yield return sessionService.RequestCommunitySessionGrant(_activeGameToken, g => freshGrant = g, null);
            if (!string.IsNullOrEmpty(freshGrant))
            {
                var payload = new InitializeSessionPayload { grant = freshGrant, platform = "mobile", appVersion = Application.version };
                DispatchToWeb("initializeSession", JsonUtility.ToJson(payload));
            }
        }

        public void CloseCommunity()
        {
            _isOpen = false;
#if UNIWEBVIEW_PRESENT
            if (_webView != null)
            {
                _webView.Hide(fade: true, edge: UniWebViewTransitionEdge.Bottom, duration: 0.15f, completionHandler: () =>
                {
                    Destroy(_webView.gameObject);
                    _webView = null;
                });
            }
#endif
            OnCommunityClosed?.Invoke();
        }

        private void DispatchToWeb(string action, string payloadJson)
        {
            var envelope = "{\"version\":1,\"requestId\":\"" + Guid.NewGuid().ToString("N") + "\",\"action\":\"" + action + "\",\"payload\":" + payloadJson + "}";
#if UNIWEBVIEW_PRESENT
            _webView?.EvaluateJavaScript($"window.__miniMythsBridgeReceive && window.__miniMythsBridgeReceive({envelope});");
#else
            Debug.Log($"[CommunityPage] DispatchToWeb: {envelope}");
#endif
        }

        private void ShowFallbackError()
        {
            if (fallbackErrorPanel != null) fallbackErrorPanel.SetActive(true);
        }
    }
}

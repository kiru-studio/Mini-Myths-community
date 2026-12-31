using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace MiniMyths.Community
{
    public sealed class CommunitySessionService : MonoBehaviour
    {
        [SerializeField] private string gameAuthGrantEndpoint = "https://api.game.minimyths.example.com/v1/community/grant";
        [SerializeField] private string verifyReceiptEndpoint = "https://api.game.minimyths.example.com/v1/economy/receipts/verify";

        /// <summary>
        /// Requests a short-lived single-use session grant from the authoritative Mini Myths game backend.
        /// Note: Must be wired to Mini-Verse's existing authenticated player session token header.
        /// </summary>
        public IEnumerator RequestCommunitySessionGrant(
            string authoritativeGameSessionToken,
            Action<string> onSuccess,
            Action<string> onError)
        {
            if (string.IsNullOrEmpty(authoritativeGameSessionToken))
            {
                onError?.Invoke("No authenticated game session available.");
                yield break;
            }

            using var req = new UnityWebRequest(gameAuthGrantEndpoint, UnityWebRequest.kHttpVerbPOST);
            req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes("{}"));
            req.downloadHandler = new DownloadHandlerBuffer();
            req.SetRequestHeader("Content-Type", "application/json");
            req.SetRequestHeader("Authorization", $"Bearer {authoritativeGameSessionToken}");
            req.timeout = 8;

            yield return req.SendWebRequest();

            if (req.result != UnityWebRequest.Result.Success)
            {
                onError?.Invoke($"Grant request failed ({req.responseCode}): {req.error}");
                yield break;
            }

            var wrapper = JsonUtility.FromJson<GrantResponse>(req.downloadHandler.text);
            if (wrapper == null || string.IsNullOrEmpty(wrapper.grant))
            {
                onError?.Invoke("Malformed grant response from game backend.");
                yield break;
            }

            onSuccess?.Invoke(wrapper.grant);
        }

        public IEnumerator VerifyRewardReceipt(
            string authoritativeGameSessionToken,
            string receiptId,
            Action<bool> onVerified)
        {
            if (string.IsNullOrEmpty(receiptId))
            {
                onVerified?.Invoke(false);
                yield break;
            }

            var body = JsonUtility.ToJson(new VerifyReceiptRequest { receiptId = receiptId });
            using var req = new UnityWebRequest(verifyReceiptEndpoint, UnityWebRequest.kHttpVerbPOST);
            req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(body));
            req.downloadHandler = new DownloadHandlerBuffer();
            req.SetRequestHeader("Content-Type", "application/json");
            req.SetRequestHeader("Authorization", $"Bearer {authoritativeGameSessionToken}");
            req.timeout = 8;

            yield return req.SendWebRequest();
            onVerified?.Invoke(req.result == UnityWebRequest.Result.Success);
        }

        [Serializable]
        private sealed class GrantResponse
        {
            public string grant;
        }

        [Serializable]
        private sealed class VerifyReceiptRequest
        {
            public string receiptId;
        }
    }
}

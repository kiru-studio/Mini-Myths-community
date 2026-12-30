# Unity UniWebView 6 Integration Guide

## Target Paths in `Mini-Verse`
Copy the verified files from `unity-integration/` into your Unity project:
- `unity-integration/Runtime/Community/*.cs` -> `Assets/MiniMyths/Scripts/Runtime/Community/`
- `unity-integration/Editor/CommunityPageBuilder.cs` -> `Assets/MiniMyths/Scripts/Editor/`
- `unity-integration/Tests/CommunityBridgeTests.cs` -> `Assets/MiniMyths/Tests/EditMode/`

## Scripting Define & Package Setup
1. Import **UniWebView 6** (minimum iOS 12.0, Android API Level 21, Unity 2021.3.37 LTS / 2022.3.23 LTS / Unity 6).
2. Add scripting define symbol `UNIWEBVIEW_PRESENT` for Android and iOS build targets.
3. Attach `CommunityPage` and `CommunitySessionService` via **Mini Myths -> Community -> Rebuild Community Page Prefab**.
4. Wire your existing game session token provider, native Home weekly event navigator (`OnNavigateHomeWeeklyEvent`), native reward celebration modal (`OnPresentVerifiedReward` -> call `RestoreAfterNativeRewardAnimation()` on completion), native UI SFX mixer (`OnPlayGameUiSound`), and Home badge counter (`OnNotificationBadgeUpdated`).

## Security Invariants
- `CommunityBridgeRouter` enforces strict origin matching against `communityBaseUrl` (`https://`) and allows ONLY the 8 approved `WebToUnity` actions.
- External links open via `Application.OpenURL` outside the privileged WebView bridge.
- Reward claims require receipt verification against the authoritative game backend before playing native reward animations.
